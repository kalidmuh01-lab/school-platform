-- Affiliate program (feat/affiliate-program).
-- Owner request: anyone who gets a school to join receives 20% of what the school pays, every
-- time the school pays, for as long as it pays.
--
-- No money moves through the platform (billing is not in version 1, CLAUDE.md section 1):
--   1. the super admin records each payment a school made, by hand (school_payments);
--   2. the database calculates the commission at once (trigger, rate copied at that moment);
--   3. the super admin marks commissions paid by hand, with a payout reference.
-- History is never edited: a wrong payment is cancelled by a reversing entry (negative amount).
-- Reversing a payment voids its owed commission, or adds a negative "clawback" line when the
-- commission was already paid out.
--
-- Access: only a super admin with MFA (aal2) reads or writes, through RLS. An affiliate who has a
-- login (affiliates.user_id) reads their own affiliate row and their own commissions only, and
-- the names of the schools they referred through my_referred_schools(). School admins, teachers,
-- parents and anonymous users see nothing. Every change writes audit_log (audit_row triggers).
--
-- Tables:
--   affiliates             platform level, no school_id (whitelisted in the coverage guard)
--   school_referrals       one row per school (school_id unique): which affiliate brought it
--   school_payments        append only ledger of what a school paid
--   affiliate_commissions  one row per payment that earns (or claws back) a commission

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- 8 random characters from an alphabet without look-alikes (no 0/O, 1/I). 32^8 = 10^12 codes,
-- not derived from the name, so a code cannot be guessed from who the affiliate is.
create or replace function private.new_referral_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(8);
  v_code text := '';
  i integer;
