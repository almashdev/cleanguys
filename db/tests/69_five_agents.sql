-- 0282: five agents with a name (REQ-162). The kit's own tests cover its parts; here: no work of the old agents is lost, each kind of it belongs to
-- one agent or desk before and after the switch, Growth has work of its own, and our own functions (who works with us, whose number it is, our limits) answer right.
\ir _agents.psql
select test.suite('69 five agents');
select test.eq('five agents and one desk', (select string_agg(concat_ws(':', r.role, r.team, r.name, r.gone_to, r.staff_role), ' ' order by r.role) from app.agent_role r),
  'admin:dispatch dispatch:operations:Gordon finance:finance:Victoria growth:growth:Skye:sales sales:sales:Felix support:customer_service:Olivia:sales');
select test.eq('no client sees a name', (select count(*) from app.agent_role where name_shown), 0::bigint);
select test.eq('the Admin desk kept every tool', (select count(*) from app.agent_tool where role = 'admin'), 24::bigint);
select test.eq('and nothing of an agent decides about money or a company', (select string_agg(role || '.' || tool, ' ') from app.agent_tool where call like '%\_do' and name ~ '(approve|refund|payout|sub_decide|settle|release)'), null);

create temp table five (k text primary key, id uuid default gen_random_uuid());
insert into five (k) select unnest(array['client', 'later', 'moved', 'rough', 'tomorrow', 'past', 'unbilled', 'done_job', 'other_client', 'other_job', 'crew', 'lead', 'late_lead', 'crew_lead', 'chat', 'chat_job', 'change', 'issue', 'say']);
create function pg_temp.f(p text) returns uuid language sql as $$ select id from five where k = p $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
set session_replication_role = replica; -- each row below stands for one kind of work; what the site adds by itself is not the subject
insert into public.cleanguys_customers (id, email, name, phone) values (pg_temp.f('client'), 'fay@five-client.ca', 'Fay Five', '+15550100411'), (pg_temp.f('other_client'), 'ola@five-client.ca', 'Ola Other', '+15550100413');
insert into public.cleanguys_fleets (id, slug, name, owner_email, phone, status, applied_at) values (pg_temp.f('crew'), 'five-crew', 'Five Crew', 'pat@five-crew.ca', '+15550100412', 'applied', now() - interval '59 days');
insert into public.cleanguys_jobs (id, job_number, customer_id, customer_email, service_address, service_type, status, scheduled_date, fleet_id, quoted_amount_cad, updated_at, sub_done_at)
select pg_temp.f(k), 'CG-F' || n, pg_temp.f(c), (select email from public.cleanguys_customers where id = pg_temp.f(c)), '{}', 'gutter-cleaning', s, pg_temp.today() + d, pg_temp.f('crew'), 500, now() - make_interval(days => u), null from (values
  ('later', 1, 'client', 'scheduled', 20, 0), ('moved', 2, 'other_client', 'scheduled', 12, 0), ('rough', 3, 'other_client', 'in_progress', 0, 0), ('tomorrow', 4, 'other_client', 'scheduled', 1, 0),
  ('past', 5, 'other_client', 'scheduled', -29, 0), ('unbilled', 6, 'other_client', 'completed', -40, 58), ('done_job', 7, 'other_client', 'paid', -6, 5)) x (k, n, c, s, d, u);
insert into app.job_change (id, job_id, kind, new_date, created_at) values (pg_temp.f('change'), pg_temp.f('moved'), 'reschedule', pg_temp.today() + 14, now() - interval '1 hour');
insert into app.job_issue (id, job_id, fleet_id, kind, by_kind, body, created_at) values (pg_temp.f('issue'), pg_temp.f('rough'), pg_temp.f('crew'), 'access', 'crew', 'The gate is locked.', now() - interval '1 hour');
insert into public.cleanguys_messages (job_id, sender_type, sender_email, message, created_at) values (pg_temp.f('later'), 'fleet', 'pat@five-crew.ca', 'Which side first?', now() - interval '1 hour');
insert into app.sub_rating (job_id, fleet_id, by_kind, stars, note) values (pg_temp.f('done_job'), pg_temp.f('crew'), 'client', 2, 'They missed the back.');
insert into app.lead (id, name, email, phone, message, form, status, created_at) values (pg_temp.f('lead'), 'Lee Lead', 'lee@five-lead.ca', '+15550100414', 'Do you clean gutters?', 'contact', 'new', now() - interval '1 hour'),
  (pg_temp.f('late_lead'), 'Lou Late', 'lou@five-lead.ca', null, 'Hello?', 'contact', 'new', now() - interval '13 days'), (pg_temp.f('crew_lead'), 'Pat Crew', 'pat@five-crew.ca', null, 'When is the next job?', 'contact', 'new', now() - interval '2 hours');
