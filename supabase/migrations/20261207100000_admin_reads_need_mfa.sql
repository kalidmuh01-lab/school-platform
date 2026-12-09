-- Security fix 1 (docs/security-fixes-before-launch.md): admins need MFA to read, not only to write.
--
-- Before: write policies required aal2, but read policies only asked for the role. The anon key and
-- the Supabase URL are public, so anyone with a school admin's password could sign in straight
-- against Supabase (aal1) and read the whole school, and a super admin's password alone read every
-- school, profile, membership and the audit log.
--
-- Now the two helpers every policy is built on carry the MFA rule themselves:
--   * private.has_role: a school_admin membership counts only with aal2. Other roles (teacher,
--     parent) are unchanged, so a person who is also a teacher keeps that access with aal1.
--   * private.is_super_admin: true only with aal2.
-- private.is_aal2() is also true when the platform MFA switch is off (test level only), so the
-- test level behaves as before.
--
-- Own rows stay readable with aal1 (profiles_select_own, memberships_select on user_id), so the
-- app can still see that the person is an admin and send them to the MFA step.

create or replace function private.has_role(p_school uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.schools s on s.id = m.school_id
    where m.user_id = (select auth.uid())
      and m.school_id = p_school
      and m.status = 'active'
      and m.role = any (p_roles)
      and (m.role <> 'school_admin' or private.is_aal2())
      and s.status in ('active', 'leaving'));
$$;

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.is_super_admin from public.profiles p where p.user_id = (select auth.uid())),
    false)
    and private.is_aal2();
$$;

-- The password step of a sign-in is audited before MFA, so log_login checks the membership (or
-- the super admin flag) itself, without the MFA rule. It only writes an audit row.
create or replace function private.log_login(p_school uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_school is null then
    if not exists (select 1 from public.profiles p where p.user_id = v_uid and p.is_super_admin) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
  elsif not exists (
    select 1
    from public.memberships m
    join public.schools s on s.id = m.school_id
    where m.user_id = v_uid
      and m.school_id = p_school
      and m.status = 'active'
      and s.status in ('active', 'leaving')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.audit_log (school_id, actor_user_id, action, table_name, record_id)
  values (p_school, v_uid, 'login', 'auth', v_uid);
end;
$$;

revoke all on function private.has_role(uuid, text[]) from public;
revoke all on function private.is_super_admin() from public;
revoke all on function private.log_login(uuid) from public, anon;
grant execute on function private.has_role(uuid, text[]) to anon, authenticated, service_role;
grant execute on function private.is_super_admin() to anon, authenticated, service_role;
grant execute on function private.log_login(uuid) to authenticated;
