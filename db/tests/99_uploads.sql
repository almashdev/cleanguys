-- 0157 (REQ-112): photos sent behind the person. One photo per upload, for the account that sent it only; nothing waits for ever.
select test.suite('99 uploads');
create function pg_temp.sha(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
create function pg_temp.up(p_name text, p_owner text, p_key text, p_more jsonb default '{}') returns jsonb language sql as $$
  select public.server(p_name, jsonb_build_object('p_owner', p_owner, 'p_place', 'crew-photo', 'p_key', p_key) || p_more) $$;
\set k1 00000000-0000-4000-8000-000000015501
\set k2 00000000-0000-4000-8000-000000015502
select test.eq('a new photo is stored', pg_temp.up('upload_claim', 'a1', :'k1') ->> 'state', 'new');
select test.eq('while it is stored the same photo waits', pg_temp.up('upload_claim', 'a1', :'k1') ->> 'state', 'busy');
select pg_temp.up('upload_done', 'a1', :'k1', '{"p_answer": {"key": "evidence/x/1.jpg", "about": "j1"}}');
select test.eq('sent again it gets the first answer', pg_temp.up('upload_claim', 'a1', :'k1') #>> '{answer,key}', 'evidence/x/1.jpg');
select test.eq('another account with the same key is a photo of its own', pg_temp.up('upload_claim', 'b1', :'k1') ->> 'state', 'new');
select pg_temp.up('upload_release', 'b1', :'k1', '{"p_try": 1}');
select test.eq('a try that failed starts clean', pg_temp.up('upload_claim', 'b1', :'k1') ->> 'state', 'new');
create function pg_temp.answers(p_owner text, p_about text) returns jsonb language sql as $$
  select public.server('upload_answers', jsonb_build_object('owner', p_owner, 'place', 'crew-photo', 'about', p_about, 'keys', jsonb_build_array('00000000-0000-4000-8000-000000015501'))) $$;
select test.eq('its own account names the photo', pg_temp.answers('a1', 'j1'), '["evidence/x/1.jpg"]'::jsonb);
select test.eq('no other account can, nor for another job', pg_temp.answers('b1', 'j1') || pg_temp.answers('a1', 'j2'), '[]'::jsonb);
select test.throws('a key with an address is refused', $$select pg_temp.up('upload_claim', 'a@example.test', '00000000-0000-4000-8000-000000015502')$$, 'check');
select test.ok('the server role reaches none of it by itself', not has_table_privilege('service_role', 'app.upload_receipt', 'select')
  and not has_function_privilege('service_role', 'app.upload_answers(jsonb)', 'execute') and not has_function_privilege('service_role', 'app.upload_claim(text, text, uuid)', 'execute'));

-- a crew's photo: asked before it is stored, recorded once
insert into public.cleanguys_fleets (id, slug, name, owner_email, status, plan) values (test.id('fleet:ua'), 'ua-crew', 'Crew UA', 'ua@example.test', 'active', 'free'), (test.id('fleet:ub'), 'ub-crew', 'Crew UB', 'ub@example.test', 'active', 'free');
insert into app.sub_session (token_sha256, fleet_id, expires_at) values (pg_temp.sha('s-ua'), test.id('fleet:ua'), now() + interval '1 day'), (pg_temp.sha('s-ub'), test.id('fleet:ub'), now() + interval '1 day');
insert into public.cleanguys_jobs (id, job_number, customer_email, fleet_id, status, service_address, service_type, scheduled_date, quoted_amount_cad, fleet_payout_cad)
  values (test.id('job:u1'), 'UP-1', 'up@example.test', test.id('fleet:ua'), 'in_progress', '{"line1":"1 Test Rd","city":"Ajax"}', 'window_cleaning', (now() at time zone 'America/Toronto')::date, 100, 80);
select test.eq('the crew with the job may send', public.server('upload_company', jsonb_build_object('session', pg_temp.sha('s-ua'), 'id', test.id('job:u1'))) ->> 'company', test.id('fleet:ua')::text);
select test.throws('another crew may not', $$select public.server('upload_company', jsonb_build_object('session', pg_temp.sha('s-ub'), 'id', test.id('job:u1')))$$, 'not found');
select test.throws('nor somebody signed out', $$select public.server('upload_company', jsonb_build_object('session', pg_temp.sha('nobody')))$$, 'Sign in again');
create function pg_temp.crew(p_key text) returns jsonb language sql as $$ select public.server('sub_photo_add', jsonb_build_object('session', pg_temp.sha('s-ua'), 'id', test.id('job:u1'), 'kind', 'before', 'key', 'job-photos/' || test.id('job:u1') || '/' || p_key || '.jpg')) $$;
select pg_temp.crew(repeat('a', 40)), pg_temp.crew(repeat('a', 40)), pg_temp.crew(repeat('b', 40));
create function pg_temp.fleet(p_key text) returns jsonb language sql as $$ select public.server('fleet_web', jsonb_build_object('op', 'photo', 'crew_email', 'ua@example.test', 'id', test.id('job:u1'), 'kind', 'after', 'key', 'job-photos/after/' || p_key || '.jpg')) $$;
select pg_temp.fleet(repeat('c', 40)), pg_temp.fleet(repeat('c', 40)), pg_temp.fleet('2026/12/00000000-0000-4000-8000-000000015503');
select test.eq('the same photo twice is one photo, in both crew portals', (select count(*) from public.cleanguys_job_photos where job_id = test.id('job:u1')), 4::bigint);

-- a quote request's photo, sent again after a lost answer
create temp table uq as select public.server('submit_quote_request', '{"services":["gutter-cleaning"],"email":"upq@example.test"}') ->> 'token' as t;
create function pg_temp.q(p_name text) returns jsonb language sql as $$ select public.server(p_name, jsonb_build_object('token', (select t from uq), 'key', 'quote-photos/' || repeat('d', 40) || '.jpg')) $$;
select pg_temp.q('quote_photo_begin'), pg_temp.q('quote_photo_begin'), pg_temp.q('quote_photo_done'), pg_temp.q('quote_photo_begin');
select test.eq('the answer is the same', pg_temp.q('quote_photo_done') ->> 'photos', '1');
select test.eq('and it is on the request once', (select cardinality(photo_keys) from app.quote_request where email = 'upq@example.test'), 1);

update app.settings set value = '14' where key = 'problem_report_days';
-- a photo that waits for its save goes when the save never comes, and stays when it does
select public.server('upload_hold', jsonb_build_object('key', 'evidence/' || test.id('job:u1') || '/' || repeat(x, 40) || '.jpg')) from unnest(array['e', 'f']) x;
update public.cleanguys_jobs set status = 'completed', sub_done_at = now(), updated_at = now() where id = test.id('job:u1');
select public.server('client_problem_add', jsonb_build_object('email', 'up@example.test', 'job_id', test.id('job:u1'), 'kind', 'missed', 'body', 'The back windows were left out', 'photo_keys', jsonb_build_array('evidence/' || test.id('job:u1') || '/' || repeat('e', 40) || '.jpg')));
select test.ok('for its first days it stays', not public.server('job_quote_uploads', '{}')::text like '%eeee%' and not public.server('job_quote_uploads', '{}')::text like '%ffff%');
update app.quote_upload set created_at = created_at - interval '10 days' where request_id is null;
select test.ok('then the one with no save goes, the saved one never', public.server('job_quote_uploads', '{}')::text like '%ffff%' and not public.server('job_quote_uploads', '{}')::text like '%eeee%');
select test.throws('nothing else is handed to the cleanup', $$select public.server('upload_hold', '{"key": "job-photos/x.jpg"}')$$, 'did not save');
-- a picture of a bug report that was never sent goes after eight days; the one a report names stays
insert into app.upload_receipt (owner, place, key, answer, created_at) select 'bugs', 'bug-shot', gen_random_uuid(), jsonb_build_object('shot', jsonb_build_object('path', 'bug-reports/' || x || '.png')), now() - a
  from (values ('named', interval '9 days'), ('left', interval '9 days'), ('new', interval '1 day')) v(x, a);
insert into app.bug_report (reporter_id, happened, severity, page_path, screenshots) select id, 'The save button does nothing at all when pressed', 'annoying', '/staff', '[{"path": "bug-reports/named.png", "mime": "image/png", "bytes": 10}]' from app.staff limit 1;
select test.eq('only the old one with no report is due', (select jsonb_agg(k) from jsonb_array_elements_text(public.server('job_quote_uploads', '{}')) k where k like 'bug-reports/%'), '["bug-reports/left.png"]'::jsonb);
select public.server('quote_upload_gone', '{"keys": ["bug-reports/left.png", "bug-reports/new.png"]}');
select test.eq('and once its file is gone it is not asked for again', (select count(*)::int from app.upload_receipt where owner = 'bugs'), 2);
