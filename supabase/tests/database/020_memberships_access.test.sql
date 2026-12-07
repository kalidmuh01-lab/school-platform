-- Step 1.2: access matrix for schools, memberships, profiles and audit_log,
-- for every seeded role, own school vs another school (CLAUDE.md 9.2.2, 9.2.3).
begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

create temp view seed_schools with (security_invoker = true) as
  select * from public.schools where slug in ('alpha', 'bravo', 'charlie', 'delta', 'echo');
grant select on seed_schools to public;

-- anon ---------------------------------------------------------------------
select tests.as_anon();
select throws_ok($$ select * from public.memberships $$, '42501', null, 'anon: cannot read memberships');
reset role;

-- super admin --------------------------------------------------------------
select tests.as_user(tests.u('super'), 'aal2');
select is((select count(*)::int from seed_schools), 5, 'super: sees all 5 schools');
select is((select count(*)::int from public.memberships where school_id = tests.s('bravo')), 5, 'super: sees memberships of any school');
select lives_ok($$ insert into public.memberships (school_id, user_id, role, status)
  values (tests.s('echo'), tests.u('nobody'), 'school_admin', 'invited') $$, 'super: can add a second school admin');
select throws_ok($$ insert into public.memberships (school_id, user_id, role)
  values (tests.s('alpha'), tests.u('nobody'), 'school_admin') $$, '23514', null, 'super: a third school admin is refused');
reset role;
select tests.as_user(tests.u('super'), 'aal1');
select throws_ok($$ insert into public.memberships (school_id, user_id, role)
  values (tests.s('delta'), tests.u('nobody'), 'school_admin') $$, '42501', null, 'super without MFA: cannot add admins');
reset role;

-- school admin, alpha, with MFA -----------------------------------------------
-- Free one admin seat so the RLS check (not the 2-admin limit) is what refuses below.
update public.memberships set status = 'disabled' where user_id = tests.u('admin2.alpha');
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select is((select array_agg(slug order by slug) from seed_schools), array['alpha'], 'admin alpha: sees only alpha');
select is((select count(*)::int from public.memberships), 10, 'admin alpha: sees all 10 alpha memberships');
select is((select count(*)::int from public.memberships where school_id <> tests.s('alpha')), 0, 'admin alpha: sees no other school memberships');
select ok(exists(select 1 from public.profiles where user_id = tests.u('dual')), 'admin alpha: sees profiles of alpha members');
select ok(not exists(select 1 from public.profiles where user_id = tests.u('admin.bravo')), 'admin alpha: cannot see bravo-only profiles');
select ok(not exists(select 1 from public.profiles where user_id = tests.u('nobody')), 'admin alpha: cannot see users outside the school');
select lives_ok($$ insert into public.memberships (school_id, user_id, role)
  values (tests.s('alpha'), tests.u('nobody'), 'parent') $$, 'admin alpha: can invite a parent to alpha');
select throws_ok($$ insert into public.memberships (school_id, user_id, role)
  values (tests.s('alpha'), tests.u('teacher.bravo'), 'school_admin') $$, '42501', null, 'admin alpha: cannot create school admins');
select throws_ok($$ insert into public.memberships (school_id, user_id, role)
  values (tests.s('bravo'), tests.u('nobody'), 'teacher') $$, '42501', null, 'admin alpha: cannot add members to bravo');
select is(tests.affected($q$update public.memberships set status = 'disabled'
  where user_id = tests.u('teacher.noclass')$q$), 1, 'admin alpha: can disable a teacher');
select is(tests.affected($q$update public.memberships set status = 'active'
  where user_id = tests.u('admin2.alpha')$q$), 0, 'admin alpha: cannot change the other admin');
select is(tests.affected($q$update public.memberships set status = 'disabled'
  where school_id = tests.s('bravo')$q$), 0, 'admin alpha: cannot change bravo memberships');
select throws_ok($$ update public.memberships set role = 'school_admin' where user_id = tests.u('teacher.multi') $$,
  '42501', null, 'admin alpha: cannot promote a teacher to school admin');
select throws_ok($$ update public.memberships set school_id = tests.s('bravo') where user_id = tests.u('teacher.multi') $$,
  '42501', null, 'admin alpha: cannot move a membership to another school');
select throws_ok($$ update public.memberships set user_id = tests.u('nobody') where user_id = tests.u('teacher.multi') $$,
  '42501', null, 'admin alpha: cannot move a membership to another user');
select throws_ok($$ delete from public.memberships where user_id = tests.u('teacher.multi') $$,
  '42501', null, 'admin alpha: cannot delete memberships (disable instead)');
