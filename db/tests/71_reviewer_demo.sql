select test.suite('71 a code for the app stores'' reviewers');
\ir _jobs.psql
create or replace function pg_temp.sh(p text) returns text language sql as $$ select encode(sha256(p::bytea), 'hex') $$;
insert into app.staff (id, email, name, role) values ('71000000-0000-4000-8000-000000000001', 'demo.admin@example.test', 'Ada Admin', 'admin'), ('71000000-0000-4000-8000-000000000002', 'demo.dispatch@example.test', 'Dee Dispatch', 'dispatch');
create or replace function pg_temp.do(p_who int, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(('71000000-0000-4000-8000-00000000000' || p_who)::uuid, 'aal2', p_call, p_name, p) $$;
create or replace function pg_temp.go(p_code text, p_token text, p_who text default 'one') returns jsonb language sql as $$
  select public.server('crew_demo_begin', jsonb_build_object('code_sha256', pg_temp.sh(p_code), 'token_sha256', pg_temp.sh(p_token), 'rate_key', p_who)) $$;
create or replace function pg_temp.st(p_token text, p_more jsonb default '{}') returns jsonb language sql as $$ select public.server('crew_demo_state', jsonb_build_object('session', pg_temp.sh(p_token)) || p_more) $$;

create temp table before as select (select count(*) from public.cleanguys_jobs) as jobs, (select count(*) from public.cleanguys_fleets) as fleets, (select count(*) from app.notification_outbox) as mail;
select test.throws('only an Admin makes a code', $$select pg_temp.do(2, 'admin_do', 'crew_demo_make', jsonb_build_object('code_sha256', pg_temp.sh('code-a')))$$, 'administrators');
select test.lives('an Admin makes one', $$select pg_temp.do(1, 'admin_do', 'crew_demo_make', jsonb_build_object('code_sha256', pg_temp.sh('code-a')))$$);
select test.eq('it ends after 30 days', (select (ends_at - made_at)::text from app.crew_demo_code), '30 days');
select test.throws('nobody can write a longer one', $$update app.crew_demo_code set ends_at = made_at + interval '31 days' where true$$, 'check constraint');

select test.eq('a wrong code opens nothing', pg_temp.go('code-x', 'token-x'), '{"ok": false}'::jsonb);
select test.throws('and its token is no sign-in', $$select pg_temp.st('token-x')$$, 'Sign in again');
select test.eq('the right code opens it', pg_temp.go('code-a', 'token-a'), '{"ok": true, "days": 30}'::jsonb);
select test.eq('what was pressed is kept', pg_temp.st('token-a', '{"state": {"offer": "yes"}}') || pg_temp.st('token-a'), '{"offer": "yes"}'::jsonb);
select test.eq('another sign-in with the code starts fresh', (pg_temp.go('code-a', 'token-b') ->> 'ok') || pg_temp.st('token-b')::text, 'true{}');
select test.throws('no more than 80000 letters are kept', $$select pg_temp.st('token-a', jsonb_build_object('state', jsonb_build_object('x', repeat('a', 80001))))$$, 'made-up company is full');

-- a demo sign-in is nothing to the real crew functions
select test.throws('no real company: ' || n, format('select public.server(%L, %L)', n, jsonb_build_object('session', pg_temp.sh('token-a'), 'id', gen_random_uuid(), 'confirm', 'DELETE', 'kind', 'crew')), 'Sign in again')
  from unnest(array['sub_home', 'sub_jobs', 'sub_job', 'sub_earnings', 'sub_bank', 'sub_delete', 'sub_offer_answer', 'sub_job_status', 'upload_company', 'wl_site_get']) n;
select test.eq('no job, company or email was made', (select (select count(*) from public.cleanguys_jobs) - jobs + (select count(*) from public.cleanguys_fleets) - fleets + (select count(*) from app.notification_outbox) - mail from before), 0::bigint);

-- the tries of one caller: ten an hour, the wrong ones counted too
select count(pg_temp.go('guess-' || g, 'token-g' || g, 'two')) from generate_series(1, 10) g;
select test.eq('after ten tries even the right code waits', pg_temp.go('code-a', 'token-c', 'two'), '{"ok": false, "busy": true}'::jsonb);
select test.eq('another caller is not held up', pg_temp.go('code-a', 'token-c', 'three') ->> 'ok', 'true');

select test.eq('signing out ends it', public.server('crew_demo_end', jsonb_build_object('session', pg_temp.sh('token-b'))) ->> 'n', '1');
select test.throws('and it stays ended', $$select pg_temp.st('token-b')$$, 'Sign in again');
update app.crew_demo_code set made_at = now() - interval '31 days', ends_at = now() - interval '1 day' where true;
select test.throws('after its 30 days the sign-in ends by itself', $$select pg_temp.st('token-a')$$, 'Sign in again');
select test.eq('and the code opens nothing', pg_temp.go('code-a', 'token-d', 'four'), '{"ok": false}'::jsonb);
select test.eq('an ended code is off the list', pg_temp.do(1, 'admin_read', 'crew_demo_codes'), '[]'::jsonb);

select count(pg_temp.do(1, 'admin_do', 'crew_demo_make', jsonb_build_object('code_sha256', pg_temp.sh('more-' || g)))) from generate_series(1, 5) g;
select test.throws('five at most work at once', $$select pg_temp.do(1, 'admin_do', 'crew_demo_make', jsonb_build_object('code_sha256', pg_temp.sh('more-6')))$$, 'Five codes');
select pg_temp.go('more-1', 'token-m', 'five') is not null;
select pg_temp.do(1, 'admin_do', 'crew_demo_stop', jsonb_build_object('id', (select id from app.crew_demo_code where code_sha256 = pg_temp.sh('more-1')))) is not null;
select test.throws('Stop ends who is in', $$select pg_temp.st('token-m')$$, 'Sign in again');
select test.eq('making and stopping are in the audit log', (select count(distinct subject) from app.audit_log where subject in ('crew_demo_make', 'crew_demo_stop')), 2::bigint);
