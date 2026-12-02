-- MFA switch (owner decision 2026-12-02): admin MFA can be turned off on the TEST level only.
-- Default is ON. Production keeps require_mfa = 'true'; only the owner turns it on/off there.
-- Lives in the private schema: no API access, no school_id (platform-wide setting).
create table private.platform_settings (
  key text primary key check (key in ('require_mfa')),
  value text not null check (value in ('true', 'false'))
);
insert into private.platform_settings (key, value) values ('require_mfa', 'true');
revoke all on private.platform_settings from public, anon, authenticated;

-- "MFA satisfied": aal2 session, or the platform has MFA switched off.
create or replace function private.is_aal2()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()->>'aal') = 'aal2', false)
      or coalesce((select value = 'false' from private.platform_settings where key = 'require_mfa'), false);
$$;
revoke all on function private.is_aal2() from public;
grant execute on function private.is_aal2() to anon, authenticated, service_role;
