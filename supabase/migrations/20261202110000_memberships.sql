-- Step 1.2: memberships and role helpers. A user's access to a school is decided
-- only by their own active membership row, checked inside RLS (CLAUDE.md 2.3).

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('school_admin', 'teacher', 'parent')),
  status text not null default 'invited' check (status in ('invited', 'active', 'disabled')),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, user_id, role)
);
create index memberships_school_id_user_id_idx on public.memberships (school_id, user_id);
create index memberships_user_id_idx on public.memberships (user_id, school_id) include (role, status);

-- ---------------------------------------------------------------------------
-- Helpers (security definer: they read memberships without hitting its own RLS).
-- A suspended or deleted school gives no access to anyone except the super admin.
-- ---------------------------------------------------------------------------
create or replace function private.has_role(p_school uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.schools s on s.id = m.school_id
    where m.user_id = (select auth.uid())
      and m.school_id = p_school
      and m.status = 'active'
      and m.role = any (p_roles)
      and s.status in ('active', 'leaving'));
$$;

create or replace function private.is_member(p_school uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(p_school, array['school_admin', 'teacher', 'parent']);
$$;

-- School admin with MFA: required for every admin write (CLAUDE.md 2.7).
create or replace function private.is_school_admin_mfa(p_school uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_aal2() and private.has_role(p_school, array['school_admin']);
$$;

-- Caller is an active school admin in a school where p_user has any membership.
create or replace function private.admin_shares_school_with(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships target
    where target.user_id = p_user
      and private.has_role(target.school_id, array['school_admin']));
$$;

-- At most 2 school admins (not disabled) per school (CLAUDE.md 5).
create or replace function private.limit_school_admins()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'school_admin' and new.status <> 'disabled' and (
    select count(*) from public.memberships m
    where m.school_id = new.school_id and m.role = 'school_admin'
      and m.status <> 'disabled' and m.id <> new.id) >= 2 then
    raise exception 'a school can have at most 2 school admins' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- School admins may change name, logo and locale of their school, never slug or status.
create or replace function private.protect_school_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and not private.is_super_admin()
     and (new.slug is distinct from old.slug or new.status is distinct from old.status
          or new.country_code is distinct from old.country_code
          or new.leaving_requested_at is distinct from old.leaving_requested_at) then
    raise exception 'only the super admin can change slug or status' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger set_updated_at before update on public.memberships
  for each row execute function private.set_updated_at();
create trigger forbid_owner_change before update on public.memberships
  for each row execute function private.forbid_owner_change();
create trigger limit_school_admins before insert or update on public.memberships
  for each row execute function private.limit_school_admins();
create trigger audit after insert or update or delete on public.memberships
  for each row execute function private.audit_row();
create trigger protect_school_fields before update on public.schools
  for each row execute function private.protect_school_fields();

alter table public.memberships enable row level security;
alter table public.memberships force row level security;

revoke all on public.memberships from anon, authenticated, service_role;
grant select, insert, update on public.memberships to authenticated;
grant select, insert, update, delete on public.memberships to service_role;

-- memberships
create policy memberships_select on public.memberships
  for select to authenticated
  using (user_id = (select auth.uid())
         or (select private.has_role(school_id, array['school_admin']))
         or (select private.is_super_admin()));

-- School admins (MFA) manage teachers and parents of their own school.
-- Super admin (MFA) manages school admins of any school.
create policy memberships_insert on public.memberships
  for insert to authenticated
  with check (
    ((select private.is_school_admin_mfa(school_id)) and role in ('teacher', 'parent'))
    or ((select private.is_super_admin()) and (select private.is_aal2())));

create policy memberships_update on public.memberships
  for update to authenticated
  using (
    ((select private.is_school_admin_mfa(school_id)) and role in ('teacher', 'parent'))
    or ((select private.is_super_admin()) and (select private.is_aal2())))
  with check (
    ((select private.is_school_admin_mfa(school_id)) and role in ('teacher', 'parent'))
    or ((select private.is_super_admin()) and (select private.is_aal2())));

-- schools: members read their school; admins (MFA) edit name, logo, locale.
create policy schools_select_member on public.schools
  for select to authenticated
  using ((select private.is_member(id)));
create policy schools_update_admin on public.schools
  for update to authenticated
  using ((select private.is_school_admin_mfa(id)))
  with check ((select private.is_school_admin_mfa(id)));

-- profiles: school admins see the people in their school.
create policy profiles_select_admin on public.profiles
  for select to authenticated
  using ((select private.admin_shares_school_with(user_id)));

-- audit_log: school admins read their own school's log.
create policy audit_log_select_admin on public.audit_log
  for select to authenticated
  using (school_id is not null and (select private.has_role(school_id, array['school_admin'])));

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
