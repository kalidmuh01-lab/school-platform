begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Alpha admin (aal2) creates a program in Alpha.
select tests.as_user('11111111-0000-0000-0000-000000000010', 'aal2');
select lives_ok($$ insert into public.programs (school_id, name) values ('5c000000-0000-0000-0000-000000000001', 'Madrasa') $$,
  'school admin creates a program');
select lives_ok($$ insert into public.grade_levels (school_id, program_id, name, sort_order)
  select '5c000000-0000-0000-0000-000000000001', id, 'Grade 1', 1 from public.programs where name = 'Madrasa'
    and school_id = '5c000000-0000-0000-0000-000000000001' $$,
  'same level name and order are allowed in another program');
select throws_ok($$ insert into public.programs (school_id, name) values ('5c000000-0000-0000-0000-000000000002', 'Hack') $$,
  '42501', null, 'admin cannot create a program in another school');
select is((select count(*)::int from public.programs where school_id = '5c000000-0000-0000-0000-000000000002'), 0,
  'admin sees no programs of another school');

-- Cross-school link: Bravo row pointing at Alpha's program fails (same-school foreign key).
reset role;
select throws_ok($$ insert into public.subjects (school_id, program_id, name, code)
  select '5c000000-0000-0000-0000-000000000002', id, 'Quran', 'QRN' from public.programs where name = 'Madrasa' $$,
  '23503', null, 'a row cannot use a program of another school');

-- Teacher cannot change settings.
select tests.as_user('11111111-0000-0000-0000-000000000020', 'aal2');
select throws_ok($$ insert into public.programs (school_id, name) values ('5c000000-0000-0000-0000-000000000001', 'T') $$,
  '42501', null, 'teacher cannot create a program');
select is((select count(*)::int from public.programs where name = 'Madrasa'), 1, 'teacher can read programs of own school');

-- Anonymous sees nothing.
reset role;
set local role anon;
select throws_ok($$ select * from public.programs $$, '42501', null, 'anonymous has no access');

select * from finish();
rollback;
