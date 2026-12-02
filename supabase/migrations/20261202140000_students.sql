-- Step 2.1: students and guardians (parent <-> child links).
-- Cross-school links are impossible by construction: composite foreign keys on (school_id, id).

alter table public.memberships add constraint memberships_school_id_id_key unique (school_id, id);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  admission_number text not null check (length(trim(admission_number)) between 1 and 32),
  first_name text not null check (length(trim(first_name)) between 1 and 100),
  last_name text not null check (length(trim(last_name)) between 1 and 100),
  date_of_birth date check (date_of_birth between date '1990-01-01' and current_date),
  gender text check (gender in ('female', 'male')),
  status text not null default 'active' check (status in ('active', 'graduated', 'left')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, admission_number),
  unique (school_id, id)
);
create index students_school_id_name_idx on public.students (school_id, last_name, first_name);
create index students_school_id_status_idx on public.students (school_id, status);

create table public.student_guardians (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  parent_membership_id uuid not null,
  relationship text not null default 'guardian'
    check (relationship in ('mother', 'father', 'guardian', 'other')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, parent_membership_id),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, parent_membership_id) references public.memberships (school_id, id) on delete cascade
);
create index student_guardians_school_id_idx on public.student_guardians (school_id, student_id);
create index student_guardians_parent_idx on public.student_guardians (parent_membership_id, student_id);

-- Only parent memberships can be linked to a child.
create or replace function private.guardian_must_be_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.memberships m where m.id = new.parent_membership_id and m.role = 'parent') then
    raise exception 'only a parent membership can be linked to a student' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Caller is an active parent linked to this student (CLAUDE.md 7).
create or replace function private.is_guardian_of(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.student_guardians g
    join public.memberships m on m.id = g.parent_membership_id
    where g.student_id = p_student
      and m.user_id = (select auth.uid())
      and private.has_role(g.school_id, array['parent']));
$$;

create trigger set_updated_at before update on public.students
  for each row execute function private.set_updated_at();
create trigger forbid_owner_change before update on public.students
  for each row execute function private.forbid_owner_change();
create trigger audit after insert or update or delete on public.students
  for each row execute function private.audit_row();

create trigger set_updated_at before update on public.student_guardians
  for each row execute function private.set_updated_at();
create trigger forbid_owner_change before update on public.student_guardians
  for each row execute function private.forbid_owner_change();
create trigger guardian_must_be_parent before insert or update on public.student_guardians
  for each row execute function private.guardian_must_be_parent();
create trigger audit after insert or update or delete on public.student_guardians
  for each row execute function private.audit_row();

alter table public.students enable row level security;
alter table public.students force row level security;
alter table public.student_guardians enable row level security;
alter table public.student_guardians force row level security;

revoke all on public.students, public.student_guardians from anon, authenticated, service_role;
grant select, insert, update on public.students to authenticated;
grant select, insert, delete on public.student_guardians to authenticated;
grant select, insert, update, delete on public.students, public.student_guardians to service_role;

-- students: admins of the school, and parents of the child. Teachers get access per class in step 3.
create policy students_select on public.students
  for select to authenticated
  using ((select private.has_role(school_id, array['school_admin'])) or (select private.is_guardian_of(id)));
create policy students_insert on public.students
  for insert to authenticated
  with check ((select private.is_school_admin_mfa(school_id)));
create policy students_update on public.students
  for update to authenticated
  using ((select private.is_school_admin_mfa(school_id)))
  with check ((select private.is_school_admin_mfa(school_id)));

-- guardians: admins manage; a parent sees their own links.
create policy student_guardians_select on public.student_guardians
  for select to authenticated
  using ((select private.has_role(school_id, array['school_admin']))
         or exists (select 1 from public.memberships m
                    where m.id = parent_membership_id and m.user_id = (select auth.uid()) and m.status = 'active'));
create policy student_guardians_insert on public.student_guardians
  for insert to authenticated
  with check ((select private.is_school_admin_mfa(school_id)));
create policy student_guardians_delete on public.student_guardians
  for delete to authenticated
  using ((select private.is_school_admin_mfa(school_id)));

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
