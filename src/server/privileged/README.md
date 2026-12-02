# Privileged server code

The only folder allowed to read `SUPABASE_SERVICE_ROLE_KEY` or create a Supabase admin client.
`scripts/guard-service-role.mjs` fails CI if either appears anywhere else.

Every function here must:
1. Check the caller's permission with the caller's own session first (RLS or a `security definer` check function).
2. Do the smallest possible action.
3. Write an audit log row.

Empty in step 0.
