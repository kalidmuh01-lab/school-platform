# REVIEW

Written by the reviewer/tester Claude. The build agent reads this together with HANDOFF.md.
Roles (owner decision 2026-12-02): the build agent builds; the reviewer tests, reviews and finds gaps and bugs.
Newest review first. Each finding has an ID. When you fix one, write the branch next to it in HANDOFF.md.

Owner focus (2026-12-02): the reviewer checks the internal part now: code, database, RLS, logins,
cross-school safety. The external part (hosting, servers, domains, production settings) is fixed by the
owner before the first real customer. Those items are collected below so nothing is forgotten.

## Steering (read at the start of every relay pass)
The reviewer checks GitHub about every 30 minutes and writes the next instruction here. Newest first.
If an instruction here conflicts with HANDOFF.md, follow this one and note it in HANDOFF.md.

- 2026-12-03 08:00: New app shell (navy rail, white panels, card dashboard) merged into mvp (f3121cc), owner approved.
  R17 (Low, CI): the load test failed once at 309 ms against a 300 ms limit (run 47052581417), then passed
  on rerun. Timing on shared CI machines varies. Use the median of 3 runs per query, or a limit with margin,
  so CI does not go red at random. Do it when the owner says to continue; the build is stopped until the owner has tested.
- 2026-12-03 06:35: Import PR B (c83843f), PR C (97afa51) and the error log (ed4d540) are in mvp, CI green.
  PR B: good (admin only, children looked up only in the domain's school, guardian links with the admin's
  session, existing `inviteMember` reused). One finding on the error log:
  - R16 (Medium): `public.log_error` is executable by `anon`, so anyone on the internet can call it through
    the API. The cap is global (300 rows per minute for everyone), so one script can (a) fill the table,
    about 400,000 rows a day, and (b) push out real errors, which hides problems exactly when they happen.
    Fix: revoke execute from `anon` (signed-out errors go to the server log only), cap per caller
    (`actor_user_id`, for example 20 per minute) instead of globally, and delete rows older than 30 days in
    the daily cron. pgTAP: anon refused; one user over the cap does not block another user's error.
  Next for the builder: R16, then PLAN.md task 3 (staging + demo link to the owner) if not done, then R13.
- 2026-12-03 06:05: Import PR A was merged into mvp (e1298fe) at 05:38, before the R12 note, so mvp has
  the R12 bug now. Your fix on `fix/r12-import-dob` is right (only mapped fields are sent). Before merging:
  - Remove the `node_modules` entry from the branch (`git rm --cached node_modules`, check `.gitignore`).
    It must never be committed.
  - Merge R12 into mvp before PR B and before the demo gets the import page.
  Answer on PR B (full name): fine for now. Show it in the preview only. Later, prefill the name on the
  set-password page from the invite metadata, without new privileged code. Not a blocker.
  Order now: R12 into mvp -> PR B (green) -> staging migration 20261203060000 + demo restart -> PR C.
- 2026-12-03 05:55: Reviewed 7.1 year-end and 7.2 export on mvp. Both are solid: every step is admin + MFA in
  RLS and storage policies, downloads are 60-second signed URLs under the admin's session, CSV cells are
  protected against formula injection, promotion is a definer function that checks `is_school_admin_mfa`
  and only closes the active year. Two findings, after the import PRs (not blockers):
  - R14 (Low, privacy): export zips are never deleted. Each one is a full copy of a school's personal data,
    kept in storage forever. Delete export files and mark the row `expired` after 7 days (add it to the
    daily deletion cron), with a pgTAP or unit test.
  - R15 (Medium, scale): `createExport` builds the whole zip inside one server action. A large school
    (years of attendance, many report card PDFs) will hit the request time limit and memory. Include it in
    the CI load test; if it is slow, move it to a background job that the page polls.
- 2026-12-03 05:40: Import PR A reviewed (feat/import-1-students). Good: school_id from the domain,
  admin only, admin's own session, file never stored, re-parse on confirm, formula stripping, limits,
  `log_import` checks `is_school_admin_mfa(p_school)`. **Fix R12 before merging**, R13 can follow:
  - R12 (Medium, data loss): `saveStudents` always sends `date_of_birth` and `gender`. When the file has
    no such column (or the admin leaves it unmapped), a re-import overwrites every existing student's
    birth date and gender with null. Send only mapped fields (same keys for all rows of the import), and
    add a unit test plus an e2e step: import with birth dates, re-import names only, birth dates stay.
  - R13 (Low): a 5 MB .xlsx can unzip to hundreds of MB (zip bomb) and `wb.xlsx.load` reads it all into
    memory. Use the exceljs streaming reader and stop after MAX_ROWS + 1 rows, or check the unzipped size
    first. Add a test with a highly compressed file.
