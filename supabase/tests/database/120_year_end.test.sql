-- Step 7.1: year-end promotion.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

create temp table k as
select (select id from public.academic_years where school_id = tests.s('alpha') and name = '2026') y26,
       (select id from public.academic_years where school_id = tests.s('bravo') and name = '2026') b26,
       (select id from public.academic_years where school_id = tests.s('alpha') and name = '2025') y25;
grant select on k to public;

-- A Grade 9 (final grade) class with one student, to test graduation.
insert into public.classes (school_id, academic_year_id, grade_level_id, name)
select tests.s('alpha'), (select y26 from k), id, 'North' from public.grade_levels where school_id = tests.s('alpha') and name = 'Grade 9';
insert into public.students (school_id, admission_number, first_name, last_name) values (tests.s('alpha'), 'A9001', 'Final', 'Year');
insert into public.enrollments (school_id, student_id, class_id, academic_year_id)
select tests.s('alpha'), s.id, c.id, (select y26 from k) from public.students s, public.classes c
where s.admission_number = 'A9001' and c.name = 'North' and c.academic_year_id = (select y26 from k);

create temp table before as select (select count(*) from public.enrollments where academic_year_id = (select y26 from k)) n;
grant select on before to public;

-- not allowed
select tests.as_user(tests.u('teacher.multi'), 'aal1');
select throws_ok($$ select public.promote_year((select y26 from k), '2027', '2027-01-04', '2027-11-26', true) $$, '42501', null, 'teacher: cannot close the year');
reset role;
select tests.as_user(tests.u('admin1.alpha'), 'aal1');
select throws_ok($$ select public.promote_year((select y26 from k), '2027', '2027-01-04', '2027-11-26', true) $$, '42501', null, 'admin without MFA: cannot close the year');
reset role;
select tests.as_user(tests.u('admin.bravo'), 'aal2');
select throws_ok($$ select public.promote_year((select y26 from k), '2027', '2027-01-04', '2027-11-26', true) $$, '42501', null, 'admin of another school: cannot close Alpha''s year');
reset role;
select tests.as_anon();
select throws_ok($$ select public.promote_year((select y26 from k), '2027', '2027-01-04', '2027-11-26', false) $$, '42501', null, 'anonymous: no access');
reset role;

-- admin with MFA
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select throws_ok($$ select private.promotion_plan((select y26 from k)) $$, '42501', null, 'the plan helper is not callable directly');
select throws_ok($$ select public.promote_year((select y25 from k), '2026b', '2026-01-04', '2026-11-26', false) $$, '23514', null, 'an archived year cannot be closed again');
select throws_ok($$ select public.promote_year((select y26 from k), '2027', '2027-11-26', '2027-01-04', false) $$, '22023', null, 'the new year dates are checked');
select is(public.promote_year((select y26 from k), '2027', '2027-01-04', '2027-11-26', false) - 'applied',
          jsonb_build_object('promote', (select n from before) - 1, 'graduate', 1, 'classes', 3), 'preview: counts students and classes');
select is((select status from public.academic_years where id = (select y26 from k)), 'active', 'preview changes nothing');
select is((public.promote_year((select y26 from k), '2027', '2027-01-04', '2027-11-26', true)->>'applied')::boolean, true, 'admin: closes the year');
select is((select status from public.academic_years where id = (select y26 from k)), 'archived', 'old year is archived');
select is((select count(*)::int from public.terms t join public.academic_years y on y.id = t.academic_year_id where y.school_id = tests.s('alpha') and y.name = '2027'), 3, 'new year has the same terms');
select is((select g.name from public.enrollments e join public.classes c on c.id = e.class_id join public.grade_levels g on g.id = c.grade_level_id
           join public.academic_years y on y.id = e.academic_year_id join public.students s on s.id = e.student_id
           where s.admission_number = 'A0001' and y.name = '2027'), 'Grade 5', 'Grade 4 East student moves to Grade 5 East');
select is((select status from public.students where admission_number = 'A9001'), 'graduated', 'final-grade student graduates');
select ok(exists (select 1 from public.audit_log where action = 'promote_year' and record_id = (select y26 from k) and actor_user_id = tests.u('admin1.alpha')), 'promotion is audited');
reset role;
select is((select count(*)::int from public.academic_years where school_id = tests.s('bravo') and status = 'active'), 1, 'other schools are untouched');

select * from finish();
rollback;
