-- R10 (REVIEW.md): the 30-day window before a school is deleted cannot be skipped.
-- For API roles (anon, authenticated incl. super admin, service_role) the database owns
-- schools.leaving_requested_at: set to now() when status becomes 'leaving', unchanged while
-- leaving, cleared when the school stops leaving (undo). Any value the caller sends is ignored.
-- The table owner (migrations, seed, pgTAP) is not affected.

create or replace function private.guard_leaving_date()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated', 'service_role') then
    return new;
  end if;
  if new.status = 'leaving' then
    if tg_op = 'INSERT' or old.status is distinct from 'leaving' or old.leaving_requested_at is null then
      new.leaving_requested_at := now();
    else
      new.leaving_requested_at := old.leaving_requested_at;
    end if;
  else
    new.leaving_requested_at := null;
  end if;
  return new;
end;
$$;

revoke all on function private.guard_leaving_date() from public, anon, authenticated, service_role;

create trigger guard_leaving_date before insert or update on public.schools
  for each row execute function private.guard_leaving_date();
