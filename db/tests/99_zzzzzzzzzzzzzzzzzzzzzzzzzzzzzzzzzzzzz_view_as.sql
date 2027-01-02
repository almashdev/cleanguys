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

-- ---- booked calls (0257): a link is a stand-in, and where there is none a look makes none
insert into g select 'the new pages of a client read: ' || n, pg_temp.say(n, jsonb_build_object('email', c3)) ~ '^[{\[n]', true from (select 'view:' || pg_temp.sha('va-k5') c3) q, unnest(array['client_account', 'client_notices']) n, lateral (select pg_temp.saw('ja', 'view_as_start', jsonb_build_object('kind', 'client', 'id', (select client from va), 'token_sha256', pg_temp.sha('va-k5')))) o;
delete from app.meeting_hours where staff_id = test.id('staff:jd');
insert into app.meeting_hours (staff_id, weekday, starts, ends, takes) select test.id('staff:jd'), d, '00:00', '23:55', 'both' from generate_series(0, 6) d;
select public.server('sub_apply', '{"company": "Crew vaj", "contact": "Pat vaj", "email": "vaj@example.test", "phone": "416 555 0150", "services": ["gutter-cleaning"], "areas": ["ajax"]}');
create temp table vj as select id, 'view:' || pg_temp.sha('va-k6') s, null::text tok from public.cleanguys_fleets where owner_email = 'vaj@example.test';
update public.cleanguys_fleets set status = 'onboarding' where id = (select id from vj);
delete from app.meeting_link where fleet_id = (select id from vj);
select pg_temp.saw('ja', 'view_as_start', jsonb_build_object('kind', 'crew', 'id', id, 'token_sha256', pg_temp.sha('va-k6'))) from vj;
insert into g select 'a joining company opens, with no card', h::jsonb -> 'company' ->> 'name' || '|' || (h::jsonb ->> 'call' is null), 'Crew vaj|true' from (select pg_temp.say('sub_home', jsonb_build_object('session', s)) h from vj) q;
insert into g select 'every new page of a company reads: ' || n, pg_temp.say(n, jsonb_build_object('session', s)) ~ '^[{\[n]' from vj, unnest(array['crew_notices', 'sub_statements']) n;
insert into g select 'and no link was made', (select count(*) from app.meeting_link where fleet_id = vj.id), 0::bigint from vj;
update vj set tok = substring(app.meeting_url(null, id) from '[0-9a-f-]{36}$') where true;
create temp table vc as select pg_temp.say('sub_home', jsonb_build_object('session', s))::jsonb #>> '{call,url}' url, tok from vj;
insert into g select 'with a link the card holds a stand-in', url ~ '^/call/[0-9a-f-]{36}$' and position(tok in url) = 0 from vc;
insert into g select 'it opens the page of the call', pg_temp.say('meeting_page', jsonb_build_object('token', substr(url, 7)))::jsonb ->> 'kind', 'crew' from vc;
insert into g select 'and books nothing', pg_temp.say('meeting_book', jsonb_build_object('token', substr(url, 7), 'at', now() + interval '2 days')), no from vc, va;
-- the request page of a lead: the same
select public.server('submit_quote_request', '{"service": "gutter-cleaning", "email": "va7@example.test", "name": "Test Client", "city": "Ajax"}');
create temp table vr as select r.view_token::text rt, (select token::text from app.meeting_link where lead_id = r.lead_id) ct, app.customer_for('va7@example.test', 'Test Client') cu from app.quote_request r where r.email = 'va7@example.test';
select pg_temp.saw('ja', 'view_as_start', jsonb_build_object('kind', 'client', 'id', cu, 'token_sha256', pg_temp.sha('va-k7'))) from vr;
create temp table vq as select l.shown, pg_temp.say('my_request', jsonb_build_object('token', l.shown)) page from vr, app.view_as v, lateral app.view_links(v) l where v.token_sha256 = pg_temp.sha('va-k7') and l.key = vr.rt;
insert into g select 'a request page shows the card with a stand-in', page::jsonb #>> '{call,url}' ~ '^/call/' and ct is not null and position(ct in page) = 0 from vq, vr;
insert into g select 'every table with a private link of a client or a company is known here', string_agg(t, ', ' order by t), 'cleanguys_invoices.view_token, cleanguys_jobs.ics_token, cleanguys_jobs.tip_token, cleanguys_quotes.view_token, job_review_ask.token, meeting_link.token, quote_request.view_token, referral_partner.view_token, role_referral.token, season_notice.token, unsubscribe_token.token'
  from (select table_name || '.' || column_name t from information_schema.columns where table_schema in ('app', 'public') and column_name ~ 'token$' and data_type = 'uuid') q;
delete from app.meeting_hours where staff_id = test.id('staff:jd');

insert into g select 'outside a look the client still saves', pg_temp.say('client_profile_save', '{"email": "va1@example.test", "name": "Test Client", "phone": "4165550142"}'), '{"ok": true}';
select test.eq(name, got, want) from g;
