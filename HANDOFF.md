# HANDOFF

Read this and CLAUDE.md at the start of every session. Updated 2026-12-02.

## PRs in merge order (stacked, each based on the one before)

| # | Branch | Step | CI |
|---|---|---|---|
| 1 | feat/0-ci-pipeline | 0 CI/CD pipeline | green |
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
- Open PRs for 1.4 onwards, one at a time, in the order above.

## Open problems
- Branch protection needs a paid plan for a private repo.
- CLAUDE.md sections 3, 10, 11 still mention Vercel; owner decided no Vercel for now.

## Owner decisions (the memory between sessions, newest last)
- 2026-12-02: No Vercel and no deployment from the build agent. Test = GitHub Actions + Supabase staging project (fake data).
- 2026-12-02: Build agent role: build and test in staging only. When every test passes, push the part as approved. The reviewer Claude takes approved parts to production with Vercel. Build agent never merges, never deploys.
- 2026-12-02: CLAUDE.md sections 10, 11, 14 updated by owner (commit e7c7557).
- 2026-12-02: Run NO code until the owner writes "Kör". (Waiting.)
- 2026-12-02: Open question to owner: mark approved parts as PRs with label "godkand"? (Waiting.)
- 2026-12-02: GitHub (this file) is the build agent's second memory. Update it after every decision, PR and stop.
