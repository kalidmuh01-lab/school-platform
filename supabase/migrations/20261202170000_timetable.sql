-- Step 3.3: timetable periods and entries.

create table public.timetable_periods (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 50),
  starts_at time not null,
  ends_at time not null,
  sort_order smallint not null check (sort_order between 0 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  unique (school_id, sort_order),
  unique (school_id, id)
);

create table public.timetable_entries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  class_id uuid not null,
  term_id uuid not null,
  weekday smallint not null check (weekday between 1 and 7),
  period_id uuid not null,
  subject_id uuid not null,
  teacher_membership_id uuid,
  room text check (room is null or length(room) <= 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (class_id, term_id, weekday, period_id),
  foreign key (school_id, class_id) references public.classes (school_id, id) on delete cascade,
  foreign key (school_id, term_id) references public.terms (school_id, id) on delete cascade,
  foreign key (school_id, period_id) references public.timetable_periods (school_id, id),
  foreign key (school_id, subject_id) references public.subjects (school_id, id),
  foreign key (school_id, teacher_membership_id) references public.memberships (school_id, id)
);
create index timetable_entries_school_id_idx on public.timetable_entries (school_id, class_id, term_id);
create index timetable_entries_teacher_idx on public.timetable_entries (teacher_membership_id, term_id);
-- A teacher cannot be in two places at once.
create unique index timetable_entries_teacher_slot on public.timetable_entries (teacher_membership_id, term_id, weekday, period_id)
  where teacher_membership_id is not null;

create or replace function private.check_timetable_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.teacher_membership_id is not null
     and not exists (select 1 from public.memberships m where m.id = new.teacher_membership_id and m.role = 'teacher') then
    raise exception 'only a teacher can be scheduled' using errcode = '23514';
  end if;
  if not exists (select 1 from public.classes c join public.terms t on t.academic_year_id = c.academic_year_id
                 where c.id = new.class_id and t.id = new.term_id) then
    raise exception 'the term belongs to another school year than the class' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Caller is an active parent of a child enrolled in the class.
create or replace function private.guardian_of_class(p_class uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.enrollments e where e.class_id = p_class and private.is_guardian_of(e.student_id));
$$;

-- Caller is the scheduled teacher of the entry.
create or replace function private.is_my_membership(p_membership uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.memberships m
                 where m.id = p_membership and m.user_id = (select auth.uid()) and m.status = 'active'
                   and private.has_role(m.school_id, array[m.role]));
$$;

do $$
declare t text;
begin
  foreach t in array array['timetable_periods', 'timetable_entries'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
    execute format('create trigger forbid_owner_change before update on public.%I for each row execute function private.forbid_owner_change()', t);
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

create trigger forbid_archived_year before insert or update or delete on public.timetable_entries
  for each row execute function private.forbid_archived_year();
create trigger check_timetable_entry before insert or update on public.timetable_entries
  for each row execute function private.check_timetable_entry();

create policy timetable_periods_select on public.timetable_periods for select to authenticated
  using ((select private.is_member(school_id)));
create policy timetable_entries_select on public.timetable_entries for select to authenticated
  using ((select private.has_role(school_id, array['school_admin']))
         or (select private.teacher_can(class_id, 'view'))
         or (teacher_membership_id is not null and (select private.is_my_membership(teacher_membership_id)))
         or (select private.guardian_of_class(class_id)));

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