insert into app.chat_conversation (id, name, email, status, page, client_email, created_at) values (pg_temp.f('chat'), 'Vi', 'vi@five-lead.ca', 'waiting', '/quote', null, now() - interval '1 hour'), (pg_temp.f('chat_job'), 'Fay', null, 'waiting', '/account', 'fay@five-client.ca', now() - interval '1 hour');
insert into app.chat_message (conversation_id, sender, body, at) select id, 'visitor', 'Is somebody there?', now() - interval '1 hour' from five where k in ('chat', 'chat_job');
insert into app.todo (kind, title, role, created_at, due_at, job_id) values ('job_schedule', 'five: set the window', 'dispatch', now() - interval '1 hour', now(), pg_temp.f('moved')), ('dispute', 'five: a dispute', 'finance', now() - interval '1 hour', now(), null),
  ('quote_expired', 'five: a quote ended', 'sales', now() - interval '1 hour', now(), null), ('task', 'five: nobody took this', 'dispatch', now() - interval '59 days', now() - interval '58 days', null);
update app.todo set lead_id = pg_temp.f('lead') where title = 'five: a quote ended';
insert into app.social_plan_post (month, channel, day, pillar, format, caption) values (date_trunc('month', pg_temp.today() + 1)::date, 'facebook', pg_temp.today() + 1, 'five days', 'photo', 'Clean gutters keep water away.');
insert into app.gsc_rewrite_queue (ref, path, reason, queued_day, impressions) values ('five-page', '/five-page', 'low_ctr', pg_temp.today(), 900000);
update app.agent_item set created_at = created_at - interval '12 days', status = case when status in ('queued', 'running') then 'done' else status end where id is not null; -- a new day: what the tests before took counts for an earlier one
set session_replication_role = origin;

-- who does what: the list in docs/changes/2027-01-02-0282_five_agents.md in words; was = before 0282, now = since, once all five are on
create temp table work_list (ref text, kind text, was text, now text);
insert into work_list values
  ('chat:' || pg_temp.f('chat'), 'chat', 'sales', 'sales'), ('chat:' || pg_temp.f('chat_job'), 'client_chat', 'sales', 'support'), ('lead:' || pg_temp.f('lead'), 'lead', 'sales', 'sales'),
  ('todo of sales', 'quote_expired', 'sales', 'sales'), ('change:' || pg_temp.f('change'), 'job_change', 'dispatch', 'dispatch'), ('issue:' || pg_temp.f('issue'), 'job_issue', 'dispatch', 'dispatch'),
  ('job:' || pg_temp.f('tomorrow'), 'daily', 'dispatch', 'dispatch'), ('job:' || pg_temp.f('past'), 'daily', 'dispatch', 'dispatch'), ('todo of dispatch', 'job_schedule', 'dispatch', 'dispatch'),
  ('job:' || pg_temp.f('unbilled'), 'daily', 'finance', 'finance'), ('todo of finance', 'dispute', 'finance', 'finance'),
  ('crew:' || pg_temp.f('later'), 'crew_message', 'admin', 'dispatch'), ('todo:' || (select id from app.todo where title = 'five: nobody took this'), 'daily', 'admin', 'dispatch'),
  ('company:' || pg_temp.f('crew'), 'daily', 'admin', 'dispatch'), ('lead:' || pg_temp.f('late_lead'), 'daily', 'admin', 'dispatch');
-- the one agent that has this wait on its list now, through its desks
create function pg_temp.who(p_ref text, p_kind text) returns text language sql as $$
  select coalesce(string_agg(distinct coalesce(r.gone_to, r.role), '+'), 'nobody') from app.agent_role r, lateral app._agent_work_for(r.role) w
   where w.kind = p_kind and case when p_ref like 'todo of %' then w.source = 'todo' and w.ref in (select id::text from app.todo where title like 'five: %' and role = substr(p_ref, 9)) else split_part(w.ref, '@', 1) = p_ref end $$;
