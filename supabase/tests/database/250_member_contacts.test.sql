-- UI-REVIEW-2 item 1: a school admin (MFA) sees the email of the people in their own school,
-- so invited people without a name are not a list of "-". Nobody else gets any email.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Membership ids used below.
create temp table ids as
select
  (select id from public.memberships where school_id = tests.s('alpha') and user_id = tests.u('teacher.multi')) as alpha_teacher,
  (select id from public.memberships where school_id = tests.s('alpha') and user_id = tests.u('invited')) as alpha_invited,
  (select id from public.memberships where school_id = tests.s('alpha') and user_id = tests.u('parent.many')) as alpha_parent,
  (select id from public.memberships where school_id = tests.s('bravo') and user_id = tests.u('parent.bravo')) as bravo_parent;
grant select on ids to authenticated, anon;

-- School admin with MFA: emails of their own school's people.
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select results_eq(
  $$ select email from public.member_contacts(tests.s('alpha'),
       array[(select alpha_teacher from ids), (select alpha_invited from ids)]) order by email $$,
  $$ values ('invited@example.test'::text), ('teacher.multi@example.test'::text) $$,
  'admin aal2: emails of own school members, also an invited one');
select is((select count(*)::int from public.member_contacts(tests.s('alpha'), array[(select alpha_parent from ids)])), 1,
  'admin aal2: parent email');
select is((select count(*)::int from public.member_contacts(tests.s('alpha'), array[(select bravo_parent from ids)])), 0,
  'admin aal2: another school''s membership id gives nothing, even with own school id');
select throws_ok($$ select * from public.member_contacts(tests.s('bravo'), array[(select bravo_parent from ids)]) $$,
  '42501', null, 'admin of alpha: refused for school bravo');
select is((select count(*)::int from public.member_contacts(tests.s('alpha'), array[]::uuid[])), 0,
  'admin aal2: empty list gives nothing');
select throws_ok($$ select * from public.member_contacts(tests.s('alpha'),
    (select array_agg(gen_random_uuid()) from generate_series(1, 201))) $$,
  '22023', null, 'admin aal2: more than 200 ids at once is refused');
reset role;

-- School admin without MFA: refused.
select tests.as_user(tests.u('admin1.alpha'), 'aal1');
select throws_ok($$ select * from public.member_contacts(tests.s('alpha'), array[(select alpha_teacher from ids)]) $$,
  '42501', null, 'admin aal1: refused');
reset role;

-- Teachers and parents: refused, in their own school too.
select tests.as_user(tests.u('teacher.multi'), 'aal2');
select throws_ok($$ select * from public.member_contacts(tests.s('alpha'), array[(select alpha_parent from ids)]) $$,
  '42501', null, 'teacher: refused');
reset role;
select tests.as_user(tests.u('parent.many'), 'aal2');
select throws_ok($$ select * from public.member_contacts(tests.s('alpha'), array[(select alpha_teacher from ids)]) $$,
  '42501', null, 'parent: refused');
reset role;

-- The dual user is a parent in bravo and a teacher in alpha: no admin anywhere.
select tests.as_user(tests.u('dual'), 'aal2');
select throws_ok($$ select * from public.member_contacts(tests.s('bravo'), array[(select bravo_parent from ids)]) $$,
  '42501', null, 'dual user: refused');
reset role;

-- A disabled user and a user without any membership: refused.
select tests.as_user(tests.u('disabled'), 'aal2');
select throws_ok($$ select * from public.member_contacts(tests.s('alpha'), array[(select alpha_teacher from ids)]) $$,
  '42501', null, 'disabled user: refused');
reset role;
select tests.as_user(tests.u('nobody'), 'aal2');
select throws_ok($$ select * from public.member_contacts(tests.s('alpha'), array[(select alpha_teacher from ids)]) $$,
  '42501', null, 'user with no membership: refused');
reset role;

-- Anonymous: not even allowed to call it.
select tests.as_anon();
select throws_ok($$ select * from public.member_contacts(tests.s('alpha'), array[(select alpha_teacher from ids)]) $$,
  '42501', null, 'anon: refused');
reset role;

-- The private function is not executable by anon.
select ok(not has_function_privilege('anon', 'private.member_contacts(uuid, uuid[])', 'execute'),
  'anon cannot execute the private function');

select * from finish();
rollback;
