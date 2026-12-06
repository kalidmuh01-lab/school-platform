-- Security (2026-12-06): Supabase advisor WARN anon/authenticated_security_definer_function_executable.
-- public.rls_auto_enable() is the platform's event-trigger helper (ensure_rls). It must never be callable via /rest/v1/rpc.
-- The event trigger keeps working (it runs as the function owner). Guarded: the function does not exist in local/CI Supabase.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