create function pg_temp.desk(p_ref text, p_kind text) returns text language sql as $$
  select coalesce(string_agg(distinct r.role, '+'), 'nobody') from app.agent_role r, lateral app._agent_work_for(r.role) w
   where w.kind = p_kind and case when p_ref like 'todo of %' then w.source = 'todo' and w.ref in (select id::text from app.todo where title like 'five: %' and role = substr(p_ref, 9)) else split_part(w.ref, '@', 1) = p_ref end $$;
update app.agent_role set enabled = false where role in ('support', 'growth');
select test.eq('before the new agents are on, each work has the desk it had', (select string_agg(kind || ' of ' || was || ' is with ' || pg_temp.desk(ref, kind), ', ') from work_list where pg_temp.desk(ref, kind) <> was), null);
select app._agent_setup_make((select jsonb_object_agg(role, md5(role) || md5(role)) from app.agent_role where gone_to is null));
insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed)
  select distinct r.staff_id, ps.section_id, 10, 10, 10000, true from app.agent_role r join app.academy_path p on app._agent_staff_role(r.role) = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code;
select app._agent_switch(role, true) from app.agent_role where gone_to is null;
select test.eq('with the five on, each work has the one agent the list names', (select string_agg(kind || ' of ' || was || ' is with ' || pg_temp.who(ref, kind), ', ') from work_list where pg_temp.who(ref, kind) <> now), null);
select test.eq('Gordon works two desks, the others their own', (select string_agg(r.role || '=' || array_to_string(app._agent_team(r.role), '+'), ' ' order by r.role) from app.agent_role r where r.gone_to is null),
  'dispatch=dispatch+admin finance=finance growth=growth sales=sales support=support');

-- ---- Olivia and Skye have work that nobody had
select test.eq('a low rating goes to Olivia', pg_temp.who('review:' || pg_temp.f('done_job'), 'review'), 'support');
select test.eq('the page with few visits goes to Skye, one a day', (select string_agg(pg_temp.who(w.ref, 'page_words') || (select w.detail like '%/five-page.'), ',') from app._agent_work('growth') w where w.kind = 'page_words'), 'growthtrue');
select test.eq('the weekly looks wait on their day', (select string_agg(x.k, ' ') from (values ('social', 1), ('leads', 3)) x (k, d) where (pg_temp.who(x.k || ':' || to_char(pg_temp.today(), 'IYYY-IW'), x.k) = 'growth') <> (extract(isodow from pg_temp.today()) >= x.d)), null);

-- ---- who works with us: our records say it. Dispatch answers a crew company, Sales never sells to one
select test.eq('a crew company, and a client', (select string_agg(coalesce(app._agent_supply(l), 'none'), ', ' order by l.email) from app.lead l where l.id in (pg_temp.f('lead'), pg_temp.f('crew_lead'))), 'none, a crew company that works with us or applied');
select test.eq('its message is Dispatch''s', pg_temp.who('lead:' || pg_temp.f('crew_lead'), 'lead'), 'dispatch');
select pg_temp.take('dispatch', 'lead:' || pg_temp.f('crew_lead') || '@%') as item \gset
select test.ok('Dispatch reads it', pg_temp.use('dispatch', :'item', 'lead', jsonb_build_object('id', pg_temp.f('crew_lead'))) ? 'result');
select test.ok('and no client''s', pg_temp.use('dispatch', :'item', 'lead', jsonb_build_object('id', pg_temp.f('lead'))) -> 'result' = '{"found": false}');
select pg_temp.use('dispatch', :'item', 'facts');
select test.eq('and answers it', pg_temp.does('dispatch', :'item', 'lead_reply', jsonb_build_object('id', pg_temp.f('crew_lead'), 'body', 'Thanks for writing. New jobs come to you by email as soon as one fits your area. You answer it in your crew account.')), 'done');

