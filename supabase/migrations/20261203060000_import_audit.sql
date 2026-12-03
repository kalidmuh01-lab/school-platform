-- Import PR A (docs/spec-import.md): one audit row per file import, with the counts only.
-- Row-level audits come from the existing audit trigger on students.
-- The school is passed by the app (tenant.schoolId from the domain); the caller must be that
-- school's admin with MFA, so an admin of school A can never log for school B.

create or replace function private.log_import(p_school uuid, p_kind text, p_created int, p_updated int, p_failed int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
     or p_school is null
     or p_kind is null or p_kind not in ('students', 'staff')
     or coalesce(p_created, -1) < 0 or coalesce(p_updated, -1) < 0 or coalesce(p_failed, -1) < 0
     or not private.is_school_admin_mfa(p_school) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.audit_log (school_id, actor_user_id, action, table_name, details)
  values (p_school, (select auth.uid()), 'import', p_kind,
          jsonb_build_object('kind', p_kind, 'created', p_created, 'updated', p_updated, 'failed', p_failed));
end;
$$;

create or replace function public.log_import(p_school uuid, p_kind text, p_created int, p_updated int, p_failed int)
returns void
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.log_import(p_school, p_kind, p_created, p_updated, p_failed);
$$;

revoke all on function public.log_import(uuid, text, int, int, int) from public, anon;
grant execute on function public.log_import(uuid, text, int, int, int) to authenticated;

revoke all on function private.log_import(uuid, text, int, int, int) from public;
grant execute on function private.log_import(uuid, text, int, int, int) to anon, authenticated, service_role;
