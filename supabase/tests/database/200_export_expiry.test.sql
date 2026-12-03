-- R14: export zips are a full copy of a school's personal data. After 7 days the file is removed
-- (by the daily cron, src/server/privileged/school-deletion.ts) and the row is marked expired.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into public.data_exports (id, school_id, status, file_path, created_at) values
  ('e1400000-0000-0000-0000-000000000001', tests.s('alpha'), 'ready', tests.s('alpha')::text || '/e1400000-0000-0000-0000-000000000001.zip', now() - interval '8 days'),
  ('e1400000-0000-0000-0000-000000000002', tests.s('alpha'), 'ready', tests.s('alpha')::text || '/e1400000-0000-0000-0000-000000000002.zip', now() - interval '6 days'),
  ('e1400000-0000-0000-0000-000000000003', tests.s('bravo'), 'failed', null, now() - interval '7 days 1 minute'),
  ('e1400000-0000-0000-0000-000000000004', tests.s('bravo'), 'expired', null, now() - interval '30 days');

select lives_ok($$ update public.data_exports set status = 'expired' where false $$, 'status expired is allowed');

-- Only service_role sees or runs the job.
select ok(not has_function_privilege('authenticated', 'public.exports_due_expiry()', 'execute'), 'authenticated: cannot list due exports');
select ok(not has_function_privilege('anon', 'public.exports_due_expiry()', 'execute'), 'anon: cannot list due exports');
select ok(not has_function_privilege('authenticated', 'public.expire_export(uuid)', 'execute'), 'authenticated: cannot expire');
select ok(not has_function_privilege('authenticated', 'private.expire_export(uuid)', 'execute'), 'authenticated: no execute on private.expire_export');
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select throws_ok($$ select * from public.exports_due_expiry() $$, '42501', null, 'school admin: cannot list due exports');
reset role;

select tests.as_service();
select is((select array_agg(id::text order by id) from public.exports_due_expiry()),
  array['e1400000-0000-0000-0000-000000000001', 'e1400000-0000-0000-0000-000000000003'],
  'due: older than 7 days and not yet expired (6 days and already expired are not due)');
select is((select file_path from public.exports_due_expiry() where id = 'e1400000-0000-0000-0000-000000000003'),
  tests.s('bravo')::text || '/e1400000-0000-0000-0000-000000000003.zip',
  'due row names the file path even when file_path is null (a failed upload may have left a file)');
select is(public.expire_export('e1400000-0000-0000-0000-000000000001'), true, 'expire: 8-day-old export');
select is(public.expire_export('e1400000-0000-0000-0000-000000000002'), false, 'expire refuses a 6-day-old export');
reset role;

select is((select status || ':' || coalesce(file_path, 'null') from public.data_exports where id = 'e1400000-0000-0000-0000-000000000001'),
  'expired:null', 'expired row: status expired, file_path cleared');
select is((select status from public.data_exports where id = 'e1400000-0000-0000-0000-000000000002'), 'ready', '6-day-old export untouched');
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select is((select count(*)::int from public.data_exports where status = 'expired'), 1, 'admin still sees the expired row in the list');
reset role;

select * from finish();
rollback;
