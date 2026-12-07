-- Step 2.1: students and guardians. Access matrix + cross-school attacks.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

create temp table ids as
select (select id from public.students where admission_number = 'A0001') a1,
       (select id from public.students where admission_number = 'A0003') a3,
       (select id from public.students where admission_number = 'B001') b1,
       (select id from public.students where admission_number = 'B003') b3,
       (select id from public.memberships where user_id = tests.u('parent.nochild') and role = 'parent') m_nochild,
       (select id from public.memberships where user_id = tests.u('parent.bravo') and role = 'parent') m_bravo,
       (select id from public.memberships where user_id = tests.u('teacher.multi')) m_teacher;
grant select on ids to public;

-- anon
select tests.as_anon();
select throws_ok($$ select * from public.students $$, '42501', null, 'anon: cannot read students');
select throws_ok($$ select * from public.student_guardians $$, '42501', null, 'anon: cannot read guardians');
reset role;

-- school admin alpha, MFA
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select is((select count(*)::int from public.students), 60, 'admin alpha: sees all 60 alpha students');
select is((select count(*)::int from public.students where school_id <> tests.s('alpha')), 0, 'admin alpha: no other school students');
select lives_ok($$ insert into public.students (school_id, admission_number, first_name, last_name)
  values (tests.s('alpha'), 'A9999', 'Test', 'Student') $$, 'admin alpha: can add a student');
select throws_ok($$ insert into public.students (school_id, admission_number, first_name, last_name)
  values (tests.s('alpha'), 'A0001', 'Dup', 'Number') $$, '23505', null, 'admission number is unique per school');
select throws_ok($$ insert into public.students (school_id, admission_number, first_name, last_name)
  values (tests.s('bravo'), 'X1', 'Cross', 'School') $$, '42501', null, 'admin alpha: cannot add a student to bravo');
select is(tests.affected($q$update public.students set first_name = 'Changed' where admission_number = 'A0003'$q$), 1, 'admin alpha: can edit a student');
select is(tests.affected($q$update public.students set first_name = 'Hacked' where id = (select b1 from ids)$q$), 0, 'admin alpha: cannot edit bravo students');
select throws_ok($$ update public.students set school_id = tests.s('bravo') where admission_number = 'A0003' $$, '42501', null, 'admin alpha: cannot move a student to bravo');
select throws_ok($$ delete from public.students where admission_number = 'A0003' $$, '42501', null, 'admin alpha: cannot delete students (status instead)');
select lives_ok($$ insert into public.student_guardians (school_id, student_id, parent_membership_id)
  values (tests.s('alpha'), (select a3 from ids), (select m_nochild from ids)) $$, 'admin alpha: can link a parent to a child');
select throws_ok($$ insert into public.student_guardians (school_id, student_id, parent_membership_id)
  values (tests.s('alpha'), (select a3 from ids), (select m_bravo from ids)) $$, '23503', null, 'cannot link a bravo parent to an alpha child');
select throws_ok($$ insert into public.student_guardians (school_id, student_id, parent_membership_id)
  values (tests.s('alpha'), (select b3 from ids), (select m_nochild from ids)) $$, '23503', null, 'cannot link an alpha parent to a bravo child');
select throws_ok($$ insert into public.student_guardians (school_id, student_id, parent_membership_id)
  values (tests.s('bravo'), (select b3 from ids), (select m_bravo from ids)) $$, '42501', null, 'admin alpha: cannot link inside bravo');
select throws_ok($$ insert into public.student_guardians (school_id, student_id, parent_membership_id)
  values (tests.s('alpha'), (select a1 from ids), (select m_teacher from ids)) $$, '23514', null, 'a teacher membership cannot be a guardian');
reset role;

-- admin without MFA
select tests.as_user(tests.u('admin1.alpha'), 'aal1');
select is((select count(*)::int from public.students), 0, 'admin aal1: reads no students (fix 1: reads need MFA)');
select throws_ok($$ insert into public.students (school_id, admission_number, first_name, last_name)
  values (tests.s('alpha'), 'A8888', 'No', 'Mfa') $$, '42501', null, 'admin aal1: cannot add students');
select is(tests.affected($q$update public.students set first_name = 'x'$q$), 0, 'admin aal1: cannot edit students');
reset role;

-- parent with two children
select tests.as_user(tests.u('parent.many'), 'aal1');
select is((select array_agg(admission_number order by admission_number) from public.students), array['A0001', 'A0002'], 'parent: sees only own 2 children');
select is((select count(*)::int from public.student_guardians), 2, 'parent: sees only own links');
select is(tests.affected($q$update public.students set first_name = 'x'$q$), 0, 'parent: cannot edit children');
select throws_ok($$ insert into public.student_guardians (school_id, student_id, parent_membership_id)
  values (tests.s('alpha'), (select a3 from ids), (select id from public.memberships where user_id = tests.u('parent.many'))) $$,
  '42501', null, 'parent: cannot link themselves to another child');
reset role;

-- parent without children, dual user, teacher, other school admin, super admin
select tests.as_user(tests.u('parent.nochild'), 'aal1');
select is((select array_agg(admission_number) from public.students), array['A0003'], 'newly linked parent: sees only the child just linked');
reset role;
select tests.as_user(tests.u('dual'), 'aal1');
select is((select array_agg(admission_number) from public.students where school_id = tests.s('bravo')), array['B002'], 'dual: as bravo parent sees only own child');
reset role;
select tests.as_user(tests.u('teacher.noclass'), 'aal2');
select is((select count(*)::int from public.students), 0, 'teacher without classes: sees no students');
reset role;
select tests.as_user(tests.u('admin.bravo'), 'aal2');
select is((select count(*)::int from public.students where school_id = tests.s('alpha')), 0, 'admin bravo: sees no alpha students');
reset role;
select tests.as_user(tests.u('super'), 'aal2');
select is((select count(*)::int from public.students), 0, 'super admin: does not read student records');
reset role;
-- disabled parent link: a disabled parent loses access
update public.memberships set status = 'disabled' where user_id = tests.u('parent.many');
select tests.as_user(tests.u('parent.many'), 'aal1');
select is((select count(*)::int from public.students), 0, 'disabled parent: sees no children');
reset role;

select ok(exists(select 1 from public.audit_log where table_name = 'students' and action = 'update'
  and actor_user_id = tests.u('admin1.alpha')), 'student edits are audited');

select * from finish();
rollback;
