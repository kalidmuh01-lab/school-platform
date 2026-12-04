# Backup and restore

CLAUDE.md section 8: "Supabase daily backups. Document the restore steps and test a
restore once before launch." This is that runbook. `tests/unit/backup-doc.test.ts`
fails CI if a storage bucket or an env variable is added without being named here.

Never write keys, passwords or connection strings with passwords into this file,
a ticket or a chat. Use placeholders like `<project-ref>`.

## What is backed up

| Part | Where it lives | Backed up by | Notes |
|---|---|---|---|
| Database (all `public`, `private`, `auth` and `storage` schema rows) | Supabase Postgres | Supabase daily backups (paid plans; kept 7 days on Pro). Point-in-time recovery (PITR) is an add-on that costs money: owner decides. | Includes users, memberships, audit log and the `storage.objects` metadata rows. |
| Files in bucket `report-cards` | Supabase Storage, path `{school_id}/{uuid}.pdf` | NOT in the database backup | Can be regenerated from the database (publish again), so losing them is an inconvenience, not data loss. |
| Files in bucket `exports` | Supabase Storage, path `{school_id}/...zip` | NOT in the database backup | Short-lived. The admin can run a new export. |
| Schema | `supabase/migrations/` in Git | Git | A new empty project can always be rebuilt from Git. |
| Settings and secrets | Vercel env + Supabase dashboard | Owner's password manager | See the list under "Restore the database", step 6. |

Free-plan projects have no downloadable daily backups. Before the first paying school
the production project must be on a plan with daily backups (owner's decision, costs money).

Extra safety net, no cost: a weekly logical dump kept by the owner, outside Supabase:

```sh
# Run from a trusted machine. The connection string comes from the dashboard
# (Project Settings > Database) and is typed in, never saved in a file in Git.
supabase db dump --db-url "<connection-string>" -f schema.sql
supabase db dump --db-url "<connection-string>" --data-only -f data.sql
supabase db dump --db-url "<connection-string>" --role-only -f roles.sql
```

Keep the dump files encrypted; they contain student data.

## Restore the database

Two ways. Pick A when the project still exists, B when it is lost or must stay untouched.

A. Restore in place (whole project goes back to the backup time):

1. Tell the schools: short downtime, changes after the backup time are lost.
2. Pause the daily deletion cron (`/api/cron/school-deletion`) so it does not run during the restore.
3. Dashboard > Database > Backups: pick the backup (or a PITR time) and restore. The project is unavailable while it runs.
4. Go to "After a restore".

B. Restore into a new project (also what the drill uses):

1. Create a new Supabase project in the same region (a new project can cost money: owner's yes first).
2. Download the backup from Dashboard > Database > Backups (or use the weekly dump).
3. Restore: `psql "<new-connection-string>" -f roles.sql`, then the schema file, then the data file
   (with `session_replication_role = replica` for the data file, so triggers like the
   archived-year guard and `forbid_owner_change` do not refuse old rows).
4. Check the schema matches Git: `supabase db diff --linked` must show no changes.
5. Recreate the buckets by running the migrations' bucket statements (they use `on conflict`, safe to repeat).
6. Point the app at the new project. Env variables to set (values from the password manager / new dashboard):
   - `NEXT_PUBLIC_SUPABASE_URL`: new project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: new anon key
   - `SUPABASE_SERVICE_ROLE_KEY`: new service role key (server only)
   - `PLATFORM_ROOT_DOMAIN`: unchanged
   - `REQUIRE_ADMIN_MFA`: empty (on) in production
   - `CRON_SECRET`: unchanged, or a new one also set in the cron caller
   - `WHATSAPP_NUMBER`: unchanged (optional; empty hides the WhatsApp button)
7. Auth settings are not in the dump: set Site URL, redirect URLs (`*.<PLATFORM_ROOT_DOMAIN>`), SMTP and the
   invite template (`supabase/templates/invite.html`) in the new project.
8. Go to "After a restore".

Users keep their passwords (hashes are in `auth.users`). MFA factors are restored too.
All sessions end; everyone signs in again.

## Restore storage files

Storage files are not in the database backup. After a restore, `storage.objects` rows may
point at files that are gone (or files may exist without a row).

1. `report-cards`: for each published report card whose file is missing, publish the PDF again
   (the app regenerates it from the database). Report the count to the owner.
2. `exports`: nothing to restore. Mark exports whose file is missing as failed and ask the
   admin to run a new export.
3. If a copy of the files exists, upload them back with the same paths `{school_id}/...`.
   A scripted file copy is not built yet (it would need the service role key and must live in
   `src/server/privileged/`); until then report cards are regenerated as in step 1.

## After a restore

1. Schools deleted after the backup time come back. Look up the platform audit rows with
   action `school_purged` that are newer than the backup time (they are in the audit log of the
   live project, or in the owner's log if the project was lost) and run the purge again for
   each school id (`private.purge_school`), before the cron is resumed. A deleted school must stay deleted.
2. Schools in `leaving` status: their 30-day clock (`leaving_requested_at`) is restored as is. Nothing to do.
3. Run the checks: `supabase test db` against a copy is not possible on production, so instead
   sign in as one admin, one teacher and one parent of a test school and open a class, attendance
   and a report card.
4. Resume the deletion cron.
5. Write a line in the audit log / owner report: backup time used, why, who did it.

## Restore drill

Before launch, and then once a year, on the staging project only (fake data):

1. Note a few counts on staging: schools, students, results, report cards.
2. Take a dump (commands above) or download the latest daily backup.
3. Do "Restore into a new project" (B) into a throwaway project (owner's yes if it costs money).
4. Compare the counts, sign in as a seed admin and a parent, open a report card.
5. Delete the throwaway project. Add a row to the drill log.

## Drill log

| Date | Project | Backup used | Result | By |
|---|---|---|---|---|
| (none yet) | staging | | Drill must be done before launch. | |
