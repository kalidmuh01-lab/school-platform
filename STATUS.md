# STATUS

Written by the builder after every relay pass. The reviewer reads it every hour.
Keep it short. Overwrite the "Now" block; add history lines at the top of "Log".

## Now
- Updated: 2026-12-10 22:11 (Stockholm time)
- State: done (handoff, stopped)
- Task: UI pilot batch (builder order, Kayo's deadline 22:50)
- Branch: ui/pilot-batch -> PR #35 "UI pilot batch" (open, NOT merged)
- Last commit: 72724cd
- CI: green (run 48647658395: typecheck/lint/guards/audit/unit, pgTAP + integration, load test, Playwright phone + desktop + axe)
- Quota 5h: unknown from this session
- Quota week: unknown from this session
- Next:
  - **Do not merge. Kayo reviews the code himself first; nobody else merges or pushes to ui/pilot-batch until he says so.**
  - Reviewer: diff + preview link to Kayo.
  - #34 waits for fix/db-login-limit (Kayo tests it first).
  - UI-REVIEW-2 item 1 is with the builder.
  - Somali native check needed: classes.attendanceSaved, classes.attendanceNotSaved, classes.attendanceNone.
- Questions for the reviewer:
  1. CI fix touches one test. `e2e/import.spec.ts:74` expected raw "2015-03-04". #33 deliberately shows the date of birth as "04 Mar 2015", and students.spec already checks that format. The fix keeps the same exact-text assertion with the new value, in its own commit 13eaa23, so it can be dropped if you prefer another way. The old load-test failure in 48334699214 was infrastructure (registry rate limit, port 54322 in use) and passed on rerun.
  2. Item 2: "Saved" means at least one record exists for the day. A student enrolled after the save shows pre-checked Present with no record. Is that acceptable for the pilot?
  3. Item 3: a view-only or archived attendance page no longer mounts the form, so offline marks queued from other classes are not flushed from that page (they still flush from any editable page). Is that OK?
  4. Item 5: SubmitButton adds inline-flex/gap classes. Please take a quick visual check of the search buttons (affiliates, schools, errors) and record payment.

## Reviewer took over
(Written by the reviewer when it continues a task during a quota pause. Builder: read this first.)

## Log
- 2026-12-10 UI: PR #35 ui/pilot-batch = #23, #24, #25, #28, #29, #26, #27, #30, #31, #32, #33 merged in order (#34 left out), import e2e date fix (13eaa23), UI-REVIEW-2 High items 2, 3, 4, 5 (one commit each). CI green on 72724cd. Not merged: Kayo reviews the code himself.
- 2026-12-09 UI: #33 ui/date-picker (shared DateField, "09 Dec 2026", month names always English, also on Somali pages; ISO value unchanged) and #34 ui/auth-field-style (login, forgot, MFA, set password, continue: styling only). Merge order: #31 and #32 before #33; builder's fix/db-login-limit before #34 (it is merged into #34 to resolve set-password). New Somali strings dates.choose and dates.clear need a native check (UI-REVIEW.md). A second UI review with 37 new findings is in UI-REVIEW-2.md (5 High; items 1 and 3, and several others, are builder requests).
- 2026-12-09 UI: all UI-REVIEW items done or closed. PRs #23-#32 open (24 button height; 29+16 term select; 8-10, 18, 19, 30 admin home; 14+15 report card; 22, 26, 27 parent view; 17 file picker; 20 nav labels; 34 attendance rows on phone; 11, 12, 33 settings and forms; 28 grades). False alarms: 13, 31, 32. Merge order: #25 before #30; #23 and #28 before #31; #24 before #32. Open: Somali strings in UI-REVIEW.md need a native check.
- 2026-12-09 UI: PRs #19 (WhatsApp note in brand colours), #20 (item 21, parent with no children), #21 (items 7+23, full class names). Next: 13+25 report cards page, 24 button height, 29 term select. Open: 2 new Somali strings need a native check; #20 and #21 both touch dashboard ParentHome, merge #20 first.
- 2026-12-09 UI: round-2 review of all six PRs combined: 12 new items (21-32) in UI-REVIEW.md, axe clean. Next: 21 (parent with no children), then class names 7+23, report cards 13+25.
- 2026-12-09 UI: items 1-6 of UI-REVIEW.md done as PRs #13-#18 (one ui/ branch each, screenshots in ui-shots/ on handoff). Next: P2 items 7-17, starting with class names (7) and the report card PDF hint (14). Open: 3 Somali strings need a native check (listed in UI-REVIEW.md); #13 and #18 both touch AppNav.tsx, rebase if needed.
- 2026-12-09 UI: security fixes 5-7 handed to builder as PRs #10, #11, #12 (PR #9 open). UI-REVIEW.md written (20 items). Next: P1 items 1-6, one ui/ branch each. Open: questions under "Requests to builder" in UI-REVIEW.md.

## 2026-12-04: branches renamed (Kayo's decision)
- `mvp` renamed to `main` = production branch (Vercel Production). Default branch = `main`. No more `mvp`.
- Old docs `main` renamed to `handoff` (STATUS/PLAN/REVIEW/HANDOFF live here now).
- Flow from now: feature branch -> CI green + tested in staging (Supabase dytqlygpswunvrathbiq) -> merge to `main` -> Vercel Production.
- Production gets a NEW, clean Supabase project (no demo data). Staging stays for tests.
