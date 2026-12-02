-- Step 3.1: years, terms, grade levels, subjects; archived years are read only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

create temp table y as
select (select id from public.academic_years where school_id = tests.s('alpha') and name = '2025') a2025,
       (select id from public.academic_years where school_id = tests.s('alpha') and name = '2026') a2026,
       (select id from public.academic_years where school_id = tests.s('bravo') and name = '2026') b2026;
grant select on y to public;

select tests.as_anon();
select throws_ok($$ select * from public.terms $$, '42501', null, 'anon: cannot read terms');
reset role;

-- teacher and parent read, never write
select tests.as_user(tests.u('teacher.multi'), 'aal2');
select is((select count(*)::int from public.academic_years), 2, 'teacher: reads own school years');
select is((select count(*)::int from public.terms), 6, 'teacher: reads own school terms');
select is((select count(*)::int from public.subjects where school_id <> tests.s('alpha')), 0, 'teacher: no other school subjects');
select throws_ok($$ insert into public.subjects (school_id, name, code) values (tests.s('alpha'), 'Art', 'ART') $$, '42501', null, 'teacher: cannot add subjects');
select is(tests.affected($q$update public.terms set ends_on = ends_on + 1$q$), 0, 'teacher: cannot edit terms');
reset role;
select tests.as_user(tests.u('parent.many'), 'aal1');
select is((select count(*)::int from public.grade_levels), 11, 'parent: reads grade levels');
reset role;

-- admin alpha
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select lives_ok($$ insert into public.subjects (school_id, name, code) values (tests.s('alpha'), 'Creative Arts', 'ART') $$, 'admin: adds a subject');
select throws_ok($$ insert into public.subjects (school_id, name, code) values (tests.s('alpha'), 'Bad', 'bad code') $$, '23514', null, 'subject code format is checked');
select throws_ok($$ insert into public.subjects (school_id, name, code) values (tests.s('bravo'), 'X', 'X') $$, '42501', null, 'admin: cannot add subjects to bravo');
select throws_ok($$ insert into public.terms (school_id, academic_year_id, number, starts_on, ends_on)
  values (tests.s('alpha'), (select b2026 from y), 4, '2026-12-01', '2026-12-20') $$, '23503', null, 'cannot add a term to another school''s year');
select is(tests.affected($q$update public.terms set ends_on = ends_on + 1 where academic_year_id = (select a2026 from y) and number = 3$q$), 1, 'admin: edits a term in the active year');
select throws_ok($$ update public.terms set ends_on = ends_on + 1 where academic_year_id = (select a2025 from y) $$, '42501',
  'this school year is archived and read only', 'admin: cannot edit terms of an archived year');
select throws_ok($$ insert into public.terms (school_id, academic_year_id, number, starts_on, ends_on)
  values (tests.s('alpha'), (select a2025 from y), 4, '2025-12-01', '2025-12-20') $$, '42501', null, 'admin: cannot add terms to an archived year');
select throws_ok($$ update public.academic_years set name = '2025b' where id = (select a2025 from y) $$, '42501', null, 'admin: cannot rename an archived year');
select throws_ok($$ insert into public.academic_years (school_id, name, starts_on, ends_on)
  values (tests.s('alpha'), '2027', '2027-01-04', '2027-11-26') $$, '23505', null, 'only one active year per school');
select lives_ok($$ update public.academic_years set status = 'archived' where id = (select a2026 from y) $$, 'admin: can archive the active year');
select throws_ok($$ update public.academic_years set status = 'active' where id = (select a2025 from y) $$, '42501', null, 'admin: cannot un-archive a year');
select throws_ok($$ update public.terms set ends_on = ends_on + 1 where academic_year_id = (select a2026 from y) $$, '42501', null, 'once archived, its terms are read only');
select throws_ok($$ delete from public.academic_years where id = (select a2026 from y) $$, '42501', null, 'admin: cannot delete years');
reset role;

select tests.as_user(tests.u('admin1.alpha'), 'aal1');
select throws_ok($$ insert into public.subjects (school_id, name, code) values (tests.s('alpha'), 'Music', 'MUS') $$, '42501', null, 'admin without MFA: cannot add subjects');
reset role;

select tests.as_service();
select throws_ok($$ update public.terms set ends_on = ends_on + 1 where academic_year_id = (select a2025 from y) $$, '42501', null, 'even the service role cannot edit an archived year');
reset role;

select * from finish();
rollback;
