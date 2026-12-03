-- Super admin console: create a school (+ subdomain + template), school overview with counts,
-- school admin list with emails. Only a super admin with MFA (aal2). Everyone else is refused.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Grants: anon cannot even call the API functions.
select ok(not has_function_privilege('anon', 'public.create_school(text, text, text, text, text)', 'execute'), 'anon: no execute on create_school');
select ok(not has_function_privilege('anon', 'public.school_overview(text, integer, integer)', 'execute'), 'anon: no execute on school_overview');
select ok(not has_function_privilege('anon', 'public.school_admin_list(uuid)', 'execute'), 'anon: no execute on school_admin_list');

-- Super admin with MFA: creates a Kenya CBC school with its subdomain.
select tests.as_user(tests.u('super'), 'aal2');
select lives_ok($$ select public.create_school('Zulu Primary', 'zulu', 'zulu.localhost', 'kenya_cbc', 'en') $$, 'super aal2: creates a school');
reset role;
select is((select status from public.schools where slug = 'zulu'), 'active', 'new school is active');
select is((select kind || ' ' || (verified_at is not null)::text from public.school_domains where hostname = 'zulu.localhost'),
  'subdomain true', 'subdomain added and verified');
select ok((select count(*) from public.programs where school_id = (select id from public.schools where slug = 'zulu')) = 1, 'kenya_cbc: one program');
select ok((select count(*) from public.grade_levels where school_id = (select id from public.schools where slug = 'zulu')) = 11, 'kenya_cbc: PP1 to Grade 9');
select ok(exists (select 1 from public.audit_log where table_name = 'schools'
  and record_id = (select id from public.schools where slug = 'zulu') and actor_user_id = tests.u('super')), 'creation is audited with the super admin as actor');

select tests.as_user(tests.u('super'), 'aal2');
select lives_ok($$ select public.create_school('Yankee Madrasa', 'yankee', 'yankee.localhost', 'blank', 'sw') $$, 'super aal2: blank template');
select throws_ok($$ select public.create_school('Zulu Again', 'zulu', 'zulu.other.localhost', 'blank', 'en') $$, '23505', null, 'duplicate slug refused');
select throws_ok($$ select public.create_school('Bad Host', 'xray', 'other.localhost', 'blank', 'en') $$, '22023', null, 'hostname must start with the slug');
select throws_ok($$ select public.create_school('Bad Tpl', 'whisky', 'whisky.localhost', 'unknown', 'en') $$, '22023', null, 'unknown template refused');
reset role;
select is((select count(*)::int from public.programs where school_id = (select id from public.schools where slug = 'yankee')), 0, 'blank: no programs');
select is((select default_locale from public.schools where slug = 'yankee'), 'sw', 'locale kept');

-- Overview and admin list for the super admin.
select tests.as_user(tests.u('super'), 'aal2');
select ok((select students > 0 and admins = 2 from public.school_overview(null, 50, 0) where slug = 'alpha'), 'overview: alpha has students and 2 admins');
select is((select count(*)::int from public.school_overview('zul', 50, 0)), 1, 'overview: search by name or slug');
select is((select count(*)::int from public.school_overview(null, 2, 0)), 2, 'overview: limit works');
select ok((select bool_and(email like '%@example.test') and count(*) = 2 from public.school_admin_list(tests.s('alpha'))), 'admin list: emails of the 2 alpha admins');
reset role;

-- Refused: super admin without MFA, school admin, teacher, parent.
select tests.as_user(tests.u('super'), 'aal1');
select throws_ok($$ select public.create_school('No Mfa', 'nomfa', 'nomfa.localhost', 'blank', 'en') $$, '42501', null, 'super without MFA: cannot create');
reset role;
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select throws_ok($$ select public.create_school('Admin School', 'adminschool', 'adminschool.localhost', 'blank', 'en') $$, '42501', null, 'school admin: cannot create');
select throws_ok($$ select * from public.school_overview(null, 50, 0) $$, '42501', null, 'school admin: no overview');
select throws_ok($$ select * from public.school_admin_list(tests.s('alpha')) $$, '42501', null, 'school admin: no admin list, not even own school');
reset role;
select tests.as_user(tests.u('teacher.multi'), 'aal2');
select throws_ok($$ select * from public.school_overview(null, 50, 0) $$, '42501', null, 'teacher: no overview');
reset role;

select * from finish();
rollback;
