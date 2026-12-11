-- Step 3.4: what the timetable editor relies on. Lesson times (timetable_periods) and lessons
-- (timetable_entries) for every role, own school vs another school, and the archived year.
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

create temp table k as
select (select id from public.timetable_periods where school_id = tests.s('alpha') and name = 'P1') a_p1,
       (select id from public.timetable_periods where school_id = tests.s('alpha') and name = 'P6') a_p6,
       (select id from public.timetable_periods where school_id = tests.s('bravo') and name = 'P6') b_p6,
       (select e.id from public.timetable_entries e join public.timetable_periods p on p.id = e.period_id
          where e.room = 'R1' and e.weekday = 1 and p.name = 'P1') a_entry,
       (select c.id from public.classes c join public.grade_levels g on g.id = c.grade_level_id
          join public.academic_years y on y.id = c.academic_year_id
          where c.school_id = tests.s('alpha') and g.name = 'Grade 4' and c.name = 'West' and y.name = '2026') a_g4w,
       (select c.id from public.classes c join public.academic_years y on y.id = c.academic_year_id
          where c.school_id = tests.s('alpha') and y.name = '2025' limit 1) a_old,
       (select t.id from public.terms t join public.academic_years y on y.id = t.academic_year_id
          where y.school_id = tests.s('alpha') and y.name = '2025' and t.number = 1) a_old_t1,
       (select t.id from public.terms t join public.academic_years y on y.id = t.academic_year_id
          where y.school_id = tests.s('alpha') and y.name = '2026' and t.number = 2) a_t2,
       (select id from public.subjects where school_id = tests.s('alpha') and code = 'SST') a_sst,
       (select id from public.subjects where school_id = tests.s('bravo') and code = 'SST') b_sst,
       (select id from public.memberships where school_id = tests.s('bravo') and user_id = tests.u('teacher.bravo')) b_teacher,
       (select id from public.memberships where school_id = tests.s('alpha') and user_id = tests.u('admin1.alpha')) a_admin;
grant select on k to public;

-- An archived-year lesson to try to change (written as the owner, like a past year's data).
insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id, room)
values (tests.s('alpha'), (select a_old from k), (select a_old_t1 from k), 5, (select a_p6 from k), (select a_sst from k), 'OLD');

-- ---------------------------------------------------------------------------
-- Lesson times
-- ---------------------------------------------------------------------------
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select lives_ok($$ insert into public.timetable_periods (school_id, name, starts_at, ends_at, sort_order)
  values (tests.s('alpha'), 'P7', '13:00', '13:40', 7) $$, 'admin: adds a lesson time');
select is(tests.affected($$ update public.timetable_periods set name = 'Lesson 7' where school_id = tests.s('alpha') and name = 'P7' $$), 1,
  'admin: renames a lesson time');
select throws_ok($$ insert into public.timetable_periods (school_id, name, starts_at, ends_at, sort_order)
  values (tests.s('alpha'), 'Bad', '14:00', '13:00', 8) $$, '23514', null, 'a lesson time must end after it starts');
select throws_ok($$ insert into public.timetable_periods (school_id, name, starts_at, ends_at, sort_order)
  values (tests.s('alpha'), 'Twin', '14:00', '14:40', 7) $$, '23505', null, 'two lesson times cannot share an order number');
select throws_ok($$ delete from public.timetable_periods where id = (select a_p1 from k) $$, '23503', null,
  'a lesson time in use cannot be removed');
select is(tests.affected($$ delete from public.timetable_periods where school_id = tests.s('alpha') and name = 'Lesson 7' $$), 1,
  'admin: removes an unused lesson time');
select throws_ok($$ insert into public.timetable_periods (school_id, name, starts_at, ends_at, sort_order)
  values (tests.s('bravo'), 'X', '13:00', '13:40', 9) $$, '42501', null, 'admin alpha: cannot add a lesson time to bravo');
select is(tests.affected($$ update public.timetable_periods set name = 'Hacked' where id = (select b_p6 from k) $$), 0,
  'admin alpha: cannot rename a bravo lesson time');
select is(tests.affected($$ delete from public.timetable_periods where id = (select b_p6 from k) $$), 0,
  'admin alpha: cannot remove a bravo lesson time');
select throws_ok($$ update public.timetable_periods set school_id = tests.s('bravo') where id = (select a_p6 from k) $$, '42501', null,
  'admin alpha: cannot move a lesson time to another school');
reset role;

select tests.as_user(tests.u('admin1.alpha'), 'aal1');
select throws_ok($$ insert into public.timetable_periods (school_id, name, starts_at, ends_at, sort_order)
  values (tests.s('alpha'), 'P8', '13:00', '13:40', 8) $$, '42501', null, 'admin aal1: cannot add a lesson time');
select is(tests.affected($$ delete from public.timetable_periods where id = (select a_p6 from k) $$), 0,
  'admin aal1: cannot remove a lesson time');
