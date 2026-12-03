-- Owner step 5: internal error log. No outside service.
-- Rows hold only a source name, an error code and a cleaned short message (the app strips
-- emails, numbers, tokens and keys before sending; this function caps lengths again).
-- school_id is null for platform-level errors (cron, signed-out pages), like audit_log.
-- Only a super admin with MFA can read. Nobody can update or delete through the API.

create table public.error_log (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools (id) on delete cascade,
  actor_user_id uuid,
  source text not null check (source ~ '^[a-z0-9_./:-]{1,80}$'),
  code text check (code is null or length(code) between 1 and 40),
  message text not null check (length(message) between 1 and 500),
  created_at timestamptz not null default now()
);
create index error_log_school_id_created_at_idx on public.error_log (school_id, created_at desc);
create index error_log_created_at_idx on public.error_log (created_at desc);

alter table public.error_log enable row level security;
alter table public.error_log force row level security;

revoke all on public.error_log from public, anon, authenticated;
grant select on public.error_log to authenticated;

create policy error_log_super_read on public.error_log for select to authenticated
  using ((select private.is_super_admin()) and (select private.is_aal2()));

-- Writes go only through this function. The school is kept only when the caller is a member
-- of it (a forged id becomes null). At most 300 rows per minute in total, so a flood of
-- calls cannot fill the table; extra rows are dropped quietly.
create or replace function private.log_error(p_source text, p_code text, p_message text, p_school uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid := null;
  v_source text := left(coalesce(p_source, ''), 80);
  v_msg text := left(coalesce(nullif(trim(p_message), ''), 'unknown error'), 500);
  v_code text := nullif(left(coalesce(p_code, ''), 40), '');
begin
  if v_source !~ '^[a-z0-9_./:-]{1,80}$' then
    v_source := 'unknown';
  end if;
  if (select count(*) from public.error_log e where e.created_at > now() - interval '1 minute') >= 300 then
    return;
  end if;
  if p_school is not null and (select auth.uid()) is not null and private.is_member(p_school) then
    v_school := p_school;
  end if;
  insert into public.error_log (school_id, actor_user_id, source, code, message)
  values (v_school, (select auth.uid()), v_source, v_code, v_msg);
end;
$$;

create or replace function public.log_error(p_source text, p_code text, p_message text, p_school uuid default null)
returns void
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.log_error(p_source, p_code, p_message, p_school);
$$;

revoke all on function public.log_error(text, text, text, uuid) from public;
grant execute on function public.log_error(text, text, text, uuid) to anon, authenticated, service_role;
revoke all on function private.log_error(text, text, text, uuid) from public;
grant execute on function private.log_error(text, text, text, uuid) to anon, authenticated, service_role;
