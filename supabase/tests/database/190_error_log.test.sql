-- Owner step 5: error_log. Anyone can write through public.log_error (capped, cleaned);
-- only a super admin with MFA can read; nobody can update or delete; school only if member.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

select tests.as_anon();
select lives_ok($$ select public.log_error('route:login', 'E1', 'anon error') $$, 'anon: can log');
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

select tests.as_user(tests.u('super'), 'aal1');
select is((select count(*)::int from public.error_log), 0, 'super admin without MFA: reads nothing');
reset role;
select tests.as_user(tests.u('super'), 'aal2');
select is((select count(*)::int from public.error_log), 4, 'super admin with MFA: reads all');
reset role;

select * from finish();
rollback;
