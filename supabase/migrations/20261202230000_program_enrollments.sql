-- One student can be in one class PER PROGRAM per school year (e.g. a school class and a madrasa class).
alter table public.enrollments add column program_id uuid;
alter table public.enrollments add foreign key (school_id, program_id) references public.programs (school_id, id);

-- program_id is always copied from the class's grade level, never trusted from the client.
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
  new.program_id := (select g.program_id from public.classes c join public.grade_levels g on g.id = c.grade_level_id
                     where c.id = new.class_id);
  return new;
end;
$$;

update public.enrollments e set program_id = g.program_id
from public.classes c join public.grade_levels g on g.id = c.grade_level_id
where c.id = e.class_id and e.program_id is distinct from g.program_id;

alter table public.enrollments drop constraint enrollments_student_id_academic_year_id_key;
alter table public.enrollments add constraint enrollments_student_year_program_key
  unique nulls not distinct (student_id, academic_year_id, program_id);

-- Attendance: once per class per day (a madrasa class and a school class on the same day).
alter table public.attendance_records drop constraint attendance_records_student_id_date_key;
alter table public.attendance_records add constraint attendance_records_student_class_date_key unique (student_id, class_id, date);

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
