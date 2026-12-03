-- Import PR A: public.log_import writes one audit row, only for the school's own admin with MFA.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

select tests.as_user(tests.u('teacher.multi'), 'aal2');
select throws_ok($$ select public.log_import(tests.s('alpha'), 'students', 1, 0, 0) $$, '42501', null, 'teacher: refused');
reset role;
select tests.as_user(tests.u('parent.many'), 'aal2');
select throws_ok($$ select public.log_import(tests.s('alpha'), 'students', 1, 0, 0) $$, '42501', null, 'parent: refused');
reset role;
select tests.as_anon();
select throws_ok($$ select public.log_import(tests.s('alpha'), 'students', 1, 0, 0) $$, '42501', null, 'anon: refused');
reset role;
-- MFA switch is on by default: aal1 admin refused.
select tests.as_user(tests.u('admin1.alpha'), 'aal1');
select throws_ok($$ select public.log_import(tests.s('alpha'), 'students', 1, 0, 0) $$, '42501', null, 'admin without MFA (switch on): refused');
reset role;
select tests.as_user(tests.u('admin.bravo'), 'aal2');
select throws_ok($$ select public.log_import(tests.s('alpha'), 'students', 1, 0, 0) $$, '42501', null, 'admin of another school: refused');
reset role;
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select throws_ok($$ select public.log_import(tests.s('alpha'), 'grades', 1, 0, 0) $$, '42501', null, 'unknown kind: refused');
select throws_ok($$ select public.log_import(tests.s('alpha'), 'students', -1, 0, 0) $$, '42501', null, 'negative counts: refused');
select lives_ok($$ select public.log_import(tests.s('alpha'), 'students', 3, 2, 1) $$, 'own admin with MFA: allowed');
reset role;
select is(
  (select count(*)::int from public.audit_log
    where action = 'import' and school_id = tests.s('alpha') and actor_user_id = tests.u('admin1.alpha')
      and details = '{"kind": "students", "created": 3, "updated": 2, "failed": 1}'::jsonb),
  1, 'exactly one import row with the counts');

select * from finish();
rollback;
