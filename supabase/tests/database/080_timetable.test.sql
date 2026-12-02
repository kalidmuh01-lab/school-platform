-- Step 3.3: timetable.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create temp table k as
select (select e.class_id from public.timetable_entries e join public.subjects s on s.id = e.subject_id
        where e.room = 'R1' and s.code = 'MATH') g4e,
       (select term_id from public.timetable_entries where room = 'R1' limit 1) t1,
       (select id from public.terms where school_id = tests.s('alpha') and number = 2
          and academic_year_id = (select id from public.academic_years where school_id = tests.s('alpha') and name = '2025')) t2_2025,
       (select id from public.timetable_periods where school_id = tests.s('alpha') and name = 'P1') p1,
       (select id from public.timetable_periods where school_id = tests.s('alpha') and name = 'P4') p4,
       (select id from public.timetable_periods where school_id = tests.s('bravo') and name = 'P4') bp4,
       (select id from public.subjects where school_id = tests.s('alpha') and code = 'SCI') sci,
       (select id from public.memberships where user_id = tests.u('teacher.multi')) m_multi,
       (select id from public.memberships where user_id = tests.u('parent.many')) m_parent;
grant select on k to public;

select tests.as_user(tests.u('teacher.multi'), 'aal1');
select is((select count(*)::int from public.timetable_entries), 3, 'teacher.multi: sees timetables of own classes');
reset role;
select tests.as_user(tests.u('teacher.noclass'), 'aal1');
select is((select count(*)::int from public.timetable_entries), 0, 'teacher without classes: sees none');
select is((select count(*)::int from public.timetable_periods), 6, 'teacher: sees the school periods');
reset role;
select tests.as_user(tests.u('parent.many'), 'aal1');
select is((select count(*)::int from public.timetable_entries), 2, 'parent: sees the timetable of the child''s class (G4 East)');
reset role;
select tests.as_user(tests.u('parent.nochild'), 'aal1');
select is((select count(*)::int from public.timetable_entries), 0, 'parent without children: sees none');
reset role;
select tests.as_user(tests.u('admin.bravo'), 'aal2');
select is((select count(*)::int from public.timetable_entries), 0, 'admin bravo: sees no alpha timetable');
reset role;

select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select lives_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id, teacher_membership_id)
  values (tests.s('alpha'), (select g4e from k), (select t1 from k), 2, (select p4 from k), (select sci from k), (select m_multi from k)) $$, 'admin: adds an entry');
select throws_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id)
  values (tests.s('alpha'), (select g4e from k), (select t1 from k), 1, (select p1 from k), (select sci from k)) $$, '23505', null, 'a class slot cannot be double-booked');
select throws_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id, teacher_membership_id)
  values (tests.s('alpha'), (select class_id from public.timetable_entries where room = 'R5'), (select t1 from k), 2, (select p4 from k), (select sci from k), (select m_multi from k)) $$,
  '23505', null, 'a teacher cannot be in two classes at once');
select throws_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id, teacher_membership_id)
  values (tests.s('alpha'), (select g4e from k), (select t1 from k), 3, (select p4 from k), (select sci from k), (select m_parent from k)) $$,
  '23514', null, 'a parent cannot be scheduled as teacher');
select throws_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id)
  values (tests.s('alpha'), (select g4e from k), (select t1 from k), 3, (select bp4 from k), (select sci from k)) $$, '23503', null, 'cannot use another school''s period');
select throws_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id)
  values (tests.s('alpha'), (select c.id from public.classes c join public.academic_years y on y.id = c.academic_year_id where y.school_id = tests.s('alpha') and y.name = '2025'), (select t2_2025 from k), 3, (select p4 from k), (select sci from k)) $$, '42501', null, 'archived year term is read only');
reset role;
select tests.as_user(tests.u('teacher.multi'), 'aal2');
select throws_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id)
  values (tests.s('alpha'), (select g4e from k), (select t1 from k), 4, (select p4 from k), (select sci from k)) $$, '42501', null, 'teacher: cannot edit the timetable');
reset role;

select * from finish();
rollback;
