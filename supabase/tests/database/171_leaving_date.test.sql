-- R10: the 30-day window cannot be skipped. leaving_requested_at is set by the database,
-- never by the caller, for every API role (super admin included, service_role included).
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Super admin marks Alpha as leaving and tries to backdate it by 90 days.
select tests.as_user(tests.u('super'), 'aal2');
update public.schools set status = 'leaving', leaving_requested_at = now() - interval '90 days' where slug = 'alpha';
reset role;
select ok((select leaving_requested_at > now() - interval '1 minute' from public.schools where slug = 'alpha'),
          'super admin: a backdated leaving date is replaced by now()');
select ok(not exists (select 1 from public.school_deletion_due() d where d.slug = 'alpha'), 'alpha is not due');

-- While leaving, the date cannot be moved.
select tests.as_user(tests.u('super'), 'aal2');
update public.schools set leaving_requested_at = now() - interval '90 days' where slug = 'alpha';
reset role;
select ok((select leaving_requested_at > now() - interval '1 minute' from public.schools where slug = 'alpha'),
          'super admin: the leaving date of a leaving school cannot be changed');

-- Undo within 30 days: status back to active clears the date, and all data stays.
select tests.as_user(tests.u('super'), 'aal2');
update public.schools set status = 'active' where slug = 'alpha';
reset role;
select ok((select leaving_requested_at is null and status = 'active' from public.schools where slug = 'alpha'),
          'undo: back to active clears the leaving date');
select ok(exists (select 1 from public.students where school_id = tests.s('alpha')), 'undo: data kept');

-- An active school cannot get a leaving date.
select tests.as_user(tests.u('super'), 'aal2');
update public.schools set leaving_requested_at = now() - interval '90 days' where slug = 'alpha';
reset role;
select ok((select leaving_requested_at is null from public.schools where slug = 'alpha'),
          'active school: a leaving date is ignored');

-- service_role (scripts, privileged code) cannot backdate either.
set local role service_role;
update public.schools set status = 'leaving', leaving_requested_at = now() - interval '90 days' where slug = 'bravo';
reset role;
select ok((select leaving_requested_at > now() - interval '1 minute' from public.schools where slug = 'bravo'),
          'service_role: a backdated leaving date is replaced by now()');

-- The table owner (migrations, this test suite, the seed) keeps full control.
update public.schools set leaving_requested_at = now() - interval '31 days' where slug = 'bravo';
select ok((select leaving_requested_at < now() - interval '30 days' from public.schools where slug = 'bravo'),
          'owner: may set the date (tests and seed only)');

select * from finish();
rollback;
