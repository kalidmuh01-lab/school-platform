-- Step 3.1: academic years, terms, grade levels, subjects.
-- Archived school years are read only (CLAUDE.md 2.8): enforced by trigger for every role.

create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 50),
  starts_on date not null,
  ends_on date not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on > starts_on),
  unique (school_id, name),
  unique (school_id, id)
);
create index academic_years_school_id_idx on public.academic_years (school_id, starts_on desc);
-- One active year per school at a time.
create unique index academic_years_one_active on public.academic_years (school_id) where status = 'active';

create table public.terms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  academic_year_id uuid not null,
  number smallint not null check (number between 1 and 6),
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on > starts_on),
  unique (academic_year_id, number),
  unique (school_id, id),
  foreign key (school_id, academic_year_id) references public.academic_years (school_id, id) on delete cascade
);
create index terms_school_id_idx on public.terms (school_id, academic_year_id);

create table public.grade_levels (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 50),
  sort_order smallint not null check (sort_order between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, name),
  unique (school_id, sort_order),
  unique (school_id, id)
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  code text not null check (code ~ '^[A-Z0-9-]{1,16}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, code),
  unique (school_id, id)
);

-- ---------------------------------------------------------------------------
-- Archived years are read only. Resolves the year from the row itself
-- (academic_year_id, term_id or class_id) for the old and the new row.
-- ---------------------------------------------------------------------------
create or replace function private.row_year(rec jsonb, tbl text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  y uuid;
begin
  if rec is null then return null; end if;
  if tbl = 'academic_years' then return (rec->>'id')::uuid; end if;
  if rec ? 'academic_year_id' and rec->>'academic_year_id' is not null then
    return (rec->>'academic_year_id')::uuid;
  end if;
  if rec ? 'term_id' and rec->>'term_id' is not null then
    select t.academic_year_id into y from public.terms t where t.id = (rec->>'term_id')::uuid;
    return y;
  end if;
  if rec ? 'class_id' and rec->>'class_id' is not null and to_regclass('public.classes') is not null then
    execute 'select academic_year_id from public.classes where id = $1' into y using (rec->>'class_id')::uuid;
    return y;
  end if;
  if rec ? 'assessment_id' and rec->>'assessment_id' is not null and to_regclass('public.assessments') is not null then
    execute 'select t.academic_year_id from public.assessments a join public.terms t on t.id = a.term_id where a.id = $1'
      into y using (rec->>'assessment_id')::uuid;
    return y;
  end if;
  return null;
end;
$$;

create or replace function private.any_year_archived(p_years uuid[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.academic_years y where y.id = any (p_years) and y.status = 'archived');
$$;

create or replace function private.forbid_archived_year()
returns trigger
language plpgsql
-- Invoker on purpose: current_user must be the caller to tell API roles from the table owner.
set search_path = ''
as $$
declare
  old_year uuid := case when tg_op in ('UPDATE', 'DELETE') then private.row_year(to_jsonb(old), tg_table_name) end;
  new_year uuid := case when tg_op in ('INSERT', 'UPDATE') then private.row_year(to_jsonb(new), tg_table_name) end;
begin
  -- The archiving update itself (active -> archived) is allowed.
  if tg_table_name = 'academic_years' and tg_op = 'UPDATE'
     and to_jsonb(old)->>'status' = 'active' and to_jsonb(new)->>'status' = 'archived'
     and (to_jsonb(new) - 'status' - 'updated_at') = (to_jsonb(old) - 'status' - 'updated_at') then
    return new;
  end if;
  -- Deleting rows of an archived year is only for the school-deletion job (table owner).
  if current_user not in ('anon', 'authenticated', 'service_role') then
    return coalesce(new, old);
  end if;
  if private.any_year_archived(array[old_year, new_year]) then
    raise exception 'this school year is archived and read only' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['academic_years', 'terms', 'grade_levels', 'subjects'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
    execute format('create trigger forbid_owner_change before update on public.%I for each row execute function private.forbid_owner_change()', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.audit_row()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    -- Every member reads; school admins (MFA) write.
    execute format('create policy %I on public.%I for select to authenticated using ((select private.is_member(school_id)))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.is_school_admin_mfa(school_id)))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.is_school_admin_mfa(school_id))) with check ((select private.is_school_admin_mfa(school_id)))', t || '_update', t);
  end loop;
end $$;

create trigger forbid_archived_year before insert or update or delete on public.academic_years
  for each row execute function private.forbid_archived_year();
create trigger forbid_archived_year before insert or update or delete on public.terms
  for each row execute function private.forbid_archived_year();

grant select, insert, update on public.academic_years, public.terms to authenticated;
-- Grade levels and subjects can be deleted while unused (foreign keys protect used ones).
grant select, insert, update, delete on public.grade_levels, public.subjects to authenticated;
create policy grade_levels_delete on public.grade_levels for delete to authenticated
  using ((select private.is_school_admin_mfa(school_id)));
create policy subjects_delete on public.subjects for delete to authenticated
  using ((select private.is_school_admin_mfa(school_id)));

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
