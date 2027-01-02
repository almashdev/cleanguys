-- 0234 One inbox (REQ-150): one conversation a client over chat, emails and forms; a typed address opens no client; each role sees and answers
-- what it may; the answer comes back to the same conversation; emails that were set aside; slow staff pages.
set timezone to 'America/Toronto';
select test.suite('one inbox');
\ir _jobs.psql
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:js2'), 'email', 'js2@example.test', 'name', 'Max Sales', 'role', 'sales'));
create function pg_temp.say(p_who text, p_call text, p_name text, p jsonb) returns text language plpgsql as $$ begin return pg_temp.d(p_who, p_call, p_name, p)::text; exception when others then return sqlerrm; end $$;
create function pg_temp.find(p_who text, p_q text) returns text language sql as $$
  select coalesce(string_agg(concat_ws('|', r ->> 'name', case when (r ->> 'waits')::boolean then 'waits' end, r ->> 'guess'), ', ' order by o), '') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'inbox', jsonb_build_object('tab', 'all', 'q', p_q)) -> 'rows') with ordinality x(r, o) $$;
create function pg_temp.all_of(p_q text) returns text language sql as $$ select string_agg(w || ':' || pg_temp.find(w, p_q), ' ' order by o) from unnest(array['js', 'js2', 'jd', 'jf']) with ordinality x(w, o) $$;
create function pg_temp.th(p_who text, p_c text) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', p_c)) $$;
create function pg_temp.lines(p_who text, p_c text) returns text language sql as $$ select string_agg(l ->> 'body', ' / ' order by o) from jsonb_array_elements(pg_temp.th(p_who, p_c) -> 'lines') with ordinality x(l, o) $$;
create function pg_temp.ways(p_who text, p_c text) returns text language sql as $$ select coalesce(string_agg(w ->> 'channel', ' ' order by w ->> 'channel'), '') from jsonb_array_elements(pg_temp.th(p_who, p_c) -> 'ways') w $$;
create function pg_temp.mail(p_id text, p_from text, p_words text, p_more jsonb default '{}') returns text language sql as $$
  select public.server('inbound_mail_take', jsonb_build_object('message_id', p_id, 'from', p_from, 'to', 'hello@example.test', 'subject', 'Re: Ibis', 'body', p_words || ' (old words)', 'words', p_words, 'received_at', clock_timestamp()) || p_more) #>> '{}' $$;
create function pg_temp.lead(p_id text) returns text language sql as $$ select lead_id::text from app.inbound_mail where message_id = p_id $$;
create function pg_temp.send(p_who text, p_id text, p_body text) returns text language sql as $$
  select pg_temp.say(p_who, 'staff_do', 'lead_email', jsonb_build_object('id', p_id, 'subject', 'Re: Ibis', 'body', p_body, 'html', '<p>x</p>', 'text', p_body)) $$;
-- the email of ours that went out for this id gets the number the mail service gives it
create function pg_temp.sent(p_id text, p_n text) returns void language sql as $$ update app.notification_outbox set message_id = '0100019a-ibis-' || p_n where id = (select outbox_id from app.lead_email_sent where lead_id = p_id order by id desc limit 1) $$;
create function pg_temp.re(p_n text) returns jsonb language sql as $$ select jsonb_build_object('in_reply_to', '<0100019a-ibis-' || p_n || '@us-east-2.amazonses.com>') $$;
create function pg_temp.a(p text) returns text language sql as $$ select test.id('ib:' || p)::text $$;
create function pg_temp.who(p_email text) returns text language sql as $$ select 'customer:' || id from public.cleanguys_customers where email = p_email $$;
create function pg_temp.hist(p_who text, p_person text, p_only text default null) returns text language sql as $$ select coalesce(string_agg(concat_ws(' ', r ->> 'title', r ->> 'detail'), ' / ' order by o), '') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'inbox', jsonb_strip_nulls(jsonb_build_object('what', 'history', 'person', p_person, 'only', p_only))) -> 'rows') with ordinality x(r, o) $$;

-- ---- a client who booked, and two forms
create temp table k as select pg_temp.booked('ib-ray@example.test', 20) as ray, pg_temp.booked('ib-lil@example.test', 21) as lil;
update public.cleanguys_customers set name = 'Ray Ibis' where email = 'ib-ray@example.test';
update public.cleanguys_customers set name = 'Lil Ibis' where email = 'ib-lil@example.test';
create function pg_temp.r() returns text language sql as $$ select pg_temp.who('ib-ray@example.test') $$;
insert into app.lead (id, name, email, phone, message, source, owner_id, created_at) values
  (test.id('ib:l1'), 'Somebody', 'ib-ray@example.test', '+14165550166', 'Ibis form one', 'website', null, now() - interval '3 hours'), (test.id('ib:l2'), 'Mo Form', 'ib-mo@example.test', null, 'Ibis form two', 'website', test.id('staff:js'), now() - interval '2 hours');
