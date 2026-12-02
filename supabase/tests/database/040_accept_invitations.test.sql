-- Step 1.5: accepting invitations.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- An existing user (teacher.bravo) is invited to Alpha, and a disabled row must stay disabled.
insert into public.memberships (school_id, user_id, role, status)
values (tests.s('alpha'), tests.u('teacher.bravo'), 'parent', 'invited');

select tests.as_anon();
select throws_ok($$ select public.accept_my_invitations() $$, '42501', null, 'anon: cannot call accept');
reset role;

-- invited user whose email is not confirmed (never used the link)
select tests.as_user(tests.u('invited'), 'aal1');
select is(public.accept_my_invitations(), 0, 'unconfirmed user: nothing is accepted');
reset role;
select is((select status from public.memberships where user_id = tests.u('invited')), 'invited', 'unconfirmed user: still invited');

-- after confirming the email (invite link)
update auth.users set email_confirmed_at = now() where id = tests.u('invited');
select tests.as_user(tests.u('invited'), 'aal1');
select is(public.accept_my_invitations(), 1, 'confirmed user: own invitation is accepted');
select is((select array_agg(slug) from public.schools where slug = 'alpha'), array['alpha'], 'confirmed user: now sees the school');
reset role;

-- accepting never touches other users or disabled rows
select tests.as_user(tests.u('disabled'), 'aal1');
select is(public.accept_my_invitations(), 0, 'disabled user: nothing to accept');
reset role;
select is((select status from public.memberships where user_id = tests.u('disabled')), 'disabled', 'disabled stays disabled');
select is((select status from public.memberships where user_id = tests.u('teacher.bravo') and school_id = tests.s('alpha')),
  'invited', 'other users'' invitations are untouched');

select ok(exists(select 1 from public.audit_log where table_name = 'memberships' and action = 'update'
  and actor_user_id = tests.u('invited')), 'acceptance is audited with the user as actor');

select * from finish();
rollback;
