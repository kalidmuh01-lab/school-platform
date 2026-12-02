begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Alpha admin (aal2) applies the Kenya CBC template.
select tests.as_user('11111111-0000-0000-0000-000000000010', 'aal2');
select lives_ok($$ select public.apply_school_template('5c000000-0000-0000-0000-000000000001', 'kenya_cbc', 'School (CBC)') $$,
  'school admin applies the Kenya CBC template');
select is((select count(*)::int from public.grade_levels g join public.programs p on p.id = g.program_id
  where p.name = 'School (CBC)'), 11, 'template creates 11 grade levels');
select is((select count(*)::int from public.grading_levels l join public.grading_scales s on s.id = l.scale_id
  join public.programs p on p.id = s.program_id where p.name = 'School (CBC)'), 4, 'template creates EE/ME/AE/BE');
select lives_ok($$ select public.apply_school_template('5c000000-0000-0000-0000-000000000001', 'madrasa', 'Madrasa Test') $$,
  'school admin applies the Madrasa template');
select is((select min_score::int from public.grading_levels where code = 'A' and scale_id = (select s.id from public.grading_scales s join public.programs p on p.id = s.program_id where p.name = 'Madrasa Test')), 85,
  'madrasa scale has min scores');
select throws_ok($$ select public.apply_school_template('5c000000-0000-0000-0000-000000000001', 'madrasa', 'Madrasa Test') $$,
  '23505', null, 'same program name twice is refused');
select throws_ok($$ select public.apply_school_template('5c000000-0000-0000-0000-000000000002', 'madrasa', 'Hack') $$,
  '42501', null, 'admin cannot apply a template to another school');

-- Teacher cannot apply a template.
select tests.as_user('11111111-0000-0000-0000-000000000020', 'aal2');
select throws_ok($$ select public.apply_school_template('5c000000-0000-0000-0000-000000000001', 'madrasa', 'T') $$,
  '42501', null, 'teacher cannot apply a template');

-- Anonymous cannot call it.
reset role;
set local role anon;
select throws_ok($$ select public.apply_school_template('5c000000-0000-0000-0000-000000000001', 'madrasa', 'X') $$,
  '42501', null, 'anonymous cannot call the template function');

select * from finish();
rollback;
