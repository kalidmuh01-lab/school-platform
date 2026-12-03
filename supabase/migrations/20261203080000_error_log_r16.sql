-- R16 (review 06:35): public.log_error was executable by anon and the cap was global, so one
-- script could fill the table and push out real errors.
-- Now: anon cannot call it (signed-out errors go to the server log only), the cap is per caller
-- (20 rows per minute per signed-in user; 300 per minute for service_role together), and rows
-- older than 30 days are deleted by the daily cron (public.purge_old_errors, service_role only).

create index error_log_actor_created_at_idx on public.error_log (actor_user_id, created_at desc);

create or replace function private.log_error(p_source text, p_code text, p_message text, p_school uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_school uuid := null;
  v_source text := left(coalesce(p_source, ''), 80);
  v_msg text := left(coalesce(nullif(trim(p_message), ''), 'unknown error'), 500);
  v_code text := nullif(left(coalesce(p_code, ''), 40), '');
begin
  if v_uid is null and (select auth.role()) is distinct from 'service_role' then
    return;
  end if;
  if v_source !~ '^[a-z0-9_./:-]{1,80}$' then
    v_source := 'unknown';
  end if;
  if v_uid is not null then
    if (select count(*) from public.error_log e
        where e.actor_user_id = v_uid and e.created_at > now() - interval '1 minute') >= 20 then
      return;
    end if;
  elsif (select count(*) from public.error_log e
         where e.actor_user_id is null and e.created_at > now() - interval '1 minute') >= 300 then
    return;
  end if;
  if p_school is not null and v_uid is not null and private.is_member(p_school) then
    v_school := p_school;
  end if;
  insert into public.error_log (school_id, actor_user_id, source, code, message)
  values (v_school, v_uid, v_source, v_code, v_msg);
end;
$$;

revoke execute on function public.log_error(text, text, text, uuid) from public, anon;
revoke execute on function private.log_error(text, text, text, uuid) from public, anon;
grant execute on function public.log_error(text, text, text, uuid) to authenticated, service_role;
grant execute on function private.log_error(text, text, text, uuid) to authenticated, service_role;

create or replace function private.purge_old_errors()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.error_log where created_at < now() - interval '30 days';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.purge_old_errors()
returns integer
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.purge_old_errors();
$$;

revoke all on function private.purge_old_errors() from public, anon, authenticated;
revoke all on function public.purge_old_errors() from public, anon, authenticated;
grant execute on function private.purge_old_errors() to service_role;
grant execute on function public.purge_old_errors() to service_role;
