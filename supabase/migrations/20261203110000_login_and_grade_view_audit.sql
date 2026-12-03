-- R20 (REVIEW.md review 7): CLAUDE.md 8 asks to audit every login and every view of grades.
-- 1. log_view also accepts 'assessments' (one row per opened assessment, not per student result).
-- 2. log_login(p_school): one row per sign-in, for the school of the domain (member only) or,
--    with null, for the platform (super admin only).

create or replace function private.log_view(p_table text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
begin
  if (select auth.uid()) is null or p_table not in ('students', 'assessment_results', 'assessments', 'report_cards') then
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

create or replace function private.log_login(p_school uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_school is null then
    if not private.is_super_admin() then
      raise exception 'not allowed' using errcode = '42501';
    end if;
  elsif not private.is_member(p_school) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.audit_log (school_id, actor_user_id, action, table_name, record_id)
  values (p_school, v_uid, 'login', 'auth', v_uid);
end;
$$;

create or replace function public.log_login(p_school uuid)
returns void language sql volatile security invoker set search_path = ''
as $$ select private.log_login(p_school); $$;

revoke all on function private.log_login(uuid) from public, anon;
grant execute on function private.log_login(uuid) to authenticated;
revoke all on function public.log_login(uuid) from public, anon;
grant execute on function public.log_login(uuid) to authenticated;
