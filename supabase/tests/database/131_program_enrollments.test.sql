begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

-- Setup as table owner: a Madrasa program, level and class in Alpha's active year.
insert into public.programs (id, school_id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', '5c000000-0000-0000-0000-000000000001', 'Madrasa');
insert into public.grade_levels (id, school_id, program_id, name, sort_order)
values ('aaaaaaaa-0000-0000-0000-000000000002', '5c000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Hifz 1', 1);
insert into public.classes (id, school_id, academic_year_id, grade_level_id, name)
select 'aaaaaaaa-0000-0000-0000-000000000003', school_id, id, 'aaaaaaaa-0000-0000-0000-000000000002', 'Halaqa A'
from public.academic_years where school_id = '5c000000-0000-0000-0000-000000000001' and status = 'active';
create temp table pick as
select e.student_id, e.academic_year_id from public.enrollments e join public.academic_years y on y.id = e.academic_year_id
where e.school_id = '5c000000-0000-0000-0000-000000000001' and y.status = 'active' and e.program_id is null limit 1;
grant select on pick to public;

select tests.as_user('11111111-0000-0000-0000-000000000010', 'aal2');
select lives_ok($$ insert into public.enrollments (school_id, student_id, class_id, academic_year_id)
  select '5c000000-0000-0000-0000-000000000001', student_id, 'aaaaaaaa-0000-0000-0000-000000000003', academic_year_id from pick $$,
  'a student in a school class can also join a madrasa class the same year');
select is((select program_id from public.enrollments where class_id = 'aaaaaaaa-0000-0000-0000-000000000003'),
  'aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'program_id is set from the class, not the client');
select throws_ok($$ insert into public.enrollments (school_id, student_id, class_id, academic_year_id, program_id)
  select '5c000000-0000-0000-0000-000000000001', p.student_id, c.id, p.academic_year_id, 'aaaaaaaa-0000-0000-0000-000000000001'
  from pick p join public.enrollments e on e.student_id = p.student_id and e.program_id is null join public.classes c on c.id = e.class_id
  where c.id <> 'aaaaaaaa-0000-0000-0000-000000000003' limit 1 $$,
  '23505', null, 'a client-sent program_id cannot be used to enroll twice in the same program');
select throws_ok($$ insert into public.enrollments (school_id, student_id, class_id, academic_year_id)
  select '5c000000-0000-0000-0000-000000000001', student_id, 'aaaaaaaa-0000-0000-0000-000000000003', academic_year_id from pick $$,
  '23505', null, 'the same student cannot join two classes of one program in one year');

select * from finish();
rollback;
