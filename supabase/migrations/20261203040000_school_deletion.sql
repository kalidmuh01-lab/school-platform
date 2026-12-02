-- Step 7.3: school deletion job (CLAUDE.md 8 "School leaving").
-- A school in 'leaving' status is permanently deleted 30 days after leaving_requested_at.
-- Every school table references schools(id) ON DELETE CASCADE, so deleting the school row
-- deletes all of its data. Files in Storage are removed first by the privileged job
-- (src/server/privileged/school-deletion.ts), because Storage objects must go through the API.
-- Only service_role may run these functions; they run as the table owner, which is what the
-- archived-year and audit-log guards allow for this job.

create or replace function private.school_is_due(p_school uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.schools s
    where s.id = p_school
      and s.status = 'leaving'
      and s.leaving_requested_at is not null
      and s.leaving_requested_at <= now() - interval '30 days');
$$;

create or replace function private.school_deletion_due()
returns table (school_id uuid, slug text, leaving_requested_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.slug, s.leaving_requested_at
  from public.schools s
  where s.status = 'leaving'
    and s.leaving_requested_at is not null
    and s.leaving_requested_at <= now() - interval '30 days'
  order by s.leaving_requested_at
  limit 50;
$$;

-- Returns true when the school was deleted, false when it is not due (nothing happens).
create or replace function private.purge_school(p_school uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
  v_leaving timestamptz;
begin
  -- Lock the row so a concurrent status change cannot slip in between check and delete.
  select s.slug, s.leaving_requested_at into v_slug, v_leaving
  from public.schools s where s.id = p_school for update;
  if v_slug is null or not private.school_is_due(p_school) then
    return false;
  end if;

  delete from public.schools where id = p_school;

  -- Platform-level record (school_id null), no personal data: only id, slug and dates.
  insert into public.audit_log (school_id, actor_user_id, action, table_name, record_id, details)
  values (null, (select auth.uid()), 'school_purged', 'schools', p_school,
          jsonb_build_object('slug', v_slug, 'leaving_requested_at', v_leaving, 'purged_at', now()));
  return true;
end;
$$;

-- API wrappers: security invoker (the coverage guard forbids definer functions in public).
-- Only service_role may execute them, and only service_role may execute the private functions.
create or replace function public.school_deletion_due()
returns table (school_id uuid, slug text, leaving_requested_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$ select * from private.school_deletion_due(); $$;

create or replace function public.purge_school(p_school uuid)
returns boolean
language sql
security invoker
set search_path = ''
as $$ select private.purge_school(p_school); $$;

revoke all on function private.school_is_due(uuid) from public, anon, authenticated, service_role;
revoke all on function private.school_deletion_due() from public, anon, authenticated;
revoke all on function private.purge_school(uuid) from public, anon, authenticated;
revoke all on function public.school_deletion_due() from public, anon, authenticated;
revoke all on function public.purge_school(uuid) from public, anon, authenticated;
grant execute on function private.school_deletion_due() to service_role;
grant execute on function private.purge_school(uuid) to service_role;
grant execute on function public.school_deletion_due() to service_role;
grant execute on function public.purge_school(uuid) to service_role;
