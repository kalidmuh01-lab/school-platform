# PLAN

Owner: the project owner. Planner and lead: the reviewer Claude (owner's account).
Builder: the build Claude (separate account, build server).
Only the owner and the reviewer change goals. The builder follows this file, top to bottom.

## How we work
1. The builder takes the first task in "Today" with owner `builder` and status `todo` or `doing`.
2. One task at a time. Tests first. CI green before any merge into `mvp`. Rules in CLAUDE.md always win.
3. After every relay pass the builder updates STATUS.md (task, branch, quota, state).
4. The reviewer runs every hour: reads STATUS.md, PLAN.md, the code and CI; reviews, merges what is green,
   writes the next instruction in REVIEW.md "Steering", and updates the status column below.
5. Takeover: if STATUS.md says `paused-quota`, the reviewer may take the builder's current task on the
   same branch, commit WIP with a clear message, and write what was done in STATUS.md under "Reviewer took over".
   When the builder resumes, it reads that note first and continues. Never two agents on one task at once.
6. The owner tests manually in the demo and reports problems to the reviewer, who adds them here.

Status values: todo, doing, review, done, blocked.

## Week 49 (2026-12-03 to 2026-12-06)
Goal: the MVP is ready for one free pilot school.
1. Import done (students, staff, "Get started").
2. Every review finding R12-R15 fixed or planned.
3. Error log and a small load test in CI.
4. Demo updated after every merged step; the owner tests each role.

## Today: Thursday 2026-12-03
| # | Task | Owner | Status | Done when |
|---|---|---|---|---|
| 1 | R12: only mapped fields on re-import; remove committed `node_modules` | builder | done | merged into mvp, CI green |
| 2 | Import PR B: teachers and parents as invitations | builder | done | merged into mvp, CI green |
| 3 | Staging: migration 20261203060000 + demo restart; send the owner the link and test logins | builder | todo | owner can open /import in the demo |
| 4 | Import PR C: "Get started" for every school | builder | done | merged, CI green |
| 5 | R13: xlsx zip bomb guard (streaming reader, row cap) | builder | todo | merged, test with a compressed file |
| 6 | Error log: `error_log` table (RLS, super admin read), server helper | builder | review (R16) | merged, pgTAP + unit |
| 7 | R14: delete export files after 7 days (in the daily cron) | builder | todo | merged, test |
| 8 | CI load test: 50 schools, 50,000 students, EXPLAIN ANALYZE, export timing (R15) | builder | todo | numbers written in HANDOFF.md |
| 9 | Owner tests every role in the demo (admin, teacher, parent) | owner | todo | findings sent to the reviewer |

## Later (needs the owner's yes)
- Full load test (1,000 schools, 500,000 students): may cost money.
- Production setup: external checklist in REVIEW.md.
- Human security test before the first paying school.