-- ---- a signed-in client: their own job opens, another person's does not
select pg_temp.take('support', 'chat:' || pg_temp.f('chat_job') || '@%') as item \gset
select pg_temp.use('support', :'item', 'chat', jsonb_build_object('id', pg_temp.f('chat_job')));
select test.ok('the client''s own job opens', pg_temp.use('support', :'item', 'job', jsonb_build_object('id', pg_temp.f('later'))) ? 'result');
select test.ok('another client''s does not', pg_temp.use('support', :'item', 'job', jsonb_build_object('id', pg_temp.f('moved'))) #>> '{result,message}' like 'This record belongs to another contact.%');
select pg_temp.take('sales', 'chat:' || pg_temp.f('chat') || '@%') as item \gset
select pg_temp.use('sales', :'item', 'chat', jsonb_build_object('id', pg_temp.f('chat')));
select test.ok('a visitor who is not signed in opens no job', pg_temp.use('sales', :'item', 'job', jsonb_build_object('id', pg_temp.f('later'))) #>> '{result,message}' like 'This record belongs to another contact.%');

-- ---- whose number it is
create function pg_temp.whose(p_status text, p_days integer) returns text language plpgsql as $$
declare v text;
begin
  update public.cleanguys_jobs set status = p_status, scheduled_date = pg_temp.today() + p_days where id = pg_temp.f('later');
  select role into v from app._agent_call_who('+15550100411') where conv = 'job:' || pg_temp.f('later');
  update public.cleanguys_jobs set status = 'scheduled', scheduled_date = pg_temp.today() + 20 where id = pg_temp.f('later');
  return coalesce(v, 'nobody');
end $$;
select test.eq('a client with a job 20 days off is with who answers clients', (select role || (conv = 'job:' || pg_temp.f('later')) from app._agent_call_who('+15550100411')), 'supporttrue');
select test.eq('each status and day of a booked job', (select string_agg(x.s || x.d || '=' || pg_temp.whose(x.s, x.d), ' ' order by x.n) from (values (1, 'quote_accepted', 20), (2, 'quote_accepted', null), (3, 'assigned', 2), (4, 'quote_accepted', 1), (5, 'scheduled', 1), (6, 'assigned', 0), (7, 'scheduled', -2), (8, 'en_route', 20), (9, 'in_progress', 20)) x (n, s, d)),
  'quote_accepted20=support assigned2=support quote_accepted1=dispatch scheduled1=dispatch assigned0=dispatch scheduled-2=dispatch en_route20=dispatch in_progress20=dispatch');
select test.eq('a client who signed and has no day yet is known', pg_temp.whose('quote_accepted', null), 'support');
select test.eq('a crew company too', (select role || (conv = 'company:' || pg_temp.f('crew')) from app._agent_call_who('+15550100412')), 'dispatchtrue');
select test.eq('a lead is Sales''', (select role || (conv = 'lead:' || pg_temp.f('lead')) from app._agent_call_who('+15550100414')), 'salestrue');
select test.eq('a number nobody has is nobody''s', (select count(*) from app._agent_call_who('+15550100499')), 0::bigint);
update public.cleanguys_jobs set status = 'paid' where id = pg_temp.f('later');
select test.eq('with a finished job only it is Olivia''s', (select role || (conv = 'job:' || pg_temp.f('later')) from app._agent_call_who('+15550100411')), 'supporttrue');
-- ---- the steps agreed on a call, as the hub sends them through the site: one item, also when it sends them twice
select jsonb_build_object('event_id', gen_random_uuid(), 'phone', '+15550100412', 'ended_at', now() - interval '3 hours', 'summary', 'The crew asks what is missing.', 'steps', '["Tell them which papers are missing"]'::jsonb) as call \gset
select test.eq('not while an agent still works for that person', public.server('agent_call_steps', :'call') ->> 'why', 'later');
update app.agent_item set status = 'done' where status in ('queued', 'running');
select test.eq('the agent of the caller gets them', (select public.server('agent_call_steps', :'call') ->> 'taken'), 'true');
select public.server('agent_call_steps', :'call');
select test.eq('once, and it is Gordon''s', (select string_agg(role, ',') from app.agent_item where source_ref = 'call:' || (:'call'::jsonb ->> 'event_id')), 'dispatch');
-- ---- what was agreed with a client ends with the client, and only with that one
update public.cleanguys_jobs set status = 'scheduled' where id = pg_temp.f('later');
update app.agent_item set status = 'done' where status in ('queued', 'running');
select jsonb_build_object('event_id', gen_random_uuid(), 'phone', '+15550100411', 'ended_at', now() - interval '3 hours', 'summary', 'They ask where the crew may park.', 'steps', '["Write to them where the crew parks"]'::jsonb) as call \gset
insert into app.lead_email_sent (lead_id, staff_id, subject, body_hash) select 'inbox:customer:' || pg_temp.f('client'), s.id, 'five: by a person', 'x' from app.staff s where s.active and not app.is_agent(s.id) limit 1;
select test.eq('not when one of us wrote to them from the inbox', public.server('agent_call_steps', :'call') ->> 'why', 'later');
delete from app.lead_email_sent where subject = 'five: by a person';
select public.server('agent_call_steps', :'call');
select pg_temp.take('support', 'call:' || (:'call'::jsonb ->> 'event_id')) as item \gset
select jsonb_build_object('id', pg_temp.f('later'), 'body', 'Thanks for your call. The crew parks on the street in front of the house, as you asked. Your day is on the page of the job in your account.') as say \gset
select test.ok('the job is opened first', pg_temp.use('support', :'item', 'client_write', :'say') ->> 'message' like 'Check our records first: read job%');
select pg_temp.use('support', :'item', 'job', jsonb_build_object('id', pg_temp.f('later'))), pg_temp.use('support', :'item', 'job', jsonb_build_object('id', pg_temp.f('moved'))), pg_temp.use('support', :'item', 'facts');
select test.ok('another client is not written to', pg_temp.does('support', :'item', 'client_write', :'say'::jsonb || jsonb_build_object('id', pg_temp.f('moved'))) like 'This item is not about%');
insert into app.answer_hold (conv, staff_id, until) select 'customer:' || pg_temp.f('client'), s.id, now() + interval '3 minutes' from app.staff s where s.active and not app.is_agent(s.id) limit 1;
select test.ok('not while a person is answering them', pg_temp.does('support', :'item', 'client_write', :'say') like '% is answering this person now.%');
delete from app.answer_hold where conv = 'customer:' || pg_temp.f('client');
select test.eq('else it goes out', pg_temp.does('support', :'item', 'client_write', :'say'), 'done');
select test.eq('to the client, with their job', (select string_agg(concat_ws(' ', o.to_address, o.template, o.status), ',') from app.notification_outbox o join app.lead_email_sent s on s.outbox_id = o.id where s.lead_id = 'inbox:customer:' || pg_temp.f('client')), 'fay@five-client.ca client_lead_reply queued');
select test.eq('our inbox shows it in their conversation', (select string_agg(x.body, ',') from app._inbox_lines(array['customer:' || pg_temp.f('client')]) x where x.body like 'Thanks for your call.%'), :'say'::jsonb ->> 'body');
insert into app.agent_item (role, source, source_ref, title, detail, status, claimed_at) values ('support', 'routine', 'review:again', 'A low rating', 'Open it with job, id ' || pg_temp.f('done_job') || '.', 'running', now()) returning id as item \gset
select pg_temp.use('support', :'item', 'job', jsonb_build_object('id', pg_temp.f('done_job'))), pg_temp.use('support', :'item', 'facts');
select test.ok('a low rating is no reason to write', pg_temp.does('support', :'item', 'client_write', :'say'::jsonb || jsonb_build_object('id', pg_temp.f('done_job'))) like 'This item is not about a call with this client%');
select pg_temp.ask('dispatch', 'Tell the client where the crew parks.') as item \gset
select pg_temp.use('dispatch', :'item', 'job', jsonb_build_object('id', pg_temp.f('later'))), pg_temp.use('dispatch', :'item', 'job', jsonb_build_object('id', pg_temp.f('tomorrow'))), pg_temp.use('dispatch', :'item', 'facts');
select test.ok('no second email in 12 hours, whoever writes', pg_temp.does('dispatch', :'item', 'client_write', :'say'::jsonb || '{"body": "One more thing: please leave the gate open on the day of the job."}') like 'We already wrote to this client%');
select test.eq('Gordon writes when a dispatcher asks', pg_temp.does('dispatch', :'item', 'client_write', jsonb_build_object('id', pg_temp.f('tomorrow'), 'body', 'The crew parks on the street in front of the house, as you asked.')), 'done');
-- ---- the limits a line from the team may name are our settings
select test.eq('every limit has a value', (select string_agg(token, ' ' order by token) from app._agent_tokens() where value ~ '[0-9]'), 'cancel_fee cancel_hours deposit_from deposit_percent hours late_cancel_fee move_hours quote_days');
-- ---- the tests after this one count drafts and pages of their own
delete from app.social_plan_post where pillar = 'five days';
delete from app.gsc_rewrite_queue where ref = 'five-page';
