-- Step 1.1: security foundation.
-- Private schema for helpers (not exposed by the API), audit log, schools, profiles.
-- Rules: CLAUDE.md section 2. Every table: RLS enabled + forced, audit trigger.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Private schema: helper functions used inside RLS policies.
-- Not listed in api.schemas, so PostgREST never exposes it.
-- ---------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- Never let new tables in public be readable by anon by default.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on functions from anon;

-- updated_at
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- school_id (and user_id where present) can never be changed on an existing row.
create or replace function private.forbid_owner_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
begin
  if (o ? 'school_id') and (o->'school_id' is distinct from n->'school_id') then
    raise exception 'school_id cannot be changed' using errcode = '42501';
  end if;
  if (o ? 'user_id') and (o->'user_id' is distinct from n->'user_id') then
    raise exception 'user_id cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- MFA level of the current session.
create or replace function private.is_aal2()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()->>'aal') = 'aal2', false);
$$;

-- ---------------------------------------------------------------------------
-- schools
-- ---------------------------------------------------------------------------
create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 200),
  slug text not null unique
    check (slug ~ '^[a-z0-9](-?[a-z0-9])*$' and length(slug) between 2 and 63
           and slug not in ('admin', 'www', 'api', 'app', 'mail', 'static')),
  status text not null default 'active'
    check (status in ('active', 'suspended', 'leaving', 'deleted')),
  country_code text not null default 'KE' check (country_code = 'KE'),
  default_locale text not null default 'en' check (default_locale in ('en', 'sw')),
  logo_path text,
  leaving_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- profiles (one per auth user, created automatically)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  full_name text not null default '' check (length(full_name) <= 200),
  phone text check (phone is null or phone ~ '^\+?[0-9 ]{6,20}$'),
  is_super_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- is_super_admin can only be changed by SQL (owner) or service role, never by API users.
create or replace function private.protect_super_admin_flag()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated')
     and (tg_op = 'INSERT' and new.is_super_admin
          or tg_op = 'UPDATE' and new.is_super_admin is distinct from old.is_super_admin) then
    raise exception 'is_super_admin cannot be set by users' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.is_super_admin from public.profiles p where p.user_id = (select auth.uid())),
    false);
$$;

-- New auth user -> empty profile.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- audit_log: append only. school_id is null only for platform-level events.
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools (id) on delete cascade,
  actor_user_id uuid,
  action text not null check (length(action) between 1 and 64),
  table_name text,
  record_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_school_id_created_at_idx on public.audit_log (school_id, created_at desc);
create index audit_log_actor_idx on public.audit_log (actor_user_id, created_at desc);

-- Blocks every update. Deletes only via ON DELETE CASCADE when a school is deleted
-- (runs as table owner); API roles have no delete privilege at all.
create or replace function private.audit_log_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' or current_user in ('anon', 'authenticated', 'service_role') then
    raise exception 'audit_log is append only' using errcode = '42501';
  end if;
  return old;
end;
$$;

create trigger audit_log_append_only
  before update or delete on public.audit_log
  for each row execute function private.audit_log_append_only();

-- Generic row audit. Writes as definer so users never need insert rights on audit_log.
create or replace function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_school uuid;
  v_changed jsonb := '{}'::jsonb;
  k text;
begin
  v_school := case when tg_table_name = 'schools' then (rec->>'id')::uuid
                   else (rec->>'school_id')::uuid end;
  -- School already gone (cascade delete): keep the event at platform level.
  if v_school is not null and not exists (select 1 from public.schools s where s.id = v_school) then
    v_school := null;
  end if;
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(rec) loop
      if k <> 'updated_at' and (to_jsonb(old)->k) is distinct from (rec->k) then
        v_changed := v_changed || jsonb_build_object(k, true);
      end if;
    end loop;
  end if;
  insert into public.audit_log (school_id, actor_user_id, action, table_name, record_id, details)
  values (v_school, (select auth.uid()), lower(tg_op), tg_table_name, (rec->>'id')::uuid,
          jsonb_build_object('changed', v_changed, 'school_id', rec->>'school_id'));
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create trigger set_updated_at before update on public.schools
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger forbid_owner_change before update on public.profiles
  for each row execute function private.forbid_owner_change();
create trigger protect_super_admin_flag before insert or update on public.profiles
  for each row execute function private.protect_super_admin_flag();

create trigger audit after insert or update or delete on public.schools
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.profiles
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------
-- RLS: deny by default, forced.
-- ---------------------------------------------------------------------------
alter table public.schools enable row level security;
alter table public.schools force row level security;
alter table public.profiles enable row level security;
alter table public.profiles force row level security;
alter table public.audit_log enable row level security;
alter table public.audit_log force row level security;

-- Explicit grants (the project does not auto-grant). RLS decides which rows.
revoke all on public.schools, public.profiles, public.audit_log from anon, authenticated, service_role;
grant select, insert, update on public.schools to authenticated;
grant select, insert, update, delete on public.schools to service_role;
grant select, insert, update, delete on public.profiles to service_role;
grant select on public.profiles to authenticated;
revoke all on public.audit_log from authenticated, service_role;
grant select on public.audit_log to authenticated, service_role;
grant insert on public.audit_log to service_role;
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- schools: super admin (with MFA) manages; member read access comes with memberships.
create policy schools_select_super on public.schools
  for select to authenticated
  using ((select private.is_super_admin()));
create policy schools_insert_super on public.schools
  for insert to authenticated
  with check ((select private.is_super_admin()) and (select private.is_aal2()));
create policy schools_update_super on public.schools
  for update to authenticated
  using ((select private.is_super_admin()) and (select private.is_aal2()))
  with check ((select private.is_super_admin()) and (select private.is_aal2()));

-- profiles: own row; super admin sees all.
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_super_admin()));
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- audit_log: super admin reads all. School admins get their school in step 1.2.
create policy audit_log_select_super on public.audit_log
  for select to authenticated
  using ((select private.is_super_admin()));

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
