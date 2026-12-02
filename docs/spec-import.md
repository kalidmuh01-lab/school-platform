# Spec: import students and staff from a file

Owner decision 2026-12-02: always the safest and simplest option. File upload only.
No Google API, no outside service, no PDF reading. Schools export from Google Sheets or Excel first.

## Scope
- Admin uploads `.xlsx` or `.csv` (max 5 MB, max 5,000 rows per file).
- Students: saved directly. Key: `admission_number`. Same file twice updates, never duplicates.
- Teachers and parents: each row becomes an invitation (email required), through the existing
  `inviteMember` in `src/server/privileged/`. Parents are linked to children by admission number.
- A downloadable template in English and Swahili, so schools with PDFs copy their data into it once.

## Flow
1. Upload (school admin only, MFA rules as everywhere).
2. Column mapping: the app guesses, the admin corrects.
3. Preview: counts of new, updated and failed rows, with row numbers and reasons. Nothing saved yet.
4. Confirm: saved in batches with the admin's own session; one audit row per import plus row audits.

## Security rules
- Parse on the server only, with `exceljs` and `papaparse`. Do not use the npm `xlsx` package
  (known high vulnerabilities; `npm audit` fails).
- `school_id` always comes from the domain's school. Any `school_id` or id column in the file is ignored.
- All writes use the admin's session, so RLS decides. No service role except the existing invite function.
- Validate every cell like the student form (`validate.ts`). Strip leading `= + - @` from text cells
  so a later CSV export cannot run formulas.
- The uploaded file is not stored after the import.

## Tests first
- Unit: column guessing, row validation, formula stripping, duplicate handling.
- pgTAP or integration: a teacher or parent cannot import; a file row with another school's id lands in
  the admin's own school or fails, never in the other school.
- e2e (phone and desktop, EN and SW): import a fake file, preview, confirm, re-import gives 0 new.
- Fake data only.

## Order
After R4 and R8. One PR for students, then one PR for staff invitations.
