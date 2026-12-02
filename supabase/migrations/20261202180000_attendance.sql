-- Step 4.1: attendance. Teachers with edit access to the class take attendance.

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  class_id uuid not null,
  date date not null,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  note text check (note is null or length(note) <= 500),
  recorded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, date),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, class_id) references public.classes (school_id, id) on delete cascade
);
create index attendance_records_school_id_idx on public.attendance_records (school_id, class_id, date);
create index attendance_records_student_idx on public.attendance_records (student_id, date desc);

-- The student must be enrolled in the class, the date must be inside that school year,
-- and recorded_by is always the real caller.
create or replace function private.check_attendance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.enrollments e
    join public.classes c on c.id = e.class_id
    join public.academic_years y on y.id = c.academic_year_id
    where e.student_id = new.student_id and e.class_id = new.class_id
      and new.date between y.starts_on and y.ends_on) then
    raise exception 'the student is not enrolled in this class on that date' using errcode = '23514';
  end if;
  if new.date > current_date then
    raise exception 'attendance cannot be recorded for a future date' using errcode = '23514';
  end if;
  new.recorded_by := coalesce((select auth.uid()), new.recorded_by);
  return new;
end;
$$;

create trigger set_updated_at before update on public.attendance_records
  for each row execute function private.set_updated_at();
create trigger forbid_owner_change before update on public.attendance_records
  for each row execute function private.forbid_owner_change();
create trigger forbid_archived_year before insert or update or delete on public.attendance_records
  for each row execute function private.forbid_archived_year();
create trigger check_attendance before insert or update on public.attendance_records
  for each row execute function private.check_attendance();
create trigger audit after insert or update or delete on public.attendance_records
  for each row execute function private.audit_row();

alter table public.attendance_records enable row level security;
alter table public.attendance_records force row level security;
revoke all on public.attendance_records from anon, authenticated, service_role;
grant select, insert, update, delete on public.attendance_records to authenticated, service_role;

create policy attendance_select on public.attendance_records for select to authenticated
  using ((select private.has_role(school_id, array['school_admin']))
         or (select private.teacher_can(class_id, 'view'))
         or (select private.is_guardian_of(student_id)));
create policy attendance_insert on public.attendance_records for insert to authenticated
  with check ((select private.is_school_admin_mfa(school_id)) or (select private.teacher_can(class_id, 'edit')));
create policy attendance_update on public.attendance_records for update to authenticated
  using ((select private.is_school_admin_mfa(school_id)) or (select private.teacher_can(class_id, 'edit')))
  with check ((select private.is_school_admin_mfa(school_id)) or (select private.teacher_can(class_id, 'edit')));
create policy attendance_delete on public.attendance_records for delete to authenticated
  using ((select private.is_school_admin_mfa(school_id)));

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
