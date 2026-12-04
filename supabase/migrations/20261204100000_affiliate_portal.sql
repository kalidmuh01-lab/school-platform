-- Affiliate portal (feat/affiliate-portal). Owner request 2026-12-04: a page where people become
-- members (affiliates) and a place where they bring in customers. Customers are schools only.
--
--   1. Anyone on the platform domain applies through public.submit_affiliate_application()
--      (no login). The application waits for the super admin.
--   2. The super admin (MFA) approves it: an affiliates row is created with a login (invite email,
--      src/server/privileged/affiliate-invite.ts) and the application points at it. Or rejects it.
--   3. A signed-in affiliate with status active registers schools they are talking to
--      (affiliate_school_leads). They read only their own leads. The super admin follows up and
--      sets the status. When a school signs, the super admin sets the referral as before
--      (school_referrals) and commissions follow from payments (20261203130000).
--
-- Both tables are platform level (no school_id: an application or a lead is not a school yet).
-- Anonymous users get no table privileges; they can only call the submit function, which checks
-- every field and throttles (per email and in total) inside the database.

-- ---------------------------------------------------------------------------
-- affiliate_applications
-- ---------------------------------------------------------------------------
create table public.affiliate_applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 2 and 200),
  email text not null check (length(email) <= 320 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone text check (phone is null or phone ~ '^\+?[0-9 ]{6,20}$'),
  -- Where they work (town / county / country), free text.
  region text check (region is null or length(trim(region)) between 1 and 120),
  -- How they reach schools (e.g. "former teacher, know 10 head teachers in Garissa").
  pitch text check (pitch is null or length(trim(pitch)) between 1 and 1000),
  locale text not null default 'en' check (locale in ('en', 'so')),
  status text not null default 'new' check (status in ('new', 'approved', 'rejected')),
  affiliate_id uuid unique references public.affiliates (id) on delete set null,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'new') = (reviewed_at is null))
);
create index affiliate_applications_status_idx on public.affiliate_applications (status, created_at desc);
create index affiliate_applications_email_idx on public.affiliate_applications (lower(email), created_at desc);

