# HANDOFF

Read this and CLAUDE.md at the start of every session. Updated 2026-12-02.

## PRs in merge order (stacked, each based on the one before)

| # | Branch | Step | CI |
|---|---|---|---|
| 1 | feat/0-ci-pipeline | 0 CI/CD pipeline | green, safety-checked 2026-12-02 |
| 2 | feat/1-1-security-foundation | 1.1 schools, profiles, audit log, RLS guard | green |
| 3 | feat/1-2-memberships | 1.2 memberships, roles, access matrix | green |
| 4 | feat/1-3-school-domains | 1.3 school domains, host lookup | green |
| - | feat/1-4-login-mfa | 1.4 login + MFA | green, no PR yet |
| - | feat/1-5-invitations | 1.5 invitations | green, no PR yet |
| - | feat/2-1-students | 2.1 students | green, no PR yet |
| - | feat/3-1-years-terms-subjects | 3.1 years, terms, subjects | green, no PR yet |
| - | feat/3-2-classes-enrollments | 3.2 classes, enrollments | green, no PR yet |
| - | feat/3-3-timetable | 3.3 timetable | green, no PR yet |
| - | feat/4-1-attendance | 4.1 attendance | green, no PR yet |
| - | feat/5-1-grades | 5.1 grades | green, no PR yet |
| - | feat/6-1-report-cards | 6.1 report cards | green, no PR yet |
| - | feat/6-2-parent-report-view | 6.2 parent report view | green, no PR yet |
| - | feat/6-3-publish-pdf | 6.3 publish PDF | green, no PR yet |
| - | feat/7-1-year-end-promotion | 7.1 year-end promotion | green, no PR yet |
| - | feat/7-2-data-export | 7.2 data export | green, no PR yet |

## Done
- Steps 0 to 7.2 built on branches, CI green on every branch.
- Test environment: GitHub Actions + separate Supabase staging project (fake data). No Vercel.

## Next
- Reviewer merges #1 to #4 in order.
- Safety-check #2, #3, #4 one per session, in order. Fix only real problems, smallest change.
- Open no PR for 1.4 onwards until #1 to #4 are fully safe. Then one at a time, in order.

## Open problems
- Reviewer findings are in REVIEW.md (R1 to R8). Read it every session. R1 and R2 are fixed on feat/fix-invite-safety.
- Branch protection needs a paid plan for a private repo.
- CLAUDE.md sections 3, 10, 11 still mention Vercel; owner decided no Vercel for now.

## Owner decisions (the memory between sessions, newest last)
- 2026-12-02: No Vercel and no deployment from the build agent. Test = GitHub Actions + Supabase staging project (fake data).
- 2026-12-02: Build agent role: build and test in staging only. When every test passes, push the part as approved. The reviewer Claude takes approved parts to production with Vercel. Build agent never merges, never deploys.
- 2026-12-02: CLAUDE.md sections 10, 11, 14 updated by owner (commit e7c7557).
- 2026-12-02: Owner wrote "Kör": no duplicates, no extra work, read first, go in order, one PR at a time. Better 4 fully safe PRs than 7 at once.
- 2026-12-02: Open question to owner: mark approved parts as PRs with label "godkand"? (Waiting.)
- 2026-12-02: GitHub (this file) is the build agent's second memory. Update it after every decision, PR and stop.

- 2026-12-02: Owner: always the safest and simplest option. Import from file only (xlsx/csv), no Google API, no PDF reading. Spec: docs/spec-import.md. Build after R4 and R8.

## Safety checks
- #1 (2026-12-02): OK. CI gates all jobs (ci-ok), permissions read-only, secrets masked, guards tested good+bad, .env.example empty, no secrets in history (all branches), mergeable. Known limit: static guards can be bypassed by split strings; reviewer step 13.3 still needed. Note: actions pinned by tag, not SHA.

