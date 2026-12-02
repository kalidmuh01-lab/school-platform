-- Step 7.2: data exports.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select lives_ok($$ insert into public.data_exports (school_id) values (tests.s('alpha')) $$, 'admin with MFA: starts an export');
select is((select requested_by from public.data_exports limit 1), tests.u('admin1.alpha'), 'requested_by is the real caller');
select is(tests.affected($q$update public.data_exports set status = 'ready', file_path = school_id::text || '/' || id::text || '.zip'$q$), 1, 'admin: marks it ready');
select throws_ok($$ update public.data_exports set file_path = tests.s('bravo')::text || '/x.zip' $$, '23514', null, 'file path must be the school''s own export path');
select throws_ok($$ insert into public.data_exports (school_id) values (tests.s('bravo')) $$, '42501', null, 'admin: cannot export another school');
select throws_ok($$ insert into public.data_exports (school_id, status) values (tests.s('alpha'), 'ready') $$, '42501', null, 'a new export starts as pending');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('exports', tests.s('bravo')::text || '/00000000-0000-0000-0000-000000000001.zip') $$, '42501', null, 'admin: cannot write into another school''s export folder');
reset role;
select tests.as_user(tests.u('admin1.alpha'), 'aal1');
select is((select count(*)::int from public.data_exports), 0, 'admin without MFA: sees no exports');
reset role;
select tests.as_user(tests.u('teacher.multi'), 'aal1');
select throws_ok($$ insert into public.data_exports (school_id) values (tests.s('alpha')) $$, '42501', null, 'teacher: cannot export');
select is((select count(*)::int from public.data_exports), 0, 'teacher: sees no exports');
reset role;
select ok((select not public from storage.buckets where id = 'exports'), 'exports bucket is private');

select * from finish();
rollback;
