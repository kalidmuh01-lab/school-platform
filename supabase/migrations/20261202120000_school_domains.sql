-- Step 1.3: school domains. Host -> school lookup is for routing and branding only,
-- never authorization (CLAUDE.md 5). Access is always decided by memberships in RLS.

create table public.school_domains (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  hostname text not null unique
    check (hostname = lower(hostname) and length(hostname) <= 253
           and hostname ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$'),
  kind text not null check (kind in ('subdomain', 'custom')),
  verification_token text not null default encode(extensions.gen_random_bytes(16), 'hex'),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index school_domains_school_id_idx on public.school_domains (school_id);

-- Subdomains are ours, so they are verified at once. Custom domains stay unverified
-- until the server checks the DNS TXT record (service role only).
create or replace function private.school_domains_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.kind = 'subdomain' then
      new.verified_at := now();
    elsif current_user in ('anon', 'authenticated') then
      new.verified_at := null;
    end if;
  elsif current_user in ('anon', 'authenticated')
        and (new.verified_at is distinct from old.verified_at
             or new.verification_token is distinct from old.verification_token
             or new.hostname is distinct from old.hostname
             or new.kind is distinct from old.kind) then
    raise exception 'domain fields can only be changed by the server' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger school_domains_guard before insert or update on public.school_domains
  for each row execute function private.school_domains_guard();
create trigger set_updated_at before update on public.school_domains
  for each row execute function private.set_updated_at();
create trigger forbid_owner_change before update on public.school_domains
  for each row execute function private.forbid_owner_change();
create trigger audit after insert or update or delete on public.school_domains
  for each row execute function private.audit_row();

alter table public.school_domains enable row level security;
alter table public.school_domains force row level security;

revoke all on public.school_domains from anon, authenticated, service_role;
grant select, insert, delete on public.school_domains to authenticated;
grant select, insert, update, delete on public.school_domains to service_role;

create policy school_domains_select on public.school_domains
  for select to authenticated
  using ((select private.has_role(school_id, array['school_admin'])) or (select private.is_super_admin()));

-- Super admin (MFA) adds any domain; a school admin (MFA) adds custom domains to their school.
create policy school_domains_insert on public.school_domains
  for insert to authenticated
  with check (((select private.is_super_admin()) and (select private.is_aal2()))
              or ((select private.is_school_admin_mfa(school_id)) and kind = 'custom'));

create policy school_domains_delete on public.school_domains
  for delete to authenticated
  using (((select private.is_super_admin()) and (select private.is_aal2()))
         or ((select private.is_school_admin_mfa(school_id)) and kind = 'custom'));

-- ---------------------------------------------------------------------------
-- Host lookup for the proxy (middleware). Returns only public branding fields
-- for a verified domain. Callable by anon. Not proof of access.
-- ---------------------------------------------------------------------------
create or replace function private.school_for_host(p_host text)
returns table (school_id uuid, slug text, name text, logo_path text, default_locale text, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.slug, s.name, s.logo_path, s.default_locale, s.status
  from public.school_domains d
  join public.schools s on s.id = d.school_id
  where d.hostname = lower(split_part(trim(p_host), ':', 1))
    and d.verified_at is not null
    and s.status <> 'deleted'
  limit 1;
$$;

create or replace function public.school_for_host(p_host text)
returns table (school_id uuid, slug text, name text, logo_path text, default_locale text, status text)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_for_host(p_host);
$$;

revoke all on function public.school_for_host(text) from public;
grant execute on function public.school_for_host(text) to anon, authenticated, service_role;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
