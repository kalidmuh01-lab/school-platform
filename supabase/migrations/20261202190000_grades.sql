-- Step 5.1: grading scales (Kenya CBC by default), assessments and results.

create table public.grading_scales (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, name),
  unique (school_id, id)
);
create unique index grading_scales_one_default on public.grading_scales (school_id) where is_default;

create table public.grading_levels (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  scale_id uuid not null,
  code text not null check (code ~ '^[A-Z0-9+-]{1,8}$'),
  label_en text not null check (length(trim(label_en)) between 1 and 100),
  label_sw text not null check (length(trim(label_sw)) between 1 and 100),
  sort_order smallint not null check (sort_order between 0 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (scale_id, code),
  unique (scale_id, sort_order),
  unique (school_id, id),
  foreign key (school_id, scale_id) references public.grading_scales (school_id, id) on delete cascade
);
create index grading_levels_school_id_idx on public.grading_levels (school_id, scale_id);

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  class_id uuid not null,
  subject_id uuid not null,
  term_id uuid not null,
  title text not null check (length(trim(title)) between 1 and 200),
  date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, class_id) references public.classes (school_id, id) on delete cascade,
  foreign key (school_id, subject_id) references public.subjects (school_id, id),
  foreign key (school_id, term_id) references public.terms (school_id, id) on delete cascade
);
create index assessments_school_id_idx on public.assessments (school_id, class_id, term_id);

create table public.assessment_results (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  assessment_id uuid not null,
  student_id uuid not null,
  grading_level_id uuid not null,
  score numeric(5, 2) check (score is null or score between 0 and 100),
  comment text check (comment is null or length(comment) <= 500),
  entered_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assessment_id, student_id),
  foreign key (school_id, assessment_id) references public.assessments (school_id, id) on delete cascade,
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, grading_level_id) references public.grading_levels (school_id, id)
);
create index assessment_results_school_id_idx on public.assessment_results (school_id, assessment_id);
create index assessment_results_student_idx on public.assessment_results (student_id);

-- Teacher may act on this class and subject (an assignment without subject covers all subjects).
create or replace function private.teacher_can_subject(p_class uuid, p_subject uuid, p_access text)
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
      and (a.subject_id is null or a.subject_id = p_subject)
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and (p_access = 'view' or a.access = 'edit')
      and private.has_role(a.school_id, array['teacher']));
$$;

create or replace function private.can_access_assessment(p_assessment uuid, p_access text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assessments a
    where a.id = p_assessment
      and (private.teacher_can_subject(a.class_id, a.subject_id, p_access)
           or (p_access = 'view' and private.has_role(a.school_id, array['school_admin']))
           or (p_access = 'edit' and private.is_school_admin_mfa(a.school_id))));
$$;

create or replace function private.check_assessment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.classes c join public.terms t on t.academic_year_id = c.academic_year_id
                 where c.id = new.class_id and t.id = new.term_id) then
    raise exception 'the term belongs to another school year than the class' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function private.check_result()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.assessments a join public.enrollments e on e.class_id = a.class_id
                 where a.id = new.assessment_id and e.student_id = new.student_id) then
    raise exception 'the student is not in this assessment''s class' using errcode = '23514';
  end if;
  new.entered_by := coalesce((select auth.uid()), new.entered_by);
  return new;
end;
$$;

-- Every new school gets the default Kenya competency-based scale.
create or replace function private.create_default_scale()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scale uuid;
begin
  insert into public.grading_scales (school_id, name, is_default) values (new.id, 'CBC', true) returning id into v_scale;
  insert into public.grading_levels (school_id, scale_id, code, label_en, label_sw, sort_order) values
    (new.id, v_scale, 'EE', 'Exceeding Expectations', 'Kuzidi Matarajio', 1),
    (new.id, v_scale, 'ME', 'Meeting Expectations', 'Kufikia Matarajio', 2),
    (new.id, v_scale, 'AE', 'Approaching Expectations', 'Kukaribia Matarajio', 3),
    (new.id, v_scale, 'BE', 'Below Expectations', 'Chini ya Matarajio', 4);
  return new;
end;
$$;
create trigger create_default_scale after insert on public.schools
  for each row execute function private.create_default_scale();
-- Schools created before this migration.
insert into public.grading_scales (school_id, name, is_default)
select id, 'CBC', true from public.schools s where not exists (select 1 from public.grading_scales g where g.school_id = s.id);
insert into public.grading_levels (school_id, scale_id, code, label_en, label_sw, sort_order)
select g.school_id, g.id, v.code, v.en, v.sw, v.ord from public.grading_scales g
cross join (values ('EE', 'Exceeding Expectations', 'Kuzidi Matarajio', 1), ('ME', 'Meeting Expectations', 'Kufikia Matarajio', 2),
                   ('AE', 'Approaching Expectations', 'Kukaribia Matarajio', 3), ('BE', 'Below Expectations', 'Chini ya Matarajio', 4)) v(code, en, sw, ord)
where not exists (select 1 from public.grading_levels l where l.scale_id = g.id);

do $$
declare t text;
begin
  foreach t in array array['grading_scales', 'grading_levels', 'assessments', 'assessment_results'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
    execute format('create trigger forbid_owner_change before update on public.%I for each row execute function private.forbid_owner_change()', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.audit_row()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
  end loop;
  foreach t in array array['grading_scales', 'grading_levels'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select private.is_member(school_id)))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.is_school_admin_mfa(school_id)))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.is_school_admin_mfa(school_id))) with check ((select private.is_school_admin_mfa(school_id)))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.is_school_admin_mfa(school_id)))', t || '_delete', t);
  end loop;
end $$;

create trigger forbid_archived_year before insert or update or delete on public.assessments
  for each row execute function private.forbid_archived_year();
create trigger forbid_archived_year before insert or update or delete on public.assessment_results
  for each row execute function private.forbid_archived_year();
create trigger check_assessment before insert or update on public.assessments
  for each row execute function private.check_assessment();
create trigger check_result before insert or update on public.assessment_results
  for each row execute function private.check_result();

-- assessments
create policy assessments_select on public.assessments for select to authenticated
  using ((select private.has_role(school_id, array['school_admin']))
         or (select private.teacher_can(class_id, 'view'))
         or (select private.guardian_of_class(class_id)));
create policy assessments_insert on public.assessments for insert to authenticated
  with check ((select private.is_school_admin_mfa(school_id)) or (select private.teacher_can_subject(class_id, subject_id, 'edit')));
create policy assessments_update on public.assessments for update to authenticated
  using ((select private.is_school_admin_mfa(school_id)) or (select private.teacher_can_subject(class_id, subject_id, 'edit')))
  with check ((select private.is_school_admin_mfa(school_id)) or (select private.teacher_can_subject(class_id, subject_id, 'edit')));
create policy assessments_delete on public.assessments for delete to authenticated
  using ((select private.is_school_admin_mfa(school_id)) or (select private.teacher_can_subject(class_id, subject_id, 'edit')));

-- results
create policy assessment_results_select on public.assessment_results for select to authenticated
  using ((select private.can_access_assessment(assessment_id, 'view')) or (select private.is_guardian_of(student_id)));
create policy assessment_results_insert on public.assessment_results for insert to authenticated
  with check ((select private.can_access_assessment(assessment_id, 'edit')));
create policy assessment_results_update on public.assessment_results for update to authenticated
  using ((select private.can_access_assessment(assessment_id, 'edit')))
  with check ((select private.can_access_assessment(assessment_id, 'edit')));
create policy assessment_results_delete on public.assessment_results for delete to authenticated
  using ((select private.can_access_assessment(assessment_id, 'edit')));

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
