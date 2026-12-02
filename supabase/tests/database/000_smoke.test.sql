begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select ok(current_setting('server_version_num')::int >= 150000, 'Postgres 15 or newer');
select has_schema('public', 'public schema exists');
select has_schema('auth', 'auth schema exists');

select * from finish();
rollback;
