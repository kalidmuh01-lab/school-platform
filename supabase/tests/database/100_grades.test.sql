-- Step 5.1: grading scales, assessments, results.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

create temp table k as
select (select id from public.assessments where title = 'Mid-term Maths') mid,
       (select id from public.assessments where title = 'End-term Maths') old,
       (select class_id from public.assessments where title = 'Mid-term Maths') g4e,
       (select term_id from public.assessments where title = 'Mid-term Maths') t1,
       (select id from public.subjects where school_id = tests.s('alpha') and code = 'ENG') eng,
       (select id from public.subjects where school_id = tests.s('alpha') and code = 'MATH') math,
       (select c.id from public.classes c join public.academic_years y on y.id = c.academic_year_id join public.grade_levels g on g.id = c.grade_level_id
        where c.school_id = tests.s('alpha') and y.name = '2026' and g.name = 'Grade 5') g5e,
       (select id from public.students where admission_number = 'A0007') a7,
       (select id from public.students where admission_number = 'A0030') a30,
       (select l.id from public.grading_levels l where l.school_id = tests.s('alpha') and l.code = 'EE') ee,
       (select l.id from public.grading_levels l where l.school_id = tests.s('bravo') and l.code = 'EE') bravo_ee;
grant select on k to public;

select is((select count(*)::int from public.grading_levels l join public.grading_scales s on s.id = l.scale_id
           where s.school_id = tests.s('charlie') and s.is_default), 4, 'every school has the default CBC scale (4 levels)');

-- teacher.multi: all subjects in G4 East, Maths only in G5 East
select tests.as_user(tests.u('teacher.multi'), 'aal1');
select ok((select count(*) from public.assessment_results where assessment_id = (select mid from k)) = 20, 'teacher: sees results of own class');
select lives_ok($$ insert into public.assessments (school_id, class_id, subject_id, term_id, title, date)
  values (tests.s('alpha'), (select g4e from k), (select eng from k), (select t1 from k), 'Reading test', '2026-03-10') $$, 'teacher: creates an assessment in own class');
select lives_ok($$ insert into public.assessments (school_id, class_id, subject_id, term_id, title, date)
  values (tests.s('alpha'), (select g5e from k), (select math from k), (select t1 from k), 'G5 Maths', '2026-03-10') $$, 'teacher: creates a Maths assessment in G5');
select throws_ok($$ insert into public.assessments (school_id, class_id, subject_id, term_id, title, date)
  values (tests.s('alpha'), (select g5e from k), (select eng from k), (select t1 from k), 'G5 English', '2026-03-10') $$, '42501', null, 'teacher: cannot create English in G5 (Maths only)');
select is(tests.affected($q$update public.assessment_results set grading_level_id = (select ee from k) where assessment_id = (select mid from k) and student_id = (select a7 from k)$q$), 1, 'teacher: changes a grade');
select is((select entered_by from public.assessment_results where assessment_id = (select mid from k) and student_id = (select a7 from k)), tests.u('teacher.multi'), 'entered_by is the real caller');
select throws_ok($$ insert into public.assessment_results (school_id, assessment_id, student_id, grading_level_id)
  values (tests.s('alpha'), (select mid from k), (select a30 from k), (select ee from k)) $$, '23514', null, 'cannot grade a student outside the class');
select throws_ok($$ update public.assessment_results set grading_level_id = (select bravo_ee from k) where assessment_id = (select mid from k) $$, '23503', null, 'cannot use another school''s grading level');
select throws_ok($$ update public.assessment_results set score = 101 where assessment_id = (select mid from k) and student_id = (select a7 from k) $$, '23514', null, 'score is 0-100');
select throws_ok($$ update public.assessment_results set score = 50 where assessment_id = (select old from k) $$, '42501', null, 'archived year results are read only');
select throws_ok($$ insert into public.grading_levels (school_id, scale_id, code, label_en, label_so, sort_order)
  values (tests.s('alpha'), (select scale_id from public.grading_levels where id = (select ee from k)), 'X', 'X', 'X', 9) $$, '42501', null, 'teacher: cannot change the grading scale');
reset role;

-- view-only teacher, other teacher
select tests.as_user(tests.u('teacher.viewonly'), 'aal1');
select is((select count(*)::int from public.assessment_results), 0, 'view-only teacher of G4 West: sees no G4 East results');
reset role;

-- parent
select tests.as_user(tests.u('parent.many'), 'aal1');
select is((select count(*)::int from public.assessment_results r join public.students s on s.id = r.student_id
           where s.admission_number not in ('A0001', 'A0002')), 0, 'parent: sees only own children''s results');
select ok((select count(*) from public.assessment_results) >= 2, 'parent: sees own children''s results');
select is(tests.affected($q$update public.assessment_results set score = 100$q$), 0, 'parent: cannot change grades');
reset role;

-- admins
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select lives_ok($$ insert into public.grading_levels (school_id, scale_id, code, label_en, label_so, sort_order)
  values (tests.s('alpha'), (select scale_id from public.grading_levels where id = (select ee from k)), 'NA', 'Not assessed', 'Haijatathminiwa', 9) $$, 'admin: adjusts the scale');
reset role;
select tests.as_user(tests.u('admin1.alpha'), 'aal1');
select is(tests.affected($q$update public.assessment_results set score = 1$q$), 0, 'admin without MFA: cannot change grades');
reset role;
select tests.as_user(tests.u('admin.bravo'), 'aal2');
select is((select count(*)::int from public.assessment_results), 0, 'admin bravo: sees no alpha results');
reset role;
select tests.as_user(tests.u('super'), 'aal2');
select is((select count(*)::int from public.assessment_results), 0, 'super admin: does not read grades');
reset role;

select * from finish();
rollback;
