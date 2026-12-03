-- R20: views of grades (an assessment's results) and logins are written to audit_log.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Grades: a teacher who can see the assessment logs the view; another school's assessment is refused.
select tests.as_user(tests.u('teacher.multi'), 'aal1');
select lives_ok($$ select public.log_view('assessments',
  (select a.id from public.assessments a where a.school_id = tests.s('alpha') order by a.id limit 1)) $$,
  'teacher: viewing grades of an assessment in own school is logged');
select throws_ok($$ select public.log_view('assessments',
  (select a.id from public.assessments a where a.school_id <> tests.s('alpha') order by a.id limit 1)) $$,
  '42501', null, 'teacher: cannot log a view in another school');
reset role;
select is((select count(*)::int from public.audit_log
  where action = 'view' and table_name = 'assessments' and actor_user_id = tests.u('teacher.multi')), 1,
  'one grade-view row written');

-- Login: a member of the school logs a login for that school only.
select tests.as_user(tests.u('teacher.multi'), 'aal1');
select lives_ok($$ select public.log_login(tests.s('alpha')) $$, 'member: login logged');
select throws_ok($$ select public.log_login(tests.s('bravo')) $$, '42501', null, 'not a member there: refused');
reset role;
select is((select count(*)::int from public.audit_log
  where action = 'login' and actor_user_id = tests.u('teacher.multi') and school_id = tests.s('alpha')), 1,
  'one login row for alpha');

-- Platform login (no school): only the super admin.
select tests.as_user(tests.u('super'), 'aal1');
select lives_ok($$ select public.log_login(null) $$, 'super admin: platform login logged');
reset role;
select tests.as_user(tests.u('teacher.multi'), 'aal1');
select throws_ok($$ select public.log_login(null) $$, '42501', null, 'non-super: no platform login row');
reset role;

select ok(not has_function_privilege('anon', 'public.log_login(uuid)', 'execute'), 'anon: no execute on log_login');

select * from finish();
rollback;