begin
  for i in 0..7 loop
    -- 256 is a multiple of 32, so every symbol is equally likely.
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- affiliates (platform level: an affiliate is not part of any school)
-- ---------------------------------------------------------------------------
create table public.affiliates (
  id uuid primary key default gen_random_uuid(),
  -- Optional login for a later affiliate portal. Set only by the super admin.
  user_id uuid references auth.users (id) on delete set null,
  full_name text not null check (length(trim(full_name)) between 2 and 200),
  email text check (email is null or (length(email) <= 320 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  phone text check (phone is null or phone ~ '^\+?[0-9 ]{6,20}$'),
  referral_code text not null unique default private.new_referral_code()
    check (referral_code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  commission_rate numeric(5,4) not null default 0.2000
    check (commission_rate > 0 and commission_rate <= 0.5),
  -- active: earns commission. paused / ended: payments recorded meanwhile earn nothing.
  status text not null default 'active' check (status in ('active', 'paused', 'ended')),
  -- How to pay them (mobile money number, bank). Personal data: super admin and the affiliate only.
  payout_details text check (payout_details is null or length(payout_details) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One affiliate per login; also the index for the "own row" policy.
create unique index affiliates_user_id_idx on public.affiliates (user_id) where user_id is not null;
create index affiliates_full_name_idx on public.affiliates (lower(full_name), id);

-- The affiliate row of the signed-in user (null for everyone else). Definer: reads affiliates
-- without going through its own policy, so policies can use it without recursion.
create or replace function private.my_affiliate_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.id from public.affiliates a where a.user_id = (select auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- school_referrals: which affiliate brought the school. One per school.
-- A payment earns commission when referred_on <= paid_on and (ended_on is null or paid_on < ended_on).
-- ---------------------------------------------------------------------------
create table public.school_referrals (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null unique references public.schools (id) on delete cascade,
  affiliate_id uuid not null references public.affiliates (id) on delete restrict,
  referred_on date not null default current_date,
  ended_on date,
  note text check (note is null or length(note) <= 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ended_on is null or ended_on >= referred_on)
);
create index school_referrals_affiliate_id_idx on public.school_referrals (affiliate_id);

-- ---------------------------------------------------------------------------
-- school_payments: what a school actually paid. Append only.
-- ---------------------------------------------------------------------------
create table public.school_payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  -- Minor units (cents): never floating point. KES, USD and SOS all have 2 decimals.
  amount_minor bigint not null check (amount_minor between -100000000000 and 100000000000),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  paid_on date not null check (paid_on >= date '2020-01-01'),
  period_label text check (period_label is null or length(trim(period_label)) between 1 and 80),
  reference text check (reference is null or length(trim(reference)) between 1 and 120),
  -- A reversing entry points at the payment it cancels and has the opposite amount.
  reverses_payment_id uuid unique references public.school_payments (id) on delete cascade,
  recorded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((reverses_payment_id is null and amount_minor > 0)
         or (reverses_payment_id is not null and amount_minor < 0))
);
create index school_payments_school_id_paid_on_idx on public.school_payments (school_id, paid_on desc, created_at desc);

-- ---------------------------------------------------------------------------
-- affiliate_commissions: created only by the payment trigger.
-- ---------------------------------------------------------------------------
create table public.affiliate_commissions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  affiliate_id uuid not null references public.affiliates (id) on delete restrict,
  payment_id uuid not null unique references public.school_payments (id) on delete cascade,
  -- commission: share of a payment. clawback: minus a paid commission whose payment was reversed.
  kind text not null default 'commission' check (kind in ('commission', 'clawback')),
  base_amount_minor bigint not null,
  amount_minor bigint not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  rate_used numeric(5,4) not null check (rate_used > 0 and rate_used <= 0.5),
  -- The date of the school payment (the month report groups by it).
  payment_date date not null,
  status text not null default 'owed' check (status in ('owed', 'paid', 'void')),
  paid_at timestamptz,
  payout_reference text check (payout_reference is null or length(trim(payout_reference)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'commission' and amount_minor >= 0 and base_amount_minor > 0)
         or (kind = 'clawback' and amount_minor <= 0 and base_amount_minor < 0)),
  check ((status = 'paid') = (paid_at is not null and payout_reference is not null))
);
create index affiliate_commissions_school_id_idx on public.affiliate_commissions (school_id, payment_date);
create index affiliate_commissions_affiliate_idx on public.affiliate_commissions (affiliate_id, payment_date, status);
create index affiliate_commissions_payment_date_idx on public.affiliate_commissions (payment_date, affiliate_id);

-- ---------------------------------------------------------------------------
-- Rules (triggers)
-- ---------------------------------------------------------------------------

-- Payments: checks before insert. Definer so the checks see the original payment whatever the
-- caller can read. recorded_by is always the caller (no column grant either).
create or replace function private.school_payment_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_orig public.school_payments%rowtype;
begin
  new.recorded_by := (select auth.uid());
  new.currency := upper(new.currency);
  if new.paid_on > current_date + 1 then
    raise exception 'a payment cannot be in the future' using errcode = '22023';
  end if;
  if new.reverses_payment_id is not null then
    select * into v_orig from public.school_payments p where p.id = new.reverses_payment_id;
    if not found
       or v_orig.school_id <> new.school_id
       or v_orig.currency <> new.currency
       or v_orig.reverses_payment_id is not null
       or new.amount_minor <> -v_orig.amount_minor
       or new.paid_on < v_orig.paid_on then
      raise exception 'a reversal must cancel one payment of the same school, in full' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

-- Payments: never updated; deleted only by the school deletion cascade (table owner).
create or replace function private.school_payment_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' or current_user in ('anon', 'authenticated', 'service_role') then
    raise exception 'payments cannot be changed; record a reversal instead' using errcode = '42501';
  end if;
  return old;
end;
$$;

-- Payments: after insert, create the commission (or void it / claw it back for a reversal).
-- 20% (the affiliate's rate at this moment) of the payment, rounded half away from zero to a
-- whole minor unit. Definer: nobody has insert rights on affiliate_commissions.
create or replace function private.school_payment_commission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_affiliate uuid;
  v_rate numeric(5,4);
  v_comm public.affiliate_commissions%rowtype;
begin
  if new.reverses_payment_id is null then
    select a.id, a.commission_rate into v_affiliate, v_rate
    from public.school_referrals r
    join public.affiliates a on a.id = r.affiliate_id
    where r.school_id = new.school_id
      and r.referred_on <= new.paid_on
      and (r.ended_on is null or new.paid_on < r.ended_on)
      and a.status = 'active';
    if v_affiliate is not null then
      insert into public.affiliate_commissions
        (school_id, affiliate_id, payment_id, kind, base_amount_minor, amount_minor, currency, rate_used, payment_date)
      values
        (new.school_id, v_affiliate, new.id, 'commission', new.amount_minor,
         round(new.amount_minor::numeric * v_rate)::bigint, new.currency, v_rate, new.paid_on);
    end if;
    return null;
  end if;

  select * into v_comm from public.affiliate_commissions c
  where c.payment_id = new.reverses_payment_id
  for update;
  if not found or v_comm.status = 'void' then
    return null;
  end if;
  if v_comm.status = 'owed' then
    update public.affiliate_commissions set status = 'void' where id = v_comm.id;
  else
    -- Already paid out: the affiliate owes it back, netted against the next payout.
    insert into public.affiliate_commissions
      (school_id, affiliate_id, payment_id, kind, base_amount_minor, amount_minor, currency, rate_used, payment_date)
    values
      (new.school_id, v_comm.affiliate_id, new.id, 'clawback', new.amount_minor,
       -v_comm.amount_minor, v_comm.currency, v_comm.rate_used, new.paid_on);
  end if;
  return null;
end;
$$;

-- Commissions: only owed -> paid (with a payout reference) through the API. Paid and void rows
-- never change. owed -> void only by the reversal trigger (runs as the table owner).
create or replace function private.affiliate_commission_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_api boolean := current_user in ('anon', 'authenticated', 'service_role');
  v_keep text[] := array['status', 'paid_at', 'payout_reference', 'updated_at'];
begin
  if tg_op = 'DELETE' then
    if v_api then
      raise exception 'commissions cannot be deleted' using errcode = '42501';
    end if;
    return old;
  end if;
  if old.status <> 'owed' then
    raise exception 'a paid or void commission cannot be changed' using errcode = '42501';
  end if;
  if (to_jsonb(new) - v_keep) is distinct from (to_jsonb(old) - v_keep) then
    raise exception 'only the status of a commission can change' using errcode = '42501';
  end if;
  if new.status = 'paid' then
    if nullif(trim(coalesce(new.payout_reference, '')), '') is null then
      raise exception 'a payout reference is required' using errcode = '22023';
    end if;
    new.payout_reference := trim(new.payout_reference);
    new.paid_at := now();
  elsif new.status = 'void' then
    if v_api then
      raise exception 'only a reversed payment voids a commission' using errcode = '42501';
    end if;
    new.paid_at := null;
    new.payout_reference := null;
  elsif new.payout_reference is distinct from old.payout_reference or new.paid_at is distinct from old.paid_at then
    raise exception 'a payout reference is set only when marking paid' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Referrals: audit which affiliate was set, changed or removed (audit_row only lists changed
-- column names). Ids only, no personal data.
create or replace function private.school_referral_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.school_referrals%rowtype := case when tg_op = 'DELETE' then old else new end;
  v_school uuid := v_row.school_id;
begin
  if tg_op = 'UPDATE' and new.affiliate_id is not distinct from old.affiliate_id then
    return null;
  end if;
  if not exists (select 1 from public.schools s where s.id = v_school) then
    v_school := null; -- school deletion cascade: keep the event at platform level
  end if;
  insert into public.audit_log (school_id, actor_user_id, action, table_name, record_id, details)
  values (v_school, (select auth.uid()),
          case tg_op when 'INSERT' then 'referral_set' when 'UPDATE' then 'referral_changed' else 'referral_removed' end,
          'school_referrals', v_row.id,
          jsonb_build_object(
            'school_id', v_row.school_id,
            'affiliate_id', v_row.affiliate_id,
            'from_affiliate_id', case when tg_op = 'UPDATE' then old.affiliate_id end));
  return null;
end;
$$;

create trigger set_updated_at before update on public.affiliates
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.school_referrals
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.affiliate_commissions
  for each row execute function private.set_updated_at();
create trigger forbid_owner_change before update on public.school_referrals
  for each row execute function private.forbid_owner_change();

create trigger school_payment_check before insert on public.school_payments
  for each row execute function private.school_payment_check();
create trigger school_payment_immutable before update or delete on public.school_payments
  for each row execute function private.school_payment_immutable();
create trigger school_payment_commission after insert on public.school_payments
  for each row execute function private.school_payment_commission();
create trigger affiliate_commission_guard before update or delete on public.affiliate_commissions
  for each row execute function private.affiliate_commission_guard();
create trigger school_referral_audit after insert or update or delete on public.school_referrals
  for each row execute function private.school_referral_audit();

create trigger audit after insert or update or delete on public.affiliates
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.school_referrals
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.school_payments
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.affiliate_commissions
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------
-- RLS: deny by default, forced. Explicit column grants; RLS decides the rows.
-- ---------------------------------------------------------------------------
alter table public.affiliates enable row level security;
alter table public.affiliates force row level security;
alter table public.school_referrals enable row level security;
alter table public.school_referrals force row level security;
alter table public.school_payments enable row level security;
alter table public.school_payments force row level security;
alter table public.affiliate_commissions enable row level security;
alter table public.affiliate_commissions force row level security;

revoke all on public.affiliates, public.school_referrals, public.school_payments, public.affiliate_commissions
  from public, anon, authenticated, service_role;

-- referral_code, id and timestamps are never written through the API.
grant select on public.affiliates to authenticated;
grant insert (user_id, full_name, email, phone, commission_rate, status, payout_details) on public.affiliates to authenticated;
grant update (user_id, full_name, email, phone, commission_rate, status, payout_details) on public.affiliates to authenticated;

grant select, delete on public.school_referrals to authenticated;
grant insert (school_id, affiliate_id, referred_on, ended_on, note) on public.school_referrals to authenticated;
grant update (affiliate_id, referred_on, ended_on, note) on public.school_referrals to authenticated;

grant select on public.school_payments to authenticated;
grant insert (school_id, amount_minor, currency, paid_on, period_label, reference, reverses_payment_id)
  on public.school_payments to authenticated;

grant select on public.affiliate_commissions to authenticated;
grant update (status, payout_reference) on public.affiliate_commissions to authenticated;

-- affiliates: super admin with MFA; an affiliate reads only their own row.
create policy affiliates_select on public.affiliates
  for select to authenticated
  using (((select private.is_super_admin()) and (select private.is_aal2()))
         or user_id = (select auth.uid()));
create policy affiliates_insert_super on public.affiliates
  for insert to authenticated
  with check ((select private.is_super_admin()) and (select private.is_aal2()));
create policy affiliates_update_super on public.affiliates
  for update to authenticated
  using ((select private.is_super_admin()) and (select private.is_aal2()))
  with check ((select private.is_super_admin()) and (select private.is_aal2()));

-- school_referrals and school_payments: super admin with MFA only.
create policy school_referrals_select_super on public.school_referrals
  for select to authenticated
  using ((select private.is_super_admin()) and (select private.is_aal2()));
create policy school_referrals_insert_super on public.school_referrals
  for insert to authenticated
  with check ((select private.is_super_admin()) and (select private.is_aal2()));
create policy school_referrals_update_super on public.school_referrals
  for update to authenticated
  using ((select private.is_super_admin()) and (select private.is_aal2()))
  with check ((select private.is_super_admin()) and (select private.is_aal2()));
create policy school_referrals_delete_super on public.school_referrals
  for delete to authenticated
  using ((select private.is_super_admin()) and (select private.is_aal2()));

create policy school_payments_select_super on public.school_payments
  for select to authenticated
  using ((select private.is_super_admin()) and (select private.is_aal2()));
create policy school_payments_insert_super on public.school_payments
  for insert to authenticated
  with check ((select private.is_super_admin()) and (select private.is_aal2()));

-- affiliate_commissions: super admin with MFA; an affiliate reads only their own lines.
create policy affiliate_commissions_select on public.affiliate_commissions
  for select to authenticated
  using (((select private.is_super_admin()) and (select private.is_aal2()))
         or affiliate_id = (select private.my_affiliate_id()));
create policy affiliate_commissions_update_super on public.affiliate_commissions
  for update to authenticated
  using ((select private.is_super_admin()) and (select private.is_aal2()))
  with check ((select private.is_super_admin()) and (select private.is_aal2()));

-- ---------------------------------------------------------------------------
-- Read functions
-- ---------------------------------------------------------------------------

-- Commission totals per affiliate and currency for payments dated in [p_from, p_to)
-- (null = open end), optionally one affiliate. Paged. Super admin with MFA only.
create or replace function private.affiliate_commission_totals(
  p_from date, p_to date, p_affiliate uuid, p_limit integer, p_offset integer)
returns table (
  affiliate_id uuid, full_name text, referral_code text, status text, currency text,
  owed_minor bigint, paid_minor bigint, lines bigint, total bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_super_admin_mfa();
  return query
  select a.id, a.full_name, a.referral_code, a.status, c.currency,
         coalesce(sum(c.amount_minor) filter (where c.status = 'owed'), 0)::bigint,
         coalesce(sum(c.amount_minor) filter (where c.status = 'paid'), 0)::bigint,
         count(*) filter (where c.status <> 'void'),
         count(*) over ()
  from public.affiliate_commissions c
  join public.affiliates a on a.id = c.affiliate_id
  where (p_from is null or c.payment_date >= p_from)
    and (p_to is null or c.payment_date < p_to)
    and (p_affiliate is null or c.affiliate_id = p_affiliate)
  group by a.id, a.full_name, a.referral_code, a.status, c.currency
  order by lower(a.full_name), a.id, c.currency
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- For a signed-in affiliate (future portal): the schools they referred. School names are
-- visible to them only here, only for their own referrals.
create or replace function private.my_referred_schools()
returns table (school_name text, referred_on date, ended_on date)
language sql
stable
security definer
set search_path = ''
as $$
  select s.name, r.referred_on, r.ended_on
  from public.school_referrals r
  join public.schools s on s.id = r.school_id
  where r.affiliate_id = (select private.my_affiliate_id())
  order by r.referred_on desc, s.name;
$$;

create or replace function public.affiliate_commission_totals(
  p_from date, p_to date, p_affiliate uuid, p_limit integer, p_offset integer)
returns table (
  affiliate_id uuid, full_name text, referral_code text, status text, currency text,
  owed_minor bigint, paid_minor bigint, lines bigint, total bigint)
language sql stable security invoker set search_path = ''
as $$ select * from private.affiliate_commission_totals(p_from, p_to, p_affiliate, p_limit, p_offset); $$;

create or replace function public.my_referred_schools()
returns table (school_name text, referred_on date, ended_on date)
language sql stable security invoker set search_path = ''
as $$ select * from private.my_referred_schools(); $$;

-- Grants: trigger functions are never called directly.
revoke all on function private.new_referral_code() from public, anon;
revoke all on function private.my_affiliate_id() from public, anon;
revoke all on function private.school_payment_check() from public, anon, authenticated, service_role;
revoke all on function private.school_payment_immutable() from public, anon, authenticated, service_role;
revoke all on function private.school_payment_commission() from public, anon, authenticated, service_role;
revoke all on function private.affiliate_commission_guard() from public, anon, authenticated, service_role;
revoke all on function private.school_referral_audit() from public, anon, authenticated, service_role;
revoke all on function private.affiliate_commission_totals(date, date, uuid, integer, integer) from public, anon;
revoke all on function private.my_referred_schools() from public, anon;
grant execute on function private.new_referral_code() to authenticated;
grant execute on function private.my_affiliate_id() to authenticated;
grant execute on function private.affiliate_commission_totals(date, date, uuid, integer, integer) to authenticated;
grant execute on function private.my_referred_schools() to authenticated;

revoke all on function public.affiliate_commission_totals(date, date, uuid, integer, integer) from public, anon;
revoke all on function public.my_referred_schools() from public, anon;
grant execute on function public.affiliate_commission_totals(date, date, uuid, integer, integer) to authenticated;
grant execute on function public.my_referred_schools() to authenticated;
