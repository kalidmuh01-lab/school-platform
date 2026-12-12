# Security test plan: before the first real child's data

Written 2026-12-12 against `main` at `1411874` (PR #36). Owner decision the same day: Darilmi holds
children's data, so it gets **both** an internal test (owner + Claude) **and** an external test by a
human security expert (CLAUDE.md section 14). Neither replaces the other.

Builds on `docs/security-fixes-before-launch.md` (review 2026-12-07, fixes 1 and 4–9 done) and
`docs/pilot-readiness.md`. Re-test the fixed points; do not assume they still hold.

## 0. Rules for every test

1. **Fake data only.** Tests run on **staging**, deployed from the exact commit that will go to
   production. Never attack production while it holds a real school.
2. **Production gets two kinds of checks only:** the settings checklist (part D) and one final
   smoke test with a fake school (part E), both before any real data goes in.
3. **One finding = one note right away** in the results log (section 7): ID, what happened, how to
   repeat it. Do not fix and forget; a fix needs a test that fails before and passes after.
4. **Stop and tell the owner at once** if a test shows another school's data, a way past MFA, or a
   leaked key. Those block everything else.
5. **Same commit everywhere.** Write the commit hash in the results log. If the code changes during
   testing, the affected tests run again.

Severity: **Critical** = another school's or another family's data can be read or changed, or an
account can be taken over. **High** = the same, but needs an unusual condition, or an admin action
without MFA. **Medium** = information leak (who has an account, which schools exist beyond the
intended), a missing limit that allows abuse. **Low** = hardening.
**Critical, High and Medium are fixed and re-tested before real data. Low is written down.**

## 1. Test accounts (staging)

Two main schools, **School A** and **School B**, plus the seed's suspended and leaving schools.
Every account below exists in both A and B unless noted. Each person has their own browser profile
(or Playwright context) so sessions never mix.

| Key | Account | Notes |
|---|---|---|
| SA | Super admin | MFA set up |
| AD | School admin | MFA set up; a second admin in A |
| AD1 | School admin without MFA done | password only, `aal1` |
| TE | Teacher with edit on class 1 | |
| TV | Teacher with view-only extra access on class 2 | |
| T0 | Teacher with no classes | |
| PA | Parent of child X (class 1) | |
| PB | Parent of child Y (class 2) | to test "another child in the same school" |
| P0 | Parent with no children linked | |
| MIX | Teacher in A and parent in B | one login, two roles |
| DIS | Disabled member | |
| INV | Invited, never accepted | |
| AFF | Affiliate (member portal) | |
| ANON | No login | |

For each test, record the IDs (school, class, student, report card, export, assessment) of
**School B** that School A's accounts will try to reach. Collect them first with SA.

## 2. Part A: internal checks on the code (owner + Claude)

| ID | Check | Pass when |
|---|---|---|
| A1 | Full CI suite on the exact commit: typecheck, lint, static guards, fresh Supabase with all migrations + seed, pgTAP, Vitest, Playwright | all green, run log saved (Actions minutes were used up in Dec: set a limit or run locally on a clean database) |
| A2 | `scripts/guard-service-role.mjs` and the `NEXT_PUBLIC_` secret guard | pass; the service key appears only in `src/server/privileged/` |
| A3 | Read every file in `src/server/privileged/` | each one: checks the caller with the caller's session first, does the smallest step, writes an audit row (`affiliate-application.ts` is public by design: check its bot trap, form checks and per-IP limit really run before it) |
| A4 | Every `security definer` function | `search_path = ''`, lives in `private`, `private` is not an exposed schema |
| A5 | Every policy in every migration | no `using (true)`; admin reads and writes need `aal2` (fix 1); `school_id` cannot be changed |
| A6 | Every server action and route handler (17 action files, 8 route handlers) | uses the session client; never reads `school_id` from the form, URL or Host as proof of access |
| A7 | `npm audit --audit-level=high` | no high/critical (the 7 medium from `exceljs` are an accepted risk, fix 9; check for a new version) |
| A8 | Search the git history for secrets (`gitleaks` or `git log -p` search for `eyJ`, `sk_`, `service_role`) | nothing |
| A9 | Error pages and `error_log` | no stack traces, keys, emails or SQL in what a user sees |

## 3. Part B: attack tests (black box and grey box, owner + Claude, on staging)

Each test runs as the account named, against **School B's** IDs unless it says otherwise.
"Refused" means: not found, an error, or an empty answer. Never the data.

### B1. Another school through the app

| ID | As | Do | Expect |
|---|---|---|---|
| B1.1 | AD, TE, PA of A | open `/students/<B id>`, `/classes/<B id>`, `/classes/<B id>/attendance`, `/classes/<B id>/grades`, `/assessments/<B id>`, `/report-cards/<B id>` on A's address | refused |
| B1.2 | PA of A | `/report-cards/<B id>/pdf` and `/export/<B export id>` | refused, no file |
| B1.3 | AD of A | call each server action (students, classes, members, import, export, report cards, settings, year end) with B's IDs, by replaying the request with changed form fields | refused, nothing changed in B (check with SA) |
| B1.4 | AD of A | add an extra `school_id` = B to any form | ignored or refused |
| B1.5 | AD of B | sign in on **A's** address (`a.<domain>/login`) | signed out, clear message, no data |
| B1.6 | MIX | sign in on A: sees teacher view of A only; on B: parent view of B only | no mixing |
| B1.7 | ANON and AD of A | send a request with `Host:` / `X-Forwarded-Host:` set to B's address | no B data (on Vercel the platform drops foreign hosts; still test) |
| B1.8 | AD of A | link a parent to a child in B, assign a teacher to a class in B, enrol a B student in an A class (through the forms, with B IDs) | refused |

### B2. Another school straight through Supabase (skipping the app)

The Supabase URL and the public key are in the browser, so anyone can call Supabase directly
with their own login. This is the most important part.

| ID | As | Do | Expect |
|---|---|---|---|
| B2.1 | each role, A | sign in with `supabase-js` (or `curl` to `/auth/v1/token`), then `select *` on **every** table in section 8 with no filter, and with `school_id=eq.<B>` | only own rows; zero rows of B |
| B2.2 | each role, A | `insert` / `update` / `delete` on every table with B's `school_id` or a B row id | refused |
| B2.3 | AD1 (`aal1`) and SA without MFA step | read students, guardians, profiles, memberships, audit log | refused (fix 1) |
| B2.4 | each role | call every function in the `public` schema through `/rest/v1/rpc/<name>` with B's IDs, and try calling functions in `private` | refused or not found |
| B2.5 | each role | Storage: list and download in buckets `report-cards` and `exports` under `<B school_id>/...`; upload a file into B's folder; guess paths | refused |
| B2.6 | ANON | the same reads with only the public key | nothing but what is meant to be public |
| B2.7 | AD of A | is GraphQL (`/graphql/v1`) or Realtime enabled? If yes, repeat B2.1 through them | same result as REST, or turned off |
| B2.8 | AD of A | change own `profiles.is_super_admin`, own membership role or status, own `memberships.school_id` | refused |

### B3. Sign-in, MFA, passwords and invitations

| ID | Do | Expect |
|---|---|---|
| B3.1 | Wrong password 20 times on `/login/submit`, then directly against Supabase Auth | slowed or blocked; note the real limit (fix 2 is still open: Vercel Firewall + Supabase settings) |
| B3.2 | Compare answers for an existing and a non-existing email on login, "Forgot password" and invitation | same text, similar timing (no account check) |
| B3.3 | AD1 signs in and skips `/mfa` by opening admin pages directly | sent to MFA, no data |
| B3.4 | Reuse a used password-reset link; use one after it expired; use one on another school's address | refused |
| B3.5 | Signed-in user changes password without the old one (`set-password`) | per fix 3: "Secure password change" on, or a written decision |
| B3.6 | Disable a member who is signed in; wait; reload | thrown out at next request (note how long the old session still works) |
| B3.7 | Sign out, then press Back, and replay an old request with the old cookie | no data; the old token no longer works for app pages |
| B3.8 | Invitation from A accepted while signed in on B's address (fix 6) | not accepted |
| B3.9 | `next=` / redirect parameters on login, `/auth/confirm`, `/auth/continue` set to `https://evil.example` | stays on our domain |
| B3.10 | Login and email-link endpoints from another site's form (CSRF) | refused |
| B3.11 | `/login/find`: search school names | shows only what is meant to be public; no list of every school |
| B3.12 | Lost authenticator: the runbook's SQL reset | works only by the owner, after checking the person by phone; audited |

### B4. Roles inside one school

| ID | As | Do | Expect |
|---|---|---|---|
| B4.1 | T0 | open any class, student, grade, attendance | refused |
| B4.2 | TV | save attendance or grades in the view-only class | refused (UI and API) |
| B4.3 | TE | open class 2 or edit class 2 | refused |
| B4.4 | PA | child Y's attendance, grades, report cards, timetable | refused |
| B4.5 | PA | a **draft** (unpublished) report card of own child | refused |
| B4.6 | P0 | anything about any child | nothing |
| B4.7 | DIS and INV | sign in; call the API with an old session | refused |
| B4.8 | AD | write to an archived year (attendance, grades, report card) | refused |
| B4.9 | members of the suspended and the leaving school | sign in and read | per the rules (suspended: no access) |
| B4.10 | TE, PA | admin pages: members, import, export, settings, year end | refused |

### B5. Super admin, platform console and affiliates

| ID | As | Do | Expect |
|---|---|---|---|
| B5.1 | AD, TE, PA, AFF | every `/platform/...` page and action | refused |
| B5.2 | SA without the MFA step | the same | refused |
| B5.3 | AFF | `/member`: only own leads, referrals and commissions; try other affiliates' IDs; try school data | own only, no school data |
| B5.4 | ANON | `/become-member`: send 50 forms quickly; fill the bot trap; very long fields; script tags | IP limit, bot trap works, stored as plain text |
| B5.5 | SA | open the affiliate CSV report with a name or reference like `=HYPERLINK("http://x","y")`, `+cmd`, `@SUM(1)` | the cell is shown as text in Excel/Sheets, never run (CSV injection) |
| B5.6 | SA | `/platform/errors` | no keys, emails or personal data in the rows |
| B5.7 | SA | create school, suspend, reactivate, request deletion | each action audited |

### B6. Files: import, export, report cards

| ID | Do | Expect |
|---|---|---|
| B6.1 | Import a spreadsheet with cells `=cmd|' /C calc'!A0`, `=HYPERLINK(...)`, very long names, 10 000 rows, a 20 MB file, a renamed `.exe`, a zip bomb `.xlsx` | refused or stored as plain text; the server stays up |
| B6.2 | Export: download the zip as another admin of the same school, as an admin of B, after 7 days (expiry), after sign-out | only the requester's school; expired = gone |
| B6.3 | Export file names and CSV cells with formula characters | shown as text |
| B6.4 | Report card PDF with a student name and comment containing HTML/script | printed as text |

### B7. Input shown back on pages (XSS and friends)

| ID | Do | Expect |
|---|---|---|
| B7.1 | Put `<img src=x onerror=alert(1)>` and `"><script>alert(1)</script>` into every text a user can save: student names, class names, comments, school name, affiliate fields, member names | shown as text on every page, list, PDF and email |
| B7.2 | Check the CSP header: nonce scripts, no `'unsafe-inline'` for scripts (fix 4) | yes |
| B7.3 | Strange characters in search, filters and page numbers (`'`, `%`, `--`, very large numbers) | normal error or empty list, no database error shown |
| B7.4 | Security headers on every page: CSP, `X-Frame-Options`/`frame-ancestors`, `nosniff`, `Referrer-Policy`, HSTS | present |

### B8. The phone and the browser

| ID | Do | Expect |
|---|---|---|
| B8.1 | Offline attendance: save with no signal, sign out, sign in as another teacher on the same phone | the other teacher cannot see or send the stored marks (`localStorage` holds ids and statuses only; check sign-out clears them, or decide it is acceptable) |
| B8.2 | Private pages: `Cache-Control` | `no-store` (or private); Back after sign-out shows no child data |
| B8.3 | Cookies | `Secure`, `SameSite`; the readable Supabase cookie is a known trade-off (fix 4) |
| B8.4 | The WhatsApp button and any outside links | no personal data in the link |

### B9. Scheduled job

| ID | Do | Expect |
|---|---|---|
| B9.1 | `GET /api/cron/school-deletion` with no header, a wrong secret, a secret in the URL | 401 |
| B9.2 | A leaving school older than 30 days on staging | its rows and files are gone, other schools untouched, audit row written |

## 4. Part C: the external test (human expert)

What to send the tester (this section, section 1 and section 3 as a starting list):

- **Goal:** find any way for one school, family or user to read or change another's data, take over
  an account, or get past MFA. Children's data; the Kenya Data Protection Act 2019 applies.
- **Target:** the staging deployment of commit `<hash>`, School A and School B, accounts from
  section 1 (sent separately, never in email text with the address).
- **Allowed:** everything in part B, plus their own methods: direct Supabase API, Storage, auth flows,
  file uploads, the public pages.
- **Not allowed:** production, denial of service or load tests, attacks on Supabase or Vercel
  themselves, social engineering of real people.
- **Time:** fixed price, 2–3 days. Ask for a quote from 2–3 testers with the same text.
- **Report:** every finding with severity, steps to repeat, and a suggested fix; a short summary for
  the school. After our fixes: **one re-test** of every Critical/High/Medium.

## 5. Part D: production settings (owner, read only, before real data)

From `security-fixes-before-launch.md` (still open) plus the accounts around the app:

| ID | Check |
|---|---|
| D1 | Supabase: signups off, anonymous sign-in off, MFA (TOTP) on, `private` not exposed, redirect URLs only `https://<domain>/**` and `https://*.<domain>/**` |
| D2 | Supabase: "Leaked password protection" and "Secure password change" on (fixes 2 and 3); email rate limit fits the first school |
| D3 | Supabase Security Advisor and Performance Advisor: no warnings |
| D4 | Supabase: daily backups on, **one restore test done** and written in `backup-restore.md` |
| D5 | Vercel: production uses **new** keys (never staging's), `REQUIRE_ADMIN_MFA` empty, `CRON_SECRET` set (32+ characters), previews never point at the production database |
| D6 | Vercel Firewall: rate limits on `/login/submit`, `/mfa`, `/become-member` (fixes 2 and 7) |
| D7 | `select value from private.platform_settings where key = 'require_mfa';` = `true` |
| D8 | **Two-step login on every account that controls the system:** GitHub, Vercel, Supabase, the domain registrar, the email account behind them. A stolen password there beats every test above. |
| D9 | Email: SPF, DKIM and DMARC for the sending domain; an invitation reaches a real outside inbox |
| D10 | Who can merge to `main` and deploy: only the owner; GitHub secrets reviewed |

## 6. Part E: final smoke test in production (fake school, then delete it)

1. SA creates a fake school "Test School Z" with one admin, one teacher, one parent (fake names).
2. Each journey once on a phone: sign in + MFA, attendance, a grade, a published report card, the
   parent sees only their child.
3. B1.5 and B2.1 once, against the real production project, using the fake school.
4. SA requests deletion of School Z; confirm it is gone after the job (or delete it by the runbook).

## 7. Results log

Commit tested: `1411874` (origin/main, PR #36)  Staging deployed: `__________`  Dates: `2026-12-12 –`

Part A ran on a clean worktree of `1411874` on Windows, against a **local** Supabase (CLI 3.5.0,
`supabase db reset`: all 34 migrations + fake seed). Logs kept outside the repo.

| ID | Date | Tester | Result (pass / FINDING) | Severity | Fixed in PR | Re-tested |
|---|---|---|---|---|---|---|
| A1 | 2026-12-12 | Claude | typecheck, lint (0 warnings), guards: pass. pgTAP: 30 files, 644 tests pass. Integration: 3/3 pass. Unit: 277/280; the 3 failures come from Windows line endings, see L1 and L2. **Playwright not run yet.** | – | | |
| A2 | 2026-12-12 | Claude | pass: both guards OK on the repo | – | | |
| A4 | 2026-12-12 | Claude | pass: all 57 `security definer` functions are in `private`, all have `search_path=""`; `private` is not in the API schemas (`config.jsonc`: `public`, `graphql_public`). Every function in `public` is `security invoker`. `anon` has USAGE on `private` and EXECUTE on the RLS helpers on purpose (policies run as the caller); the ones that write (`log_view`, `log_import`, `promote_year`) check `auth.uid()` and the role themselves. Production must match: see D1. | – | | |
| A5 (part) | 2026-12-12 | Claude | all 31 `public` tables: RLS on **and forced**, at least one policy each, `anon` has no SELECT/INSERT on any. Policy-by-policy read still to do. | – | | |
| A5 (storage) | 2026-12-12 | Claude | buckets `report-cards` (PDF only, 5 MB) and `exports` (zip only) are private; policies for `authenticated` only. Path rules still to read. | – | | |
| A7 | 2026-12-12 | Claude | pass: no high/critical. 6 moderate (`uuid` < 11.1.1 via `exceljs`, `glob` <= 14.0.5): fix needs a breaking `exceljs` change; accepted risk (fix 9) | – | | |
| L1 | 2026-12-12 | Claude | FINDING: `scripts/guard-public-env.mjs` splits `.env.example` on `\n` only, so on a Windows checkout (CRLF) a filled `.env.example` line does not match and the guard passes. CI runs on Linux, so CI still catches it. Fix: split on `/\r?\n/`, add `.gitattributes` (`* text=auto eol=lf`) | Low | | |
| L2 | 2026-12-12 | Claude | FINDING: `tests/unit/load-test.test.ts` looks for `"\n  load:\n"` in `ci.yml`, which fails on a CRLF checkout. Test-only; same `.gitattributes` fix | Info | | |

## 8. Tables to cover in B2

`academic_years`, `affiliate_applications`, `affiliate_commissions`, `affiliate_school_leads`,
`affiliates`, `assessment_results`, `assessments`, `attendance_records`, `audit_log`, `classes`,
`data_exports`, `enrollments`, `error_log`, `grade_levels`, `grading_levels`, `grading_scales`,
`memberships`, `profiles`, `programs`, `report_cards`, `school_domains`, `school_payments`,
`school_referrals`, `schools`, `student_guardians`, `students`, `subjects`, `teacher_assignments`,
`terms`, `timetable_entries`, `timetable_periods`, and `private.platform_settings` (must not be
reachable at all). Update this list when a migration adds a table.

## 9. Order

1. Part A (code) and part D (settings) can start at once.
2. Part B on staging; fix every Critical/High/Medium with a test first.
3. Part C: the external tester gets the fixed build.
4. Fix their findings, re-test.
5. Part E in production, then the first real school.