insert into app.lead (name, email, message, source) values ('Una Sent', 'ib-una@example.test', 'Ibis unsent', 'unfinished_form');
select test.eq('the request of a quote the client accepted is theirs', (select key from app._inbox_all() a where a.conv = 'lead:' || (select r.lead_id from app.quote_request r where r.email = 'ib-ray@example.test')), pg_temp.r());
select test.eq('the address of a client is suggested, it opens nothing: Finance does not read it', pg_temp.all_of('ibis form one'), 'js:Somebody|waits|Ray Ibis js2:Somebody|waits|Ray Ibis jd:Somebody|waits|Ray Ibis jf:');
select test.eq('a colleague''s lead is not for another seller', pg_temp.all_of('ibis form two'), 'js:Mo Form|waits js2: jd:Mo Form|waits jf:');
select test.eq('a form nobody sent is no message', pg_temp.find('ja', 'ibis unsent'), '');
select test.eq('Dispatch reads a lead that is no client yet, and does not answer it', pg_temp.ways('jd', 'lead:' || pg_temp.a('l2')) || pg_temp.send('jd', pg_temp.a('l2'), 'Ibis, hello.') || pg_temp.say('jd', 'staff_do', 'inbox_do', jsonb_build_object('do', 'link', 'c', 'lead:' || pg_temp.a('l2'), 'to', pg_temp.r())),
  'That lead was not found.You can read this conversation, not change it.');

