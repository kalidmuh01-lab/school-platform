-- Security fix 1 (docs/security-fixes-before-launch.md): a school admin or super admin with only a
-- password (aal1) reads nothing of a school or the platform. Their own profile and own memberships
-- stay readable, so the app can send them to the MFA step. Teachers and parents are unchanged.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

-- ---------------------------------------------------------------------------
-- School admin, aal1: no school data.
-- ---------------------------------------------------------------------------
select tests.as_user(tests.u('admin1.alpha'), 'aal1');
select is((select count(*)::int from public.students), 0, 'admin aal1: no students');
select is((select count(*)::int from public.attendance_records), 0, 'admin aal1: no attendance');
select is((select count(*)::int from public.assessment_results), 0, 'admin aal1: no grades');
select is((select count(*)::int from public.report_cards), 0, 'admin aal1: no report cards');
select is((select count(*)::int from public.student_guardians), 0, 'admin aal1: no guardian links');
select is((select count(*)::int from public.enrollments), 0, 'admin aal1: no enrollments');
select is((select count(*)::int from public.audit_log), 0, 'admin aal1: no audit log');
select is((select count(*)::int from public.school_domains), 0, 'admin aal1: no domains');
select is((select count(*)::int from public.data_exports), 0, 'admin aal1: no exports');
select is((select count(*)::int from public.classes), 0, 'admin aal1: no classes');
select is((select count(*)::int from public.profiles), 1, 'admin aal1: only own profile');
select is((select count(*)::int from public.memberships where user_id <> tests.u('admin1.alpha')), 0,
  'admin aal1: no other people''s memberships');
select is((select count(*)::int from public.memberships where user_id = tests.u('admin1.alpha')), 1,
  'admin aal1: own membership still visible (the app sends them to MFA)');
select is((select count(*)::int from storage.objects where bucket_id in ('report-cards', 'exports')), 0,
  'admin aal1: no files');
reset role;

-- School admin, aal2: reads as before.
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select ok((select count(*) from public.students) > 0, 'admin aal2: reads students');
select ok((select count(*) from public.audit_log) > 0, 'admin aal2: reads audit log');
select ok((select count(*) from public.profiles) > 1, 'admin aal2: reads profiles of the school');
reset role;

-- ---------------------------------------------------------------------------
-- Super admin, aal1: nothing of the platform.
-- ---------------------------------------------------------------------------
select tests.as_user(tests.u('super'), 'aal1');
select is((select count(*)::int from public.schools), 0, 'super aal1: no schools');
select is((select count(*)::int from public.profiles), 1, 'super aal1: only own profile');
select is((select count(*)::int from public.memberships), 0, 'super aal1: no memberships');
select is((select count(*)::int from public.audit_log), 0, 'super aal1: no audit log');
select is((select count(*)::int from public.school_domains), 0, 'super aal1: no domains');
select is((select count(*)::int from public.affiliate_applications), 0, 'super aal1: no applications');
reset role;

-- Super admin, aal2: reads as before.
select tests.as_user(tests.u('super'), 'aal2');
select ok((select count(*) from public.schools) > 1, 'super aal2: reads every school');
reset role;

-- ---------------------------------------------------------------------------
-- Teachers keep working with aal1 (no MFA for teachers and parents).
-- ---------------------------------------------------------------------------
select tests.as_user(tests.u('teacher.multi'), 'aal1');
select ok((select count(*) from public.students) > 0, 'teacher aal1: still reads own students');
reset role;

-- The password step of an admin sign-in is still audited.
select tests.as_user(tests.u('admin1.alpha'), 'aal1');
select lives_ok($$ select public.log_login(tests.s('alpha')) $$, 'admin aal1: login is still logged');
reset role;

-- ---------------------------------------------------------------------------
-- MFA switched off (test level only): admin reads with aal1 again.
-- ---------------------------------------------------------------------------
update private.platform_settings set value = 'false' where key = 'require_mfa';
select tests.as_user(tests.u('admin1.alpha'), 'aal1');
select ok((select count(*) from public.students) > 0, 'MFA off: admin aal1 reads students');
reset role;
select tests.as_user(tests.u('super'), 'aal1');
select ok((select count(*) from public.schools) > 1, 'MFA off: super aal1 reads schools');
reset role;

select * from finish();
rollback;
