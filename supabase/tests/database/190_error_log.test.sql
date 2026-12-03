-- Owner step 5 + R16: error_log. Only signed-in users (capped per caller) and service_role can
-- write through public.log_error; anon cannot. Only a super admin with MFA can read; nobody can
-- update or delete through the API; school kept only if member; old rows purged by service_role.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- R16: anon is refused.
select ok(not has_function_privilege('anon', 'public.log_error(text, text, text, uuid)', 'execute'), 'anon: no execute on public.log_error');
select ok(not has_function_privilege('anon', 'private.log_error(text, text, text, uuid)', 'execute'), 'anon: no execute on private.log_error');
select tests.as_anon();
select throws_ok($$ select public.log_error('route:login', 'E1', 'anon error') $$, '42501', null, 'anon: cannot log');
select throws_ok($$ select * from public.error_log $$, '42501', null, 'anon: cannot read');
select throws_ok($$ insert into public.error_log (source, message) values ('x', 'y') $$, '42501', null, 'anon: no direct insert');
reset role;

select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select lives_ok($$ select public.log_error('action:students.save', '23505', 'own school', tests.s('alpha')) $$, 'admin: logs for own school');
select lives_ok($$ select public.log_error('action:students.save', null, 'forged school', tests.s('bravo')) $$, 'admin: forged school id does not fail');
select lives_ok($$ select public.log_error('Bad Source!', null, repeat('x', 900)) $$, 'bad source and long message do not fail');
select is((select count(*)::int from public.error_log), 0, 'school admin: reads nothing');
select throws_ok($$ insert into public.error_log (source, message) values ('x', 'y') $$, '42501', null, 'admin: no direct insert');
select throws_ok($$ delete from public.error_log $$, '42501', null, 'admin: no delete');
reset role;

select is((select school_id from public.error_log where message = 'own school'), tests.s('alpha'), 'member: school kept');
select is((select school_id from public.error_log where message = 'forged school'), null::uuid, 'non-member: school set to null');
select ok((select source = 'unknown' and length(message) = 500 from public.error_log where message like 'xxx%'),
  'bad source becomes unknown, message capped at 500');

-- R16: cap is per caller (20 per minute). One user flooding does not block another user.
select tests.as_user(tests.u('teacher.multi'), 'aal2');
do $$ begin perform public.log_error('action:flood', null, 'flood ' || g) from generate_series(1, 30) g; end $$;
reset role;
select is((select count(*)::int from public.error_log where actor_user_id = tests.u('teacher.multi')), 20, 'one user is capped at 20 per minute');
select tests.as_user(tests.u('parent.many'), 'aal2');
do $$ begin perform public.log_error('action:other', null, 'other user error'); end $$;
reset role;
select is((select count(*)::int from public.error_log where message = 'other user error'), 1, 'a flooding user does not block another user');

-- service_role (cron, no user) can still log.
select tests.as_service();
do $$ begin perform public.log_error('route:cron/school-deletion', 'partial', 'cron error'); end $$;
reset role;
select is((select count(*)::int from public.error_log where message = 'cron error' and actor_user_id is null), 1, 'service_role: can log');

select tests.as_user(tests.u('super'), 'aal1');
select is((select count(*)::int from public.error_log), 0, 'super admin without MFA: reads nothing');
reset role;
select tests.as_user(tests.u('super'), 'aal2');
select is((select count(*)::int from public.error_log), 26, 'super admin with MFA: reads all');
reset role;

-- R16: rows older than 30 days are purged, only by service_role.
insert into public.error_log (source, message, created_at) values ('old', 'old row', now() - interval '31 days');
select ok(not has_function_privilege('authenticated', 'public.purge_old_errors()', 'execute'), 'authenticated: cannot purge');
select tests.as_service();
select is(public.purge_old_errors(), 1, 'service_role: purges only the row older than 30 days');
reset role;

select * from finish();
rollback;
