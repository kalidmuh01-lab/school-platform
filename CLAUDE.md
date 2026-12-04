# School Management System: Build Instructions

Read this whole file before writing any code. It is the contract for this project.

## 1. What we are building

A multi-school management platform, Kenya first. One platform, many schools. Each school sees only its own data.

Version 1 scope:

1. Schools, logins and roles
2. Student records
3. Teacher records
4. Subjects and classes
5. Timetable
6. Attendance
7. Grades (competency-based)
8. Parent view (read only) and report cards (PDF)
9. Audit log and backups

Not in version 1: pricing and billing, messaging, school fees, M-Pesa, SMS, countries other than Kenya.

## 2. Rule number one: security

Security comes before every feature. A paying school's data must never leak to another school. In a previous project, server routes used the service role key and silently bypassed RLS. That must never happen here.

Non-negotiable rules:

1. **RLS on every table, deny by default.** Every table in `public` has `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`. No policy means no access.
2. **Every tenant table has `school_id uuid not null`** with a foreign key to `schools`. The only exceptions are `schools` and `profiles`, and they have their own strict policies.
3. **The school is never trusted from the client.** Access is decided by the user's row in `memberships`, checked inside RLS. A `school_id` sent from the browser, a URL, a form field or the Host header is never proof of access.
4. **Server code always uses the user's own session.** Every server component, route handler and server action uses the Supabase server client created from the request cookies. RLS always applies.
5. **The service role key exists in one place only:** `src/server/privileged/`. Nothing else may import it. Each privileged function must first check the caller's permission using the caller's own session (through RLS or a `security definer` check function), then do the smallest possible action, then write an audit log row.
6. **Never expose secrets to the browser.** No secret in any `NEXT_PUBLIC_` variable. The service role key is only read on the server.
7. **Admins use two-factor login.** Super admin and school admin accounts must have MFA (Supabase Auth TOTP). Admin write policies require `aal2` in the JWT.
8. **Archived school years are read only.** Write policies and triggers reject changes to rows in an archived year.
9. **Security definer functions** always set `search_path = ''`, use fully qualified names, and live in a private schema not exposed by the API.
10. **Automated guards fail the build** (see section 9). If a new table, policy or file breaks a rule, the pull request cannot be merged.

If a feature cannot be built without breaking one of these rules, stop and write the problem in the pull request description. Do not work around it.

## 3. Stack

- Next.js (App Router), TypeScript in strict mode, Tailwind CSS
- Supabase: PostgreSQL, Auth, Storage, backups
- Hosting: Vercel
- No other outside services or companies. Open source libraries are fine. PDFs are generated inside the app (for example with `@react-pdf/renderer` on the server).
- Languages: English (main) and Swahili. Every user-facing string goes through the translation files. Both files must always have the same keys.
- One responsive website. Mobile first, light pages for slow connections. Larger screens get wider tables.

## 4. Environments and secrets

