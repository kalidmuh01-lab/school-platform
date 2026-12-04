-- RLS coverage guard (CLAUDE.md 9.2.1). Any new table that breaks a rule fails the build.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Tables that are allowed to have no school_id (CLAUDE.md 2.2).
create temp table no_school_id(name text);
-- affiliates: platform level (an affiliate is a person outside every school, who can bring many
-- schools). Super admin with MFA only, plus the affiliate's own row (20261203130000).
-- affiliate_applications and affiliate_school_leads: platform level too (a person applying, a school
-- that is not a customer yet; 20261204100000).
insert into no_school_id values ('schools'), ('profiles'), ('affiliates'), ('affiliate_applications'), ('affiliate_school_leads');
-- Tables where school_id may be null (platform-level rows).
create temp table nullable_school_id(name text);
insert into nullable_school_id values ('audit_log'), ('error_log');
grant select on no_school_id, nullable_school_id to public;

select is_empty($$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity
$$, 'every public table has RLS enabled');

select is_empty($$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r','p') and not c.relforcerowsecurity
$$, 'every public table has RLS forced');

select is_empty($$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r','p')
    and c.relname not in (select name from no_school_id)
    and not exists (
      select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'school_id'
        and not a.attisdropped and a.atttypid = 'uuid'::regtype
        and (a.attnotnull or c.relname in (select name from nullable_school_id)))
$$, 'every tenant table has school_id uuid not null');

select is_empty($$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r','p')
    and c.relname not in (select name from no_school_id)
    and not exists (
      select 1 from pg_constraint k
      where k.conrelid = c.oid and k.contype = 'f' and k.confrelid = 'public.schools'::regclass
        and k.conkey = array[(select attnum from pg_attribute where attrelid = c.oid and attname = 'school_id')])
$$, 'every tenant table has a foreign key school_id -> schools');

select is_empty($$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r','p')
    and c.relname not in (select name from no_school_id)
    and not exists (
      select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
      where i.indrelid = c.oid and a.attname = 'school_id')
$$, 'every tenant table has an index starting with school_id');

select is_empty($$
  select tablename || '.' || policyname from pg_policies
  where schemaname = 'public'
    and (coalesce(trim(qual), '') in ('true', '(true)') or coalesce(trim(with_check), '') in ('true', '(true)'))
$$, 'no policy uses true (open access)');

select is_empty($$
  select n.nspname || '.' || p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where p.prosecdef and n.nspname in ('public', 'graphql_public')
    and p.proname <> 'rls_auto_enable' -- Supabase platform helper ("enable RLS automatically"), not ours
$$, 'no security definer function in an API-exposed schema');

select is_empty($$
  select n.nspname || '.' || p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where p.prosecdef and n.nspname in ('private', 'public')
    and p.proname <> 'rls_auto_enable'
    and not coalesce('search_path=""' = any(p.proconfig), false)
$$, 'every security definer function sets search_path to empty');

select is_empty($$
  select table_name::text || ':' || privilege_type from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'anon'
$$, 'anon has no table privileges in public');

select is_empty($$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r','p') and c.relname not in ('audit_log', 'error_log')
    and not exists (
      select 1 from pg_trigger t join pg_proc p on p.oid = t.tgfoid
      where t.tgrelid = c.oid and p.proname = 'audit_row' and not t.tgisinternal)
$$, 'every table (except audit_log and error_log) has the audit trigger');

select * from finish();
rollback;
