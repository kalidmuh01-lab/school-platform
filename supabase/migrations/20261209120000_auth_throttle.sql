-- Security review 2026-12-09, finding 3: sign-in and MFA attempt limits that hold on every server.
--
-- Before: the R19 limits (src/lib/attempt-limit.ts) counted failures in one server's memory.
-- Vercel runs many instances, so an attacker got the limit once per instance and a cold start
-- reset it. Now the failures are also counted here, shared by every instance.
--
-- * No personal data: only a SHA-256 hash of "kind:ip|email", "e:email" or "i:ip" is stored.
-- * Only the service role may call the functions (src/server/privileged/auth-throttle.ts), so
--   nobody can read, fill or clear the counters through the public API.
-- * Rows older than the window are removed on every recorded failure (the table stays small).
-- * Same limits as the memory limiter: per (IP + email), per email and per IP in 15 minutes.

create table private.auth_throttle (
  id bigint generated always as identity primary key,
  scope text not null check (scope in ('login', 'mfa')),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create index auth_throttle_lookup_idx on private.auth_throttle (scope, key_hash, created_at);
create index auth_throttle_created_idx on private.auth_throttle (created_at);
alter table private.auth_throttle enable row level security;
alter table private.auth_throttle force row level security;
revoke all on private.auth_throttle from public, anon, authenticated, service_role;

-- The three keys of one attempt, hashed. Kind: k = ip+email, e = email, i = ip.
create or replace function private.auth_throttle_keys(p_ip text, p_email text)
returns table (kind text, key_hash text)
language sql
immutable
set search_path = ''
as $$
  select k.kind, encode(extensions.digest(k.kind || ':' || k.v, 'sha256'), 'hex')
  from (values
    ('k', coalesce(p_ip, '') || '|' || lower(trim(coalesce(p_email, '')))),
    ('e', lower(trim(coalesce(p_email, '')))),
    ('i', coalesce(p_ip, ''))
  ) as k(kind, v);
$$;

-- Limits per scope: (per ip+email, per email, per ip) in 15 minutes.
create or replace function private.auth_throttle_limit(p_scope text, p_kind text)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_scope
    when 'login' then case p_kind when 'k' then 5 when 'e' then 20 else 30 end
    when 'mfa'   then case p_kind when 'k' then 5 when 'e' then 10 else 30 end
  end;
$$;

create or replace function private.auth_throttle_allowed(p_scope text, p_ip text, p_email text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_scope not in ('login', 'mfa') then
    raise exception 'unknown scope' using errcode = '22023';
  end if;
  return not exists (
    select 1
    from private.auth_throttle_keys(p_ip, p_email) k
    where (select count(*) from private.auth_throttle t
           where t.scope = p_scope and t.key_hash = k.key_hash
             and t.created_at > now() - interval '15 minutes')
          >= private.auth_throttle_limit(p_scope, k.kind));
end;
$$;

create or replace function private.auth_throttle_fail(p_scope text, p_ip text, p_email text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_scope not in ('login', 'mfa') then
    raise exception 'unknown scope' using errcode = '22023';
  end if;
  delete from private.auth_throttle where created_at < now() - interval '15 minutes';
  insert into private.auth_throttle (scope, key_hash)
  select p_scope, k.key_hash from private.auth_throttle_keys(p_ip, p_email) k;
end;
$$;

-- A successful sign-in clears only the (ip + email) counter, like the memory limiter.
create or replace function private.auth_throttle_succeed(p_scope text, p_ip text, p_email text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  delete from private.auth_throttle t
  using private.auth_throttle_keys(p_ip, p_email) k
  where k.kind = 'k' and t.scope = p_scope and t.key_hash = k.key_hash;
end;
$$;

create or replace function public.auth_throttle_allowed(p_scope text, p_ip text, p_email text)
returns boolean language sql stable security invoker set search_path = ''
as $$ select private.auth_throttle_allowed(p_scope, p_ip, p_email); $$;
create or replace function public.auth_throttle_fail(p_scope text, p_ip text, p_email text)
returns void language sql volatile security invoker set search_path = ''
as $$ select private.auth_throttle_fail(p_scope, p_ip, p_email); $$;
create or replace function public.auth_throttle_succeed(p_scope text, p_ip text, p_email text)
returns void language sql volatile security invoker set search_path = ''
as $$ select private.auth_throttle_succeed(p_scope, p_ip, p_email); $$;

revoke all on function private.auth_throttle_keys(text, text) from public, anon, authenticated;
revoke all on function private.auth_throttle_limit(text, text) from public, anon, authenticated;
revoke all on function private.auth_throttle_allowed(text, text, text) from public, anon, authenticated;
revoke all on function private.auth_throttle_fail(text, text, text) from public, anon, authenticated;
revoke all on function private.auth_throttle_succeed(text, text, text) from public, anon, authenticated;
revoke all on function public.auth_throttle_allowed(text, text, text) from public, anon, authenticated;
revoke all on function public.auth_throttle_fail(text, text, text) from public, anon, authenticated;
revoke all on function public.auth_throttle_succeed(text, text, text) from public, anon, authenticated;
grant execute on function private.auth_throttle_allowed(text, text, text) to service_role;
grant execute on function private.auth_throttle_fail(text, text, text) to service_role;
grant execute on function private.auth_throttle_succeed(text, text, text) to service_role;
grant execute on function public.auth_throttle_allowed(text, text, text) to service_role;
grant execute on function public.auth_throttle_fail(text, text, text) to service_role;
grant execute on function public.auth_throttle_succeed(text, text, text) to service_role;
