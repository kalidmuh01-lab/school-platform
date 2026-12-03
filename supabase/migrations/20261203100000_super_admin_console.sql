-- Super admin console (feat/superadmin-ui). Only a super admin with MFA (aal2) may use these.
-- Writes keep going through audited tables (audit_row triggers record the super admin as actor).
--
-- 1. create_school: school + verified subdomain + optional template, in one transaction.
--    apply_school_template is security invoker and its tables only let school admins write, so the
--    super admin path runs it inside this definer function after the super admin check.
-- 2. school_overview: paged list of schools with student and admin counts (super admin cannot
--    read students through RLS, and should not need to: counts only).
-- 3. school_admin_list: the admins of one school with their email (auth.users is not readable
--    through the API), so the super admin can see who was invited.
-- Suspend, reactivate and "request deletion" use the existing schools_update_super policy and the
-- R10 trigger that owns leaving_requested_at, so no new write path is added for them.

create or replace function private.require_super_admin_mfa()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (private.is_super_admin() and private.is_aal2()) then
    raise exception 'super admin with MFA only' using errcode = '42501';
  end if;
end;
$$;

create or replace function private.create_school(
  p_name text, p_slug text, p_hostname text, p_template text, p_locale text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_host text := lower(trim(coalesce(p_hostname, '')));
begin
  perform private.require_super_admin_mfa();
  if p_template not in ('kenya_cbc', 'madrasa', 'blank') then
    raise exception 'unknown template' using errcode = '22023';
  end if;
  if coalesce(p_locale, '') not in ('en', 'sw') then
    raise exception 'unknown language' using errcode = '22023';
  end if;
  -- The app builds the hostname as {slug}.{PLATFORM_ROOT_DOMAIN}; the database only checks the slug part.
  if left(v_host, length(v_slug) + 1) <> v_slug || '.' then
    raise exception 'hostname must be the slug followed by the platform domain' using errcode = '22023';
  end if;

  insert into public.schools (name, slug, default_locale)
  values (trim(p_name), v_slug, p_locale)
  returning id into v_school;

  insert into public.school_domains (school_id, hostname, kind)
  values (v_school, v_host, 'subdomain');

  if p_template <> 'blank' then
    perform public.apply_school_template(
      v_school, p_template, case p_template when 'kenya_cbc' then 'Kenya CBC' else 'Madrasa' end);
  end if;
  return v_school;
end;
$$;

create or replace function private.school_overview(p_search text, p_limit integer, p_offset integer)
returns table (
  id uuid, name text, slug text, status text, leaving_requested_at timestamptz, created_at timestamptz,
  hostname text, students bigint, admins bigint, total bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := nullif(lower(trim(coalesce(p_search, ''))), '');
begin
  perform private.require_super_admin_mfa();
  return query
  select s.id, s.name, s.slug, s.status, s.leaving_requested_at, s.created_at,
         (select d.hostname from public.school_domains d
           where d.school_id = s.id and d.kind = 'subdomain' order by d.created_at limit 1),
         (select count(*) from public.students st where st.school_id = s.id and st.status = 'active'),
         (select count(*) from public.memberships m
           where m.school_id = s.id and m.role = 'school_admin' and m.status <> 'disabled'),
         count(*) over ()
  from public.schools s
  where v_q is null or position(v_q in lower(s.name)) > 0 or position(v_q in s.slug) > 0
  order by s.name, s.id
  limit least(greatest(coalesce(p_limit, 50), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function private.school_admin_list(p_school uuid)
returns table (membership_id uuid, status text, full_name text, email text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_super_admin_mfa();
  return query
  select m.id, m.status, coalesce(p.full_name, ''), u.email::text, m.created_at
  from public.memberships m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.user_id = m.user_id
  where m.school_id = p_school and m.role = 'school_admin'
  order by m.created_at;
end;
$$;

-- API wrappers (security invoker). The checks are inside the private functions.
create or replace function public.create_school(
  p_name text, p_slug text, p_hostname text, p_template text, p_locale text)
returns uuid language sql security invoker set search_path = ''
as $$ select private.create_school(p_name, p_slug, p_hostname, p_template, p_locale); $$;

create or replace function public.school_overview(p_search text, p_limit integer, p_offset integer)
returns table (
  id uuid, name text, slug text, status text, leaving_requested_at timestamptz, created_at timestamptz,
  hostname text, students bigint, admins bigint, total bigint)
language sql stable security invoker set search_path = ''
as $$ select * from private.school_overview(p_search, p_limit, p_offset); $$;

create or replace function public.school_admin_list(p_school uuid)
returns table (membership_id uuid, status text, full_name text, email text, created_at timestamptz)
language sql stable security invoker set search_path = ''
as $$ select * from private.school_admin_list(p_school); $$;

revoke all on function private.require_super_admin_mfa() from public, anon;
revoke all on function private.create_school(text, text, text, text, text) from public, anon;
revoke all on function private.school_overview(text, integer, integer) from public, anon;
revoke all on function private.school_admin_list(uuid) from public, anon;
grant execute on function private.require_super_admin_mfa() to authenticated;
grant execute on function private.create_school(text, text, text, text, text) to authenticated;
grant execute on function private.school_overview(text, integer, integer) to authenticated;
grant execute on function private.school_admin_list(uuid) to authenticated;

revoke all on function public.create_school(text, text, text, text, text) from public, anon;
revoke all on function public.school_overview(text, integer, integer) from public, anon;
revoke all on function public.school_admin_list(uuid) from public, anon;
grant execute on function public.create_school(text, text, text, text, text) to authenticated;
grant execute on function public.school_overview(text, integer, integer) to authenticated;
grant execute on function public.school_admin_list(uuid) to authenticated;
