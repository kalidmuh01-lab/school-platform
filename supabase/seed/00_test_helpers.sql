-- Test helpers for pgTAP (local and CI only, never in migrations).
-- tests.as_user(uid, aal) switches to the authenticated role with a fake JWT.
create schema if not exists tests;
grant usage on schema tests to public;

create or replace function tests.create_user(p_id uuid, p_email text, p_name text default '')
returns uuid
language plpgsql
as $$
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                          email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated',
          p_email, '', now(), '{"provider":"email","providers":["email"]}',
          jsonb_build_object('full_name', p_name), now(), now())
  on conflict (id) do nothing;
  return p_id;
end;
$$;

create or replace function tests.as_user(p_id uuid, p_aal text default 'aal2')
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

create or replace function tests.as_anon()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end;
$$;

create or replace function tests.as_service()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
end;
$$;

grant execute on all functions in schema tests to public;

-- Number of rows an UPDATE or DELETE actually changed (0 = blocked by RLS).
create or replace function tests.affected(p_sql text)
returns int
language plpgsql
as $$
declare n int;
begin
  execute format('with x as (%s returning 1) select count(*)::int from x', p_sql) into n;
  return n;
end;
$$;
grant execute on function tests.affected(text) to public;

-- Seed lookups by short name: tests.u('admin1.alpha'), tests.s('alpha').
create or replace function tests.u(p_name text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select id from auth.users where email = p_name || '@example.test' $$;

create or replace function tests.s(p_slug text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select id from public.schools where slug = p_slug $$;

grant execute on function tests.u(text), tests.s(text) to public;
