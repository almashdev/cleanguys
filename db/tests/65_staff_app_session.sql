select test.suite('65 staff app session');
-- 0078: a staff member's app token is kept only as its SHA-256; it ends at once on expiry, revocation, sign-out or a person who left.
create function pg_temp.sha(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
insert into app.staff (id, email, name, role, owner, active) values
  (test.id('staff:app1'), 'app-one@example.test', 'Ada Appleby', 'sales', false, true),
  (test.id('staff:app2'), 'app-two@example.test', 'Ben Brook', 'dispatch', false, true),
  (test.id('staff:app3'), 'app-three@example.test', 'Cy Cole', 'finance', false, false)
on conflict (id) do nothing;

select test.eq('a verified sign-in keeps the token hash', public.server('staff_app_session_start', jsonb_build_object('token_sha256', pg_temp.sha('t1'), 'staff_id', test.id('staff:app1'), 'sid', 'sid-app-1', 'aal', 'aal2', 'sfa', 100, 'mv', 1, 'device', 'iPhone')) ->> 'role', 'sales');
select test.ok('only the hash is stored', not exists (select 1 from app.staff_app_session where token_sha256 = 't1'));
select test.eq('the token reads as the person', public.server('staff_app_session_state', jsonb_build_object('token_sha256', pg_temp.sha('t1'))) ->> 'staff_id', test.id('staff:app1')::text);
select test.eq('with the second step kept', public.server('staff_app_session_state', jsonb_build_object('token_sha256', pg_temp.sha('t1'))) ->> 'aal', 'aal2');
select test.ok('an unknown token is no one', public.server('staff_app_session_state', jsonb_build_object('token_sha256', pg_temp.sha('nope'))) is null);
select test.throws('a sign-in without the second step is refused', $$select public.server('staff_app_session_start', jsonb_build_object('token_sha256', pg_temp.sha('t2'), 'staff_id', test.id('staff:app1'), 'sid', 'sid-x', 'aal', 'aal1', 'sfa', 1, 'mv', 1))$$, 'second step');
select test.throws('a person who is not active is refused', $$select public.server('staff_app_session_start', jsonb_build_object('token_sha256', pg_temp.sha('t3'), 'staff_id', test.id('staff:app3'), 'sid', 'sid-y', 'aal', 'aal2', 'sfa', 1, 'mv', 1))$$, 'no CleanGuys role');
select test.throws('a malformed hash is refused', $$select public.server('staff_app_session_start', jsonb_build_object('token_sha256', 'abc', 'staff_id', test.id('staff:app1'), 'sid', 'sid-z', 'aal', 'aal2', 'sfa', 1, 'mv', 1))$$, 'could not be confirmed');

select public.server('staff_app_session_checked', jsonb_build_object('token_sha256', pg_temp.sha('t1'), 'sfa', 200));
select test.eq('the hub check updates the second-step time', public.server('staff_app_session_state', jsonb_build_object('token_sha256', pg_temp.sha('t1'))) ->> 'sfa', '200');

update app.staff set suspended_at = now() where id = test.id('staff:app1');
select test.eq('a suspended person reads as suspended', public.server('staff_app_session_state', jsonb_build_object('token_sha256', pg_temp.sha('t1'))) ->> 'suspended', 'true');
select test.throws('and the door refuses them', $$select public.door(test.id('staff:app1'), 'aal2', 'staff_read', 'overview', '{}')$$);
update app.staff set suspended_at = null where id = test.id('staff:app1');

select public.server('staff_revoke', jsonb_build_object('sid', 'sid-app-1'));
select test.ok('a revoked hub session ends the token', public.server('staff_app_session_state', jsonb_build_object('token_sha256', pg_temp.sha('t1'))) is null);
select test.ok('and the row is gone', not exists (select 1 from app.staff_app_session where token_sha256 = pg_temp.sha('t1')));

select public.server('staff_app_session_start', jsonb_build_object('token_sha256', pg_temp.sha('t4'), 'staff_id', test.id('staff:app2'), 'sid', 'sid-app-4', 'aal', 'aal2', 'sfa', 1, 'mv', 1));
update app.staff set active = false where id = test.id('staff:app2');
select test.ok('a person made inactive ends the token', public.server('staff_app_session_state', jsonb_build_object('token_sha256', pg_temp.sha('t4'))) is null);
update app.staff set active = true where id = test.id('staff:app2');

select public.server('staff_app_session_start', jsonb_build_object('token_sha256', pg_temp.sha('t5'), 'staff_id', test.id('staff:app2'), 'sid', 'sid-app-5', 'aal', 'aal2', 'sfa', 1, 'mv', 1));
update app.staff_app_session set expires_at = now() - interval '1 second' where token_sha256 = pg_temp.sha('t5');
select test.ok('an expired token ends', public.server('staff_app_session_state', jsonb_build_object('token_sha256', pg_temp.sha('t5'))) is null);

select public.server('staff_app_session_start', jsonb_build_object('token_sha256', pg_temp.sha('t6'), 'staff_id', test.id('staff:app2'), 'sid', 'sid-app-6', 'aal', 'aal2', 'sfa', 1, 'mv', 1));
select test.eq('sign-out ends the token', public.server('staff_app_session_end', jsonb_build_object('token_sha256', pg_temp.sha('t6'))) ->> 'ok', 'true');
select test.ok('and revokes its hub session', exists (select 1 from app.revoked_sessions where sid = 'sid-app-6'));

select public.server('staff_app_session_start', jsonb_build_object('token_sha256', pg_temp.sha('t7'), 'staff_id', test.id('staff:app2'), 'sid', 'sid-app-7', 'aal', 'aal2', 'sfa', 1, 'mv', 1));
select public.server('staff_revoke', jsonb_build_object('staff_id', test.id('staff:app2')));
select test.ok('revoking the person ends every phone', public.server('staff_app_session_state', jsonb_build_object('token_sha256', pg_temp.sha('t7'))) is null);

select test.ok('the table is closed to browser roles', not has_table_privilege('anon', 'app.staff_app_session', 'select') and not has_table_privilege('authenticated', 'app.staff_app_session', 'select'));
