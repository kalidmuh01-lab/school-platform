-- Step 6.1: report cards and the report-cards storage bucket.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

create temp table k as
select (select r.id from public.report_cards r join public.students s on s.id = r.student_id join public.terms t on t.id = r.term_id
        join public.academic_years y on y.id = t.academic_year_id where s.admission_number = 'A0001' and y.name = '2026') pub,
       (select r.id from public.report_cards r join public.students s on s.id = r.student_id where s.admission_number = 'A0002') draft,
       (select r.id from public.report_cards r join public.students s on s.id = r.student_id join public.terms t on t.id = r.term_id
        join public.academic_years y on y.id = t.academic_year_id where s.admission_number = 'A0001' and y.name = '2025') old,
       (select r.pdf_path from public.report_cards r join public.students s on s.id = r.student_id join public.terms t on t.id = r.term_id
        join public.academic_years y on y.id = t.academic_year_id where s.admission_number = 'A0001' and y.name = '2026') pdf,
       (select t.id from public.terms t join public.academic_years y on y.id = t.academic_year_id
        where y.school_id = tests.s('alpha') and y.name = '2026' and t.number = 1) t1,
       (select t.id from public.terms t join public.academic_years y on y.id = t.academic_year_id
        where y.school_id = tests.s('alpha') and y.name = '2026' and t.number = 2) t2,
       (select id from public.students where admission_number = 'A0003') a3,
       (select id from public.students where admission_number = 'A0001') a1,
       (select id from public.students where admission_number = 'A0030') a30;
grant select on k to public;

-- Fake PDF objects (paths only) for the storage policies.
insert into storage.objects (bucket_id, name) values ('report-cards', (select pdf from k)),
  ('report-cards', tests.s('alpha')::text || '/00000000-0000-0000-0000-00000000dead.pdf');

select ok((select not public from storage.buckets where id = 'report-cards'), 'report-cards bucket is private');

-- parents
select tests.as_user(tests.u('parent.many'), 'aal1');
select ok(exists (select 1 from public.report_cards where id = (select pub from k)), 'parent: sees a published card of own child');
select is((select count(*)::int from public.report_cards where status = 'draft'), 0, 'parent: never sees drafts');
select is((select count(*)::int from storage.objects where bucket_id = 'report-cards' and name = (select pdf from k)), 1, 'parent: can read own child''s published PDF');
select is((select count(*)::int from storage.objects where bucket_id = 'report-cards' and name like '%dead.pdf'), 0, 'parent: cannot read a PDF no visible card points to');
select is(tests.affected($q$update public.report_cards set teacher_comment = 'x'$q$), 0, 'parent: cannot change cards');
select lives_ok($$ select public.log_view('report_cards', (select pub from k)) $$, 'parent: viewing a card is audited');
reset role;
select tests.as_user(tests.u('parent.bravo'), 'aal1');
select is((select count(*)::int from public.report_cards), 0, 'parent of another school: sees no cards');
select is((select count(*)::int from storage.objects where bucket_id = 'report-cards'), 0, 'parent of another school: sees no PDFs');
reset role;

-- teachers (teacher.multi edits G4 East; teacher.viewonly only views G4 West)
select tests.as_user(tests.u('teacher.multi'), 'aal1');
select ok(exists (select 1 from public.report_cards where id = (select draft from k)), 'teacher: sees drafts of own class');
select is(tests.affected($q$update public.report_cards set teacher_comment = 'Reads well.' where id = (select draft from k)$q$), 1, 'teacher: edits a draft comment');
select lives_ok($$ insert into public.report_cards (school_id, student_id, term_id) values (tests.s('alpha'), (select a3 from k), (select t1 from k)) $$, 'teacher: creates a draft for own student');
select throws_ok($$ update public.report_cards set status = 'published' where id = (select draft from k) $$, '42501', null, 'teacher: cannot publish');
select is(tests.affected($q$update public.report_cards set teacher_comment = 'changed' where id = (select pub from k)$q$), 0, 'teacher: cannot change a published card');
select throws_ok($$ insert into public.report_cards (school_id, student_id, term_id) values (tests.s('alpha'), (select a1 from k), (select t1 from k)) $$, '23505', null, 'one card per student per term');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('report-cards', tests.s('alpha')::text || '/00000000-0000-0000-0000-000000000001.pdf') $$, '42501', null, 'teacher: cannot upload PDFs');
reset role;
select tests.as_user(tests.u('teacher.viewonly'), 'aal1');
select is((select count(*)::int from public.report_cards where id in ((select pub from k), (select draft from k))), 0, 'teacher of another class: sees no G4 East cards');
reset role;

-- admins
select tests.as_user(tests.u('admin1.alpha'), 'aal2');
select is(tests.affected($q$update public.report_cards set status = 'published' where id = (select draft from k)$q$), 1, 'admin with MFA: publishes');
select ok((select published_at is not null from public.report_cards where id = (select draft from k)), 'publishing sets published_at');
select throws_ok($$ update public.report_cards set teacher_comment = 'x' where id = (select old from k) $$, '42501', null, 'archived year cards are read only');
select throws_ok($$ update public.report_cards set pdf_path = tests.s('bravo')::text || '/00000000-0000-0000-0000-000000000001.pdf' where id = (select draft from k) $$, '23514', null, 'PDF path must be in the own school folder');
reset role;
select tests.as_user(tests.u('admin1.alpha'), 'aal1');
select is(tests.affected($q$update public.report_cards set status = 'draft' where id = (select pub from k)$q$), 0, 'admin without MFA: cannot unpublish');
reset role;
select tests.as_user(tests.u('admin.bravo'), 'aal2');
select throws_ok($$ insert into public.report_cards (school_id, student_id, term_id, status) values (tests.s('alpha'), (select a30 from k), (select t2 from k), 'draft') $$, '42501', null, 'admin of another school: cannot add a card in Alpha');
reset role;
select tests.as_user(tests.u('super'), 'aal2');
select is((select count(*)::int from public.report_cards), 0, 'super admin: does not read report cards');
reset role;

select * from finish();
rollback;