## MVP (2026-12-02)
- Owner: one testable MVP instead of many PRs. Draft PR #5 (branch mvp = steps 1.1-6.2 + classes/attendance/grades pages + MFA switch).
- Owner decision 2026-12-02: no SMS (cost). Admin MFA is a switch: OFF on the test level (staging DB private.platform_settings.require_mfa='false', app REQUIRE_ADMIN_MFA=false). ON by default; the owner turns it on in production. Teachers and parents never need MFA.
- Staging demo runs on the build server behind a Cloudflare quick tunnel (URL changes on restart; add the new host to school_domains for Alpha).
- 2026-12-02: Clients are not only Kenyan CBC schools (also madrasas and more). Kenya CBC stays as one OPTION; when the owner creates a school he picks a template (Kenya CBC / Madrasa / Custom). Owner checks madrasa structure with the schools first. Not built yet.
- 2026-12-02: Built on mvp: Settings page (admin) for programs, years, terms, grade levels, subjects, grading scales (+ lowest % per level). Programs (e.g. School + Madrasa) in one school: own levels, subjects, scale; a student can be in one class per program per year; attendance per class per day; level picked from score when not chosen. CI green (pgTAP 130, 131). Not built yet: school templates at creation, teacher-to-class page, shared menu.
- 2026-12-02 21:00: Owner decision, two agents with separate jobs: the build agent (server) builds on branch mvp; the reviewer Claude (owner's chat, GitHub connected) tests, reviews and hunts bugs and gaps. Reviewer reports findings as comments on PR #5 or as GitHub issues; build agent fixes them. Tests only against the staging Supabase project (fake data), never production.
- 2026-12-02 21:35: Owner order, one at a time: replies in REVIEW.md (done 5fb69fa), R1/R2 into mvp, R7, R3, R4, R8. R6 waits for owner (cost), R5 after MVP.
- R1/R2: feat/fix-invite-safety merged into mvp (8fcfdfd) after CI green (run 46961664316). Next: R7 on feat/r7-pin-forwarded-host (pushed, CI running), then merge into mvp.
- R7: merged into mvp (e453fe3) after CI green (run 46963360554, invite + add-student e2e green). First version broke form redirects (Next re-fetches from host=localhost); fixed by keeping x-forwarded-host for internal origins. Next: tunnel check on the demo, then R3.
- 2026-12-02 22:05: Owner: keep building alone until the quota ends. Order, one PR at a time: R7 (done) -> fix-invite-safety (done) -> R3 -> R4 -> R8 -> 7.1 into mvp -> 7.2 into mvp -> 30-day deletion job (with tests) -> document backup and restore. Tests first, never merge into mvp without green CI. No R6 and nothing that costs money without owner yes. Security-rule conflict: stop and write it here. Commit WIP often, update this file after every step. Read REVIEW.md at the start of every session and answer new findings.
- R7a tunnel check (2026-12-02): new demo bundle (e453fe3) behind the Cloudflare quick tunnel shows Alpha; a request with a faked x-forwarded-host: bravo.localhost also shows Alpha. Tunnel keeps the public Host. R7 closed. Next: R3.
- R3 (2026-12-02 21:53): merged into mvp (037880b) after CI green (run 46967503448). Class page lists students paged on the server (50 per page, students!inner(enrollments), .range()), with a count. "Add student" is a server search (?sq=, searchTerm, 25 hits), then only those ids are checked against enrollments of the same year+program. New src/lib/paging.ts (unit tests) and e2e/classes.spec.ts (Bravo, Swahili UI: teacher sees list without search; admin search, filter syntax harmless, new student found and added, then not offered again). Next: R4.
- R4 (2026-12-02 22:02): merged into mvp (f90aef1) after CI green (run 46968640774). New helpers in src/lib/paging.ts (unit tests): fetchAll (reads every row with .range() pages, cap 20,000, reports cut) and cutList (limit + 1 probe row). Actions (attendance, results, publish report cards) read all enrolled ids in pages and refuse with an error if the cap is hit. Attendance, assessment and report-card pages read every row; classes list (200) and class assessments (200) keep a limit but show "list cut" (EN+SW key classes.listCut). Still with a small limit, not flagged yet (low): class teacher list 100, teacher/parent pickers 300/200, settings years 10, report-card list 50. Next: R8.
- R8 (2026-12-02 22:15): merged into mvp (f11461a) after CI green (run 46970785201). Every action in ci.yml and demo-bundle.yml pinned to a full commit SHA (tag kept as comment): checkout v4, setup-node v4, upload-artifact v4, supabase/setup-cli v1. New unit test tests/unit/actions-pinned.test.ts fails CI if any workflow uses a tag or branch. Note: GitHub warns these v4 actions target Node 20 (forced to Node 24); bump to newer majors later. First run had a one-off Docker registry rate limit in Playwright. Next: 7.1 into mvp.
- 7.1 trial merge into mvp (2026-12-02 22:20, not done, next pass): conflicts in dashboard/page.tsx (1), report-cards/[id]/page.tsx (3), en.json (1), sw.json (1). Also: year_end_promotion migration has the same version 20261202210000 as mfa_switch (rename to a new later timestamp), and its enrollments insert predates programs (230000 program_enrollments): promotion must carry program_id / respect one class per program per year. Add pgTAP for that before merge.
- 7.1 (2026-12-02 22:35): 6.3 + 7.1 merged into mvp (44ac9a1) after CI green (run 46975308134). Conflicts solved (dashboard tile "Close year" for admins, nav keys, report card page: 6.3 forms + R4 paging; loadCard now reads all results with fetchAll and publish refuses a cut list). Migrations renamed after mvp's latest: report_card_files_admin -> 20261203010000, year_end_promotion -> 20261203020000 (was a duplicate of mfa_switch). Promotion is program-aware: next level inside the same program; a student is graduated only when every enrollment of the year is in a final level (finishing the madrasa while in school is not graduation). pgTAP 150_year_end (+5 program tests). Seed: second Bravo admin admin2.bravo (classes.spec and the publish e2e both enroll MFA); pgTAP 020 "super without MFA" now uses Delta (seat limit fired first; Delta is suspended, so the test is a bit weaker: reviewer may want a dedicated school). Not applied to staging yet, demo not restarted. Next: 7.2 into mvp.
- 7.2 (2026-12-02 22:44): merged into mvp (a099b98) after CI green (run 46976508734). Branch feat/7-2-into-mvp. Conflicts solved (dashboard tile + nav link "Export data" for admins, EN+SW keys). Migration renamed 20261202220000 -> 20261203030000 (duplicate of programs_settings), pgTAP 130_data_exports -> 160 (130 taken). Export now includes programs and program_id (grade_levels, subjects, grading_scales, enrollments) and grading_levels.min_score; new unit test fails if a column added with "alter table ... add column" is not exported. Export list keeps 20 latest and says so when older are hidden (R4). Not applied to staging yet, demo not restarted. Next: 30-day school deletion job (with tests).
- 7.3 deletion job (2026-12-02 21:59): merged into mvp (f0fa7a2) after CI green (run 46979018332). Branch feat/7-3-school-deletion. Migration 20261203040000_school_deletion: private.school_deletion_due() / private.purge_school(uuid) (security definer, run as table owner so the archived-year guard lets the cascade through), public invoker wrappers, execute for service_role only. Due = status 'leaving' and leaving_requested_at at least 30 days ago (active school with an old date is never due); purge locks the row, deletes the school (every table cascades) and writes a platform audit row 'school_purged' (id, slug, dates only). Files first: src/server/privileged/school-deletion.ts removes `{school_id}/...` in report-cards and exports (recursive, paged); if files fail the row is kept and the next run retries; errors are reported, never hidden. Route GET /api/cron/school-deletion needs `Authorization: Bearer $CRON_SECRET` (min 32 chars, none set = 401). New env CRON_SECRET in .env.example. Tests: pgTAP 170 (19: 3/29/30 days, active school, admin/anon/authenticated refused, archived year + attendance gone, other schools untouched, audit), unit tests/unit/school-deletion.test.ts (7). Reviewer at deploy: set CRON_SECRET and a daily cron. Not applied to staging yet. Next: document backup and restore.
- 9 backup/restore doc (2026-12-02 22:2x): merged into mvp (0436203) after CI green (run 46980581991). Branch feat/9-backup-restore. New docs/backup-restore.md: what is backed up (DB daily backups; storage files in report-cards/exports are NOT in the DB backup), restore in place (A) or into a new project (B), env list, auth settings, storage after restore (regenerate report cards, mark missing exports failed), after-restore: re-run purge for schools with a newer 'school_purged' audit row, pause/resume the deletion cron. Restore drill on staging + drill log (empty: must be done before launch; a throwaway project may cost money = owner's yes). Test first: tests/unit/backup-doc.test.ts fails if a bucket or .env.example variable is not named, or a secret-looking value appears. Open for owner: plan with daily backups/PITR for production (cost), the restore drill itself, scripted storage file copy (not built). The 9-step relay list is DONE. Not done: staging not migrated with 7.1-7.3, demo not restarted with the new bundle; R5 done by 7.x; R6 waits owner.

- 2026-12-03 05:05: Owner order (after review 6), one PR at a time, tests first, CI green before every merge: (1) deploy mvp 68026cf to staging + restart demo, check new look and R10 through the tunnel; (2) import PR A students (docs/spec-import.md); (3) import PR B teachers and parents as invitations; (4) import PR C "Get started" steps for every new school; (5) error log: internal table error_log (RLS, super admin read only) + server helper that records unexpected errors in server actions and routes, no outside service; (6) small load test in CI only (50 schools, 50,000 students, local CI database, free) with EXPLAIN ANALYZE on student list, class page and attendance. Full load test waits for owner go. Backups and restore test are done on production later, not now. Security-rule conflict: stop and write it here. Update this file after every step.
- Step 1 (2026-12-03 05:15): DONE. Staging DB: migrations 20261203010000..050000 applied in one transaction (report_card_files_admin, year_end_promotion, data_exports, school_deletion, leaving_date_guard). Demo: new bundle from mvp 68026cf (Demo bundle run 46999759316) in /home/node/school-demo, restarted (REQUIRE_ADMIN_MFA=false). Tunnel check: /login 200, shows Alpha Academy, new theme CSS (Inter Variable) served. R10 on staging, rolled back: as service_role, status 'leaving' with a 90-day-old date is overwritten to now(), school_deletion_due() = 0. Next: import PR A.
- Import PR A (2026-12-03 05:27, WIP, not merged): branch feat/import-1-students. Built tests first: unit import-parse/columns/rows/save/templates (25 pass locally), pgTAP 180_import_audit (11, green in CI), migration 20261203060000_import_audit, src/lib/import/{parse,columns,rows,save}.ts, /import page (upload, map, preview, result; file re-sent on confirm, never stored), EN+SW keys, templates students-en/sw.xlsx, nav link "Import", e2e/import.spec.ts. Deviation from spec: log_import takes p_school uuid first (the domain's school), so an admin of several schools logs the right one and an admin of another school is refused. Deps: papaparse 5.7.1, exceljs 4.4.0 (exact). CI run 47034482674: pgTAP + integration green; lint (<a> -> Link, fixed in last commit) and e2e students.spec desktop failed because import.spec reused admin.charlie (MFA already enrolled). Next pass: add a fake seed admin (admin2.charlie) for import.spec, then green CI and merge into mvp. Still missing from spec: e2e in SW and on phone (state-changing tests run once on desktop like the rest).
