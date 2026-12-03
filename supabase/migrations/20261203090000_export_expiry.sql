-- R14 (review 05:55): export zips are a full copy of a school's personal data and were kept forever.
-- Now the daily cron (GET /api/cron/school-deletion) removes the file of every export older than
-- 7 days and marks the row 'expired' (file_path cleared). Files first, then the row: if the file
-- cannot be removed the row stays and the next run tries again. service_role only.

alter table public.data_exports drop constraint data_exports_status_check;
alter table public.data_exports add constraint data_exports_status_check
  check (status in ('pending', 'ready', 'failed', 'expired'));
create index data_exports_expiry_idx on public.data_exports (created_at) where status <> 'expired';

-- The path is deterministic, so a failed upload that left a file without file_path is cleaned too.
create or replace function private.exports_due_expiry()
returns table (id uuid, school_id uuid, file_path text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.school_id, e.school_id::text || '/' || e.id::text || '.zip'
  from public.data_exports e
  where e.status <> 'expired' and e.created_at < now() - interval '7 days'
  order by e.created_at
  limit 1000;
$$;

create or replace function private.expire_export(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.data_exports set status = 'expired', file_path = null
  where id = p_id and status <> 'expired' and created_at < now() - interval '7 days';
  return found;
end;
$$;

create or replace function public.exports_due_expiry()
returns table (id uuid, school_id uuid, file_path text)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.exports_due_expiry();
$$;

create or replace function public.expire_export(p_id uuid)
returns boolean
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.expire_export(p_id);
$$;

revoke all on function private.exports_due_expiry() from public, anon, authenticated;
revoke all on function private.expire_export(uuid) from public, anon, authenticated;
revoke all on function public.exports_due_expiry() from public, anon, authenticated;
revoke all on function public.expire_export(uuid) from public, anon, authenticated;
grant execute on function private.exports_due_expiry() to service_role;
grant execute on function private.expire_export(uuid) to service_role;
grant execute on function public.exports_due_expiry() to service_role;
grant execute on function public.expire_export(uuid) to service_role;
