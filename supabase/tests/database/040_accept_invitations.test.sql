-- Step 1.5: accepting invitations.
-- Fix 6 (docs/security-fixes-before-launch.md): an invitation is accepted only for the school whose
-- domain the person signs in on. Signing in anywhere else accepts nothing, so a school admin cannot
-- make an existing account a member of their school without that person going to the school.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- An existing user (teacher.bravo) is invited to Alpha, and a disabled row must stay disabled.
insert into public.memberships (school_id, user_id, role, status)
values (tests.s('alpha'), tests.u('teacher.bravo'), 'parent', 'invited');

select tests.as_anon();
select throws_ok($$ select public.accept_my_invitations(tests.s('alpha')) $$, '42501', null, 'anon: cannot call accept');
reset role;

-- The old form without a school is gone: it accepted every school at once.
select ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'accept_my_invitations' and p.pronargs = 0),
  'no accept-all function without a school');

-- invited user whose email is not confirmed (never used the link)
select tests.as_user(tests.u('invited'), 'aal1');
select is(public.accept_my_invitations(tests.s('alpha')), 0, 'unconfirmed user: nothing is accepted');
reset role;
select is((select status from public.memberships where user_id = tests.u('invited')), 'invited', 'unconfirmed user: still invited');

-- after confirming the email (invite link)
update auth.users set email_confirmed_at = now() where id = tests.u('invited');
select tests.as_user(tests.u('invited'), 'aal1');
select is(public.accept_my_invitations(tests.s('bravo')), 0, 'confirmed user on another school: nothing is accepted');
select is(public.accept_my_invitations(null), 0, 'confirmed user on the platform domain: nothing is accepted');
reset role;
select is((select status from public.memberships where user_id = tests.u('invited')), 'invited', 'still invited after signing in elsewhere');
select tests.as_user(tests.u('invited'), 'aal1');
select is(public.accept_my_invitations(tests.s('alpha')), 1, 'confirmed user on the inviting school: accepted');
select is((select array_agg(slug) from public.schools where slug = 'alpha'), array['alpha'], 'confirmed user: now sees the school');
reset role;

-- An existing account invited to Alpha: signing in on Bravo (their own school) accepts nothing.
select tests.as_user(tests.u('teacher.bravo'), 'aal1');
select is(public.accept_my_invitations(tests.s('bravo')), 0, 'existing account on own school: Alpha invite not accepted');
reset role;
select is((select status from public.memberships where user_id = tests.u('teacher.bravo') and school_id = tests.s('alpha')),
  'invited', 'existing account: Alpha invite still waits');
select tests.as_user(tests.u('teacher.bravo'), 'aal1');
select is(public.accept_my_invitations(tests.s('alpha')), 1, 'existing account signs in on Alpha: accepted');
reset role;

-- accepting never touches other users or disabled rows
select tests.as_user(tests.u('disabled'), 'aal1');
select is(public.accept_my_invitations(tests.s('alpha')), 0, 'disabled user: nothing to accept');
reset role;
select is((select status from public.memberships where user_id = tests.u('disabled')), 'disabled', 'disabled stays disabled');

select ok(exists(select 1 from public.audit_log where table_name = 'memberships' and action = 'update'
  and actor_user_id = tests.u('invited')), 'acceptance is audited with the user as actor');
select ok(not has_function_privilege('anon', 'public.accept_my_invitations(uuid)', 'execute'), 'anon: no execute');

select * from finish();
rollback;
