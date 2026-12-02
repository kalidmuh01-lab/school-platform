-- Step 4.1: attendance.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

create temp table k as
select (select c.id from public.classes c join public.academic_years y on y.id = c.academic_year_id join public.grade_levels g on g.id = c.grade_level_id
        where c.school_id = tests.s('alpha') and y.name = '2026' and g.name = 'Grade 4' and c.name = 'East') g4e,
       (select c.id from public.classes c join public.academic_years y on y.id = c.academic_year_id join public.grade_levels g on g.id = c.grade_level_id
        where c.school_id = tests.s('alpha') and y.name = '2026' and g.name = 'Grade 4' and c.name = 'West') g4w,
       (select c.id from public.classes c join public.academic_years y on y.id = c.academic_year_id
        where c.school_id = tests.s('alpha') and y.name = '2025') g3e,
       (select id from public.students where admission_number = 'A0003') a3,
       (select id from public.students where admission_number = 'A0025') a25,
       (select id from public.students where admission_number = 'B004') b4;
grant select on k to public;

-- teacher with edit access (G4 East)
select tests.as_user(tests.u('teacher.multi'), 'aal1');
select lives_ok($$ insert into public.attendance_records (school_id, student_id, class_id, date, status)
  values (tests.s('alpha'), (select a3 from k), (select g4e from k), '2026-03-09', 'present') $$, 'teacher: records attendance in own class');
select is((select recorded_by from public.attendance_records where student_id = (select a3 from k) and date = '2026-03-09'),
  tests.u('teacher.multi'), 'recorded_by is the real caller');
select lives_ok($$ insert into public.attendance_records (school_id, student_id, class_id, date, status, recorded_by)
  values (tests.s('alpha'), (select a3 from k), (select g4e from k), '2026-03-10', 'late', tests.u('admin1.alpha')) $$, 'a forged recorded_by is accepted ...');
select is((select recorded_by from public.attendance_records where student_id = (select a3 from k) and date = '2026-03-10'),
  tests.u('teacher.multi'), '... but replaced with the caller');
select is(tests.affected($q$update public.attendance_records set status = 'absent' where student_id = (select a3 from k) and date = '2026-03-09'$q$), 1, 'teacher: corrects a record');
select throws_ok($$ insert into public.attendance_records (school_id, student_id, class_id, date, status)
  values (tests.s('alpha'), (select a3 from k), (select g4e from k), '2026-03-09', 'present') $$, '23505', null, 'one record per student per day');
select throws_ok($$ insert into public.attendance_records (school_id, student_id, class_id, date, status)
  values (tests.s('alpha'), (select a25 from k), (select g4w from k), '2026-03-09', 'present') $$, '42501', null, 'teacher: cannot record in a class they do not teach');
select throws_ok($$ insert into public.attendance_records (school_id, student_id, class_id, date, status)
  values (tests.s('alpha'), (select a25 from k), (select g4e from k), '2026-03-09', 'present') $$, '23514', null, 'a student not in the class cannot be recorded');
select throws_ok($$ insert into public.attendance_records (school_id, student_id, class_id, date, status)
  values (tests.s('alpha'), (select a3 from k), (select g4e from k), current_date + 3, 'present') $$, '23514', null, 'no future dates');
select throws_ok($$ insert into public.attendance_records (school_id, student_id, class_id, date, status)
  values (tests.s('alpha'), (select a3 from k), (select g3e from k), '2025-03-10', 'present') $$, '42501', null, 'archived year attendance is read only');
select is(tests.affected($q$delete from public.attendance_records where student_id = (select a3 from k)$q$), 0, 'teacher: cannot delete records');
select throws_ok($$ insert into public.attendance_records (school_id, student_id, class_id, date, status)
  values (tests.s('alpha'), (select b4 from k), (select g4e from k), '2026-03-09', 'present') $$, '23514', null, 'a bravo student cannot be recorded in alpha');
reset role;

-- view-only teacher (G4 West)
select tests.as_user(tests.u('teacher.viewonly'), 'aal1');
select is((select count(*)::int from public.attendance_records where class_id = (select g4e from k)), 0, 'view-only teacher: cannot see other classes');
select throws_ok($$ insert into public.attendance_records (school_id, student_id, class_id, date, status)
  values (tests.s('alpha'), (select a25 from k), (select g4w from k), '2026-03-09', 'present') $$, '42501', null, 'view-only teacher: cannot record');
reset role;

-- parent
select tests.as_user(tests.u('parent.many'), 'aal1');
select ok((select count(*) from public.attendance_records) > 0, 'parent: sees own children''s attendance');
select is((select count(*)::int from public.attendance_records r where r.student_id not in
  (select id from public.students where admission_number in ('A0001', 'A0002'))), 0, 'parent: sees no other child''s attendance');
reset role;

select tests.as_user(tests.u('admin.bravo'), 'aal2');
select is((select count(*)::int from public.attendance_records), 0, 'admin bravo: sees no alpha attendance');
reset role;
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select is(tests.affected($q$delete from public.attendance_records where student_id = (select a3 from k) and date = '2026-03-10'$q$), 1, 'admin: can delete a wrong record');
reset role;

select * from finish();
rollback;