-- ---- an email becomes a lead and is one conversation; the answer and the answer to it stay in it
select test.eq('an email that proves nothing', pg_temp.mail('<ib1>', 'ib-ray@example.test', 'Ibis mail one'), 'filed');
select test.eq('is suggested', pg_temp.find('js2', 'ibis mail one'), 'ib-ray@example.test|waits|Ray Ibis');
select test.eq('the desk is told that we know the address', (select string_agg(n.body, ' ') like '%We know this address.%' from app.lead_note n where n.lead_id::text = pg_temp.lead('<ib1>')), true);
select test.eq('its words stand there once, without the note for the desk', pg_temp.lines('js', 'lead:' || pg_temp.lead('<ib1>')), 'Ibis mail one');
select test.ok('an update has a name, its subject or the code of the email', pg_temp.hist('js', pg_temp.r(), 'update') like '%client_booking_confirmed%' and not exists (select 1 from app._inbox_events(pg_temp.r(), now() + interval '1 hour') e where coalesce(e.title, '') = ''));
select test.ok('no address in a key', not exists (select 1 from app.inbound_mail where person like '%@%') and not exists (select 1 from app._inbox_all() where key like '%@%'));
select pg_temp.d('js', 'staff_do', 'inbox_do', jsonb_build_object('do', 'link', 'c', 'lead:' || pg_temp.lead('<ib1>'), 'to', pg_temp.r()));
select test.eq('linked by a person: it is with the client, for Finance too', pg_temp.all_of('ibis mail one'), 'js:Ray Ibis|waits js2:Ray Ibis|waits jd:Ray Ibis|waits jf:Ray Ibis|waits');
select test.eq('in the log once, with who did it', (select count(*) from app.audit_log where actor = test.id('staff:js')::text and (action = 'inbox.link' or action = 'staff_do' and subject = 'inbox_do')), 1::bigint);
select test.eq('with the job beside it', pg_temp.th('jd', pg_temp.r()) #> '{card,records,0}', (select jsonb_build_object('label', j.job_number, 'status', replace(j.status, '_', ' '), 'url', '/staff/jobs/' || j.id) from public.cleanguys_jobs j, k where j.id = ray));
select test.eq('Finance reads, without a phone number, and answers nothing', (pg_temp.th('jf', pg_temp.r())::text ~ '4165550142') || pg_temp.ways('jf', pg_temp.r()) || pg_temp.say('jf', 'staff_do', 'inbox_do', jsonb_build_object('do', 'done', 'c', pg_temp.r())) || pg_temp.send('jf', 'inbox:' || pg_temp.r(), 'Ibis?'),
  'falseYour role does not include this.Your role does not include this.');
select test.ok('who calls people has the number', pg_temp.th('jd', pg_temp.r())::text ~ '4165550142' and pg_temp.th('js', pg_temp.r())::text ~ '4165550142');
select test.eq('their own number may stand in the answer, another one not', pg_temp.send('jd', 'inbox:' || pg_temp.r(), 'Shall we call 416-555-0199?') || (pg_temp.send('jd', 'inbox:' || pg_temp.r(), 'Ibis: shall we call 416-555-0142?')::jsonb ->> 'ok'), 'Take out 416-555-0199: a message to a client carries our own phone number only.true');
select test.eq('nobody waits, the lead was reached and stays free for Sales', (pg_temp.th('js', pg_temp.r()) ->> 'waits') || (select status || coalesce(owner_id::text, '') from app.lead where id::text = pg_temp.lead('<ib1>')), 'falsecontacted');
select pg_temp.sent('inbox:' || pg_temp.r(), '000000');
select pg_temp.mail('<ib2>', 'ib-ray@example.test', 'Ibis answers the page', pg_temp.re('000000'));
select test.ok('the answer comes back to the same conversation, in order', pg_temp.lines('js', pg_temp.r()) like '%Ibis mail one%416-555-0142?%Ibis answers the page' and pg_temp.find('js', 'ibis answers the page') = 'Ray Ibis|waits');
select test.eq('No answer needed', (pg_temp.d('js', 'staff_do', 'inbox_do', jsonb_build_object('do', 'done', 'c', pg_temp.r())) ->> 'ok') || (pg_temp.th('js', pg_temp.r()) ->> 'waits'), 'truefalse');

-- ---- a lead of Sales: the answer to its email is its own
select test.eq('Sales answer their lead', pg_temp.ways('js', 'lead:' || pg_temp.a('l2')) || (pg_temp.send('js', pg_temp.a('l2'), 'Ibis, shall we help?')::jsonb ->> 'ok'), 'emailtrue');
select pg_temp.sent(pg_temp.a('l2'), '000001');
select pg_temp.mail('<ib4>', 'ib-mo@example.test', 'Ibis yes please', pg_temp.re('000001'));
select test.eq('the answer is with the lead, for its seller', pg_temp.all_of('ibis yes please'), 'js:Mo Form|waits js2: jd:Mo Form|waits jf:');
select pg_temp.send('js', pg_temp.a('l2'), 'Ibis, here you are.');
select test.eq('answered once: nobody else answers it again', (select status from app.lead where id::text = pg_temp.lead('<ib4>')) || (pg_temp.th('js', 'lead:' || pg_temp.a('l2')) ->> 'waits'), 'contactedfalse');
select test.ok('and the page of the lead has our words too', (select count(*) = 2 from app.lead_note where lead_id = test.id('ib:l2') and body like 'Emailed: %'));

-- ---- a chat: a signed-in client is known, a visitor is not
insert into app.chat_conversation (id, name, email, client_email, status, created_at, last_message_at) values (test.id('ib:chat'), 'Ray Ibis', 'ib-ray@example.test', 'ib-ray@example.test', 'waiting', now() - interval '20 minutes', now() - interval '5 minutes'),
  (test.id('ib:chat2'), 'Cher Chat', 'ib-lil@example.test', null, 'waiting', now() - interval '20 minutes', now() - interval '5 minutes');
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('ib:chat'), 'visitor', 'Ibis in the chat?', clock_timestamp()), (test.id('ib:chat2'), 'visitor', 'Ibis of a visitor', now() - interval '6 minutes');
select test.eq('the chat of a client who signed in is theirs; a visitor who typed an address is suggested', pg_temp.find('jd', 'ibis in the chat') || ' ' || pg_temp.find('jd', 'ibis of a visitor'), 'Ray Ibis|waits Cher Chat|waits|Lil Ibis');
select test.eq('Dispatch answers both ways', pg_temp.ways('jd', pg_temp.r()), 'chat email');
select pg_temp.d('jd', 'staff_do', 'inbox_do', jsonb_build_object('do', 'reply', 'c', pg_temp.r(), 'channel', 'chat', 'id', pg_temp.a('chat'), 'body', 'Yes, ibis.'));
select test.eq('answered in the chat', (pg_temp.th('js', pg_temp.r()) ->> 'waits') || (select m.body || (m.staff_id = test.id('staff:jd')) from app.chat_message m where m.conversation_id = test.id('ib:chat') order by m.id desc limit 1), 'falseYes, ibis.true');
select test.eq('Unanswered opens that chat', (select r ->> 'url' from jsonb_array_elements(pg_temp.d('jd', 'staff_read', 'unanswered') -> 'rows') r where r ->> 'ref' = pg_temp.a('chat2')), '/staff/chat?c=' || pg_temp.a('chat2'));

select pg_temp.sv('chat_lead', jsonb_build_object('token', (select token from app.chat_conversation where id = test.id('ib:chat2')), 'lead', pg_temp.sv('submit_contact', '{"name": "Cher Chat", "email": "ib-cher@example.test", "message": "Live chat: ibis quote", "form": "contact"}') ->> 'lead_id'));
select test.eq('a chat and the lead left in it are one', pg_temp.lines('js', 'chat:' || pg_temp.a('chat2')), 'Ibis of a visitor / Live chat: ibis quote');
select pg_temp.sv('chat_lead', jsonb_build_object('token', (select token from app.chat_conversation where id = test.id('ib:chat')), 'lead', pg_temp.a('l2')));
select test.eq('a chat is never tied to another lead', (select lead_ref from app.chat_conversation where id = test.id('ib:chat')), null);

