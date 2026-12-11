-- Fake seed data only. Never real people. Domain example.test is reserved for tests.
-- Every seeded user has the local-only password: Fake-password-123
-- UUIDs: schools 5c000000-...-00000000000N, users 11111111-...-0000000000NN.

-- Schools: different sizes, one suspended, one leaving (CLAUDE.md 9.1).
insert into public.schools (id, name, slug, status, default_locale) values
  ('5c000000-0000-0000-0000-000000000001', 'Alpha Academy (large)', 'alpha', 'active', 'en'),
  ('5c000000-0000-0000-0000-000000000002', 'Bravo Primary', 'bravo', 'active', 'so'),
  ('5c000000-0000-0000-0000-000000000003', 'Charlie Small School', 'charlie', 'active', 'en'),
  ('5c000000-0000-0000-0000-000000000004', 'Delta School (suspended)', 'delta', 'suspended', 'en'),
  ('5c000000-0000-0000-0000-000000000005', 'Echo School (leaving)', 'echo', 'leaving', 'en'),
  -- Foxtrot: a brand-new school with only an admin and no data (Get started card, import PR C).
  ('5c000000-0000-0000-0000-000000000006', 'Foxtrot New School', 'foxtrot', 'active', 'en');
update public.schools set leaving_requested_at = now() - interval '3 days' where slug = 'echo';

-- Users (profiles are created by trigger).
with u(id, email, name) as (values
  ('11111111-0000-0000-0000-000000000001'::uuid, 'super@example.test', 'Sam Super'),
  ('11111111-0000-0000-0000-000000000010', 'admin1.alpha@example.test', 'Amina Admin'),
  ('11111111-0000-0000-0000-000000000011', 'admin2.alpha@example.test', 'Brian Admin'),
  ('11111111-0000-0000-0000-000000000012', 'admin.bravo@example.test', 'Chao Admin'),
  ('11111111-0000-0000-0000-000000000013', 'admin.charlie@example.test', 'Dana Admin'),
  ('11111111-0000-0000-0000-000000000014', 'admin.delta@example.test', 'Eli Admin'),
  ('11111111-0000-0000-0000-000000000015', 'admin.echo@example.test', 'Fay Admin'),
  ('11111111-0000-0000-0000-000000000016', 'admin2.bravo@example.test', 'Zawadi Admin'),
  ('11111111-0000-0000-0000-000000000017', 'admin2.charlie@example.test', 'Rafa Admin'),
  ('11111111-0000-0000-0000-000000000018', 'admin.foxtrot@example.test', 'Tess Admin'),
  ('11111111-0000-0000-0000-000000000020', 'teacher.multi@example.test', 'Grace Teacher'),
  ('11111111-0000-0000-0000-000000000021', 'teacher.viewonly@example.test', 'Hassan Teacher'),
  ('11111111-0000-0000-0000-000000000022', 'teacher.noclass@example.test', 'Ivy Teacher'),
  ('11111111-0000-0000-0000-000000000023', 'teacher.bravo@example.test', 'Jomo Teacher'),
  ('11111111-0000-0000-0000-000000000030', 'parent.many@example.test', 'Kemi Parent'),
  ('11111111-0000-0000-0000-000000000031', 'parent.nochild@example.test', 'Leo Parent'),
  ('11111111-0000-0000-0000-000000000032', 'parent.bravo@example.test', 'Mia Parent'),
  ('11111111-0000-0000-0000-000000000040', 'dual@example.test', 'Nia Dual'),
  ('11111111-0000-0000-0000-000000000050', 'disabled@example.test', 'Omar Disabled'),
  ('11111111-0000-0000-0000-000000000051', 'invited@example.test', 'Pia Invited'),
  ('11111111-0000-0000-0000-000000000060', 'nobody@example.test', 'Quinn Nobody')
), ins as (
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
         extensions.crypt('Fake-password-123', extensions.gen_salt('bf')),
         case when email = 'invited@example.test' then null else now() end,
         '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', name),
         now(), now(), '', '', '', ''
  from u returning id, email
)
insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at, last_sign_in_at)
select gen_random_uuid(), id, id::text, 'email',
       jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), now(), now(), now()
