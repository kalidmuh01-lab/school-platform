-- Step 7.2: school data export (CLAUDE.md 8: CSV files in a zip plus report card PDFs).
-- Made by a school admin with MFA using their own session, stored in a private bucket
-- under {school_id}/{export_id}.zip. Only that school's admins (MFA) can read it.

create table public.data_exports (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  requested_by uuid references auth.users (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  file_path text check (file_path is null or file_path = school_id::text || '/' || id::text || '.zip'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id)
);
create index data_exports_school_id_idx on public.data_exports (school_id, created_at desc);

create or replace function private.set_export_requester()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.requested_by := coalesce((select auth.uid()), new.requested_by);
  return new;
end;
$$;

create trigger set_export_requester before insert on public.data_exports
  for each row execute function private.set_export_requester();
create trigger set_updated_at before update on public.data_exports
  for each row execute function private.set_updated_at();
create trigger forbid_owner_change before update on public.data_exports
  for each row execute function private.forbid_owner_change();
create trigger audit after insert or update or delete on public.data_exports
  for each row execute function private.audit_row();

alter table public.data_exports enable row level security;
alter table public.data_exports force row level security;
revoke all on public.data_exports from anon, authenticated, service_role;
grant select, insert, update on public.data_exports to authenticated;
grant select, insert, update, delete on public.data_exports to service_role;

create policy data_exports_select on public.data_exports for select to authenticated
  using ((select private.is_school_admin_mfa(school_id)));
create policy data_exports_insert on public.data_exports for insert to authenticated
  with check ((select private.is_school_admin_mfa(school_id)) and status = 'pending' and file_path is null);
create policy data_exports_update on public.data_exports for update to authenticated
  using ((select private.is_school_admin_mfa(school_id)))
  with check ((select private.is_school_admin_mfa(school_id)));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exports', 'exports', false, 524288000, array['application/zip'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy exports_files_select on storage.objects for select to authenticated
  using (bucket_id = 'exports' and (select private.is_school_admin_mfa(private.path_school(name))));
create policy exports_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'exports' and (select private.is_school_admin_mfa(private.path_school(name))));
create policy exports_files_update on storage.objects for update to authenticated
  using (bucket_id = 'exports' and (select private.is_school_admin_mfa(private.path_school(name))))
  with check (bucket_id = 'exports' and (select private.is_school_admin_mfa(private.path_school(name))));

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
revoke execute on function private.promotion_plan(uuid) from anon, authenticated, service_role;
