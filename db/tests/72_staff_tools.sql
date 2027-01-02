-- 0234: one heat rule, the hub reads what the person wrote, a waiting chat says the last three messages, live chat by role.
select test.suite('72 staff tools');
insert into app.staff (id, email, name, role, owner, active) select test.id('staff:t72-' || r), 't72.' || r || '@example.test', 'T72 ' || r, r, false, true from unnest(array['admin', 'sales', 'dispatch', 'finance']) r;
create function pg_temp.door(p_role text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:t72-' || p_role), 'aal2', p_call, p_name, p) $$;
insert into app.lead (id, name, email, phone, message, form, service_slug, city, status, created_at, last_contact_at, follow_up_at) values
  (test.id('t72:hot'), 'T72 Hot', 't72.hot@example.test', '+15550100172', E'  Two storeys,\n\n can you   come Friday? ', 'quote', 'window-cleaning', 'Markham', 'new', now() - interval '10 minutes', null, null),
  (test.id('t72:bare'), 'T72 Bare', 't72.bare@example.test', null, null, 'quote', 'window-cleaning', 'Markham', 'new', now() - interval '3 days', null, null),
  (test.id('t72:none'), 'T72 None', 't72.none@example.test', null, ' ', 'contact', null, null, 'new', now() - interval '3 days', null, null),
  (test.id('t72:spoke'), 'T72 Spoke', 't72.spoke@example.test', null, null, 'contact', null, null, 'contacted', now() - interval '1 day', now() - interval '1 hour', null),
  (test.id('t72:due'), 'T72 Due', 't72.due@example.test', '+15550100173', null, 'quote', null, null, 'contacted', now() - interval '400 days', now() - interval '390 days', now() - interval '1 day'),
  (test.id('t72:won'), 'T72 Won', 't72.won@example.test', '+15550100174', repeat('word ', 200), 'quote', null, null, 'won', now(), null, null);
create function pg_temp.heat(k text) returns jsonb language sql as $$ select app.lead_heat_of(to_jsonb(l)) from app.lead l where l.id = test.id('t72:' || k) $$;
select test.eq('a new request with a phone is hot, and says why', pg_temp.heat('hot') ->> 'level' || ' ' || (pg_temp.heat('hot') ->> 'score') || ' ' || (pg_temp.heat('hot') -> 'why' ->> 0), 'hot 65 just came in');
select test.eq('one we spoke to today can wait', pg_temp.heat('spoke') ->> 'score', '0');
select test.eq('a won lead has no heat', pg_temp.heat('won'), '{"score": 0, "level": "cool", "why": []}');
-- the list: hottest first, and the cut is made after the order
create temp table t72 as select r ->> 'name' as name, (r -> 'heat' ->> 'score')::int as score, n from jsonb_array_elements(pg_temp.door('sales', 'staff_read', 'leads', '{"status": "all", "limit": 500}')) with ordinality x(r, n);
select test.ok('the leads list is hottest first', not exists (select 1 from (select score, lag(score) over (order by n) as before from t72) x where score > before) and (select n from t72 where name = 'T72 Hot') < (select n from t72 where name = 'T72 Bare'));
-- newer, cold leads than an old one that is due: the cut keeps the due one
insert into app.lead (name, email, form, status, last_contact_at) select 'T72 Cold', 't72.cold' || n || '@example.test', 'contact', 'contacted', now() from generate_series(1, 3) n;
select test.ok('an old lead that is due stays in a short list', exists (select 1 from jsonb_array_elements(pg_temp.door('admin', 'staff_read', 'leads', jsonb_build_object('status', 'contacted', 'limit', 1))) r where r ->> 'name' = 'T72 Due'));
select test.throws('Finance cannot read leads', $$select pg_temp.door('finance', 'staff_read', 'leads')$$, 'role');
-- the hub feed
create function pg_temp.feed(k text) returns jsonb language sql as $$ select r from jsonb_array_elements(public.server('api_leads', jsonb_build_object('limit', 5, 'cursor', (select jsonb_build_array(l.created_at + interval '1 second', l.id) from app.lead l where l.id = test.id('t72:' || k))))) r where r ->> 'id' = test.id('t72:' || k)::text $$;
select test.eq('the feed has what the person wrote, on one line', pg_temp.feed('hot') ->> 'message', 'Two storeys, can you come Friday?');
select test.eq('and the same heat', pg_temp.feed('hot') ->> 'heat', '65');
select test.eq('without words it says what they asked for', pg_temp.feed('bare') ->> 'message', 'Asked for ' || (select name from app.service where slug = 'window-cleaning') || ' in Markham');
select test.ok('with nothing known it is null', pg_temp.feed('none') -> 'message' = 'null');
select test.eq('a long message is cut at 500', length(pg_temp.feed('won') ->> 'message'), 500);
select test.eq('one lead reads the same', public.server('api_lead', jsonb_build_object('id', test.id('t72:hot'))) ->> 'message', 'Two storeys, can you come Friday?');
insert into public.cleanguys_jobs (id, job_number, customer_email, service_address, service_type, status, notes) values (test.id('t72:job'), 'CG-T-0072', 't72.hot@example.test', '{"city":"Markham"}', 'Window Cleaning', 'requested', E'Ring the\n side bell');
insert into public.cleanguys_jobs (id, job_number, customer_email, service_address, service_type, status, notes, redo_of) values (test.id('t72:redo'), 'CG-T-0073', 't72.hot@example.test', '{"city":"Markham"}', 'Window Cleaning', 'requested', 'Words of the team', test.id('t72:job'));
select test.eq('a job has the note of the client, and never the words of the team', (select string_agg(coalesce(r ->> 'message', 'none'), ', ' order by r ->> 'number') from jsonb_array_elements(public.server('api_orders', '{"limit": 100}')) r where r ->> 'number' in ('CG-T-0072', 'CG-T-0073')), 'Ring the side bell, none');
-- a waiting chat: the last three, oldest first
insert into app.chat_conversation (id) values (test.id('t72:chat'));
insert into app.chat_message (conversation_id, sender, body) select test.id('t72:chat'), w, b from (values (1, 'visitor', 'Good morning'), (2, 'visitor', 'Do you clean eavestroughs?'), (3, 'ai', 'One moment.'), (4, 'visitor', E'Three\n storeys'), (5, 'visitor', 'Hello?')) v(n, w, b) order by n;
update app.reply_event set received_at = now() - interval '3 hours', replied_at = null, replied_by = null where ref = test.id('t72:chat')::text;
select app.reply_watch();
select test.eq('the To do says the last three messages', (select detail from app.todo where source = 'reply_unanswered:chat:' || test.id('t72:chat') and done_at is null), 'They wrote: Do you clean eavestroughs? / Three storeys / Hello?');
-- live chat by role
select test.eq('Admin, Sales and Dispatch may chat, Finance may not', (select string_agg(r || ':' || app.chat_staff_ok(test.id('staff:t72-' || r)), ' ' order by r) from unnest(array['admin', 'sales', 'dispatch', 'finance']) r), 'admin:true dispatch:true finance:false sales:true');
select test.lives('Dispatch reads the inbox', format($$select app.chat_inbox('%s', '{}')$$, test.id('staff:t72-dispatch')));
select test.throws('Finance does not', format($$select app.chat_inbox('%s', '{}')$$, test.id('staff:t72-finance')), 'for staff');
select test.throws('and cannot answer', format($$select app.chat_staff_do('%s', 'reply', '{"id": "%s", "body": "Hi"}')$$, test.id('staff:t72-finance'), test.id('t72:chat')), 'for staff');
update app.chat_conversation set status = 'waiting' where id = test.id('t72:chat');
select app.chat_alert(test.id('t72:chat'), (select max(id) from app.chat_message where conversation_id = test.id('t72:chat')));
select test.eq('a waiting visitor calls those roles and not Finance', (select string_agg(s.role, ' ' order by s.role) from app.alert a join app.staff s on s.id = a.staff_id where a.code = 'chat_waiting' and a.url like '%' || test.id('t72:chat') and s.email like 't72.%'), 'admin dispatch sales');
-- an agent that hands a lead back sends the person to the lead
select app._agent_handback(jsonb_populate_record(null::app.agent_item, jsonb_build_object('id', gen_random_uuid(), 'number', 'AG-72', 'role', 'sales', 'source', 'inbox', 'source_ref', 'lead:' || test.id('t72:hot') || '@1', 'title', 'A lead', 'outcome', 'Ask a person', 'priority', 1, 'status', 'handed_back')));
select test.eq('the hand-back opens the lead itself', (select url from app.todo where source = 'agent_handback:sales:lead:' || test.id('t72:hot') and done_at is null), '/staff/leads/' || test.id('t72:hot'));
select test.eq('no browser role calls the new functions', has_function_privilege('anon', 'app.lead_words(app.lead)', 'execute') or has_function_privilege('authenticated', 'app.lead_heat_of(jsonb, timestamptz)', 'execute'), false);
-- leave the later files as they were
update app.todo set done_at = now() where done_at is null and (source like '%' || test.id('t72:chat') or source = 'agent_handback:sales:lead:' || test.id('t72:hot'));
update app.chat_conversation set status = 'closed' where id = test.id('t72:chat');
update app.staff set active = false where email like 't72.%';
