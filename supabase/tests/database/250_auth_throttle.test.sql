-- Security review 2026-12-09, finding 3: shared sign-in / MFA attempt limits.
-- Only service_role can use them; nothing readable through the API; hashes only; limits hold.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- Nobody but the service role may call the functions or touch the table.
select ok(not has_function_privilege('anon', 'public.auth_throttle_allowed(text, text, text)', 'execute'), 'anon: no execute on allowed');
select ok(not has_function_privilege('anon', 'public.auth_throttle_fail(text, text, text)', 'execute'), 'anon: no execute on fail');
select ok(not has_function_privilege('authenticated', 'public.auth_throttle_fail(text, text, text)', 'execute'), 'authenticated: no execute on fail');
select ok(not has_function_privilege('authenticated', 'public.auth_throttle_succeed(text, text, text)', 'execute'), 'authenticated: no execute on succeed');
select ok(not has_function_privilege('authenticated', 'private.auth_throttle_allowed(text, text, text)', 'execute'), 'authenticated: no execute on private allowed');
select ok(not has_table_privilege('service_role', 'private.auth_throttle', 'select'), 'service_role: no direct table access');
select tests.as_anon();
select throws_ok($$ select public.auth_throttle_fail('login', '1.1.1.1', 'a@x.test') $$, '42501', null, 'anon: cannot record');
reset role;

select tests.as_service();
select is(public.auth_throttle_allowed('login', '1.1.1.1', 'victim@x.test'), true, 'fresh: allowed');
select lives_ok($$ select public.auth_throttle_fail('login', '1.1.1.1', 'victim@x.test') from generate_series(1, 5) $$, 'five failures recorded');
select is(public.auth_throttle_allowed('login', '1.1.1.1', 'Victim@X.test '), false, '6th try same ip + email (any case): blocked');
select is(public.auth_throttle_allowed('login', '2.2.2.2', 'victim@x.test'), true, 'other ip, same email: still allowed (below email limit)');
select is(public.auth_throttle_allowed('mfa', '1.1.1.1', 'victim@x.test'), true, 'other scope is counted apart');
select lives_ok($$ select public.auth_throttle_succeed('login', '1.1.1.1', 'victim@x.test') $$, 'success clears ip + email');
select is(public.auth_throttle_allowed('login', '1.1.1.1', 'victim@x.test'), true, 'after success: allowed again');
select throws_ok($$ select public.auth_throttle_allowed('other', '1.1.1.1', 'a@x.test') $$, '22023', null, 'unknown scope refused');
reset role;

select ok(not exists (select 1 from private.auth_throttle where key_hash like '%victim%' or key_hash !~ '^[0-9a-f]{64}$'), 'only hashes stored, no email or ip');

select * from finish();
rollback;
