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

## Owner decision 2026-12-03 06:40: save quota
Only the tasks marked NOW below, then STOP and wait until the owner has tested the demo.
Everything else waits. The reviewer's hourly run is paused. The owner works on design this weekend.

## Today: Thursday 2026-12-03
| # | Task | Owner | Status | Done when |
|---|---|---|---|---|
| 1 | R12: only mapped fields on re-import; remove committed `node_modules` | builder | done | merged into mvp, CI green |
| 2 | Import PR B: teachers and parents as invitations | builder | done | merged into mvp, CI green |
| 3 | NOW (2nd): Staging: all new migrations (incl. error_log) + 20261203060000 demo restart; send the owner the link and test logins | builder | todo | owner can open /import in the demo |
| 4 | Import PR C: "Get started" for every school | builder | done | merged, CI green |
| 5 | LATER (before pilot): R13: xlsx zip bomb guard (streaming reader, row cap) | builder | todo | merged, test with a compressed file |
| 6 | NOW (1st): R16 error log: no anon, cap per caller, delete after 30 days | builder | todo | merged, pgTAP + unit |
| 7 | LATER (before pilot): R14: delete export files after 7 days (in the daily cron) | builder | todo | merged, test |
| 8 | LATER (before pilot): CI load test: 50 schools, 50,000 students, EXPLAIN ANALYZE, export timing (R15) | builder | todo | numbers written in HANDOFF.md |
| 9 | NEXT, after 3: Owner tests every role in the demo (admin, teacher, parent) | owner | todo | findings sent to the reviewer |

## Later (needs the owner's yes)
- Full load test (1,000 schools, 500,000 students): may cost money.
- Production setup: external checklist in REVIEW.md.
- Human security test before the first paying school.
