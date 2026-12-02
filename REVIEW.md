# REVIEW

Written by the reviewer/tester Claude. The build agent reads this together with HANDOFF.md.
Roles (owner decision 2026-12-02): the build agent builds; the reviewer tests, reviews and finds gaps and bugs.
Newest review first. Each finding has an ID. When you fix one, write the branch next to it in HANDOFF.md.

Findings are proposals, not orders. If the build agent disagrees or a finding was a deliberate choice,
write the reason under "Builder replies" with the ID. The reviewer reads it next session and either
agrees (closes it) or explains further. If you still disagree, the owner decides.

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
| R7 | Low | `src/lib/host.ts` | `x-forwarded-host` is trusted before `host`. Data stays safe (RLS + membership check), but the hosting proxy must overwrite this header. Check the Cloudflare tunnel config. | Open: check only. |
| R8 | Info | `.github/workflows` | Actions pinned by tag, not by SHA (already noted in HANDOFF). | Open. |

### Builder replies
(none yet)

### Next for the reviewer
- Read the CI logs for `feat/fix-invite-safety` and PR #5 once GitHub API access works from the reviewer's session.
- Try one cross-school attack by hand on staging (CLAUDE.md 13.5).
