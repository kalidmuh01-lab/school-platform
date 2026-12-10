-- An invitation alone must not let a school admin read the invitee's profile.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

-- admin.bravo belongs only to bravo. Alpha invites that address.
insert into public.memberships (school_id, user_id, role, status)
  values (tests.s('alpha'), tests.u('admin.bravo'), 'teacher', 'invited');

select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select ok(not exists(select 1 from public.profiles where user_id = tests.u('admin.bravo')),
  'admin alpha: cannot read the profile of someone only invited');
select ok(exists(select 1 from public.profiles where user_id = tests.u('dual')),
  'admin alpha: still reads profiles of active alpha members');
reset role;

update public.memberships set status = 'active'
  where school_id = tests.s('alpha') and user_id = tests.u('admin.bravo');
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select ok(exists(select 1 from public.profiles where user_id = tests.u('admin.bravo')),
  'admin alpha: reads the profile once the invitation is accepted');
reset role;

select * from finish();
rollback;