from ins;

update public.profiles set is_super_admin = true where user_id = '11111111-0000-0000-0000-000000000001';

insert into public.memberships (school_id, user_id, role, status) values
  -- Alpha: 2 admins, teachers, parents, a disabled and an invited user
  ('5c000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000010', 'school_admin', 'active'),
  ('5c000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000011', 'school_admin', 'active'),
  ('5c000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000020', 'teacher', 'active'),
  ('5c000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000021', 'teacher', 'active'),
  ('5c000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000022', 'teacher', 'active'),
  ('5c000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000030', 'parent', 'active'),
  ('5c000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000031', 'parent', 'active'),
  ('5c000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000040', 'teacher', 'active'),
  ('5c000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000050', 'teacher', 'disabled'),
  ('5c000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000051', 'teacher', 'invited'),
  -- Bravo: 2 admins (e2e tests enroll MFA separately); the dual user is a parent here
  ('5c000000-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000012', 'school_admin', 'active'),
  ('5c000000-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000016', 'school_admin', 'active'),
  ('5c000000-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000023', 'teacher', 'active'),
  ('5c000000-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000032', 'parent', 'active'),
  ('5c000000-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000040', 'parent', 'active'),
  -- Charlie: 2 admins (students.spec and import.spec each enroll MFA)
  ('5c000000-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000013', 'school_admin', 'active'),
  ('5c000000-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000017', 'school_admin', 'active'),
  ('5c000000-0000-0000-0000-000000000004', '11111111-0000-0000-0000-000000000014', 'school_admin', 'active'),
  ('5c000000-0000-0000-0000-000000000005', '11111111-0000-0000-0000-000000000015', 'school_admin', 'active'),
  ('5c000000-0000-0000-0000-000000000006', '11111111-0000-0000-0000-000000000018', 'school_admin', 'active');

-- Domains (root domain placeholder: localhost; PLATFORM_ROOT_DOMAIN in the app).
insert into public.school_domains (school_id, hostname, kind) values
  ('5c000000-0000-0000-0000-000000000001', 'alpha.localhost', 'subdomain'),
  ('5c000000-0000-0000-0000-000000000002', 'bravo.localhost', 'subdomain'),
  ('5c000000-0000-0000-0000-000000000003', 'charlie.localhost', 'subdomain'),
  ('5c000000-0000-0000-0000-000000000004', 'delta.localhost', 'subdomain'),
  ('5c000000-0000-0000-0000-000000000005', 'echo.localhost', 'subdomain'),
  ('5c000000-0000-0000-0000-000000000006', 'foxtrot.localhost', 'subdomain'),
  ('5c000000-0000-0000-0000-000000000001', 'portal.alpha-academy.example', 'custom'),
  ('5c000000-0000-0000-0000-000000000002', 'bravo-primary.example', 'custom');
-- Alpha's custom domain is verified; Bravo's is still waiting for the DNS check.
update public.school_domains set verified_at = now() where hostname = 'portal.alpha-academy.example';

-- Students (fake names). Alpha is the "large" school; others are small.
insert into public.students (school_id, admission_number, first_name, last_name, date_of_birth, gender)
select '5c000000-0000-0000-0000-000000000001', 'A' || lpad(n::text, 4, '0'),
       (array['Achieng','Baraka','Chebet','Daudi','Esther','Faraji','Halima','Imani','Juma','Kamau'])[1 + n % 10],
       (array['Otieno','Mwangi','Wanjiru','Kiprop','Njeri','Odhiambo','Mutua','Wambui'])[1 + n % 8],
       date '2014-01-01' + (n * 37 % 2500), (array['female','male'])[1 + n % 2]
