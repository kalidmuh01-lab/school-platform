-- Step 7.3: schools in leaving status are permanently deleted 30 days after leaving_requested_at.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- Echo (leaving) gets an archived year with data, so the job must get past the archived-year guard.
update public.academic_years set status = 'archived' where school_id = tests.s('echo');
insert into public.attendance_records (school_id, student_id, class_id, date, status)
select e.school_id, e.student_id, e.class_id, date '2026-03-02', 'present'
from public.enrollments e where e.school_id = tests.s('echo') limit 1
on conflict do nothing;

-- Not due yet (seed: 3 days ago).
select is((select count(*)::int from public.school_deletion_due()), 0, 'leaving 3 days ago: not due');
select is(public.purge_school(tests.s('echo')), false, 'purge refuses a school that is not due');
select ok(exists (select 1 from public.schools where slug = 'echo'), 'echo still exists');

-- 29 days: still not due. 30 days and a minute: due.
update public.schools set leaving_requested_at = now() - interval '29 days' where slug = 'echo';
select is((select count(*)::int from public.school_deletion_due()), 0, 'leaving 29 days ago: not due');
update public.schools set leaving_requested_at = now() - interval '30 days 1 minute' where slug = 'echo';
select is((select array_agg(slug) from public.school_deletion_due()), array['echo'], 'leaving 30 days ago: due');

-- An active school with an old leaving date (owner took it back) is never due.
update public.schools set leaving_requested_at = now() - interval '90 days' where slug = 'alpha';
select ok(not exists (select 1 from public.school_deletion_due() d where d.slug = 'alpha'), 'active school with old leaving date: not due');
select is(public.purge_school(tests.s('alpha')), false, 'purge refuses an active school');
update public.schools set leaving_requested_at = null where slug = 'alpha';

-- API roles cannot see or run the job.
select tests.as_user(tests.u('admin.echo'), 'aal2');
select throws_ok($$ select * from public.school_deletion_due() $$, '42501', null, 'school admin: cannot list due schools');
select throws_ok($$ select public.purge_school(tests.s('echo')) $$, '42501', null, 'school admin: cannot purge');
reset role;
set local role anon;
select throws_ok($$ select public.purge_school(tests.s('echo')) $$, '42501', null, 'anon: cannot purge');
reset role;
select ok(not has_function_privilege('authenticated', 'public.purge_school(uuid)', 'execute') and not has_function_privilege('authenticated', 'private.purge_school(uuid)', 'execute'), 'authenticated has no execute on purge_school (public or private)');
select ok(has_function_privilege('service_role', 'public.purge_school(uuid)', 'execute'), 'service_role may run purge_school');

-- Run the job.
create temp table before_counts as
select (select count(*) from public.students where school_id <> tests.s('echo')) as other_students,
       (select count(*) from public.memberships where school_id <> tests.s('echo')) as other_members;
select is(public.purge_school(tests.s('echo')), true, 'due school: purged');
select ok(not exists (select 1 from public.schools where id = tests.s('echo')), 'school row is gone');
select is((select count(*)::int from public.students where school_id = '5c000000-0000-0000-0000-000000000005'), 0, 'students gone');
select is((select count(*)::int from public.attendance_records where school_id = '5c000000-0000-0000-0000-000000000005')
          + (select count(*)::int from public.academic_years where school_id = '5c000000-0000-0000-0000-000000000005')
          + (select count(*)::int from public.memberships where school_id = '5c000000-0000-0000-0000-000000000005')
          + (select count(*)::int from public.school_domains where school_id = '5c000000-0000-0000-0000-000000000005'), 0,
          'archived year, attendance, members and domains gone');
select is((select count(*)::int from public.audit_log where school_id = '5c000000-0000-0000-0000-000000000005'), 0, 'school audit log gone');
select ok(exists (select 1 from public.audit_log where school_id is null and action = 'school_purged'
                  and record_id = '5c000000-0000-0000-0000-000000000005'), 'platform audit row records the purge');
select ok((select other_students = (select count(*) from public.students)
             and other_members = (select count(*) from public.memberships) from before_counts),
          'other schools untouched');

select * from finish();
rollback;