select is(tests.affected($q$update public.schools set name = 'Alpha Academy' where slug = 'alpha'$q$), 1, 'admin alpha: can rename own school');
select throws_ok($$ update public.schools set slug = 'alpha2' where slug = 'alpha' $$, '42501', null, 'admin alpha: cannot change slug');
select throws_ok($$ update public.schools set status = 'suspended' where slug = 'alpha' $$, '42501', null, 'admin alpha: cannot change status');
select is(tests.affected($q$update public.schools set name = 'Hacked' where slug = 'bravo'$q$), 0, 'admin alpha: cannot rename bravo');
select ok((select count(*) from public.audit_log where school_id = tests.s('alpha')) > 0, 'admin alpha: reads alpha audit log');
select is((select count(*)::int from public.audit_log where school_id is distinct from tests.s('alpha')), 0, 'admin alpha: reads no other audit rows');
reset role;

-- school admin without MFA ---------------------------------------------------
update public.memberships set status = 'active' where user_id = tests.u('admin2.alpha');
select tests.as_user(tests.u('admin1.alpha'), 'aal1');
select is((select count(*)::int from public.memberships), 1, 'admin alpha aal1: reads only own membership (fix 1: reads need MFA)');
select throws_ok($$ insert into public.memberships (school_id, user_id, role)
  values (tests.s('alpha'), tests.u('nobody'), 'teacher') $$, '42501', null, 'admin alpha aal1: cannot invite');
select is(tests.affected($q$update public.memberships set status = 'disabled' where user_id = tests.u('teacher.multi')$q$), 0,
  'admin alpha aal1: cannot disable');
select is(tests.affected($q$update public.schools set name = 'x' where slug = 'alpha'$q$), 0, 'admin alpha aal1: cannot rename school');
reset role;

-- teacher ------------------------------------------------------------------------
select tests.as_user(tests.u('teacher.multi'), 'aal2');
select is((select array_agg(slug order by slug) from seed_schools), array['alpha'], 'teacher: sees only own school');
select is((select count(*)::int from public.memberships), 1, 'teacher: sees only own membership');
select is((select count(*)::int from public.profiles), 1, 'teacher: sees only own profile');
select is((select count(*)::int from public.audit_log), 0, 'teacher: cannot read the audit log');
select is(tests.affected($q$update public.memberships set role = 'school_admin'$q$), 0, 'teacher: cannot make themselves admin');
select throws_ok($$ insert into public.memberships (school_id, user_id, role)
  values (tests.s('alpha'), tests.u('nobody'), 'teacher') $$, '42501', null, 'teacher: cannot add members');
select is(tests.affected($q$update public.schools set name = 'x'$q$), 0, 'teacher: cannot edit the school');
reset role;

-- one person, teacher in alpha and parent in bravo --------------------------------
select tests.as_user(tests.u('dual'), 'aal2');
select is((select array_agg(slug order by slug) from seed_schools), array['alpha', 'bravo'], 'dual: sees both of their schools');
select is((select count(*)::int from public.memberships), 2, 'dual: sees own 2 memberships');
reset role;

-- parent -----------------------------------------------------------------------------
select tests.as_user(tests.u('parent.many'), 'aal1');
select is((select array_agg(slug order by slug) from seed_schools), array['alpha'], 'parent: sees only own school');
select is((select count(*)::int from public.memberships), 1, 'parent: sees only own membership');
reset role;

-- disabled, invited, nobody ----------------------------------------------------------
select tests.as_user(tests.u('disabled'), 'aal2');
select is((select count(*)::int from seed_schools), 0, 'disabled user: sees no school');
reset role;
select tests.as_user(tests.u('invited'), 'aal2');
select is((select count(*)::int from seed_schools), 0, 'invited user: sees no school before accepting');
reset role;
select tests.as_user(tests.u('nobody'), 'aal2');
select is((select count(*)::int from seed_schools), 0, 'user with only invitations: sees no school');
select is((select count(*)::int from public.memberships), 2, 'user with only invitations: sees only own 2 invited rows');
reset role;

-- suspended and leaving schools -----------------------------------------------------
select tests.as_user(tests.u('admin.delta'), 'aal2');
select is((select count(*)::int from seed_schools), 0, 'admin of suspended school: no access to the school');
select throws_ok($$ insert into public.memberships (school_id, user_id, role)
  values (tests.s('delta'), tests.u('nobody'), 'teacher') $$, '42501', null, 'admin of suspended school: cannot invite');
reset role;
select tests.as_user(tests.u('admin.echo'), 'aal2');
select is((select array_agg(slug order by slug) from seed_schools), array['echo'], 'admin of leaving school: still has access (export)');
reset role;

-- service role ---------------------------------------------------------------------------
select tests.as_service();
select ok((select count(*) from public.memberships) >= 17, 'service role: reads all memberships');
reset role;

select * from finish();
rollback;