from generate_series(1, 60) n;
insert into public.students (school_id, admission_number, first_name, last_name, gender)
select '5c000000-0000-0000-0000-000000000002', 'B' || lpad(n::text, 3, '0'),
       (array['Zawadi','Neema','Tumaini','Rehema','Hamisi'])[1 + n % 5], (array['Ali','Hassan','Salim'])[1 + n % 3],
       (array['female','male'])[1 + n % 2]
from generate_series(1, 12) n;
insert into public.students (school_id, admission_number, first_name, last_name)
values ('5c000000-0000-0000-0000-000000000003', 'C001', 'Pendo', 'Kariuki'),
       ('5c000000-0000-0000-0000-000000000005', 'E001', 'Wema', 'Chege');
update public.students set status = 'left' where admission_number = 'A0060';

-- Guardians: parent.many has 2 children in Alpha; parent.nochild has none;
-- parent.bravo and the dual user each have a child in Bravo.
insert into public.student_guardians (school_id, student_id, parent_membership_id, relationship)
select s.school_id, s.id, m.id, rel
from (values ('A0001', 'parent.many', 'mother'), ('A0002', 'parent.many', 'mother'),
             ('B001', 'parent.bravo', 'father'), ('B002', 'dual', 'guardian')) v(adm, who, rel)
join public.students s on s.admission_number = v.adm
join auth.users u on u.email = v.who || '@example.test'
join public.memberships m on m.user_id = u.id and m.school_id = s.school_id and m.role = 'parent';

-- School years: Alpha has an archived 2025 and an active 2026; others only 2026.
insert into public.academic_years (school_id, name, starts_on, ends_on, status)
select id, '2026', date '2026-01-05', date '2026-11-27', 'active' from public.schools where slug in ('alpha', 'bravo', 'charlie', 'echo');
insert into public.academic_years (school_id, name, starts_on, ends_on, status)
values ('5c000000-0000-0000-0000-000000000001', '2025', date '2025-01-06', date '2025-11-28', 'archived');
insert into public.terms (school_id, academic_year_id, number, starts_on, ends_on)
select y.school_id, y.id, t.n,
       make_date(extract(year from y.starts_on)::int, t.sm, t.sd), make_date(extract(year from y.starts_on)::int, t.em, t.ed)
from public.academic_years y
cross join (values (1, 1, 6, 4, 4), (2, 4, 28, 8, 1), (3, 8, 25, 11, 20)) t(n, sm, sd, em, ed);

-- Kenya CBC grade levels and common subjects.
insert into public.grade_levels (school_id, name, sort_order)
select s.id, g.name, g.ord from public.schools s
cross join (values ('PP1', 0), ('PP2', 1), ('Grade 1', 2), ('Grade 2', 3), ('Grade 3', 4), ('Grade 4', 5), ('Grade 5', 6),
                   ('Grade 6', 7), ('Grade 7', 8), ('Grade 8', 9), ('Grade 9', 10)) g(name, ord)
where s.slug in ('alpha', 'bravo', 'charlie', 'echo');
insert into public.subjects (school_id, name, code)
select s.id, sub.name, sub.code from public.schools s
cross join (values ('Mathematics', 'MATH'), ('English', 'ENG'), ('Kiswahili', 'KIS'), ('Science and Technology', 'SCI'),
                   ('Social Studies', 'SST')) sub(name, code)
where s.slug in ('alpha', 'bravo', 'charlie', 'echo');

-- Classes, teacher assignments and enrollments.
insert into public.classes (school_id, academic_year_id, grade_level_id, name)
select y.school_id, y.id, g.id, c.name
from (values ('alpha', '2026', 'Grade 4', 'East'), ('alpha', '2026', 'Grade 4', 'West'), ('alpha', '2026', 'Grade 5', 'East'),
             ('alpha', '2025', 'Grade 3', 'East'), ('bravo', '2026', 'Grade 2', 'Blue'),
             ('echo', '2026', 'Grade 8', 'Green')) c(slug, yr, grade, name)