reset role;

select tests.as_user(tests.u('teacher.multi'), 'aal2');
select throws_ok($$ insert into public.timetable_periods (school_id, name, starts_at, ends_at, sort_order)
  values (tests.s('alpha'), 'P8', '13:00', '13:40', 8) $$, '42501', null, 'teacher: cannot add a lesson time');
select is(tests.affected($$ update public.timetable_periods set name = 'x' where id = (select a_p6 from k) $$), 0,
  'teacher: cannot rename a lesson time');
reset role;

select tests.as_user(tests.u('parent.many'), 'aal2');
select is(tests.affected($$ delete from public.timetable_periods where id = (select a_p6 from k) $$), 0,
  'parent: cannot remove a lesson time');
reset role;

select tests.as_user(tests.u('admin.bravo'), 'aal2');
select is((select count(*)::int from public.timetable_periods where school_id = tests.s('alpha')), 0,
  'admin bravo: sees no alpha lesson times');
reset role;

select tests.as_anon();
select throws_ok($$ select * from public.timetable_periods $$, '42501', null, 'anon: cannot read lesson times');
reset role;

-- ---------------------------------------------------------------------------
-- Lessons
-- ---------------------------------------------------------------------------
select tests.as_user(tests.u('admin.bravo'), 'aal2');
select is(tests.affected($$ delete from public.timetable_entries where id = (select a_entry from k) $$), 0,
  'admin bravo: cannot remove an alpha lesson');
select is(tests.affected($$ update public.timetable_entries set room = 'X' where id = (select a_entry from k) $$), 0,
  'admin bravo: cannot change an alpha lesson');
select throws_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id)
  values (tests.s('alpha'), (select a_g4w from k), (select a_t2 from k), 1, (select a_p6 from k), (select a_sst from k)) $$,
  '42501', null, 'admin bravo: cannot add a lesson to an alpha class');
reset role;

select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select throws_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id)
  values (tests.s('alpha'), (select a_g4w from k), (select a_t2 from k), 1, (select a_p6 from k), (select b_sst from k)) $$,
  '23503', null, 'admin: cannot use another school''s subject');
select throws_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id, teacher_membership_id)
  values (tests.s('alpha'), (select a_g4w from k), (select a_t2 from k), 1, (select a_p6 from k), (select a_sst from k), (select b_teacher from k)) $$,
  '23503', null, 'admin: cannot schedule another school''s teacher');
select throws_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id, teacher_membership_id)
  values (tests.s('alpha'), (select a_g4w from k), (select a_t2 from k), 1, (select a_p6 from k), (select a_sst from k), (select a_admin from k)) $$,
  '23514', null, 'admin: cannot schedule a school admin membership as teacher');
select throws_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id)
  values (tests.s('alpha'), (select a_g4w from k), (select a_t2 from k), 8, (select a_p6 from k), (select a_sst from k)) $$,
  '23514', null, 'weekday must be 1 to 7');
select throws_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id, room)
  values (tests.s('alpha'), (select a_g4w from k), (select a_t2 from k), 1, (select a_p6 from k), (select a_sst from k), repeat('r', 51)) $$,
  '23514', null, 'room is at most 50 characters');
select throws_ok($$ insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id)
  values (tests.s('alpha'), (select a_g4w from k), (select a_old_t1 from k), 1, (select a_p6 from k), (select a_sst from k)) $$,
  '23514', null, 'the term must belong to the class''s school year');
select throws_ok($$ update public.timetable_entries set school_id = tests.s('bravo') where id = (select a_entry from k) $$, '42501', null,
  'admin: cannot move a lesson to another school');
select throws_ok($$ delete from public.timetable_entries where room = 'OLD' $$, '42501', null,
  'admin: cannot remove a lesson in an archived year');
select throws_ok($$ update public.timetable_entries set room = 'NEW' where room = 'OLD' $$, '42501', null,
  'admin: cannot change a lesson in an archived year');
select is(tests.affected($$ delete from public.timetable_entries where id = (select a_entry from k) $$), 1,
  'admin: removes a lesson of the active year');
reset role;

select tests.as_user(tests.u('admin2.alpha'), 'aal1');
select is(tests.affected($$ delete from public.timetable_entries where room = 'R2' $$), 0, 'admin aal1: cannot remove a lesson');
reset role;

select tests.as_user(tests.u('teacher.multi'), 'aal2');
select is(tests.affected($$ delete from public.timetable_entries where room = 'R5' $$), 0, 'teacher with edit access: cannot remove a lesson');
select is(tests.affected($$ update public.timetable_entries set room = 'X' where room = 'R5' $$), 0, 'teacher: cannot change a lesson');
reset role;

select tests.as_user(tests.u('parent.many'), 'aal2');
select is(tests.affected($$ delete from public.timetable_entries where room = 'R2' $$), 0, 'parent: cannot remove a lesson');
reset role;

select * from finish();
rollback;
