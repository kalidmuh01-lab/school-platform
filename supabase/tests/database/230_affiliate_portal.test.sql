-- Affiliate portal: public applications and school leads registered by affiliates.
-- Applications come in only through the server (fix 7: service role after the app's per-IP limit),
-- never straight from the public API. The super admin with MFA
-- reviews applications and follows up leads. An active affiliate registers and reads only their
-- own leads. School staff and parents see nothing.
begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

update private.platform_settings set value = 'true' where key = 'require_mfa';

select tests.create_user('ab000000-0000-0000-0000-000000000001', 'portal.one@example.test', 'Portal One');
select tests.create_user('ab000000-0000-0000-0000-000000000002', 'portal.two@example.test', 'Portal Two');
select tests.create_user('ab000000-0000-0000-0000-000000000003', 'portal.paused@example.test', 'Portal Paused');
insert into public.affiliates (id, user_id, full_name, status) values
  ('ae000000-0000-0000-0000-000000000001', 'ab000000-0000-0000-0000-000000000001', 'Portal One', 'active'),
  ('ae000000-0000-0000-0000-000000000002', 'ab000000-0000-0000-0000-000000000002', 'Portal Two', 'active'),
  ('ae000000-0000-0000-0000-000000000003', 'ab000000-0000-0000-0000-000000000003', 'Portal Paused', 'paused');

-- ---------------------------------------------------------------------------
-- Structure
-- ---------------------------------------------------------------------------
select ok((select bool_and(relrowsecurity and relforcerowsecurity) and count(*) = 2 from pg_class
  where oid in ('public.affiliate_applications'::regclass, 'public.affiliate_school_leads'::regclass)),
  'RLS enabled and forced on both portal tables');
select ok(not has_table_privilege('authenticated', 'public.affiliate_applications', 'insert'),
  'applications: no direct insert (only through the submit function)');
select ok(not has_column_privilege('authenticated', 'public.affiliate_school_leads', 'affiliate_id', 'insert')
  and not has_column_privilege('authenticated', 'public.affiliate_school_leads', 'status', 'insert'),
  'leads: affiliate and status are never chosen by the caller');
select ok(not has_function_privilege('anon', 'public.submit_affiliate_application(text, text, text, text, text, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.submit_affiliate_application(text, text, text, text, text, text)', 'execute'),
  'fix 7: anon and signed-in users cannot submit straight through the API');
select ok(has_function_privilege('service_role', 'public.submit_affiliate_application(text, text, text, text, text, text)', 'execute'),
  'fix 7: the server (service role) submits');
select ok(not has_function_privilege('anon', 'public.my_affiliate_totals()', 'execute'), 'anon: no execute on my_affiliate_totals');

-- ---------------------------------------------------------------------------
-- Anonymous: no direct way in
-- ---------------------------------------------------------------------------
select tests.as_anon();
select throws_ok($$ select public.submit_affiliate_application('Direct Call', 'direct@example.test', null, null, null, 'en') $$,
  '42501', null, 'fix 7: anon cannot call submit through the API');
select throws_ok($$ select * from public.affiliate_applications $$, '42501', null, 'anon: cannot read applications');
select throws_ok($$ select * from public.affiliate_school_leads $$, '42501', null, 'anon: cannot read leads');
reset role;

-- ---------------------------------------------------------------------------
-- The server applies on the visitor's behalf (service role)
-- ---------------------------------------------------------------------------
select tests.as_service();
select lives_ok($$ select public.submit_affiliate_application(' Hodan Apply ', ' Hodan@Example.test ', '+252 61 000 0009', 'Garissa', 'Former teacher', 'so') $$,
  'server: submits an application');
select throws_ok($$ select public.submit_affiliate_application('X', 'x@example.test', null, null, null, 'en') $$, '23514', null, 'too short name refused');
select throws_ok($$ select public.submit_affiliate_application('Bad Mail', 'not-an-email', null, null, null, 'en') $$, '23514', null, 'bad email refused');
select throws_ok($$ select public.submit_affiliate_application('Bad Phone', 'p@example.test', 'call me', null, null, 'en') $$, '23514', null, 'bad phone refused');
select lives_ok($$ select public.submit_affiliate_application('Hodan Again', 'hodan@example.test', null, null, null, 'en') $$, 'second application same email');
select lives_ok($$ select public.submit_affiliate_application('Hodan Third', 'HODAN@example.test', null, null, null, 'xx') $$, 'third application same email');
select throws_ok($$ select public.submit_affiliate_application('Hodan Fourth', 'hodan@example.test', null, null, null, 'en') $$,
  '54000', null, 'fourth application from the same email in a day refused');
reset role;
select is((select email || ' ' || full_name || ' ' || locale || ' ' || status from public.affiliate_applications where full_name = 'Hodan Apply'),
  'hodan@example.test Hodan Apply so new', 'email lowered, name trimmed, locale kept, status new');
select is((select locale from public.affiliate_applications where full_name = 'Hodan Third'), 'en', 'unknown locale falls back to en');

-- Total throttle: 200 per hour.
insert into public.affiliate_applications (full_name, email, created_at)
  select 'Flood ' || g, 'flood' || g || '@example.test', now() - interval '10 minutes' from generate_series(1, 197) g;
select tests.as_service();
select throws_ok($$ select public.submit_affiliate_application('One Too Many', 'many@example.test', null, null, null, 'en') $$,
  '54000', null, 'more than 200 applications in an hour refused');
reset role;
delete from public.affiliate_applications where full_name like 'Flood %';

-- ---------------------------------------------------------------------------
-- Other signed-in users see nothing
-- ---------------------------------------------------------------------------
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select is((select count(*)::int from public.affiliate_applications), 0, 'school admin: sees no applications');
select is(tests.affected($$ update public.affiliate_applications set status = 'rejected' $$), 0, 'school admin: cannot review');
select throws_ok($$ insert into public.affiliate_school_leads (school_name, town) values ('Sneaky School', 'Mombasa') $$,
  '42501', null, 'school admin (not an affiliate): cannot register a lead');
reset role;

select tests.as_user(tests.u('super'), 'aal1');
select is((select count(*)::int from public.affiliate_applications), 0, 'super without MFA: sees no applications');
reset role;

-- ---------------------------------------------------------------------------
-- Super admin with MFA: review
-- ---------------------------------------------------------------------------
select tests.as_user(tests.u('super'), 'aal2');
select is((select count(*)::int from public.affiliate_applications where email = 'hodan@example.test'), 3, 'super aal2: reads applications');
select throws_ok($$ update public.affiliate_applications set status = 'approved' where full_name = 'Hodan Apply' $$,
  '22023', null, 'approve without an affiliate refused');
select throws_ok($$ update public.affiliate_applications set full_name = 'Changed' where full_name = 'Hodan Apply' $$,
  '42501', null, 'application details cannot be changed');
select lives_ok($$ insert into public.affiliates (full_name, email) values ('Hodan Apply', 'hodan@example.test') $$, 'super: creates the affiliate');
select is(tests.affected($$ update public.affiliate_applications set status = 'approved',
  affiliate_id = (select id from public.affiliates where full_name = 'Hodan Apply') where full_name = 'Hodan Apply' $$), 1, 'super aal2: approves');
select is((select reviewed_by from public.affiliate_applications where full_name = 'Hodan Apply'), tests.u('super'), 'reviewer recorded');
select is(tests.affected($$ update public.affiliate_applications set status = 'rejected' where full_name = 'Hodan Again' $$), 1, 'super aal2: rejects');
select throws_ok($$ update public.affiliate_applications set status = 'new' where full_name = 'Hodan Again' $$,
  '42501', null, 'a reviewed application cannot be reopened');
select throws_ok($$ delete from public.affiliate_applications where full_name = 'Hodan Third' $$,
  '42501', null, 'applications are never deleted');
select throws_ok($$ insert into public.affiliate_school_leads (school_name, town) values ('Super School', 'Nairobi') $$,
  '42501', null, 'super admin (not an affiliate) cannot register a lead');
reset role;
select ok(exists (select 1 from public.audit_log where table_name = 'affiliate_applications' and actor_user_id = tests.u('super')),
  'reviews are audited');

-- ---------------------------------------------------------------------------
-- Affiliates: leads
-- ---------------------------------------------------------------------------
select tests.as_user('ab000000-0000-0000-0000-000000000001', 'aal1');
select lives_ok($$ insert into public.affiliate_school_leads (school_name, town, contact_name, contact_phone, student_count)
  values (' Hilaac Primary ', 'Garissa', 'Head Teacher', '+254 700 111 222', 450) $$, 'affiliate (no MFA needed): registers a school');
select is((select affiliate_id || ' ' || status || ' ' || school_name from public.affiliate_school_leads),
  'ae000000-0000-0000-0000-000000000001 new Hilaac Primary', 'lead belongs to the caller, status new, name trimmed');
select is((select count(*)::int from public.affiliate_applications), 0, 'affiliate: sees no applications');
select is(tests.affected($$ update public.affiliate_school_leads set status = 'won' $$), 0, 'affiliate: cannot change the status');
select throws_ok($$ update public.affiliate_school_leads set school_name = 'Other' $$, '42501', null, 'affiliate: no update privilege on the name');
select throws_ok($$ insert into public.affiliate_school_leads (school_name, town, contact_phone) values ('Bad Phone School', 'Wajir', 'abc') $$,
  '23514', null, 'bad phone refused');
reset role;

select tests.as_user('ab000000-0000-0000-0000-000000000002', 'aal1');
select is((select count(*)::int from public.affiliate_school_leads), 0, 'second affiliate: does not see the first one''s lead');
select throws_ok($$ insert into public.affiliate_school_leads (school_name, town) values ('HILAAC PRIMARY', ' garissa ') $$,
  '23505', null, 'a school already registered by another affiliate is refused');
select lives_ok($$ insert into public.affiliate_school_leads (school_name, town) values ('Hilaac Primary', 'Wajir') $$,
  'same name in another town is a different school');
reset role;

select tests.as_user('ab000000-0000-0000-0000-000000000003', 'aal1');
select throws_ok($$ insert into public.affiliate_school_leads (school_name, town) values ('Paused School', 'Mandera') $$,
  '42501', null, 'paused affiliate: cannot register schools');
reset role;

-- Daily cap: 30 per affiliate (setup rows as table owner, the caller check is bypassed for them).
alter table public.affiliate_school_leads disable trigger affiliate_lead_insert_check;
insert into public.affiliate_school_leads (affiliate_id, school_name, town)
  select 'ae000000-0000-0000-0000-000000000001', 'Cap School ' || g, 'Cap Town' from generate_series(1, 29) g;
alter table public.affiliate_school_leads enable trigger affiliate_lead_insert_check;
select tests.as_user('ab000000-0000-0000-0000-000000000001', 'aal1');
select throws_ok($$ insert into public.affiliate_school_leads (school_name, town) values ('Cap School 30', 'Cap Town') $$,
  '54000', null, 'more than 30 schools a day refused');
select is((select count(*)::int from public.my_affiliate_totals()), 0, 'affiliate without commissions: empty totals');
reset role;

-- Super admin follows up.
select tests.as_user(tests.u('super'), 'aal2');
select is(tests.affected($$ update public.affiliate_school_leads set status = 'demo', admin_note = 'Demo on Monday'
  where school_name = 'Hilaac Primary' and town = 'Garissa' $$), 1, 'super aal2: sets status and note');
select throws_ok($$ update public.affiliate_school_leads set affiliate_id = 'ae000000-0000-0000-0000-000000000002'
  where school_name = 'Hilaac Primary' and town = 'Garissa' $$, '42501', null, 'super: cannot move a lead to another affiliate');
select is(tests.affected($$ update public.affiliate_school_leads set status = 'lost' where school_name = 'Hilaac Primary' and town = 'Garissa' $$), 1,
  'super aal2: marks lost');
select throws_ok($$ delete from public.affiliate_school_leads where town = 'Cap Town' $$, '42501', null, 'leads are never deleted');
reset role;

select tests.as_user('ab000000-0000-0000-0000-000000000002', 'aal1');
select lives_ok($$ insert into public.affiliate_school_leads (school_name, town) values ('Hilaac Primary', 'Garissa') $$,
  'a lost school is free for another affiliate');
reset role;

select * from finish();
rollback;
