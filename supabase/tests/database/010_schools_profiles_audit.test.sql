-- Step 1.1: schools, profiles, audit_log, super admin.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

select tests.create_user('a0000000-0000-0000-0000-000000000001', 'super.t010@example.test', 'Super Admin');
select tests.create_user('a0000000-0000-0000-0000-000000000002', 'user.t010@example.test', 'Plain User');
update public.profiles set is_super_admin = true where user_id = 'a0000000-0000-0000-0000-000000000001';

-- profiles are created automatically
select is((select count(*)::int from public.profiles where user_id in
  ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002')), 2,
  'a profile is created for every new auth user');
select is((select full_name from public.profiles where user_id = 'a0000000-0000-0000-0000-000000000002'),
  'Plain User', 'profile takes full_name from user metadata');

-- anonymous: nothing
select tests.as_anon();
select throws_ok($$ select * from public.schools $$, '42501', null, 'anon cannot read schools');
select throws_ok($$ select * from public.profiles $$, '42501', null, 'anon cannot read profiles');
select throws_ok($$ select * from public.audit_log $$, '42501', null, 'anon cannot read audit_log');
reset role;

-- super admin with MFA creates a school
select tests.as_user('a0000000-0000-0000-0000-000000000001', 'aal2');
select lives_ok($$ insert into public.schools (id, name, slug)
  values ('5c000000-0000-0000-0000-00000000000a', 'Test School A', 'test-a') $$,
  'super admin with aal2 can create a school');
select ok((select count(*)::int from public.schools where slug = 'test-a') = 1, 'super admin sees schools');
select lives_ok($$ update public.schools set status = 'suspended' where slug = 'test-a' $$,
  'super admin with aal2 can suspend a school');
select ok((select count(*)::int from public.profiles) >= 2,
  'super admin sees all profiles');
reset role;

-- super admin without MFA: blocked
select tests.as_user('a0000000-0000-0000-0000-000000000001', 'aal1');
select throws_ok($$ insert into public.schools (name, slug) values ('No MFA', 'no-mfa') $$,
  '42501', null, 'super admin without aal2 cannot create a school');
select is(tests.affected($q$update public.schools set name = 'Hacked' where slug = 'test-a'$q$), 0,
  'super admin without aal2 cannot update a school');
reset role;

-- plain user: no schools, only own profile
select tests.as_user('a0000000-0000-0000-0000-000000000002', 'aal2');
select is((select count(*)::int from public.schools), 0, 'plain user sees no schools');
select throws_ok($$ insert into public.schools (name, slug) values ('Mine', 'mine') $$,
  '42501', null, 'plain user cannot create a school');
select is(tests.affected($q$update public.schools set name = 'x'$q$), 0,
  'plain user cannot update schools');
select throws_ok($$ delete from public.schools $$, '42501', null, 'plain user cannot delete schools');
select is((select count(*)::int from public.profiles), 1, 'plain user sees only own profile');
select lives_ok($$ update public.profiles set full_name = 'New Name' where user_id = 'a0000000-0000-0000-0000-000000000002' $$,
  'user can update own name');
select is(tests.affected($q$update public.profiles set full_name = 'x'
  where user_id = 'a0000000-0000-0000-0000-000000000001'$q$), 0,
  'user cannot update another profile');
select throws_ok($$ update public.profiles set is_super_admin = true $$, '42501', null,
  'user cannot make themselves super admin');
select throws_ok($$ update public.profiles set user_id = 'a0000000-0000-0000-0000-000000000001' $$, '42501', null,
  'user cannot move their profile to another user');
select throws_ok($$ insert into public.profiles (user_id) values ('a0000000-0000-0000-0000-000000000002') $$,
  '42501', null, 'user cannot insert profiles');
select is((select count(*)::int from public.audit_log), 0, 'plain user cannot read the audit log');
select throws_ok($$ insert into public.audit_log (action) values ('fake') $$, '42501', null,
  'user cannot write the audit log');
reset role;

-- audit log
select ok(exists(select 1 from public.audit_log where table_name = 'schools' and action = 'insert'
  and actor_user_id = 'a0000000-0000-0000-0000-000000000001' and school_id = '5c000000-0000-0000-0000-00000000000a'),
  'school creation is audited with actor and school');
select ok(exists(select 1 from public.audit_log where table_name = 'schools' and action = 'update'
  and (details->'changed') ? 'status'), 'school update is audited with changed fields');

select tests.as_service();
select throws_ok($$ update public.audit_log set action = 'x' $$, '42501', null, 'service role cannot update audit_log');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'service role cannot delete audit_log');
reset role;

select * from finish();
rollback;
