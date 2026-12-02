-- Step 1.5: accepting invitations. A membership goes from invited to active only for the
-- user it belongs to, and only once their email is confirmed (they used the invite link).
-- Disabled memberships stay disabled.

create or replace function private.accept_my_invitations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if (select auth.uid()) is null then
    return 0;
  end if;
  update public.memberships m
     set status = 'active'
   where m.user_id = (select auth.uid())
     and m.status = 'invited'
     and exists (select 1 from auth.users u
                 where u.id = (select auth.uid()) and u.email_confirmed_at is not null);
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function public.accept_my_invitations()
returns integer
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.accept_my_invitations();
$$;

revoke all on function public.accept_my_invitations() from public, anon;
grant execute on function public.accept_my_invitations() to authenticated;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