join public.schools s on s.slug = c.slug
join public.academic_years y on y.school_id = s.id and y.name = c.yr
join public.grade_levels g on g.school_id = s.id and g.name = c.grade;

-- teacher.multi: edit in G4 East (all subjects) and G5 East (Maths) and the archived G3 East;
-- teacher.viewonly: view-only extra access to G4 West; dual: English in G4 West; teacher.noclass: nothing.
insert into public.teacher_assignments (school_id, membership_id, class_id, subject_id, access)
select c.school_id, m.id, c.id, sub.id, a.access
from (values ('teacher.multi', 'Grade 4', 'East', '2026', null, 'edit'), ('teacher.multi', 'Grade 5', 'East', '2026', 'MATH', 'edit'),
             ('teacher.multi', 'Grade 3', 'East', '2025', null, 'edit'),
             ('teacher.viewonly', 'Grade 4', 'West', '2026', null, 'view'), ('dual', 'Grade 4', 'West', '2026', 'ENG', 'edit'),
             ('teacher.bravo', 'Grade 2', 'Blue', '2026', null, 'edit')) a(who, grade, cname, yr, subj, access)
join auth.users u on u.email = a.who || '@example.test'
join public.memberships m on m.user_id = u.id and m.role = 'teacher'
join public.academic_years y on y.school_id = m.school_id and y.name = a.yr
join public.grade_levels g on g.school_id = m.school_id and g.name = a.grade
join public.classes c on c.academic_year_id = y.id and c.grade_level_id = g.id and c.name = a.cname
left join public.subjects sub on sub.school_id = m.school_id and sub.code = a.subj;

insert into public.enrollments (school_id, student_id, class_id, academic_year_id)
select s.school_id, s.id, c.id, c.academic_year_id
from public.students s
join public.classes c on c.school_id = s.school_id
join public.grade_levels g on g.id = c.grade_level_id
join public.academic_years y on y.id = c.academic_year_id
where (s.school_id = '5c000000-0000-0000-0000-000000000001' and s.status = 'active' and (
         (y.name = '2026' and g.name = 'Grade 4' and c.name = 'East' and s.admission_number between 'A0001' and 'A0020')
      or (y.name = '2026' and g.name = 'Grade 4' and c.name = 'West' and s.admission_number between 'A0021' and 'A0040')
      or (y.name = '2026' and g.name = 'Grade 5' and c.name = 'East' and s.admission_number between 'A0041' and 'A0059')
      or (y.name = '2025' and g.name = 'Grade 3' and c.name = 'East' and s.admission_number between 'A0001' and 'A0020')))
   or (s.school_id = '5c000000-0000-0000-0000-000000000002')
   or (s.school_id = '5c000000-0000-0000-0000-000000000005');

-- Timetable: 6 periods per day; a few entries for Alpha G4 East and G5 East, term 1 of 2026.
insert into public.timetable_periods (school_id, name, starts_at, ends_at, sort_order)
select s.id, p.name, p.st::time, p.en::time, p.ord from public.schools s
cross join (values ('P1', '08:00', '08:40', 1), ('P2', '08:40', '09:20', 2), ('P3', '09:40', '10:20', 3),
                   ('P4', '10:20', '11:00', 4), ('P5', '11:30', '12:10', 5), ('P6', '12:10', '12:50', 6)) p(name, st, en, ord)
where s.slug in ('alpha', 'bravo');
insert into public.timetable_entries (school_id, class_id, term_id, weekday, period_id, subject_id, teacher_membership_id, room)
select c.school_id, c.id, t.id, e.wd, p.id, sub.id, m.id, e.room
from (values ('East', 'Grade 4', 1, 'P1', 'MATH', 'teacher.multi', 'R1'), ('East', 'Grade 4', 1, 'P2', 'ENG', 'teacher.multi', 'R1'),
             ('East', 'Grade 5', 1, 'P3', 'MATH', 'teacher.multi', 'R5'), ('West', 'Grade 4', 1, 'P1', 'ENG', 'dual', 'R2'),
             ('West', 'Grade 4', 2, 'P1', 'KIS', null, 'R2')) e(cname, grade, wd, period, subj, who, room)
