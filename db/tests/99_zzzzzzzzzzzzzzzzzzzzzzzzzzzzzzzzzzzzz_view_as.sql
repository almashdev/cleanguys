-- 0245: an Admin looks at a client's or a company's account; the database refuses every change, for every role and every path.
select test.suite('view as, read only');
\ir _jobs.psql
-- what a look read is written down here first: in a look's own transaction only a temporary table takes a row
create temp table g (name text, got text, want text default 'true');
create function pg_temp.say(p_name text, p jsonb) returns text language plpgsql as $$ begin return coalesce(public.server(p_name, p)::text, 'null'); exception when others then return sqlerrm; end $$;
create function pg_temp.saw(p_who text, p_name text, p jsonb) returns text language plpgsql as $$ begin return coalesce(public.door(test.id('staff:' || p_who), 'aal2', 'admin_do', p_name, p)::text, 'null'); exception when others then return sqlerrm; end $$;
create temp table va as select pg_temp.booked('va1@example.test', 10) job, pg_temp.company('vac') crew, 'view:' || pg_temp.sha('va-k1') c, 'view:' || pg_temp.sha('va-k2') f,
  'You are looking at this account as an Admin. Nothing can be changed here.'::text no;
alter table va add client uuid; update va set client = (select customer_id from public.cleanguys_jobs where id = va.job) where true;
update public.cleanguys_jobs set fleet_id = (select crew from va), status = 'assigned' where id = (select job from va);
select pg_temp.booked('va2@example.test', 11);
-- a quote that still waits for an answer
create temp table w as select public.server('submit_quote_request', '{"service": "gutter-cleaning", "email": "va1@example.test", "name": "Test Client", "city": "Ajax"}') r;
create temp table wq as select pg_temp.d('js', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = r ->> 'number'))) q from w;
select pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', q ->> 'id', 'lines', '[{"label":"Gutter cleaning","unit":"1000"}]'::jsonb)) from wq;
select pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', q ->> 'id')) from wq;

-- ---- who may look
insert into g select 'only an Admin opens a look: ' || r, pg_temp.saw(r, 'view_as_start', jsonb_build_object('kind', 'client', 'id', client, 'token_sha256', pg_temp.sha('va-no'))), 'This is for administrators.' from va, unnest(array['js', 'jd', 'jf']) r;
select test.throws('the second step is needed', format($$select public.door(test.id('staff:ja'), 'aal1', 'admin_do', 'view_as_start', '{}')$$), 'second step');
insert into g select 'a client that is not there', pg_temp.saw('ja', 'view_as_start', jsonb_build_object('kind', 'client', 'id', gen_random_uuid(), 'token_sha256', pg_temp.sha('va-no'))), 'That client was not found.';
insert into g select 'nor another kind of person', pg_temp.saw('ja', 'view_as_start', jsonb_build_object('kind', 'staff', 'id', test.id('staff:js'), 'token_sha256', pg_temp.sha('va-no'))), 'Choose a client or a crew company.';
insert into g select 'it opens with the name', pg_temp.saw('ja', 'view_as_start', jsonb_build_object('kind', 'client', 'id', client, 'token_sha256', pg_temp.sha('va-k1')))::jsonb ->> 'name', 'Test Client' from va;
insert into g select 'the audit log has who looked at whom', (select a.actor || '|' || a.subject from app.audit_log a where a.action = 'view_as.started' order by a.id desc limit 1), test.id('staff:ja') || '|client:' || client from va;
insert into g select 'and reads the name there', (select x ->> 'subject' from jsonb_array_elements(pg_temp.d('ja', 'admin_read', 'audit')) x where x ->> 'action' = 'view_as.started' limit 1), 'Test Client';