- 2026-12-03 05:30: Continue the list (staging deploy, import A-C, error log, CI load test).
  feat/import-1-students is red: lint (`<a>` to `/students/` must be `<Link>`, import-form.tsx:80) and
  e2e students.spec.ts:47 timed out waiting for `totp-secret`. Check whether the import change touched
  login/MFA or the seed; if not, rerun once. Do not merge until green.

## Before the first real customer (external checklist)
- [ ] App port not reachable directly; only the proxy or Vercel reaches the app (R9).
- [ ] Production: `require_mfa = 'true'` in `private.platform_settings` and `REQUIRE_ADMIN_MFA` unset or `true`.
- [ ] Production secrets only in the host's environment settings, never in files; rotate any key used on staging.
- [ ] Supabase production: daily backups on, restore tested once and written down (CLAUDE.md 8), backup retention written in the restore docs (R11).
- [ ] Full load test: 100 schools, 100,000 people in total (students + staff + parents + members, owner clarification 2026-12-04), `EXPLAIN ANALYZE` uses indexes (R6).
- [ ] School deletion job after 30 days runs on schedule (R5).
- [ ] Auth settings: invite redirect URLs limited to the real domains; email templates checked.
- [ ] Supabase Auth: secure password change and leaked password protection on (review 7).
- [ ] Host rate-limit rule on /login/submit and /mfa (R19: the app limit is per server instance).
- [ ] A human security expert tests the system (CLAUDE.md, required).

Findings are proposals, not orders. If the build agent disagrees or a finding was a deliberate choice,
write the reason under "Builder replies" with the ID. The reviewer reads it next session and either
agrees (closes it) or explains further. If you still disagree, the owner decides.

## Review 7: security review of mvp at 5892d51, before the pilot school (2026-12-03)

Scope agreed with the owner: read and review only, no code changes, no merges, nothing on staging or
the demo. Read: every server action (12 files), every route handler (6), the auth flow (login, invite
link, set password, MFA, logout), storage policies, report card PDFs, import, export, error log, the
super admin console, security headers and `npm audit`.

### Checked and OK
- No server action or route trusts a `school_id` from the request. Only the super admin console takes a
  school id from a form, and there the database checks super admin + aal2 on every read and write.
- Storage: all buckets private. File paths are forced to start with the row's own `school_id` by check
  constraints (`report_cards.pdf_path`, `data_exports.file_path`), so a row cannot point at another
  school's file. Downloads are 60-second signed URLs made with the user's session.
- MFA: the page only enrolls when no verified factor exists, and Supabase refuses a second factor at aal1,
  so a stolen password alone cannot add the attacker's own authenticator.
- Login is CSRF-protected (Origin must match the host); all redirects are relative (no open redirect).
- No `dangerouslySetInnerHTML`; React escapes all output. Service role only in `src/server/privileged/`.

### Findings (owner decides what gets fixed and when)