join public.academic_years y on y.school_id = '5c000000-0000-0000-0000-000000000001' and y.name = '2026'
join public.grade_levels g on g.school_id = y.school_id and g.name = e.grade
join public.classes c on c.academic_year_id = y.id and c.grade_level_id = g.id and c.name = e.cname
join public.terms t on t.academic_year_id = y.id and t.number = 1
join public.timetable_periods p on p.school_id = y.school_id and p.name = e.period
join public.subjects sub on sub.school_id = y.school_id and sub.code = e.subj
left join auth.users u on u.email = e.who || '@example.test'
left join public.memberships m on m.user_id = u.id and m.school_id = y.school_id and m.role = 'teacher';

-- Attendance: 5 school days in the archived 2025 class and 5 days in 2026 for Alpha G4 East.
insert into public.attendance_records (school_id, student_id, class_id, date, status)
select e.school_id, e.student_id, e.class_id, d::date,
       (array['present','present','present','present','late','absent','excused'])[1 + (abs(hashtext(e.student_id::text || d::text)) % 7)]
from public.enrollments e
join public.classes c on c.id = e.class_id
join public.grade_levels g on g.id = c.grade_level_id
join public.academic_years y on y.id = c.academic_year_id
cross join lateral generate_series(
  case when y.name = '2025' then date '2025-03-03' else date '2026-03-02' end,
  case when y.name = '2025' then date '2025-03-07' else date '2026-03-06' end, interval '1 day') d
where e.school_id = '5c000000-0000-0000-0000-000000000001'
  and ((y.name = '2025') or (g.name = 'Grade 4' and c.name = 'East'));

-- Assessments and results: Maths in Alpha G4 East (2026 term 1) and in the archived 2025 class.
insert into public.assessments (school_id, class_id, subject_id, term_id, title, date)
select c.school_id, c.id, sub.id, t.id, a.title, a.d::date
from (values ('2026', 'Grade 4', 'Mid-term Maths', '2026-03-05'), ('2025', 'Grade 3', 'End-term Maths', '2025-03-28')) a(yr, grade, title, d)
join public.academic_years y on y.school_id = '5c000000-0000-0000-0000-000000000001' and y.name = a.yr
join public.grade_levels g on g.school_id = y.school_id and g.name = a.grade
join public.classes c on c.academic_year_id = y.id and c.grade_level_id = g.id and c.name = 'East'
join public.terms t on t.academic_year_id = y.id and t.number = 1
join public.subjects sub on sub.school_id = y.school_id and sub.code = 'MATH';
insert into public.assessment_results (school_id, assessment_id, student_id, grading_level_id, score)
select a.school_id, a.id, e.student_id, l.id, 40 + (abs(hashtext(e.student_id::text || a.id::text)) % 60)
from public.assessments a
join public.enrollments e on e.class_id = a.class_id
join public.grading_scales gs on gs.school_id = a.school_id and gs.is_default
join public.grading_levels l on l.scale_id = gs.id
  and l.code = (array['EE','ME','ME','AE','BE'])[1 + (abs(hashtext(e.student_id::text)) % 5)];

-- Report cards: Alpha 2026 term 1 (A0001 published with a PDF, A0002 draft) and a published card in archived 2025.
insert into public.report_cards (school_id, student_id, term_id, status, teacher_comment, pdf_path)
select s.school_id, s.id, t.id, r.status, r.comment,
       case when r.pdf then s.school_id::text || '/' || s.id::text || '.pdf' end
from (values ('A0001', '2026', 'published', 'Works hard and helps others.', true),
             ('A0002', '2026', 'draft', 'Good progress in reading.', false),
             ('A0001', '2025', 'published', 'A good year.', false)) r(adm, yr, status, comment, pdf)
