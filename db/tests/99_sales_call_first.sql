-- 0251 Call before the first email or quote: off by default, a reason to skip is kept, no phone and agents are not stopped.
select test.suite('99 call first');
\ir _jobs.psql
create function pg_temp.say(p_who text, p_call text, p_name text, p jsonb default '{}') returns text language plpgsql as $$ begin return coalesce(pg_temp.d(p_who, p_call, p_name, p)::text, 'null'); exception when others then return sqlerrm; end $$;
create function pg_temp.ask(p_key text, p_phone text) returns uuid language sql as $$ select (public.server('submit_quote_request', jsonb_strip_nulls(jsonb_build_object('service', 'gutter-cleaning', 'email', 'cf-' || p_key || '@example.test', 'name', 'Call ' || p_key, 'phone', p_phone, 'city', 'Ajax'))) ->> 'lead_id')::uuid $$;
create function pg_temp.mail(p_who text, p_id text) returns text language sql as $$ select pg_temp.say(p_who, 'staff_do', 'lead_email', jsonb_build_object('id', p_id, 'subject', 'Hello', 'body', 'Hello from ' || p_who, 'html', '<p>x</p>', 'text', 'x')) $$;
create function pg_temp.left(p_who text, p_id uuid) returns text language sql as $$ select pg_temp.d(p_who, 'staff_read', 'lead', jsonb_build_object('id', p_id)) ->> 'call_left' $$;
create function pg_temp.quote(p_who text, p_lead uuid) returns uuid language plpgsql as $$ declare v uuid; begin
  v := (pg_temp.d(p_who, 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where lead_id = p_lead))) ->> 'id')::uuid;
  perform pg_temp.d(p_who, 'staff_do', 'quote_save', jsonb_build_object('id', v, 'lines', '[{"label":"Gutter cleaning","unit":"1000"}]'::jsonb)); return v; end $$;
create temp table t as select pg_temp.ask('a', '+14165550151') as a, pg_temp.ask('b', '+14165550152') as b, pg_temp.ask('c', null) as c, pg_temp.ask('d', '+14165550153') as d, pg_temp.ask('e', '+14165550154') as e, pg_temp.ask('f', '+14165550155') as f;
select test.eq('it is off', (select value from app.settings where key = 'lead_call_first'), 'false'::jsonb);
select test.ok('off: nothing is asked, and nothing to skip', pg_temp.left('js', a) is null and pg_temp.say('js', 'staff_do', 'lead_call_skip', jsonb_build_object('id', a, 'why', 'No need')) like 'You can write to this lead already.') from t;
select pg_temp.mail('js', e::text) from t;
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"lead_call_first","value":true}');
select test.eq('take, then call', pg_temp.left('js', a), 'take') from t;
select test.ok('no email before that', pg_temp.mail('js', a::text) like 'Take this lead and call them first.%' and pg_temp.mail('ja', a::text) like 'Take this lead and call them first.%') from t;
select test.ok('also not from the inbox', pg_temp.mail('js', 'inbox:lead:' || a) like 'Take this lead and call them first.%') from t;
select pg_temp.d('js', 'staff_do', 'lead_claim', jsonb_build_object('id', a)) from t;
select test.ok('taken and not called', pg_temp.left('js', a) = 'call' and pg_temp.mail('js', a::text) like 'Call them first%') from t;
create temp table q as select pg_temp.quote('js', a) as id from t;
select test.ok('a draft may be made, the quote does not go', pg_temp.say('js', 'staff_do', 'quote_send', jsonb_build_object('id', id)) like 'Call them first%' and (select status from public.cleanguys_quotes x where x.id = q.id) = 'pending') from q;
select pg_temp.d('js', 'staff_do', 'lead_outcome', jsonb_build_object('id', a, 'result', 'no_answer')) from t;
select test.ok('a call with no answer is a call: both go', pg_temp.left('js', a) is null and pg_temp.mail('js', a::text) like '%"ok": true%' and pg_temp.say('js', 'staff_do', 'quote_send', jsonb_build_object('id', id)) like '%"sent"%') from t, q;
select test.ok('a skip needs the lead and a reason', pg_temp.say('js', 'staff_do', 'lead_call_skip', jsonb_build_object('id', b, 'why', 'Asked for email')) = 'Take this lead first.' and pg_temp.say('js', 'staff_do', 'lead_claim', jsonb_build_object('id', b)) like '%Jules Sales%'
  and pg_temp.say('js', 'staff_do', 'lead_call_skip', jsonb_build_object('id', b, 'why', ' ')) like 'Write why%' and pg_temp.say('jd', 'staff_do', 'lead_call_skip', jsonb_build_object('id', b, 'why', 'Asked')) like '%role%') from t;
select pg_temp.d('js', 'staff_do', 'lead_call_skip', jsonb_build_object('id', b, 'why', 'They asked for an email only')) from t;
select test.ok('the reason is on the lead and in the log, and the email goes', pg_temp.d('js', 'staff_read', 'lead', jsonb_build_object('id', b)) #>> '{call_skipped,why}' = 'They asked for an email only' and exists (select 1 from app.lead_note where lead_id = b and body = 'Not called first: They asked for an email only')
  and exists (select 1 from app.audit_log where action = 'lead.call_skipped' and subject = b::text) and pg_temp.mail('js', b::text) like '%"ok": true%') from t;
select test.ok('no phone number: nothing to call', pg_temp.left('js', c) is null and pg_temp.mail('js', c::text) like '%"ok": true%') from t;
select pg_temp.d('js', 'staff_do', 'lead_claim', jsonb_build_object('id', d)) from t;
insert into app.phone_thread (id, phone) select test.id('cf:thread'), '+14165550153';
insert into app.phone_call (id, thread_id, direction, started_at) values ('cf-call', test.id('cf:thread'), 'out', clock_timestamp());
select test.ok('a call on the shared line counts by itself', pg_temp.left('js', d) is null) from t;
select test.ok('who was written to before is no first email', pg_temp.left('js', e) is null and pg_temp.mail('js', e::text) like '%"%') from t;
select test.ok('an agent is not stopped', app.lead_call_left((select staff_id from app.agent_role where role = 'sales'), l) is null and app.lead_call_left(null, l) is null and app.lead_call_left(test.id('staff:js'), l) = 'take') from t join app.lead l on l.id = f;
select test.ok('an address may be saved before the call', pg_temp.say('js', 'staff_do', 'lead_email_add', jsonb_build_object('id', f, 'email', 'cf-f@example.test')) !~ 'call them first') from t;
-- a booked call (0257) that took place is a call
create temp table g as select pg_temp.ask('g', '+14165550156') as g;
select pg_temp.d('js', 'staff_do', 'lead_claim', jsonb_build_object('id', g)) from g;
insert into app.meeting_link (lead_id) select g from g on conflict do nothing;
insert into app.meeting (link_id, staff_id, starts_at, ends_at, phone) select k.id, test.id('staff:js'), now() - interval '30 minutes', now() - interval '15 minutes', '+14165550156' from app.meeting_link k, g where k.lead_id = g;
select test.eq('booked and not done yet: call', pg_temp.left('js', g), 'call') from g;
select pg_temp.d('js', 'staff_do', 'meeting', jsonb_build_object('do', 'done', 'id', m.id)) from app.meeting m join app.meeting_link k on k.id = m.link_id, g where k.lead_id = g;
select test.ok('We talked counts as the call', pg_temp.left('js', g) is null and pg_temp.mail('js', g::text) like '%"ok": true%') from g;
delete from app.meeting_link where lead_id in (select g from g);
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"lead_call_first","value":false}');
