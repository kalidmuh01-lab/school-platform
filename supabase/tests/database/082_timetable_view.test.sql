-- Step 3.5: what the read-only timetable page relies on. A parent sees enrollments and lessons only
-- of their own children's classes; a teacher only of classes they have access to; nobody from
-- another school. The page answers "not found" on top of this, but RLS is the real gate.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create temp table k as
select (select c.id from public.classes c join public.grade_levels g on g.id = c.grade_level_id
          join public.academic_years y on y.id = c.academic_year_id
          where c.school_id = tests.s('alpha') and g.name = 'Grade 4' and c.name = 'East' and y.name = '2026') g4e,
       (select c.id from public.classes c join public.grade_levels g on g.id = c.grade_level_id
          join public.academic_years y on y.id = c.academic_year_id
          where c.school_id = tests.s('alpha') and g.name = 'Grade 4' and c.name = 'West' and y.name = '2026') g4w;
grant select on k to public;

select tests.as_user(tests.u('parent.many'), 'aal1');
select ok((select count(*) from public.enrollments where class_id = (select g4e from k)) > 0, 'parent: sees own child''s enrollment in G4 East');
select is((select count(*)::int from public.enrollments where class_id = (select g4w from k)), 0, 'parent: no enrollment visible in G4 West');
select is((select count(*)::int from public.timetable_entries where class_id = (select g4e from k)), 2, 'parent: sees G4 East lessons');
select is((select count(*)::int from public.timetable_entries where class_id = (select g4w from k)), 0, 'parent: sees no G4 West lessons');
select is((select count(*)::int from public.profiles where user_id <> tests.u('parent.many')), 0, 'parent: reads no teacher names');
reset role;

select tests.as_user(tests.u('parent.nochild'), 'aal1');
select is((select count(*)::int from public.enrollments), 0, 'parent without children: no enrollments');
select is((select count(*)::int from public.timetable_entries), 0, 'parent without children: no lessons');
reset role;

select tests.as_user(tests.u('teacher.viewonly'), 'aal1');
select is((select count(*)::int from public.timetable_entries where class_id = (select g4w from k)), 2, 'view-only teacher: sees G4 West lessons');
select is((select count(*)::int from public.timetable_entries where class_id = (select g4e from k)), 0, 'view-only teacher: sees no G4 East lessons');
select is((select count(*)::int from public.teacher_assignments where class_id = (select g4w from k)), 1, 'view-only teacher: sees own assignment');
reset role;

select tests.as_user(tests.u('teacher.noclass'), 'aal1');
select is((select count(*)::int from public.teacher_assignments), 0, 'teacher without classes: no assignments');
reset role;

select tests.as_user(tests.u('teacher.bravo'), 'aal1');
select is((select count(*)::int from public.timetable_entries where school_id = tests.s('alpha')), 0, 'bravo teacher: no alpha lessons');
reset role;
select tests.as_user(tests.u('parent.bravo'), 'aal1');
select is((select count(*)::int from public.enrollments where school_id = tests.s('alpha')), 0, 'bravo parent: no alpha enrollments');
reset role;

select tests.as_anon();
select throws_ok($$ select * from public.timetable_entries $$, '42501', null, 'anon: cannot read lessons');
reset role;

select * from finish();
rollback;
