-- Security fix: a pending invitation must not reveal the invitee's profile.
-- Before: any membership row counted, including status 'invited'. A school admin could
-- invite any email address and then read that person's name and phone, even if the
-- person belongs to another school and never accepts.
-- After: only members who have accepted (active, or later disabled) are visible.
create or replace function private.admin_shares_school_with(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships target
    where target.user_id = p_user
      and target.status <> 'invited'
      and private.has_role(target.school_id, array['school_admin']));
$$;

revoke all on function private.admin_shares_school_with(uuid) from public;
grant execute on function private.admin_shares_school_with(uuid) to anon, authenticated, service_role;
