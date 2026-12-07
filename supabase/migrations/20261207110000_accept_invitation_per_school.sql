-- Fix 6 (docs/security-fixes-before-launch.md): invitations are accepted per school.
--
-- Before: accept_my_invitations() set every invited membership of the caller to active, and the app
-- called it on every sign-in, on any domain. A school admin could invite any existing account and
-- it became an active member the next time that person signed in anywhere, without going near the
-- inviting school.
--
-- Now accept_my_invitations(p_school) accepts only the caller's invitations in p_school. The app
-- passes the school of the domain the person signs in on (null on the platform domain). Signing in
-- on the school's own domain is the person saying yes. The email must still be confirmed.

drop function if exists public.accept_my_invitations();
drop function if exists private.accept_my_invitations();

create or replace function private.accept_my_invitations(p_school uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if (select auth.uid()) is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_school is null then
    return 0;
  end if;
  update public.memberships m
     set status = 'active'
   where m.user_id = (select auth.uid())
     and m.school_id = p_school
     and m.status = 'invited'
     and exists (select 1 from auth.users u
                 where u.id = (select auth.uid()) and u.email_confirmed_at is not null);
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function public.accept_my_invitations(p_school uuid)
returns integer
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.accept_my_invitations(p_school);
$$;

revoke all on function private.accept_my_invitations(uuid) from public, anon;
revoke all on function public.accept_my_invitations(uuid) from public, anon;
grant execute on function private.accept_my_invitations(uuid) to authenticated;
grant execute on function public.accept_my_invitations(uuid) to authenticated;
