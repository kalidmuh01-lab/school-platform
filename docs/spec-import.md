# Spec: import students and staff from a file

Owner decisions 2026-12-02:
- Always the safest and simplest option. File upload only (`.xlsx`, `.csv`). No Google API, no outside
  service, no PDF reading. Schools export from Google Sheets or Excel first.
- This applies to **every school**, existing and new. Every new school starts with the same
  "Get started" steps, and import is one of them.

Read CLAUDE.md first. Every rule there applies. Tests first, fake data only, one PR at a time.

---

## PR A: `feat/import-1-students`

### Files
| File | What |
|---|---|
| `src/lib/import/parse.ts` | Reads the upload into `{ headers: string[], rows: string[][] }`. `.csv` with `papaparse`, `.xlsx` with `exceljs` (first sheet only). Rejects other types, files over 5 MB and more than 5,000 rows. No formulas evaluated: read cell values as text. |
| `src/lib/import/columns.ts` | `guessColumns(headers)` maps headers to fields with a fixed list of English and Swahili names, case and space insensitive (for example `admission no`, `adm`, `namba ya usajili` → `admission_number`; `first name`, `jina la kwanza` → `first_name`). Unknown headers are ignored. |
| `src/lib/import/rows.ts` | `checkStudentRows(rows, mapping)` returns `{ ok: StudentInput[], errors: { row: number, reason: key }[] }`. Reuses the rules of `validate.ts` (same limits as the student form). Strips leading `= + - @` and tabs from every text cell. Duplicate admission numbers inside the file are errors. |
| `src/app/import/page.tsx` | Admin only. Step 1 upload, step 2 column mapping (dropdowns, prefilled by `guessColumns`), step 3 preview, step 4 result. Mobile first. |
| `src/app/import/actions.ts` | Two server actions: `previewImport(formData)` and `confirmImport(formData)`. Both get the file and mapping again and parse and check again. Nothing is kept between the two steps: the file never touches storage or the database. |
| `public/templates/students-en.xlsx`, `students-sw.xlsx` | Templates with the expected headers and two fake example rows. Linked from the import page. |
| `src/i18n/en.json`, `sw.json` | Every new string in both files. |
| `supabase/migrations/<ts>_import_audit.sql` | `public.log_import(p_kind text, p_created int, p_updated int, p_failed int)`: security invoker wrapper over `private.log_import`, which checks `private.is_school_admin_mfa` for the caller's school and writes one `audit_log` row (`action = 'import'`). Same pattern as `log_view`. `search_path = ''`. |

### How saving works
- `school_id` is always `tenant.schoolId` from the domain. The file can never set it. Any `school_id`
  or `id` column in the file is ignored.
- Use the admin's own Supabase session (`requireAccess()`), so RLS decides. No service role.
- Save students with `upsert(rows, { onConflict: "school_id,admission_number" })` in batches of 500.
  The unique constraint `(school_id, admission_number)` already exists, so a second import updates.
- Existing students not in the file are never deleted or changed.
- Row audits come from the existing audit trigger. Call `log_import` once at the end with the counts.
- If a batch fails, stop, show which rows were saved and which were not. Never retry silently.

### Tests first
- Unit (`tests/unit/import-*.test.ts`): parse csv and xlsx, size and row limits, wrong file type,
  `guessColumns` in English and Swahili, row checks, duplicates in the file, formula stripping.
- pgTAP: `log_import` refused for teacher, parent, anonymous, admin without MFA (switch on),
  admin of another school; allowed for the school's own admin.
- Integration: upsert under RLS by a teacher fails; a row with another school's `school_id` ends up in
  the admin's own school or fails, never in the other school.
- e2e (phone and desktop, EN and SW): upload a fake file, fix one mapping, preview shows counts and one
  error row, confirm, student list shows them; the same file again gives 0 new and N updated.
  A teacher opening `/import` gets not found. axe on every step.

---

## PR B: `feat/import-2-staff`

- Same page, second tab "Teachers and parents". Required columns: email, role (`teacher` or `parent`),
  full name. Parents may have `children` = admission numbers separated by `;`.
- Each valid row calls the existing `inviteMember` (`src/server/privileged/invite.ts`). Do not add a new
  privileged function. Max 200 invitations per import (email sending limits).
- Parents: after the invite, link children with the admin's session into `student_guardians`.
  An admission number that does not exist in this school is a row error.
- `already_member` is reported as "already invited", not as a failure.
- Tests first, as in PR A, plus: a parent row with another school's admission number never links.

---

## PR C: `feat/import-3-get-started` (applies to every new school)

- The school admin's dashboard shows a "Get started" card until all steps are done:
  1. Settings: program, years, terms (from the chosen school template)
  2. Import students
  3. Import teachers and parents
  4. Create classes and add students
- Each step is checked from real data (for example "students > 0"), not from a stored flag.
- The super admin's school creation keeps working as now; nothing extra is needed there.
- Tests: a new fake school with no data shows all four steps; after the import the step shows done.

## Not in scope
Google API, PDF reading, importing grades or attendance, deleting students by import.
