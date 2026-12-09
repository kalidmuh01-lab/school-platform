# Privileged server code

The only folder allowed to read `SUPABASE_SERVICE_ROLE_KEY` or create a Supabase admin client.
`scripts/guard-service-role.mjs` fails CI if either appears anywhere else.

Every function here must:
1. Check the caller's permission with the caller's own session first (RLS or a `security definer` check function).
2. Do the smallest possible action.
3. Write an audit log row.

- `invite.ts`: invite a person to a school (auth user + email only; membership is inserted with the caller's session).
- `affiliate-invite.ts`: approve a member application (auth user + invite email only; the affiliate row and the
  application status are written with the super admin's session).
- `affiliate-application.ts`: a public "become a member" application (fix 7). Anyone may apply; the action has
  already run the bot trap, form checks and per-IP limit. Calls `submit_affiliate_application` (service role only)
  and writes a platform audit row without personal data.
- `school-deletion.ts`: the 30-day school deletion job (CLAUDE.md 8). Not a user action: it is called only by
  `GET /api/cron/school-deletion` with `Authorization: Bearer $CRON_SECRET` (no secret set = always 401).
  For every school in `leaving` status for 30+ days: removes its files in `report-cards` and `exports`
  (`{school_id}/...`), then calls `purge_school` (service_role only), which deletes the school row; every
  table cascades. If files fail, the row is kept and the next run retries. A platform audit row
  (`school_purged`) records each deletion. Schedule: once a day (e.g. Vercel Cron), set by the reviewer at deploy.
