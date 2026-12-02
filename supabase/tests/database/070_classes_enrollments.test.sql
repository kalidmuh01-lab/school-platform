-- Step 3.2: classes, assignments, enrollments; teacher access to students.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

create temp table k as
select (select c.id from public.classes c join public.academic_years y on y.id = c.academic_year_id join public.grade_levels g on g.id = c.grade_level_id
        where c.school_id = tests.s('alpha') and y.name = '2026' and g.name = 'Grade 4' and c.name = 'East') g4e,
       (select c.id from public.classes c join public.academic_years y on y.id = c.academic_year_id join public.grade_levels g on g.id = c.grade_level_id
        where c.school_id = tests.s('alpha') and y.name = '2026' and g.name = 'Grade 4' and c.name = 'West') g4w,
       (select c.id from public.classes c join public.academic_years y on y.id = c.academic_year_id
        where c.school_id = tests.s('alpha') and y.name = '2025') g3e_2025,
       (select id from public.classes where school_id = tests.s('bravo')) b_class,
       (select id from public.academic_years where school_id = tests.s('alpha') and name = '2026') a2026,
       (select id from public.students where admission_number = 'A0060') a60,
       (select id from public.students where admission_number = 'A0005') a5,
       (select id from public.students where admission_number = 'B005') b5,
       (select id from public.memberships where user_id = tests.u('teacher.noclass')) m_noclass,
       (select id from public.memberships where user_id = tests.u('parent.nochild')) m_parent,
       (select id from public.memberships where user_id = tests.u('teacher.bravo')) m_bravo_teacher;
grant select on k to public;

-- teachers
select tests.as_user(tests.u('teacher.multi'), 'aal1');
select is((select count(*)::int from public.students), 39, 'teacher.multi: sees the 39 students of G4 East and G5 East (archived G3 East are the same children)');
select ok(not exists(select 1 from public.students where admission_number between 'A0021' and 'A0040'), 'teacher.multi: no G4 West students');
select is((select count(*)::int from public.teacher_assignments), 3, 'teacher.multi: sees own 3 assignments');
select is((select count(*)::int from public.enrollments where class_id = (select g4w from k)), 0, 'teacher.multi: cannot see G4 West enrollments');
select throws_ok($$ insert into public.teacher_assignments (school_id, membership_id, class_id)
  values (tests.s('alpha'), (select m_noclass from k), (select g4w from k)) $$, '42501', null, 'teacher: cannot assign teachers');
select throws_ok($$ insert into public.enrollments (school_id, student_id, class_id, academic_year_id)
  values (tests.s('alpha'), (select a60 from k), (select g4e from k), (select a2026 from k)) $$, '42501', null, 'teacher: cannot enroll students');
reset role;
select tests.as_user(tests.u('teacher.viewonly'), 'aal1');
select is((select count(*)::int from public.students), 20, 'view-only teacher: sees the 20 G4 West students');
reset role;
select tests.as_user(tests.u('teacher.noclass'), 'aal1');
select is((select count(*)::int from public.students), 0, 'teacher without classes: sees no students');
select is((select count(*)::int from public.classes), 4, 'teacher without classes: still sees class names of own school');
reset role;
select tests.as_user(tests.u('dual'), 'aal1');
select is((select count(*)::int from public.students where school_id = tests.s('alpha')), 20, 'dual: G4 West students as alpha teacher');
select is((select count(*)::int from public.students where school_id = tests.s('bravo')), 1, 'dual: own child as bravo parent');
reset role;

-- parent
select tests.as_user(tests.u('parent.many'), 'aal1');
select is((select count(*)::int from public.enrollments), 4, 'parent: sees enrollments of own 2 children only (2026 + archived 2025)');
reset role;

-- admin alpha
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select lives_ok($$ insert into public.teacher_assignments (school_id, membership_id, class_id, access)
  values (tests.s('alpha'), (select m_noclass from k), (select g4w from k), 'view') $$, 'admin: assigns a teacher');
select throws_ok($$ insert into public.teacher_assignments (school_id, membership_id, class_id)
  values (tests.s('alpha'), (select m_parent from k), (select g4w from k)) $$, '23514', null, 'admin: a parent cannot be assigned to a class');
select throws_ok($$ insert into public.teacher_assignments (school_id, membership_id, class_id)
  values (tests.s('alpha'), (select m_bravo_teacher from k), (select g4w from k)) $$, '23503', null, 'admin: cannot assign a bravo teacher to an alpha class');
select throws_ok($$ insert into public.teacher_assignments (school_id, membership_id, class_id)
  values (tests.s('bravo'), (select m_bravo_teacher from k), (select b_class from k)) $$, '42501', null, 'admin: cannot assign inside bravo');
select throws_ok($$ insert into public.enrollments (school_id, student_id, class_id, academic_year_id)
  values (tests.s('alpha'), (select b5 from k), (select g4e from k), (select a2026 from k)) $$, '23503', null, 'admin: cannot enroll a bravo student in an alpha class');
select throws_ok($$ insert into public.enrollments (school_id, student_id, class_id, academic_year_id)
  values (tests.s('alpha'), (select a5 from k), (select g4w from k), (select a2026 from k)) $$, '23505', null, 'a student is in one class per year');
select throws_ok($$ insert into public.enrollments (school_id, student_id, class_id, academic_year_id)
  values (tests.s('alpha'), (select a60 from k), (select g3e_2025 from k), (select a2026 from k)) $$, '23514', null, 'class and year must match');
select throws_ok($$ delete from public.enrollments where class_id = (select g3e_2025 from k) $$, '42501', null, 'admin: archived year enrollments are read only');
select throws_ok($$ delete from public.teacher_assignments where class_id = (select g3e_2025 from k) $$, '42501', null, 'admin: archived year assignments are read only');
select is(tests.affected($q$update public.enrollments set class_id = (select g4w from k) where student_id = (select a5 from k) and academic_year_id = (select a2026 from k)$q$), 1, 'admin: moves a student between classes');
reset role;

-- view access no longer after the teacher is disabled
update public.memberships set status = 'disabled' where user_id = tests.u('teacher.viewonly');
select tests.as_user(tests.u('teacher.viewonly'), 'aal1');
select is((select count(*)::int from public.students), 0, 'disabled teacher: sees no students');
reset role;
select tests.as_user(tests.u('admin.bravo'), 'aal2');
select is((select count(*)::int from public.enrollments where school_id = tests.s('alpha')), 0, 'admin bravo: no alpha enrollments');
reset role;

select * from finish();
rollback;
