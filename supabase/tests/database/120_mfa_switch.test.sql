begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select is((select value from private.platform_settings where key = 'require_mfa'), 'true', 'MFA is required by default');
select tests.as_user('11111111-0000-0000-0000-000000000010', 'aal1');
select is(private.is_aal2(), false, 'aal1 admin is not MFA-satisfied while MFA is required');
select throws_ok($$ select * from private.platform_settings $$, '42501', null, 'users cannot read the switch');
reset role;
update private.platform_settings set value = 'false' where key = 'require_mfa';
select tests.as_user('11111111-0000-0000-0000-000000000010', 'aal1');
select is(private.is_aal2(), true, 'with MFA switched off, aal1 is enough');

select * from finish();
rollback;
