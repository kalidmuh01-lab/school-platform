-- Small load test seed (CI only, local database, fake data). Owner step 6, 2026-12-03.
-- 50 schools x 1,000 students = 50,000 students, 20 classes per school (50 students each),
-- one active year, 40 school days of attendance per student (2,000,000 rows).
-- Never run against staging or production: the CI job runs it on the local Supabase only.
-- Users: load admin (school_admin of load-01) and load teacher (class 1 of load-01), password not usable.

\set ON_ERROR_STOP on

begin;

insert into public.schools (id, name, slug, status, default_locale)
select ('1d000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'Load School ' || n, 'load-' || lpad(n::text, 2, '0'), 'active', 'en'
from generate_series(1, 50) n;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
values
  ('00000000-0000-0000-0000-000000000000', '1d000000-0000-0000-0000-0000000000a1', 'authenticated', 'authenticated',
   'load.admin@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Load Admin"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '1d000000-0000-0000-0000-0000000000a2', 'authenticated', 'authenticated',
   'load.teacher@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Load Teacher"}', now(), now(), '', '', '', '');

insert into public.memberships (school_id, user_id, role, status) values
  ('1d000000-0000-0000-0000-000000000001', '1d000000-0000-0000-0000-0000000000a1', 'school_admin', 'active'),
  ('1d000000-0000-0000-0000-000000000001', '1d000000-0000-0000-0000-0000000000a2', 'teacher', 'active');

insert into public.academic_years (school_id, name, starts_on, ends_on, status)
select id, '2026', date '2026-01-05', date '2026-11-27', 'active' from public.schools where slug like 'load-%';

insert into public.grade_levels (school_id, name, sort_order)
select s.id, 'Grade ' || g, g from public.schools s cross join generate_series(1, 10) g where s.slug like 'load-%';

insert into public.classes (school_id, academic_year_id, grade_level_id, name)
select y.school_id, y.id, g.id, c.name
from public.academic_years y
join public.schools s on s.id = y.school_id and s.slug like 'load-%'
join public.grade_levels g on g.school_id = y.school_id
cross join (values ('East'), ('West')) c(name);

-- Bulk tables: audit and helper triggers off (this is a fake load seed, values are set directly).
set local session_replication_role = replica;

insert into public.students (school_id, admission_number, first_name, last_name, date_of_birth, gender)
select s.id, 'L' || lpad(n::text, 5, '0'),
       (array['Amani','Baraka','Chiku','Daudi','Eshe','Faraji','Gathoni','Hamisi','Imani','Jabari'])[1 + n % 10],
       (array['Kamau','Otieno','Wanjiru','Mwangi','Achieng','Kiprop','Njeri','Omondi','Mutua','Chebet'])[1 + (n / 10) % 10] || ' ' || n,
       date '2012-01-01' + (n % 2000), (array['female','male'])[1 + n % 2]
from public.schools s cross join generate_series(1, 1000) n
where s.slug like 'load-%';

-- 50 students per class, in admission-number order.
with c as (
  select c.id, c.school_id, c.academic_year_id,
         row_number() over (partition by c.school_id order by g.sort_order, c.name) - 1 as idx
  from public.classes c join public.grade_levels g on g.id = c.grade_level_id
  join public.schools s on s.id = c.school_id and s.slug like 'load-%'
), st as (
  select st.id, st.school_id, (substr(st.admission_number, 2)::int - 1) / 50 as idx
  from public.students st join public.schools s on s.id = st.school_id and s.slug like 'load-%'
)
insert into public.enrollments (school_id, student_id, class_id, academic_year_id)
select st.school_id, st.id, c.id, c.academic_year_id from st join c on c.school_id = st.school_id and c.idx = st.idx;

-- 40 school days (weekdays from 2026-02-02).
insert into public.attendance_records (school_id, student_id, class_id, date, status)
select e.school_id, e.student_id, e.class_id, d.day,
       (array['present','present','present','present','late','absent','excused'])[1 + (abs(hashtext(e.student_id::text || d.day::text)) % 7)]
from public.enrollments e
join public.schools s on s.id = e.school_id and s.slug like 'load-%'
cross join (select day::date from generate_series(date '2026-02-02', date '2026-03-27', interval '1 day') day
            where extract(isodow from day) < 6) d;

set local session_replication_role = origin;

-- The load teacher teaches the first class of load-01 (edit, all subjects).
insert into public.teacher_assignments (school_id, membership_id, class_id, subject_id, access)
select c.school_id, m.id, c.id, null, 'edit'
from public.classes c
join public.grade_levels g on g.id = c.grade_level_id and g.sort_order = 1
join public.memberships m on m.school_id = c.school_id and m.user_id = '1d000000-0000-0000-0000-0000000000a2'
where c.school_id = '1d000000-0000-0000-0000-000000000001' and c.name = 'East';

commit;

analyze public.students;
analyze public.enrollments;
analyze public.attendance_records;
analyze public.classes;
analyze public.memberships;

select (select count(*) from public.students s join public.schools sc on sc.id = s.school_id where sc.slug like 'load-%') as students,
       (select count(*) from public.enrollments e join public.schools sc on sc.id = e.school_id where sc.slug like 'load-%') as enrollments,
       (select count(*) from public.attendance_records a join public.schools sc on sc.id = a.school_id where sc.slug like 'load-%') as attendance;
