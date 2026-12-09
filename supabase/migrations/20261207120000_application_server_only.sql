-- Fix 7 (docs/security-fixes-before-launch.md): affiliate applications come in only through the server.
--
-- Before: anon could call submit_affiliate_application straight through the API with the public
-- anon key, past the app's per-IP limit. Only the database cap of 200 applications per hour held,
-- and anyone could fill it and block real applicants for an hour.
--
-- Now only the service role may call it. The app calls it from src/server/privileged/
-- (affiliate-application.ts) after its bot trap and per-IP limit (and a host rate-limit rule in
-- production), and writes an audit row. The per-email and per-hour caps in the function stay.

revoke all on function public.submit_affiliate_application(text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function private.submit_affiliate_application(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_affiliate_application(text, text, text, text, text, text) to service_role;
grant execute on function private.submit_affiliate_application(text, text, text, text, text, text) to service_role;
