-- UI-REVIEW-2 item 1: people invited without a name showed as "-" in the members list and in the
-- teacher and parent dropdowns. A school admin (MFA) may now read the email of the people in
-- their own school, for at most 200 memberships at a time (one page of a list).
-- Same pattern as private.school_admin_list: the check is inside a private definer function,
-- the API only sees a security invoker wrapper. No new column, no copy of the email.

create or replace function private.member_contacts(p_school uuid, p_ids uuid[])
returns table (membership_id uuid, email text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_school_admin_mfa(p_school) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_ids), 0) > 200 then
    raise exception 'at most 200 memberships at a time' using errcode = '22023';
  end if;
  return query
  select m.id, u.email::text
  from public.memberships m
  join auth.users u on u.id = m.user_id
  where m.school_id = p_school
    and m.id = any (coalesce(p_ids, array[]::uuid[]));
end;
$$;

create or replace function public.member_contacts(p_school uuid, p_ids uuid[])
returns table (membership_id uuid, email text)
language sql stable security invoker set search_path = ''
as $$ select * from private.member_contacts(p_school, p_ids); $$;

revoke all on function private.member_contacts(uuid, uuid[]) from public, anon;
revoke all on function public.member_contacts(uuid, uuid[]) from public, anon;
grant execute on function private.member_contacts(uuid, uuid[]) to authenticated;
grant execute on function public.member_contacts(uuid, uuid[]) to authenticated;
