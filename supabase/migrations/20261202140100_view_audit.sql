-- Step 2.1: audit every view of a student's record, grades or report card (CLAUDE.md 8).
-- The app calls public.log_view after it has read the row with the user's own session.

create or replace function private.log_view(p_table text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
begin
  if (select auth.uid()) is null or p_table not in ('students', 'assessment_results', 'report_cards') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  execute format('select school_id from public.%I where id = $1', p_table) into v_school using p_id;
  -- Only log rows in a school where the caller is an active member.
  if v_school is null or not private.is_member(v_school) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.audit_log (school_id, actor_user_id, action, table_name, record_id)
  values (v_school, (select auth.uid()), 'view', p_table, p_id);
end;
$$;

create or replace function public.log_view(p_table text, p_id uuid)
returns void
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.log_view(p_table, p_id);
$$;

revoke all on function public.log_view(text, uuid) from public, anon;
grant execute on function public.log_view(text, uuid) to authenticated;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