-- ---------------------------------------------------------------------------
-- affiliate_school_leads: a school an affiliate is talking to (not a customer yet).
-- ---------------------------------------------------------------------------
create table public.affiliate_school_leads (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references public.affiliates (id) on delete restrict,
  school_name text not null check (length(trim(school_name)) between 2 and 200),
  town text not null check (length(trim(town)) between 2 and 120),
  contact_name text check (contact_name is null or length(trim(contact_name)) between 2 and 200),
  contact_role text check (contact_role is null or length(trim(contact_role)) between 1 and 80),
  contact_phone text check (contact_phone is null or contact_phone ~ '^\+?[0-9 ]{6,20}$'),
  contact_email text check (contact_email is null or (length(contact_email) <= 320 and contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  student_count integer check (student_count is null or student_count between 1 and 20000),
  note text check (note is null or length(trim(note)) between 1 and 1000),
  -- new: just registered. contacted / demo: the platform is talking to them. won: signed (then the
  -- super admin sets school_referrals). lost: no deal.
  status text not null default 'new' check (status in ('new', 'contacted', 'demo', 'won', 'lost')),
  admin_note text check (admin_note is null or length(trim(admin_note)) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- First affiliate to register a school (same name + town, any case) has it. Lost leads free it.
create unique index affiliate_school_leads_open_school_idx
  on public.affiliate_school_leads (lower(trim(school_name)), lower(trim(town)))
  where status <> 'lost';
create index affiliate_school_leads_affiliate_idx on public.affiliate_school_leads (affiliate_id, created_at desc);
create index affiliate_school_leads_status_idx on public.affiliate_school_leads (status, created_at desc);

-- ---------------------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------------------

-- Applications: reviewed_by / reviewed_at are set by the database when the status changes.
-- Only new -> approved / rejected. An approved application must point at an affiliate.
create or replace function private.affiliate_application_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_keep text[] := array['status', 'affiliate_id', 'reviewed_by', 'reviewed_at', 'updated_at'];
begin
  if tg_op = 'DELETE' then
    if current_user in ('anon', 'authenticated', 'service_role') then
      raise exception 'applications are not deleted; reject them instead' using errcode = '42501';
    end if;
    return old;
  end if;
  if (to_jsonb(new) - v_keep) is distinct from (to_jsonb(old) - v_keep) then
    raise exception 'only the status of an application can change' using errcode = '42501';
  end if;
  if old.status <> 'new' then
    -- affiliate_id may still become null when the affiliate is removed (on delete set null).
    if new.status is distinct from old.status or new.affiliate_id is not null and new.affiliate_id is distinct from old.affiliate_id then
      raise exception 'a reviewed application cannot be changed' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.status = 'new' then
    if new.affiliate_id is not null then
      raise exception 'approve the application to link an affiliate' using errcode = '22023';
    end if;
    return new;
  end if;
  if new.status = 'approved' and new.affiliate_id is null then
    raise exception 'an approved application needs an affiliate' using errcode = '22023';
  end if;
  if new.status = 'rejected' then
    new.affiliate_id := null;
  end if;
  new.reviewed_by := (select auth.uid());
  new.reviewed_at := now();
  return new;
end;
$$;

-- Leads: the affiliate is always the caller's own affiliate row, which must be active; at most
-- 30 new leads per affiliate per day. Super admin inserts are not allowed (no policy).
create or replace function private.affiliate_lead_insert_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_affiliate uuid := private.my_affiliate_id();
begin
  if v_affiliate is null or not exists (
       select 1 from public.affiliates a where a.id = v_affiliate and a.status = 'active') then
    raise exception 'only an active affiliate registers schools' using errcode = '42501';
  end if;
  new.affiliate_id := v_affiliate;
  new.status := 'new';
  new.admin_note := null;
  new.school_name := trim(new.school_name);
  new.town := trim(new.town);
  if (select count(*) from public.affiliate_school_leads l
      where l.affiliate_id = v_affiliate and l.created_at > now() - interval '1 day') >= 30 then
    raise exception 'too many schools today' using errcode = '54000';
  end if;
  return new;
end;
$$;

-- Leads: the super admin changes only status and admin_note. Leads are never deleted through the API.
create or replace function private.affiliate_lead_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_keep text[] := array['status', 'admin_note', 'updated_at'];
begin
  if tg_op = 'DELETE' then
    if current_user in ('anon', 'authenticated', 'service_role') then
      raise exception 'leads are not deleted; mark them lost instead' using errcode = '42501';
    end if;
    return old;
  end if;
  if (to_jsonb(new) - v_keep) is distinct from (to_jsonb(old) - v_keep) then
    raise exception 'only the status and the note of a lead can change' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger set_updated_at before update on public.affiliate_applications
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.affiliate_school_leads
  for each row execute function private.set_updated_at();
create trigger affiliate_application_guard before update or delete on public.affiliate_applications
  for each row execute function private.affiliate_application_guard();
create trigger affiliate_lead_insert_check before insert on public.affiliate_school_leads
  for each row execute function private.affiliate_lead_insert_check();
create trigger affiliate_lead_guard before update or delete on public.affiliate_school_leads
  for each row execute function private.affiliate_lead_guard();
create trigger audit after insert or update or delete on public.affiliate_applications
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.affiliate_school_leads
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.affiliate_applications enable row level security;
alter table public.affiliate_applications force row level security;
alter table public.affiliate_school_leads enable row level security;
alter table public.affiliate_school_leads force row level security;

revoke all on public.affiliate_applications, public.affiliate_school_leads
  from public, anon, authenticated, service_role;

-- Applications: inserted only by the submit function (table owner); the super admin reviews.
grant select on public.affiliate_applications to authenticated;
grant update (status, affiliate_id) on public.affiliate_applications to authenticated;

grant select on public.affiliate_school_leads to authenticated;
grant insert (school_name, town, contact_name, contact_role, contact_phone, contact_email, student_count, note)
  on public.affiliate_school_leads to authenticated;
grant update (status, admin_note) on public.affiliate_school_leads to authenticated;

create policy affiliate_applications_select_super on public.affiliate_applications
  for select to authenticated
  using ((select private.is_super_admin()) and (select private.is_aal2()));
create policy affiliate_applications_update_super on public.affiliate_applications
  for update to authenticated
  using ((select private.is_super_admin()) and (select private.is_aal2()))
  with check ((select private.is_super_admin()) and (select private.is_aal2()));

create policy affiliate_school_leads_select on public.affiliate_school_leads
  for select to authenticated
  using (((select private.is_super_admin()) and (select private.is_aal2()))
         or affiliate_id = (select private.my_affiliate_id()));
create policy affiliate_school_leads_insert_own on public.affiliate_school_leads
  for insert to authenticated
  with check (affiliate_id = (select private.my_affiliate_id()));
create policy affiliate_school_leads_update_super on public.affiliate_school_leads
  for update to authenticated
  using ((select private.is_super_admin()) and (select private.is_aal2()))
  with check ((select private.is_super_admin()) and (select private.is_aal2()));

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Public sign-up (no login). Returns nothing that tells whether the email is known.
-- Throttle: 3 per email per day, 200 in total per hour (a flood stops here, not in the inbox).
create or replace function private.submit_affiliate_application(
  p_full_name text, p_email text, p_phone text, p_region text, p_pitch text, p_locale text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if (select count(*) from public.affiliate_applications a
      where lower(a.email) = v_email and a.created_at > now() - interval '1 day') >= 3
     or (select count(*) from public.affiliate_applications a
         where a.created_at > now() - interval '1 hour') >= 200 then
    raise exception 'too many applications, try again later' using errcode = '54000';
  end if;
  insert into public.affiliate_applications (full_name, email, phone, region, pitch, locale)
  values (trim(p_full_name), v_email, nullif(trim(coalesce(p_phone, '')), ''),
          nullif(trim(coalesce(p_region, '')), ''), nullif(trim(coalesce(p_pitch, '')), ''),
          case when p_locale = 'so' then 'so' else 'en' end);
end;
$$;

create or replace function public.submit_affiliate_application(
  p_full_name text, p_email text, p_phone text, p_region text, p_pitch text, p_locale text)
returns void
language sql volatile security invoker set search_path = ''
as $$ select private.submit_affiliate_application(p_full_name, p_email, p_phone, p_region, p_pitch, p_locale); $$;

-- The signed-in affiliate's own summary: commission totals per currency and status.
create or replace function private.my_affiliate_totals()
returns table (currency text, owed_minor bigint, paid_minor bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select c.currency,
         coalesce(sum(c.amount_minor) filter (where c.status = 'owed'), 0)::bigint,
         coalesce(sum(c.amount_minor) filter (where c.status = 'paid'), 0)::bigint
  from public.affiliate_commissions c
  where c.affiliate_id = (select private.my_affiliate_id())
  group by c.currency
  order by c.currency;
$$;

create or replace function public.my_affiliate_totals()
returns table (currency text, owed_minor bigint, paid_minor bigint)
language sql stable security invoker set search_path = ''
as $$ select * from private.my_affiliate_totals(); $$;

revoke all on function private.affiliate_application_guard() from public, anon, authenticated, service_role;
revoke all on function private.affiliate_lead_insert_check() from public, anon, authenticated, service_role;
revoke all on function private.affiliate_lead_guard() from public, anon, authenticated, service_role;
revoke all on function private.submit_affiliate_application(text, text, text, text, text, text) from public;
revoke all on function private.my_affiliate_totals() from public, anon;
grant execute on function private.submit_affiliate_application(text, text, text, text, text, text) to anon, authenticated;
grant execute on function private.my_affiliate_totals() to authenticated;

revoke all on function public.submit_affiliate_application(text, text, text, text, text, text) from public;
revoke all on function public.my_affiliate_totals() from public, anon;
grant execute on function public.submit_affiliate_application(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.my_affiliate_totals() to authenticated;