-- ---- texts: read, answered by the way of our other texts, and the old link of Unanswered opens them
insert into public.cleanguys_customers (email, name, phone) values ('ib-tex@example.test', 'Tex Ibis', '(416) 555-0171');
insert into app.phone_thread (id, phone, unread, last_at) values (test.id('ib:t1'), '+14165550171', 1, now()), (test.id('ib:t2'), '+14165550177', 1, now()), (test.id('ib:t3'), '+14165550178', 0, now());
insert into app.phone_message (id, thread_id, direction, at, body, kind) values ('ib-m1', test.id('ib:t1'), 'in', now() - interval '20 minutes', 'Ibis by text: which day?', 'reply'), ('ib-m2', test.id('ib:t2'), 'in', now() - interval '20 minutes', 'Ibis number two', 'reply'),
  ('ib-m3', test.id('ib:t3'), 'in', now() - interval '20 minutes', 'Ibis three', 'reply'), ('ib-m4', test.id('ib:t3'), 'in', now() - interval '10 minutes', 'STOP', 'reply');
select app.phone_keyword('+14165550178', true);
create function pg_temp.un(p text) returns text language sql as $$ select r ->> 'url' from jsonb_array_elements(pg_temp.d('jd', 'staff_read', 'unanswered') -> 'rows') r where r ->> 'ref' = pg_temp.a(p) $$;
create function pg_temp.text(p_who text, p text, p_body text) returns text language sql as $$ select pg_temp.say(p_who, 'staff_do', 'inbox_do', jsonb_build_object('do', 'reply', 'c', 'text:' || pg_temp.a(p), 'channel', 'text', 'id', 'text:' || pg_temp.a(p), 'body', p_body)) $$;
select test.eq('a text waits in the inbox; the number of a client is suggested, for Finance it is nobody yet', pg_temp.all_of('ibis by text'), 'js:+14165550171|waits|Tex Ibis js2:+14165550171|waits|Tex Ibis jd:+14165550171|waits|Tex Ibis jf:');
select test.eq('Unanswered opens that conversation', pg_temp.un('t1'), '/staff/inbox?c=text:' || pg_temp.a('t1'));
select test.eq('and it can be read there', pg_temp.lines('jd', 'text:' || pg_temp.a('t1')), 'Ibis by text: which day?');
select test.eq('which marks it read', (select unread from app.phone_thread where id = test.id('ib:t1')), 0);
select test.eq('the switch of our texts holds', (select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key": "texts_urgent_on", "value": false}') is not null)::text || pg_temp.text('jd', 't1', 'Friday, ibis.'), 'trueTexts are switched off in Settings. Call or email them.');
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key": "texts_urgent_on", "value": true}');
select test.eq('somebody else''s number stays out', pg_temp.text('jd', 't1', 'Call 416-555-0199, ibis.'), 'Take out 416-555-0199: a message to a client carries our own phone number only.');
select test.eq('Dispatch answers by text', pg_temp.text('jd', 't1', 'Friday, ibis.')::jsonb ->> 'ok', 'true');
select test.eq('it is on its way, nobody waits, and Unanswered has it no more', (pg_temp.th('js', 'text:' || pg_temp.a('t1')) ->> 'waits') || (pg_temp.th('js', 'text:' || pg_temp.a('t1')) #>> '{lines,-1,state}') || coalesce(pg_temp.un('t1'), ' gone'), 'falseOn its way gone');
select test.eq('the same text twice goes once', pg_temp.text('jd', 't1', 'Friday, ibis.'), 'That text was already sent a moment ago.');
update app.text_outbox set created_at = (select min(created_at) from app.text_outbox where status = 'queued') - interval '1 second' where thread_id = test.id('ib:t1');
create temp table claimed as select public.server('text_claim', '{}') as j;
select test.eq('the tick gets the words, the number and who signs', (select concat_ws('|', r ->> 'to_phone', r ->> 'body', r ->> 'signed_by', r ->> 'thread_id' = pg_temp.a('t1')) from claimed, jsonb_array_elements(j) r where r ->> 'body' is not null), (select '+14165550171|Friday, ibis.|' || split_part(name, ' ', 1) || '|t' from app.staff where id = test.id('staff:jd')));
select public.server('text_result', jsonb_build_object('outcomes', jsonb_build_array(jsonb_build_object('id', (select id from app.text_outbox where thread_id = test.id('ib:t1')), 'status', 'failed', 'error', 'x'))));
select test.eq('a text that failed says so, and they wait again', (pg_temp.th('js', 'text:' || pg_temp.a('t1')) ->> 'waits') || (pg_temp.th('js', 'text:' || pg_temp.a('t1')) #>> '{lines,-1,state}') || pg_temp.un('t1'), 'trueNot sent/staff/inbox?c=text:' || pg_temp.a('t1'));
select pg_temp.d('jd', 'staff_do', 'inbox_do', jsonb_build_object('do', 'done', 'c', 'text:' || pg_temp.a('t2')));
select test.eq('No answer needed takes a text off Unanswered', pg_temp.un('t2'), null);
insert into app.phone_message (id, thread_id, direction, at, body, kind) values ('ib-m5', test.id('ib:t2'), 'in', clock_timestamp(), 'Ibis again', 'reply');
select test.ok('a later text waits again', pg_temp.un('t2') is not null and pg_temp.find('jd', 'ibis again') like '%|waits%');
select test.eq('who texted STOP gets no text', pg_temp.text('jd', 't3', 'Ibis?'), 'They texted STOP. Call or email them.');
select test.eq('a linked text is the client''s, who was answered since: nobody waits, on Unanswered neither', (pg_temp.d('js', 'staff_do', 'inbox_do', jsonb_build_object('do', 'link', 'c', 'text:' || pg_temp.a('t1'), 'to', pg_temp.r())) ->> 'ok') || (pg_temp.th('js', pg_temp.r()) ->> 'waits') || coalesce(pg_temp.un('t1'), ' gone'), 'truefalse gone');
select test.ok('with the rest of what they wrote', pg_temp.lines('js', pg_temp.r()) like '%Ibis by text%');

-- ---- a lead and a chat follow the buttons: the owner on Leads, and nobody waits after No answer needed
insert into app.lead (id, name, email, phone, message, status, form, source, created_at) values (test.id('ib:l7'), 'Sev Ibis', 'ib-sev@example.test', null, 'Ibis seven', 'new', 'contact', 'website', now() - interval '3 hours'),
  (test.id('ib:l8'), 'Ate Ibis', 'ib-ate@example.test', null, 'Ibis eight', 'won', 'contact', 'website', now() - interval '3 hours');
insert into app.todo (title, role, kind, lead_id) values ('Ibis: answer', 'sales', 'lead_followup', test.id('ib:l7'));
create function pg_temp.does(p_who text, p_do text, p_c text, p jsonb default '{}') returns text language sql as $$ select pg_temp.say(p_who, 'staff_do', 'inbox_do', p || jsonb_build_object('do', p_do, 'c', p_c)) $$;
create function pg_temp.owner(p text) returns text language sql as $$ select coalesce((select s.id::text from app.staff s where s.id = l.owner_id), 'nobody') from app.lead l where l.id = test.id('ib:' || p) $$;
select test.eq('Dispatch owns no leads', left(pg_temp.does('jd', 'take', 'lead:' || pg_temp.a('l7')), 0) || pg_temp.owner('l7'), 'nobody');
select test.ok('Sales take it', pg_temp.does('js', 'take', 'lead:' || pg_temp.a('l7')) like '%"ok": true%');
select test.eq('and own the lead on Leads, with its To do', pg_temp.owner('l7') || (select assignee from app.todo where lead_id = test.id('ib:l7') and done_at is null), test.id('staff:js')::text || test.id('staff:js'));
select test.eq('an Admin is told who was first, and nothing changes', pg_temp.does('ja', 'take', 'lead:' || pg_temp.a('l7')) || coalesce((select assigned_to = test.id('staff:js') from app.inbox_state where conv = 'lead:' || pg_temp.a('l7')), false), 'Someone else has already taken this lead.true');
select pg_temp.does('js', 'release', 'lead:' || pg_temp.a('l7'));
select test.eq('given back on Leads too', pg_temp.owner('l7'), 'nobody');
select pg_temp.does('js', 'take', 'lead:' || pg_temp.a('l8'));
select test.eq('a lead that is won stays as it is', pg_temp.owner('l8'), 'nobody');
create temp table ib_n as select (app.live_now('{}') ->> 'leads_waiting')::int as live, (app.api_counts() ->> 'unassigned_leads')::int as free, (app.api_counts() ->> 'unanswered')::int as late;
select test.ok('it is on Unanswered', pg_temp.un('l7') is not null);
select pg_temp.does('js', 'done', 'lead:' || pg_temp.a('l7'), jsonb_build_object('at', now() - interval '4 hours'));
select test.ok('a message after what they read still waits', pg_temp.un('l7') is not null and exists (select 1 from app.todo where lead_id = test.id('ib:l7') and done_at is null));
select pg_temp.does('js', 'done', 'lead:' || pg_temp.a('l7'));
select test.eq('No answer needed: off Unanswered, its To do is done, its status stays', coalesce(pg_temp.un('l7'), 'gone ') || (select count(*) from app.todo where lead_id = test.id('ib:l7') and done_at is null) || (select status from app.lead where id = test.id('ib:l7')), 'gone 0new');
select test.eq('and out of the counts', (select concat_ws(' ', live - (app.live_now('{}') ->> 'leads_waiting')::int, free - (app.api_counts() ->> 'unassigned_leads')::int, late - (app.api_counts() ->> 'unanswered')::int) from ib_n), '1 1 1');
select app.job_request_waiting();
select test.ok('no alert asks for an owner', (select waiting_alert_at is null from app.lead where id = test.id('ib:l7')));
select test.eq('no agent is offered it', (select count(*) from unnest(array['sales', 'admin']) r, app._agent_work(r) w where w::text like '%' || pg_temp.a('l7') || '%'), 0::bigint);
select pg_temp.does('js', 'undone', 'lead:' || pg_temp.a('l7'));
select test.ok('undone: all of it comes back', pg_temp.un('l7') is not null and (select count(*) = 1 from app.todo where lead_id = test.id('ib:l7') and done_at is null));
-- the same person writes again: after No answer needed the next message waits, for people, the counts and the agents
insert into app.lead (id, name, email, message, status, form, source, duplicate_of, created_at) values (test.id('ib:l9'), 'Sev Ibis', 'ib-sev@ibis.example', 'Ibis seven again', 'new', 'contact', 'website', test.id('ib:l7'), now() - interval '2 hours');
create temp table ib_d as select (app.live_now('{}') ->> 'leads_waiting')::int as live;
select test.eq('two messages that wait are one line', coalesce(pg_temp.un('l9'), 'one'), 'one');
select pg_temp.does('js', 'done', 'lead:' || pg_temp.a('l7'), jsonb_build_object('conv', 'lead:' || pg_temp.a('l7')));
select test.ok('the first needs no answer: the second waits', pg_temp.un('l7') is null and pg_temp.un('l9') is not null);
select test.eq('and counts', (app.live_now('{}') ->> 'leads_waiting')::int, (select live from ib_d));
select test.eq('and an agent is offered it', (select count(*) from app._agent_work('sales') w where w::text like '%' || pg_temp.a('l9') || '%'), 1::bigint);
select pg_temp.does('js', 'undone', 'lead:' || pg_temp.a('l7'), jsonb_build_object('conv', 'lead:' || pg_temp.a('l7')));
update app.lead set status = 'contacted' where id = test.id('ib:l9');
insert into app.chat_conversation (id, name, status, created_at, last_message_at, human_requested_at) values (test.id('ib:chat7'), 'Cay Ibis', 'waiting', now() - interval '9 minutes', now() - interval '5 minutes', now() - interval '5 minutes');
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('ib:chat7'), 'visitor', 'Ibis chat seven?', now() - interval '5 minutes');
select test.ok('a chat waits', pg_temp.un('chat7') is not null);
select pg_temp.does('jd', 'done', 'chat:' || pg_temp.a('chat7'));
select test.eq('No answer needed on a chat: off Unanswered and off the chat page, no agent waits for it', coalesce(pg_temp.un('chat7'), 'gone ') || (select status from app.chat_conversation where id = test.id('ib:chat7')) || (select count(*) from app._agent_chats_waiting() w where w::text like '%' || pg_temp.a('chat7') || '%'), 'gone closed0');
select pg_temp.sv('kit_chat_visitor_message', jsonb_build_object('p_token', (select token from app.chat_conversation where id = test.id('ib:chat7')), 'p_body', 'Ibis: one more question?'));
select test.eq('their next question waits again', (select status from app.chat_conversation where id = test.id('ib:chat7')) || (pg_temp.un('chat7') is not null), 'waitingtrue');

-- ---- the history on a job
insert into app.job_issue (job_id, by_kind, kind, body, status) select ray, 'client', 'other', 'Ibis gate was left open', 'closed' from k;
select test.ok('has their job, their report and the quote', pg_temp.hist('jf', pg_temp.r(), 'work') ~ 'they reported a problem Ibis gate was left open' and pg_temp.hist('jf', pg_temp.r(), 'work') ~ 'Quote [^ ]+: sent' and pg_temp.hist('js', pg_temp.r(), 'update') <> '');
select test.eq('the job page knows its client', (select pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', ray)) #>> '{client,person}' from k), pg_temp.r());
select test.eq('a client nobody knows', pg_temp.say('js', 'staff_read', 'inbox', '{"what": "history", "person": "customer:00000000-0000-4000-8000-000000000000"}'), '{"more": false, "rows": []}');

-- ---- set aside: the bank and codes are for Admin; Sales have the list without their words, and pass a customer on, once
select test.eq('a pitch of a stranger waits for nobody', pg_temp.mail('<ib7>', 'ib-lost@example.test', 'Ibis newsletter idea', '{"why": "pitch"}') || ' ' || pg_temp.find('ja', 'ibis newsletter'), 'set aside ib-lost@example.test');
select pg_temp.mail('<ib6>', 'ib-bank@example.test', 'Ibis bank statement', '{"why": "bank"}');
create function pg_temp.aside(p_who text) returns text language sql as $$ select string_agg(concat_ws('|', r ->> 'why', nullif(r ->> 'body', '')), ', ' order by r ->> 'why') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'mail_aside') -> 'rows') r where r ->> 'from' in ('ib-bank@example.test', 'ib-lost@example.test') $$;
create function pg_temp.customer(p_who text, p_id text) returns text language sql as $$ select pg_temp.say(p_who, 'staff_do', 'mail_customer', jsonb_build_object('id', (select id from app.inbound_mail where message_id = p_id))) $$;
select test.eq('only an Admin reads them in the inbox', pg_temp.find('ja', 'ibis bank') || ' ' || pg_temp.all_of('ibis bank') || ' ' || pg_temp.say('js', 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', (select conv from app.inbound_mail where message_id = '<ib6>'))),
  'ib-bank@example.test js: js2: jd: jf: That conversation was not found.');
select test.eq('the list of Sales has the reasons, and no words of the bank', pg_temp.aside('js'), 'bank, pitch|Ibis newsletter idea (old words)');
select test.eq('the other roles have no list and no button', pg_temp.say('jf', 'staff_read', 'mail_aside', '{}') || pg_temp.customer('jd', '<ib7>'), 'Your role does not include this.Your role does not include this.');
select test.eq('This is a customer: a lead with their words, and a second press is refused', (pg_temp.customer('js', '<ib7>')::jsonb ->> 'ok') || ' ' || pg_temp.find('js', 'ibis newsletter idea') || ' ' || pg_temp.customer('js', '<ib7>'),
  'true ib-lost@example.test|waits That email is with the team already.');
select test.eq('one lead', (select count(*) from app.lead where email = 'ib-lost@example.test'), 1::bigint);
select test.eq('the bank has nobody to answer', pg_temp.customer('ja', '<ib6>'), 'Nobody can be answered at that address.');

-- ---- slow pages: one To do for Admin with the page to open, by the limits in Settings
select public.server('page_time_add', '[{"route": "/staff/jobs/[id]", "ms": 900}, {"route": "not a route", "ms": 900}]');
select test.eq('the server writes down a page by its pattern', (select string_agg(route, ' ') from app.page_time), '/staff/jobs/[id]');
insert into app.page_time (at, route, ms) select '2027-01-05 15:00+00', '/staff/ibis', 5000 from generate_series(1, 5);
select test.eq('five slow openings are one slow page', app.slow_pages_tick('2027-01-06 12:00+00'), 1);
select test.eq('Admin gets one To do', (select string_agg(concat_ws('|', title, role, url), ' ') from app.todo where source = 'slow_pages'), 'Slow staff pages on Jan 5: /staff/ibis 5.0 s (opened 5 times)|admin|/admin/self-healing');
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key": "slow_page_seconds", "value": 6}');
insert into app.page_time (at, route, ms) select '2027-01-06 15:00+00', '/staff/ibis', 5000 from generate_series(1, 5);
select test.eq('not with a limit of 6 seconds', app.slow_pages_tick('2027-01-07 12:00+00'), 0);
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key": "slow_page_seconds", "value": 4}');
select test.ok('the job of the tick runs', public.server('job_slow_pages') is not null);

-- ---- the number in the menu is that of the list, for every role; one thread is the same alone as in the whole
select app.inbox_wait_fill();
select test.eq('the same number as the list', (select string_agg(pg_temp.d(w, 'staff_read', 'inbox_waiting') #>> '{}', ' ' order by w) from unnest(array['ja', 'js', 'js2', 'jd', 'jf']) w),
  (select string_agg(pg_temp.d(w, 'staff_read', 'inbox') #>> '{counts,waiting}', ' ' order by w) from unnest(array['ja', 'js', 'js2', 'jd', 'jf']) w));
select test.eq('one thread reads as in the whole', (select count(*) from (select distinct conv, key from app._inbox_all()) c where (select array_agg(t order by t.conv, t.last_at, t.words) from app._inbox_thread(c.conv) t) is distinct from (select array_agg(a order by a.conv, a.last_at, a.words) from app._inbox_all() a where a.key = c.key)), 0::bigint);

-- ---- a large inbox is read from the kept rows: the same lists for every role, with our texts, clients and chats, also after a change in this minute
create or replace function app._inbox_big() returns integer language sql immutable set search_path = pg_catalog as $$ select 0 $$;
-- other tests made a lead and its email at one moment: which of the two gives the words is open there, all else is compared
create function pg_temp.rows(p jsonb) returns jsonb language sql as $$ select (p - 'rows') || jsonb_build_object('rows', jsonb_agg(case when r ->> 'name' like '%Ibis%' then r else r - 'words' end order by o)) from jsonb_array_elements(p -> 'rows') with ordinality x(r, o) $$;
create function pg_temp.wrong() returns text language plpgsql as $$
declare w text; t text; a jsonb; b jsonb; v_was timestamptz; v text := '';
begin
  foreach w in array array['ja', 'js', 'js2', 'jd', 'jf'] loop foreach t in array array['waiting', 'mine', 'link', 'all', 'aside'] loop
    a := pg_temp.d(w, 'staff_read', 'inbox', jsonb_build_object('tab', t));
    select ticked_at into v_was from app.inbox_sync; update app.inbox_sync set ticked_at = null where one;
    b := pg_temp.d(w, 'staff_read', 'inbox', jsonb_build_object('tab', t)); update app.inbox_sync set ticked_at = v_was where one;
    if pg_temp.rows(a) is distinct from pg_temp.rows(b) then v := v || w || ' ' || t || '; '; end if;
  end loop; end loop;
  return v || case when app._inbox_ready() then '' else 'not the large way' end;
end $$;
select app.inbox_minute();
select test.eq('a large inbox lists the same', pg_temp.wrong(), '');
insert into app.phone_message (id, thread_id, direction, at, body, kind) values ('ib-m6', test.id('ib:t2'), 'in', clock_timestamp(), 'Ibis this minute', 'reply');
-- Dispatch closes the chat of a lead that is no client yet: the lead still waits for Sales
insert into app.lead (id, name, email, message, status, form, source, created_at) values (test.id('ib:l10'), 'Ten Ibis', 'ib-ten@example.test', 'Ibis ten', 'new', 'contact', 'website', now() - interval '1 hour');
insert into app.chat_conversation (id, name, status, lead_ref, created_at, last_message_at, human_requested_at) values (test.id('ib:chat10'), 'Ten Ibis', 'waiting', pg_temp.a('l10'), now() - interval '9 minutes', now() - interval '5 minutes', now() - interval '5 minutes');
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('ib:chat10'), 'visitor', 'Ibis chat ten?', now() - interval '5 minutes');
select pg_temp.does('jd', 'done', 'chat:' || pg_temp.a('chat10'));
select test.ok('Dispatch closes the chat, the lead still waits for Sales', pg_temp.un('chat10') is null and pg_temp.un('l10') is not null);

insert into app.lead (name, email, message, status, form, source) values ('Nin Ibis', 'ib-nin@example.test', 'Ibis nine', 'new', 'contact', 'website');
select pg_temp.does('js', 'done', 'lead:' || pg_temp.a('l7'));
select app.inbox_minute();
select test.eq('and after what changed', pg_temp.wrong(), '');
create or replace function app._inbox_big() returns integer language sql immutable set search_path = pg_catalog as $$ select 2000 $$;
-- once an hour it is counted again
update app.inbox_sync set full_at = full_at - interval '2 hours' where one;
select app.inbox_minute();
select test.ok('a small one is built for each look again', not app._inbox_ready());

-- ---- the first day, the days an email is kept, an account that is deleted, agents
insert into app.lead (id, name, email, message, source, created_at) values (test.id('ib:old'), 'Old Ibis', 'ib-old@example.test', 'Ibis long ago', 'website', now() - interval '30 days');
select app.inbox_start();
select test.eq('what is older than a week does not wait on the first day', pg_temp.find('ja', 'ibis long ago'), 'Old Ibis');
select pg_temp.mail('<ib5>', 'ib-keep@example.test', 'Ibis kept for a while');
update app.inbound_mail set created_at = now() - interval '181 days' where message_id in ('<ib2>', '<ib5>');
select app.inbound_mail_clean();
select test.eq('after 180 days the email is gone and its lead still says it; a part of a conversation stays', (select string_agg(message_id, ' ') from app.inbound_mail where message_id in ('<ib2>', '<ib5>')) || ' ' || pg_temp.find('js', 'ibis kept'), '<ib2> ib-keep@example.test|waits');
update public.cleanguys_jobs set status = 'paid' where id = (select ray from k);
update public.cleanguys_invoices set status = 'paid' where job_id = (select ray from k);
select app.client_delete('{"email": "ib-ray@example.test"}');
select test.eq('a deleted account leaves no words of its emails', (select count(*) from app.inbound_mail where from_address = 'ib-ray@example.test') + (select count(*) from app.lead_email_sent where lead_id = 'inbox:' || pg_temp.r()) + (select count(*) from app.lead where message like 'Ibis mail one%' or message like 'Ibis answers the page%'), 0::bigint);
select test.eq('nor the texts that were linked to it', (select count(*) from app.phone_thread where id = test.id('ib:t1')), 0::bigint);
select test.eq('and is nobody by name', pg_temp.find('ja', 'ray ibis'), '');
select test.throws('an agent does not read it', format($$select app.inbox_read(%L, '{}')$$, (select staff_id from app.agent_role where staff_id is not null limit 1)), 'The inbox is for people.') where exists (select 1 from app.agent_role where staff_id is not null);
