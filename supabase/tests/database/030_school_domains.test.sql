-- Step 1.3: school domains and the host lookup.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- host lookup (anon) -----------------------------------------------------------
select tests.as_anon();
select is((select slug from public.school_for_host('alpha.localhost')), 'alpha', 'anon: subdomain resolves to its school');
select is((select slug from public.school_for_host('ALPHA.localhost:3000')), 'alpha', 'anon: host is normalised (case, port)');
select is((select slug from public.school_for_host('portal.alpha-academy.example')), 'alpha', 'anon: verified custom domain resolves');
select is((select count(*)::int from public.school_for_host('bravo-primary.example')), 0, 'anon: unverified custom domain does not resolve');
select is((select count(*)::int from public.school_for_host('evil.example')), 0, 'anon: unknown host resolves to nothing');
select is((select status from public.school_for_host('delta.localhost')), 'suspended', 'anon: suspended school resolves with its status (app shows a message)');
select throws_ok($$ select * from public.school_domains $$, '42501', null, 'anon: cannot read the domains table');
select is((select count(*)::int from public.school_for_host('%')), 0, 'anon: wildcards cannot list schools');
reset role;

-- school admin alpha --------------------------------------------------------------
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select is((select count(*)::int from public.school_domains), 2, 'admin alpha: sees own 2 domains');
select is((select count(*)::int from public.school_domains where school_id <> tests.s('alpha')), 0, 'admin alpha: sees no other domains');
select lives_ok($$ insert into public.school_domains (school_id, hostname, kind)
  values (tests.s('alpha'), 'www.alpha-academy.example', 'custom') $$, 'admin alpha: can add a custom domain');
select is((select verified_at from public.school_domains where hostname = 'www.alpha-academy.example'), null,
  'admin alpha: a new custom domain starts unverified');
select lives_ok($$ insert into public.school_domains (school_id, hostname, kind, verified_at)
  values (tests.s('alpha'), 'sneaky.example', 'custom', now()) $$, 'admin alpha: insert with verified_at is accepted ...');
select is((select verified_at from public.school_domains where hostname = 'sneaky.example'), null,
  '... but verified_at is cleared');
select throws_ok($$ insert into public.school_domains (school_id, hostname, kind)
  values (tests.s('alpha'), 'alpha2.localhost', 'subdomain') $$, '42501', null, 'admin alpha: cannot add subdomains');
select throws_ok($$ insert into public.school_domains (school_id, hostname, kind)
  values (tests.s('bravo'), 'bravo-hijack.example', 'custom') $$, '42501', null, 'admin alpha: cannot add domains to bravo');
select throws_ok($$ insert into public.school_domains (school_id, hostname, kind)
  values (tests.s('alpha'), 'bravo.localhost', 'custom') $$, '23505', null, 'admin alpha: cannot take another school''s hostname');
select throws_ok($$ update public.school_domains set verified_at = now() where hostname = 'www.alpha-academy.example' $$,
  '42501', null, 'admin alpha: cannot verify a domain');
select is(tests.affected($q$delete from public.school_domains where hostname = 'alpha.localhost'$q$), 0, 'admin alpha: cannot delete the subdomain');
select is(tests.affected($q$delete from public.school_domains where hostname = 'www.alpha-academy.example'$q$), 1, 'admin alpha: can delete own custom domain');
select is(tests.affected($q$delete from public.school_domains where hostname = 'bravo-primary.example'$q$), 0, 'admin alpha: cannot delete bravo domain');
reset role;

-- teacher ------------------------------------------------------------------------
select tests.as_user(tests.u('teacher.multi'), 'aal2');
select is((select count(*)::int from public.school_domains), 0, 'teacher: cannot read domains');
reset role;

-- super admin ---------------------------------------------------------------------
select tests.as_user(tests.u('super'), 'aal2');
select lives_ok($$ insert into public.school_domains (school_id, hostname, kind)
  values (tests.s('charlie'), 'charlie2.localhost', 'subdomain') $$, 'super: can add a subdomain');
select isnt((select verified_at from public.school_domains where hostname = 'charlie2.localhost'), null, 'super: subdomains are verified at once');
reset role;

select * from finish();
rollback;
