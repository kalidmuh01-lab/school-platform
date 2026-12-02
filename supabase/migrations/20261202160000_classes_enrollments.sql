-- Step 3.2: classes, teacher assignments, enrollments, and teacher access to students.

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  academic_year_id uuid not null,
  grade_level_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academic_year_id, grade_level_id, name),
  unique (school_id, id),
  foreign key (school_id, academic_year_id) references public.academic_years (school_id, id) on delete cascade,
  foreign key (school_id, grade_level_id) references public.grade_levels (school_id, id)
);
create index classes_school_id_idx on public.classes (school_id, academic_year_id);

create table public.teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  membership_id uuid not null,
  class_id uuid not null,
  subject_id uuid,
  access text not null default 'edit' check (access in ('edit', 'view')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (membership_id, class_id, subject_id),
  foreign key (school_id, membership_id) references public.memberships (school_id, id) on delete cascade,
  foreign key (school_id, class_id) references public.classes (school_id, id) on delete cascade,
  foreign key (school_id, subject_id) references public.subjects (school_id, id)
);
create index teacher_assignments_school_id_idx on public.teacher_assignments (school_id, class_id);
create index teacher_assignments_membership_idx on public.teacher_assignments (membership_id, class_id) include (access);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  class_id uuid not null,
  academic_year_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, academic_year_id),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, class_id) references public.classes (school_id, id) on delete cascade,
  foreign key (school_id, academic_year_id) references public.academic_years (school_id, id) on delete cascade
);
create index enrollments_school_id_idx on public.enrollments (school_id, class_id);
create index enrollments_class_student_idx on public.enrollments (class_id, student_id);
create index enrollments_student_idx on public.enrollments (student_id);

-- Integrity checks that foreign keys cannot express.
create or replace function private.check_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.memberships m where m.id = new.membership_id and m.role = 'teacher') then
    raise exception 'only a teacher membership can be assigned to a class' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function private.check_enrollment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.classes c where c.id = new.class_id and c.academic_year_id = new.academic_year_id) then
    raise exception 'the class belongs to another school year' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Caller is an active teacher with at least p_access on the class ('view' is satisfied by 'edit').
create or replace function private.teacher_can(p_class uuid, p_access text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.teacher_assignments a
    join public.memberships m on m.id = a.membership_id
    where a.class_id = p_class
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and (p_access = 'view' or a.access = 'edit')
      and private.has_role(a.school_id, array['teacher']));
$$;

create or replace function private.teacher_can_see_student(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.enrollments e
    where e.student_id = p_student and private.teacher_can(e.class_id, 'view'));
$$;

do $$
declare t text;
begin
  foreach t in array array['classes', 'teacher_assignments', 'enrollments'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
    execute format('create trigger forbid_owner_change before update on public.%I for each row execute function private.forbid_owner_change()', t);
    execute format('create trigger forbid_archived_year before insert or update or delete on public.%I for each row execute function private.forbid_archived_year()', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.audit_row()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.is_school_admin_mfa(school_id)))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.is_school_admin_mfa(school_id))) with check ((select private.is_school_admin_mfa(school_id)))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.is_school_admin_mfa(school_id)))', t || '_delete', t);
  end loop;
end $$;

create trigger check_assignment before insert or update on public.teacher_assignments
  for each row execute function private.check_assignment();
create trigger check_enrollment before insert or update on public.enrollments
  for each row execute function private.check_enrollment();

create policy classes_select on public.classes for select to authenticated
  using ((select private.is_member(school_id)));
create policy teacher_assignments_select on public.teacher_assignments for select to authenticated
  using ((select private.has_role(school_id, array['school_admin']))
         or exists (select 1 from public.memberships m
                    where m.id = membership_id and m.user_id = (select auth.uid()) and m.status = 'active'));
create policy enrollments_select on public.enrollments for select to authenticated
  using ((select private.has_role(school_id, array['school_admin']))
         or (select private.teacher_can(class_id, 'view'))
         or (select private.is_guardian_of(student_id)));

-- Teachers now see the students of their classes.
drop policy students_select on public.students;
create policy students_select on public.students
  for select to authenticated
  using ((select private.has_role(school_id, array['school_admin']))
         or (select private.is_guardian_of(id))
         or (select private.teacher_can_see_student(id)));

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