-- ---- the same page as the person
create temp table seen as select pg_temp.sv('client_account', jsonb_build_object('email', c)) v, pg_temp.sv('client_account', '{"email": "va1@example.test"}') own from va;
insert into g select 'the same jobs as the client reads', v -> 'jobs', own -> 'jobs' from seen;
insert into g select 'and the same person', v -> 'customer', own -> 'customer' from seen;
insert into g select 'the private links are stand-ins', v #>> '{quotes,0,token}' <> own #>> '{quotes,0,token}' and position(own #>> '{quotes,0,token}' in v::text) = 0 from seen;
insert into g select 'a stand-in opens the same quote', pg_temp.sv('quote_view', jsonb_build_object('token', v #>> '{quotes,0,token}')) ->> 'number', own #>> '{quotes,0,number}' from seen;
insert into g select 'and accepts nothing', pg_temp.say('quote_decline', jsonb_build_object('token', v #>> '{quotes,0,token}', 'reason', 'x')), no from seen, va;
insert into g select 'no key of any kind is in the job', (pg_temp.sv('client_job', jsonb_build_object('email', c, 'id', job)))::text !~ (select tip_token || '|' || ics_token from public.cleanguys_jobs where id = job) from va;
insert into g select 'every page of a client reads: ' || n, pg_temp.say(n, jsonb_build_object('email', c, 'id', job, 'job_id', job, 'date', to_char((now() at time zone 'America/Toronto')::date + 20, 'YYYY-MM-DD'))) like '%' || no || '%', false
  from va, unnest(array['client_account', 'client_job', 'client_papers', 'client_refer', 'client_job_more', 'client_free_days']) n;
insert into g select 'another client''s job is not theirs', pg_temp.say('client_job', jsonb_build_object('email', c, 'id', (select id from public.cleanguys_jobs where customer_email = 'va2@example.test'))), 'null' from va;
insert into g select 'a client''s look does not open a company', pg_temp.say('sub_home', jsonb_build_object('session', c)), 'Your look at this account has ended. Open it again from the client or the company.' from va;

-- ---- every write is refused, and nothing changed
create temp table was as select md5(string_agg(x, '|' order by x)) h from (select to_jsonb(t)::text x from public.cleanguys_customers t union all select to_jsonb(t)::text from public.cleanguys_jobs t union all select to_jsonb(t)::text from public.cleanguys_quotes t
  union all select to_jsonb(t)::text from public.cleanguys_fleets t union all select to_jsonb(t)::text from app.notification_outbox t union all select to_jsonb(t)::text from app.push_device t union all select to_jsonb(t)::text from app.todo t) q;
insert into g select 'refused: ' || n, pg_temp.say(n, jsonb_build_object('email', c, 'id', job, 'job_id', job, 'name', 'Changed', 'phone', '+14165550142', 'kind', case when n = 'push_register' then 'client' when n = 'client_problem_add' then 'quality' else 'add_hours' end, 'hours', '2', 'note', 'x', 'body', 'x', 'stars', '5', 'status', 'paused', 'platform', 'ios',
    'token', repeat('t', 30), 'service', 'gutter-cleaning', 'confirm_fee_cents', coalesce((app.cancel_terms(job) ->> 'fee_cents')::integer, 0), 'city', 'Ajax')), no
  from va, unnest(array['client_profile_save', 'client_contact_save', 'client_welcome', 'push_register', 'job_cancel_client', 'job_change_ask', 'submit_quote_request']) n;
insert into g select 'deleting the account is refused', pg_temp.say('client_delete', jsonb_build_object('email', c)) ~ 'job booked|Nothing can be changed' from va;
insert into g select 'an upload is refused', pg_temp.say('upload_claim', jsonb_build_object('p_owner', 'client:' || c, 'p_place', 'problem-photo', 'p_key', gen_random_uuid())), no from va;
insert into g select 'a chat is refused', pg_temp.say('kit_chat_open', jsonb_build_object('p', jsonb_build_object('client', c, 'vid', 'x'))), no from va;

-- ---- a company
insert into g select 'the company opens', pg_temp.saw('ja', 'view_as_start', jsonb_build_object('kind', 'crew', 'id', crew, 'token_sha256', pg_temp.sha('va-k2')))::jsonb ->> 'name', 'Crew vac' from va;
insert into g select 'and the look before it is over', pg_temp.say('client_account', jsonb_build_object('email', c)), 'Your look at this account has ended. Open it again from the client or the company.' from va;
insert into g select 'with it its stand-in links', pg_temp.say('quote_view', jsonb_build_object('token', v #>> '{quotes,0,token}')), 'null' from seen;
insert into g select 'the same home as the company reads', pg_temp.sv('sub_home', jsonb_build_object('session', f)), pg_temp.sv('sub_home', jsonb_build_object('session', pg_temp.sha('s-vac'))) from va;
insert into g select 'every page of a company reads: ' || n, case when pg_temp.say(n, jsonb_build_object('session', f, 'id', job)) ~ '^[{\[n]' then 'read' else pg_temp.say(n, jsonb_build_object('session', f, 'id', job)) end, 'read'
  from va, unnest(array['sub_home', 'sub_jobs', 'sub_job', 'sub_earnings', 'sub_calendar', 'sub_bank', 'sub_data_checks', 'sub_live', 'wl_site_get', 'upload_company']) n;
insert into g select 'the older crew portal too: ' || o, case when pg_temp.say('fleet_web', jsonb_build_object('crew_email', f, 'op', o, 'id', job)) ~ '^[{\[n]' then 'read' else pg_temp.say('fleet_web', jsonb_build_object('crew_email', f, 'op', o, 'id', job)) end, 'read' from va, unnest(array['whoami', 'home', 'jobs', 'job', 'earnings', 'account']) o;
insert into g select 'refused: ' || n, pg_temp.say(n, jsonb_build_object('session', f, 'id', job, 'action', 'in', 'legal_name', 'X', 'contact_name', 'X', 'phone', '4165550150', 'address', 'X 1', 'city', 'Oakville', 'postal', 'L6J 1A1', 'services', '["gutter-cleaning"]'::jsonb, 'areas', '["ajax"]'::jsonb, 'body', 'x', 'status', 'en_route', 'later', (select key from app.data_check where subject = 'sub' limit 1))), no
  from va, unnest(array['sub_profile_save', 'sub_notices_read', 'sub_clock']) n;
insert into g select 'signing out ends nothing of theirs', (select count(*) from app.sub_session where ended_at is not null and fleet_id = (select crew from va)), 0::bigint from (select pg_temp.say('sub_logout', jsonb_build_object('session', f)) from va) q;
insert into g select 'nothing at all changed', (select md5(string_agg(x, '|' order by x)) from (select to_jsonb(t)::text x from public.cleanguys_customers t union all select to_jsonb(t)::text from public.cleanguys_jobs t union all select to_jsonb(t)::text from public.cleanguys_quotes t
  union all select to_jsonb(t)::text from public.cleanguys_fleets t union all select to_jsonb(t)::text from app.notification_outbox t union all select to_jsonb(t)::text from app.push_device t union all select to_jsonb(t)::text from app.todo t) q), h from was;

-- ---- it ends
insert into g select 'the banner knows whose it is', pg_temp.sv('view_as_state', jsonb_build_object('token_sha256', pg_temp.sha('va-k2'))) ->> 'name', 'Crew vac';
update app.staff set role = 'sales' where id = test.id('staff:ja');
insert into g select 'an Admin who is no Admin any more sees nothing', pg_temp.say('view_as_state', jsonb_build_object('token_sha256', pg_temp.sha('va-k2'))), 'null';
update app.staff set role = 'admin' where id = test.id('staff:ja');
update app.view_as set started_at = now() - interval '1 hour', ends_at = now() - interval '1 second' where token_sha256 = pg_temp.sha('va-k2');
insert into g select 'it ends by itself', pg_temp.say('sub_home', jsonb_build_object('session', f)), 'Your look at this account has ended. Open it again from the client or the company.' from va;
select pg_temp.saw('ja', 'view_as_start', jsonb_build_object('kind', 'client', 'id', client, 'token_sha256', pg_temp.sha('va-k3'))) from va;
select pg_temp.sv('view_as_end', jsonb_build_object('token_sha256', pg_temp.sha('va-k3')));
insert into g select 'or with the button, which the audit log keeps', (select count(*) from app.audit_log where action = 'view_as.ended' and subject = 'client:' || client), 1::bigint from va;
insert into g select 'then it is over', pg_temp.say('view_as_state', jsonb_build_object('token_sha256', pg_temp.sha('va-k3'))), 'null';
update public.cleanguys_fleets set status = 'suspended' where id = (select crew from va);
insert into g select 'a company that cannot sign in has no account to see', pg_temp.saw('ja', 'view_as_start', jsonb_build_object('kind', 'crew', 'id', crew, 'token_sha256', pg_temp.sha('va-k4'))), 'This company cannot sign in, so there is no account to see.' from va;
select test.throws('the minutes have bounds', $$select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key": "view_as_minutes", "value": 600}')$$, 'from 5 to 60');
insert into g select 'outside a look the client still saves', pg_temp.say('client_profile_save', '{"email": "va1@example.test", "name": "Test Client", "phone": "4165550142"}'), '{"ok": true}';
select test.eq(name, got, want) from g;