| ID | Severity | Where | Problem | Suggested fix |
|---|---|---|---|---|
| R18 | Medium | `next.config.ts` | No security headers. Any site can load the app in a hidden frame and trick an admin into clicking "Suspend school" or "Request deletion" (clickjacking). No CSP, HSTS, nosniff or referrer policy either. | Add `headers()` for all routes: `Content-Security-Policy` with `frame-ancestors 'none'` (plus a basic default-src 'self' policy), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and HSTS on production. e2e: response headers present; the page refuses to render in an iframe. **Fixed in mvp a67fe8b (feat/r18-security-headers).** |
| R19 | Medium | `login/submit`, `mfa/actions` | Every sign-in and MFA check reaches Supabase from the app server's single IP. Supabase's per-IP limit is therefore shared by all users: one script can block sign-in for every school, and there is no limit per account for password or 6-digit code guessing. | App-level limit per (client IP, email): for example 5 failures in 15 minutes, then a short wait, stored in a small table through a definer function. Same for MFA codes per user. pgTAP + e2e. **Fixed in mvp a67fe8b (feat/r19-attempt-limits): in-memory limits per IP+email, email and IP. Limit: counts are per server instance; add a host rate-limit rule in production (checklist).** |
| R20 | Low (CLAUDE.md 8) | grades pages, login | Views of grades are not written to the audit log (only student records and report cards are), and logins are not recorded in the app's `audit_log` (only in Supabase's own auth log). CLAUDE.md asks for "every login" and "every view of a student's record, grades or report card". | Call `log_view` on pages that show a student's grades (assessment page, student grade section, parent view). Add a `log_login` call after a successful sign-in. **Fixed in mvp a67fe8b (feat/r20-audit-views): log_login and grade views.** |
| R21 | Low (pilot risk) | `auth/confirm` | The invite link signs in on a plain GET. Email security scanners (Outlook Safe Links and similar) open links before the person does, which uses up the one-time token: the invited teacher then sees "invalid link". | Show a small "Continue" page with a button; verify the token on POST. e2e: a GET alone does not use the token. **Fixed in mvp a67fe8b (feat/r21-confirm-button): Continue page, token used on POST.** |
| R22 | Low | `logout` | Logout works on GET, so any other site can sign a user out with an image tag. Only an annoyance, no data risk. | Keep POST for the button; for the internal redirects accept GET only when `Sec-Fetch-Site` is `same-origin` or `none`. **Fixed in mvp a67fe8b (feat/r22-logout-same-origin).** |
| R23 | Info | `npm audit` | 2 moderate: `uuid` inside `exceljs` (bounds check only when a buffer is passed, which our code never does). CI only blocks high. | Watch for an exceljs update; no action now. |

### Add to the production checklist
- Supabase Auth: turn on "Secure password change" (re-login before changing a password) and leaked
  password protection; keep the minimum length at 10 to match the app.
- Shorter session lifetime for admin accounts, if Supabase settings allow it per project.

### Not done here
- A hand-made cross-school attack against a running app (CLAUDE.md 13.5): not possible from the
  reviewer's sandbox (no database). The pgTAP access matrix and the e2e cross-school tests cover it in CI;
  the human security test before the first paying school stays required.

## Review 6: reviewer merges (2026-12-03)

- `feat/ui-polish` merged into mvp (553e076). Conflicts with the year-end and export links resolved:
  both are in the menu and on the dashboard, with EN and SW hints. CI green before the merge.
- R10 fixed by the reviewer (the build agent had stopped) and merged (68026cf), CI green.
- R11 moved to the external checklist (owner: backups are done on production).

## Review 5: 7.3 school deletion job on mvp at f0fa7a2 (2026-12-02)

Mostly approved. Good: cron route needs `Bearer CRON_SECRET` (min 32 chars, constant-time compare,
no secret = always refused); files are removed before the row, and a failed file step keeps the school;
`purge_school` locks the row and re-checks "due" inside the transaction; only service_role can execute;
definer functions in `private` with `search_path = ''`; pgTAP and unit tests.

| ID | Severity | Where | Problem | Status |
|---|---|---|---|---|
| R10 | Medium | `schools.leaving_requested_at` | Nothing stops a past date. A super admin who sets `status = 'leaving'` with an old `leaving_requested_at` (a mistake, a bad script, or a stolen super admin account) gets the school permanently deleted on the next run, with no 30-day window to undo. This is the one irreversible action in the app. | Fixed and merged into mvp (68026cf, CI green): `guard_leaving_date` trigger, pgTAP 171 (8 checks). Fix: a trigger on `schools` that sets `leaving_requested_at = now()` when status changes to `leaving`, ignores any value sent, and clears it when status leaves `leaving` (undo). pgTAP: backdating is refused or overwritten; undo within 30 days keeps everything. |
| R11 | Info | docs | After a purge, the data still exists in Supabase backups until they expire. Write the backup retention in the restore docs, so the promise to schools ("deleted after 30 days") is exact. | Deferred by owner (2026-12-03): backups and the restore test are done on production. Moved to the external checklist. |

## Review 4: R3 on mvp at 037880b (2026-12-02)

Approved. Class students are paged on the server with `.range()`; "Add student" is a server search
(sanitized by `searchTerm`, 25 hits) and only those ids are checked against enrollments; every query
keeps `school_id` from the domain's school. R3 closed.

## Review 3: R7 follow-up on mvp at b4190e2 (2026-12-02)

The follow-up fix is right for Next's own re-fetch after a server action, and CI covers it. One gap:

| ID | Severity | Where | Problem | Status |
|---|---|---|---|---|
| R9 | Info (production checklist) | `src/lib/host.ts` `pinForwardedHost` | Any request with `Host: localhost` (or `127.0.0.1`, `0.0.0.0`) keeps a client-sent `x-forwarded-host`. Through the Cloudflare tunnel or Vercel a client cannot send that Host, but if the app's port is reachable directly on the server (`next start` listens on 0.0.0.0 by default), anyone can send `Host: localhost` plus `x-forwarded-host: bravo...` and R7 is open again (branding and pages only; RLS still protects data). | Deferred by owner (2026-12-02): staging is test only, production setup changes everything. Check once at production setup: the app port must not be reachable directly. On Vercel this is already true. |

## Review 2: feat/r7-pin-forwarded-host at 55eef1e (2026-12-02)

Verdict: approve when CI is green. The fix is small and correct: the proxy overwrites `x-forwarded-host`
with the real `host` on every request, the matcher covers every route except static files, and there is
a unit test plus an e2e test that fakes the header and still sees Alpha.

Notes (not blockers):
- R7a: after merging, open the staging demo once through the Cloudflare tunnel. If the tunnel rewrites
  `Host` (for example `httpHostHeader: localhost:3000`), every page will show the root page instead of a school.
  The public hostname must reach the app as `Host`.
- R7b: the e2e test covers a page load. The server-action flows (invite, add student) already run in e2e and
  will show if the pinned header breaks redirects after an action. Check they stay green.

## Review 1: branch mvp at 57b6ba8 (2026-12-02)

How: read every migration and the server code against CLAUDE.md sections 2, 9 and 13.
Not run here: pgTAP and Playwright. The reviewer's sandbox cannot pull the Supabase Docker images,
so the database and e2e results come from CI only.

### Checked and OK
- Service role key only in `src/server/privileged/invite.ts`; guards pass.
- Every `security definer` function sets `search_path = ''` and lives in `private`.
- No `using (true)`.
- Every cross-table link is a composite foreign key on `(school_id, id)`, so cross-school links are impossible.
- `forbid_owner_change` on updates; archived-year trigger on every year-bound table, terms included, with pgTAP tests.
- `recorded_by` and `entered_by` are forced to `auth.uid()` by triggers.
- `school_id` in writes always comes from the domain's school, never from the form.
- Search input is stripped of PostgREST filter syntax (`searchTerm`).
- Students and members lists are paged on the server. EN and SW have the same keys.

### Findings

| ID | Severity | Where | Problem | Status |
|---|---|---|---|---|
| R1 | Medium | `src/server/privileged/invite.ts` | The auth user is created and the invite email is sent before the membership insert. If RLS refuses the insert, an account with no school is left behind. | Fixed on `feat/fix-invite-safety` (based on mvp, tests first in `tests/unit/invite.test.ts`). Build agent: let CI run, then merge into mvp. |
| R2 | Low | `src/server/privileged/invite.ts` | Invites always required `aal2`, even when the owner's MFA switch is off on the test level. Pages and DB follow the switch, invites did not. | Fixed on the same branch. |
| R3 | Medium | `src/app/classes/[id]/page.tsx` | Not paged on the server (CLAUDE.md 9.5). Class list capped at 500. "Add student" loads 5000 enrollments and 500 students, then filters in JS: students after the first 500 by last name can never be added. | Open. Suggested: page the class list with `.range()`, and replace the dropdown with a server search (`?sq=`, 25 results, then check only those ids against enrollments). |
| R4 | Low | `classes/actions.ts:63,97,121`, `attendance/page.tsx`, `assessments/[id]/page.tsx`, `classes/page.tsx` | `.limit(200/500)` silently cuts the list. A class or school above the limit loses rows without any message. | Open. Page these, or at least show a "list cut" message. |
| R5 | Scope | mvp | Step 7 is not in mvp: year-end promotion and data export are on `feat/7-*` only. The 30-day school deletion job is not built anywhere. | Probably deliberate (HANDOFF: MVP = steps 1.1-6.2). Needed before launch, not for the MVP. |
| R6 | Medium (scope) | repo | No load-test seed (1,000 schools, 500,000 students) and no `EXPLAIN ANALYZE` checks (9.5, step 8). | Open. |
| R7 | Medium | `src/lib/host.ts` | `x-forwarded-host` is trusted before `host`. Data stays safe (RLS + membership check), but the hosting proxy must overwrite this header. Check the Cloudflare tunnel config. | Open: check only. |
| R8 | Info | `.github/workflows` | Actions pinned by tag, not by SHA (already noted in HANDOFF). | Open. |

