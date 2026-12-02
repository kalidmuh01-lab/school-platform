-- Step 2.1: view auditing.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select tests.as_user(tests.u('parent.many'), 'aal1');
select lives_ok($$ select public.log_view('students', (select id from public.students where admission_number = 'A0001')) $$,
  'parent: viewing own child is logged');
select throws_ok($$ select public.log_view('students', (select id from public.students where admission_number = 'B001')) $$,
  '42501', null, 'parent: cannot write log rows for another school');
select throws_ok($$ select public.log_view('memberships', gen_random_uuid()) $$, '42501', null, 'only known tables can be logged');
reset role;
select tests.as_anon();
select throws_ok($$ select public.log_view('students', gen_random_uuid()) $$, '42501', null, 'anon: cannot log');
reset role;
select is((select count(*)::int from public.audit_log where action = 'view' and actor_user_id = tests.u('parent.many')), 1,
  'exactly one view row was written');

select * from finish();
rollback;