- The build environment uses a **separate Supabase test account and project with fake data only**. It has no access to production.
- The owner will share the test account login during setup. Never write passwords, keys or tokens into any file, commit, pull request, log or test output. Use `.env.local`, which is in `.gitignore`.
- Commit a `.env.example` with variable names and no values:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` (server only, used only in `src/server/privileged/`)
  - `PLATFORM_ROOT_DOMAIN` (the platform name and domain are not decided yet, so use this placeholder everywhere)
- Never use real student or teacher data. All seed and test data is fake.

## 5. Schools, domains and accounts

- Only the super admin creates schools. There is no public sign-up for schools.
- Every school must have a domain. Each school gets a subdomain right away: `{slug}.{PLATFORM_ROOT_DOMAIN}`. The super admin works on `admin.{PLATFORM_ROOT_DOMAIN}`.
- A school can add its own domain later. It stays inactive until the school proves ownership with a DNS TXT record containing a token we generate.
- Middleware reads the Host header, looks up `school_domains`, and passes the school to the UI. This is only for routing and branding. It is not authorization.
- After login, the app checks that the user has an active membership in the school of that domain. If not, sign the user out and show a clear message. RLS must also block the data even if this check were missing.
- Accounts by invitation only:
  1. Super admin creates the school and invites its admin (1 or 2 per school) by email.
  2. School admins invite teachers and parents.
  3. Everyone sets their own password from the invite link (Supabase Auth email).
  4. Each parent is linked to their own children.
- One person can have different roles in different schools, for example a teacher in one school and a parent in another. Memberships are per school.

## 6. Roles and access

| Role | Can do |
|---|---|
| Super admin | Create schools and domains, invite school admins, suspend schools, see every school. Only through privileged functions, always audited. |
| School admin | Manage their own school: teachers, students, parents, subjects, classes, timetable, terms, grading settings, year-end promotion, data export. |
| Teacher | Only classes the admin assigns them. One teacher can have many classes. The admin can grant extra access (edit or view only) to other classes, for example a head of department. Takes attendance and enters grades in classes where they have edit access. |
| Parent | View only: their own children's timetable, attendance, grades and published report cards. |

Students do not get a login.

## 7. Data model (starting point)

All tenant tables have `id uuid primary key`, `school_id uuid not null`, `created_at`, `updated_at`, and an index that starts with `school_id`.

- `schools`: name, slug (unique), status (active, suspended, leaving, deleted), country_code, default_locale, logo_path, leaving_requested_at
- `school_domains`: hostname (unique), kind (subdomain, custom), verification_token, verified_at
- `profiles`: user_id (references auth.users), full_name, phone, is_super_admin (can only be set by SQL or a privileged function)
- `memberships`: user_id, role (school_admin, teacher, parent), status (invited, active, disabled); unique per school, user and role
- `academic_years`: name, starts_on, ends_on, status (active, archived)
- `terms`: academic_year_id, number (1 to 3 by default), starts_on, ends_on
- `grade_levels`: name, sort_order (configurable per school)
- `classes`: academic_year_id, grade_level_id, name or stream
- `subjects`: name, code
- `teacher_assignments`: membership_id, class_id, subject_id (nullable), access (edit, view)
- `students`: admission_number (unique per school), first_name, last_name, date_of_birth, gender, status (active, graduated, left)
- `enrollments`: student_id, class_id, academic_year_id
- `student_guardians`: student_id, parent_membership_id, relationship
- `timetable_periods`: name, starts_at, ends_at, sort_order
- `timetable_entries`: class_id, term_id, weekday, period_id, subject_id, teacher_membership_id, room
- `attendance_records`: student_id, class_id, date, status (present, absent, late, excused), note, recorded_by; unique per student and date
- `grading_scales` and `grading_levels`: code, label_en, label_sw, sort_order. Default Kenya scale with four levels: EE Exceeding Expectations, ME Meeting Expectations, AE Approaching Expectations, BE Below Expectations. Each school can change it.
- `assessments`: class_id, subject_id, term_id, title, date
- `assessment_results`: assessment_id, student_id, grading_level_id, optional score, comment, entered_by
- `report_cards`: student_id, term_id, status (draft, published), teacher_comment, published_at, pdf_path
- `audit_log`: actor_user_id, action, table_name, record_id, details, created_at. Append only: no update or delete policy for anyone.
- `data_exports`: requested_by, status, file_path

RLS helper functions live in a private schema, for example:

- `private.is_super_admin()`
- `private.has_role(school_id, roles[])`
- `private.teacher_can(class_id, access)`
- `private.is_guardian_of(student_id)`

Write policies with `(select auth.uid())` so Postgres evaluates it once per query. Index every column used inside a policy.

Storage: one bucket per purpose (logos, report cards, exports). Object paths start with `{school_id}/`. Storage policies check the membership the same way as table policies.

## 8. Feature rules

- **Report cards:** one per term per student. Kenya competency-based format by default, with the four levels, a short teacher comment and the school logo. Parents can view and download the PDF once it is published. Each school can adjust the format later through settings.
- **Year end:** the admin clicks one button to move all students up one grade level into the new academic year. Final-grade students become graduated. The old year is archived and read only. The action shows a preview first and is fully audited.
- **School leaving:** the admin can export all school data (CSV files in a zip, plus report card PDFs). The school is then marked leaving, and all of its data and files are permanently deleted 30 days later by a scheduled job.
- **Audit log:** record every create, update and delete, every login, and every view of a student's record, grades or report card.
- **Backups:** Supabase daily backups. Document the restore steps and test a restore once before launch.

## 9. Testing: write tests first

For every feature, write the failing tests first, then the code. Test many schools, many roles and many ways in, not one happy path. Test both from the inside (white box) and from the outside (black box).

### 9.1 Seed data (fake only)

`supabase/seed.sql` (or a seed script) must create at least:

- 5 schools of different sizes, including one suspended school and one school in leaving status
- 2 school admins in one school and 1 in another
- A teacher with several classes, a teacher with view-only extra access, and a teacher with no classes
- Parents with several children in different classes, and a parent with no children linked
- One person who is a teacher in school A and a parent in school B
- One archived academic year with grades and attendance
- A disabled user and an invited user who never accepted

### 9.2 White-box tests (database and code)

Run with `supabase test db` (pgTAP) and Vitest.

1. **RLS coverage guard:** for every table in `public`, assert RLS is enabled and forced, the table has `school_id` (unless whitelisted), and it has an index starting with `school_id`. A new table without these fails the build.
2. **RLS access matrix:** for every table, every role (anonymous, super admin, school admin, teacher with edit, teacher with view, teacher without access, parent, parent of another child, disabled user) and every operation (select, insert, update, delete), assert the expected allow or deny, for both the user's own school and another school.
3. **Cross-school attacks in SQL:** insert or update a row with another school's `school_id`, move a row to another school, link a parent to a child in another school, assign a teacher to a class in another school. All must fail.
4. **Archived year:** every write to an archived year fails.
5. **Audit log:** cannot be updated or deleted by any role.
6. **MFA:** admin writes fail without `aal2`.
7. **Unit tests:** grading, promotion logic, term dates, permission helpers, and translation key parity between English and Swahili.
8. **Property tests** (fast-check): random role, school and record combinations against the access matrix.

### 9.3 Black-box tests (from the outside)

Run with Playwright against the running app, using several school subdomains (for example `school-a.localhost` and `school-b.localhost`). Test on a phone size and a desktop size.

1. Each role's main journeys work in English and Swahili.
2. Change IDs in URLs to another school's student, class or report card. Expect not found, never the data.
3. Call server actions and route handlers directly with another school's IDs, or with an added `school_id` field. Expect a refusal.
4. Log in on school A's domain with a school B user. Expect sign-out and no data.
5. Send a fake Host header. Expect no data from that school.
6. A parent opens another child's report card or a PDF path from another school. Expect a refusal.
7. Disabled users, expired sessions and unaccepted invites cannot get in.
8. Accessibility checks with axe on every main page.

### 9.4 Static guards (run in CI)

- A script fails the build if `SUPABASE_SERVICE_ROLE_KEY` or the admin client is used outside `src/server/privileged/`.
- A script fails the build if any `NEXT_PUBLIC_` variable looks like a secret.
- TypeScript strict, ESLint and `npm audit --audit-level=high` must pass.

### 9.5 Scale

- Lists are always paged on the server. Never load a whole school at once.
- Size (owner decision 2026-12-04): goal 30 schools, hard ceiling 100 schools and 100,000 people in total (students + staff + parents + members, owner clarification 2026-12-04). The platform is not built for more.
- A load-test seed creates 100 schools and 100,000 people in total (students, staff, parents and members in realistic proportions). Key queries run under RLS are checked with `EXPLAIN ANALYZE` and must use indexes.

## 10. Build order

Do not build the whole system at once. Build in small pull requests, as many as needed. Each table, each role and each feature gets its own pull request. Do not start a step until the previous one is merged and passes all tests.

0. **CI/CD first, before any feature.** GitHub Actions runs every test suite and guard on every push and every pull request: typecheck, lint, static guards, a fresh local Supabase with all migrations and seed, pgTAP, unit, integration and Playwright tests. A failing check blocks the merge. Do not set up, configure or touch Vercel or any deployment. The reviewer handles all deployment. The CI pipeline is the very first pull request.
1. Security foundation: RLS helpers, the coverage guard and the access matrix, then schools, domains, profiles, memberships, invitations, logins and MFA, each as its own pull request
2. Students and teachers
3. Classes, subjects, terms and timetable
4. Attendance
5. Grades and grading settings
6. Parent view and report cards
7. Year-end promotion, data export and school deletion
8. Load test and security review notes

## 11. Git workflow

- Never push to `main`. Work on a branch per feature: `feat/<step>-<name>`.
- Schema changes only through migration files in `supabase/migrations/`. Never change the database by hand.
- Keep pull requests small: one table, one role or one feature each. Never one big pull request for many parts.
- Every push and every pull request runs the full CI test suite. Test in detail, not only the happy path.
- The description lists what was built, which tests were added, the test results, and any security concern.
- The build agent never merges and never deploys. The reviewer reruns all tests, reviews the code, merges only what passes, and handles Vercel and production.

## 12. Definition of done for every pull request

- Tests were written first and all tests pass: pgTAP, unit, integration and Playwright
- The RLS coverage guard and access matrix include every new table
- No service role key outside `src/server/privileged/`
- Every new string exists in English and Swahili
- Works on phone and desktop sizes
- Audit log rows written for every change
- No secrets and no real personal data in the code, tests or history

## 13. Review checklist (for the reviewer)

1. Rerun every test suite from a clean database.
2. Read every new migration: RLS enabled and forced, policies correct, `school_id` indexed, no `using (true)`.
3. Search for any use of the service role key or `security definer` without `search_path = ''`.
4. Check that no server code trusts a `school_id` from the request.
5. Try one cross-school attack by hand.
6. Merge only when everything passes. Otherwise, request changes in the pull request.

## 14. Session memory and saving tokens

You have no memory between sessions. The repo is your memory.

1. At the start of every session, read CLAUDE.md and HANDOFF.md first.
2. Work on one pull request per session.
3. Commit often. Commit unfinished work as WIP before you stop.
4. Update HANDOFF.md after every PR and before every stop: PRs in merge order, CI status, done, next, open problems.
5. Never refactor code that already passes CI unless asked.
6. Fix failing CI with the smallest change. Read only the failing log lines.
7. Batch fixes and push once per branch.
8. One short status every 30 minutes.

## 15. Before the first paying school

A human security expert must test the system. This is required, not optional.