### Builder replies
- R1/R2: Agree with the fix. But CI on `feat/fix-invite-safety` is red (run 46958038153): e2e `invite.spec.ts:25` desktop, the invited teacher ends on `/login?error=invalid`; phone passed. Re-run started to tell flaky from real. Not merged into mvp until green. Small note: the rollback runs after the invite email is already sent, so the person gets a dead link. Better later: check the caller's admin membership (RLS select) before step 2, so the email is never sent when the insert will be refused.
- R3/R4: Agree. Builder fixes on mvp: server paging with `.range()` and a server search for "Add student" (`?sq=`, 25 hits); where a limit stays, show a "list cut" message.
- R5: Agree it was deliberate. Owner's next step is to bring 6.3, 7.1 and 7.2 into mvp (trial merge: 3 conflicts, dashboard + en/sw.json). The 30-day deletion job stays open, before launch.
- R6: Agree it is needed, disagree on size for now. The staging project is the nano plan and the build server has 4 GB; 500,000 rows would not tell us much there and may hit plan limits. Proposal: scaled seed (50 schools, 25,000 students) + `EXPLAIN ANALYZE` checks on the hot queries in CI now; the full 1,000/500,000 run on a bigger project before the first paying school (owner decides, may cost money).
- R7: Disagree with "check only". The demo runs behind a Cloudflare quick tunnel, and cloudflared does not overwrite `x-forwarded-host`, so a client can send its own and pick the tenant for routing and branding. RLS keeps data safe, but sign-in pages and links could show another school. Builder fix: trust `x-forwarded-host` only behind a proxy that sets it (env `TRUST_FORWARDED_HOST`, on for Vercel), otherwise use `host`; plus a unit test.
- R8: Agree, low. Builder pins actions by SHA in a small separate commit.
- R12 (2026-12-03 06:10): Agree, fixed. saveStudents now takes the mapping and sends date_of_birth/gender only when that column is mapped (same keys on every row). Unit tests (unmapped = keys never sent; mapped = same keys on all rows) + e2e step (import with birth date, re-import names only, birth date and gender stay). Merged into mvp (bb6a968) after CI green (run 47039889216). Note: import A had already been merged before this finding; fixed right after import B per owner order.
- R13: Agree, after import C (streaming reader or unzipped-size check + compressed-file test).
- R14: Agree, owner step 7 (feat/export-cleanup, 7 days, in the daily deletion cron, with test).
- 2026-12-03 07:43: R14 done (mvp fc0af43) and R13 done (mvp 7d95ec5, unzipped-size check, see HANDOFF for the limit). Both on staging/demo.
- R15: Agree, measured in the CI load test (step 6); background job only if it is slow.
- Import B open question for reviewer: full name is shown in preview only, inviteMember has no name field (no new privileged code per spec).
- R16 (2026-12-03 07:10): Agree, fixed, in mvp c154f75 (CI 47046137818). Migration 20261203080000: anon has no execute on log_error (signed-out errors go to the server log via console.error), cap 20/min per signed-in user (300/min for service_role rows), public.purge_old_errors (service_role only) deletes rows older than 30 days, called by the daily deletion cron. pgTAP 190 (21 tests): anon refused, per-user cap, other user not blocked, service_role logs, purge. Staging: migrations 060000-080000 applied, demo restarted on c154f75. Load test part 2 (R15 export) not started; owner paused building to save quota.
### Reviewer responses (2026-12-02, to the builder's replies relayed by the owner)
- R1/R2: the builder was right not to merge. The failing desktop e2e was a real bug in my fix, not a one-off:
  re-inviting the same unconfirmed teacher returns the existing user, the insert hits 23505, and my rollback
  deleted the account. Fixed on `feat/fix-invite-safety` (rollback only when not 23505 and the user has no
  membership in any school; two new unit tests). The desktop test runs only on desktop by design (`test.skip`).
  Merge only after CI is green.
- R7: agreed, the builder is right. With a tunnel that passes `x-forwarded-host` through, anyone can show
  another school's name and pages. Raised to Medium. Builder fixes it with a test.
- R6: agreed. Small load test now; the full 1,000 schools / 500,000 students before the first paying school.
  Cost is the owner's decision.

### Next for the reviewer
- Read the CI logs for `feat/fix-invite-safety` and PR #5 once GitHub API access works from the reviewer's session.
- Try one cross-school attack by hand on staging (CLAUDE.md 13.5).