join public.students s on s.admission_number = r.adm
join public.academic_years y on y.school_id = s.school_id and y.name = r.yr
join public.terms t on t.academic_year_id = y.id and t.number = 1;
-- Bravo: a draft card (B001, 2026 term 1) that the publish test turns into a PDF.
insert into public.report_cards (school_id, student_id, term_id, status, teacher_comment)
select s.school_id, s.id, t.id, 'draft', 'Anajitahidi sana darasani.'
from public.students s
join public.academic_years y on y.school_id = s.school_id and y.name = '2026'
join public.terms t on t.academic_year_id = y.id and t.number = 1
where s.admission_number = 'B001';

-- Golf: a small English school for the timetable editor e2e test (its own admin, so the MFA
-- enrollment there does not clash with other specs). No lesson times: the test adds them.
insert into public.schools (id, name, slug, status, default_locale) values
  ('5c000000-0000-0000-0000-000000000007', 'Golf Timetable School', 'golf', 'active', 'en');
insert into public.school_domains (school_id, hostname, kind) values
  ('5c000000-0000-0000-0000-000000000007', 'golf.localhost', 'subdomain');
with u(id, email, name) as (values
  ('11111111-0000-0000-0000-000000000070'::uuid, 'admin.golf@example.test', 'Gita Admin'),
  ('11111111-0000-0000-0000-000000000071', 'teacher.golf@example.test', 'Tomas Teacher'),
  ('11111111-0000-0000-0000-000000000072', 'teacher2.golf@example.test', 'Uma Teacher')
), ins as (
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
         extensions.crypt('Fake-password-123', extensions.gen_salt('bf')), now(),
         '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', name),
         now(), now(), '', '', '', ''
  from u returning id, email
)
insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at, last_sign_in_at)
select gen_random_uuid(), id, id::text, 'email',
       jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), now(), now(), now()
from ins;
insert into public.memberships (school_id, user_id, role, status) values
  ('5c000000-0000-0000-0000-000000000007', '11111111-0000-0000-0000-000000000070', 'school_admin', 'active'),
  ('5c000000-0000-0000-0000-000000000007', '11111111-0000-0000-0000-000000000071', 'teacher', 'active'),
  ('5c000000-0000-0000-0000-000000000007', '11111111-0000-0000-0000-000000000072', 'teacher', 'active');
insert into public.academic_years (school_id, name, starts_on, ends_on, status) values
  ('5c000000-0000-0000-0000-000000000007', '2026', date '2026-01-05', date '2026-12-31', 'active'),
  ('5c000000-0000-0000-0000-000000000007', '2025', date '2025-01-06', date '2025-11-28', 'archived');
insert into public.terms (school_id, academic_year_id, number, starts_on, ends_on)
select y.school_id, y.id, t.n, make_date(extract(year from y.starts_on)::int, t.sm, t.sd),
       make_date(extract(year from y.starts_on)::int, t.em, t.ed)
from public.academic_years y
cross join (values (1, 1, 6, 4, 4), (2, 4, 28, 8, 1), (3, 8, 25, 12, 31)) t(n, sm, sd, em, ed)
where y.school_id = '5c000000-0000-0000-0000-000000000007';
insert into public.grade_levels (school_id, name, sort_order) values
  ('5c000000-0000-0000-0000-000000000007', 'Grade 6', 7);
insert into public.subjects (school_id, name, code) values
  ('5c000000-0000-0000-0000-000000000007', 'Mathematics', 'MATH'),
  ('5c000000-0000-0000-0000-000000000007', 'English', 'ENG');
insert into public.classes (school_id, academic_year_id, grade_level_id, name)
select y.school_id, y.id, g.id, c.name
from (values ('2026', 'North'), ('2026', 'South'), ('2025', 'Old')) c(yr, name)
join public.academic_years y on y.school_id = '5c000000-0000-0000-0000-000000000007' and y.name = c.yr
join public.grade_levels g on g.school_id = y.school_id and g.name = 'Grade 6';
