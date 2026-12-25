-- 0155: a visitor gets an automatic answer, then taps "Talk to a person": the chat waits for the Sales agent until somebody answers.
select test.suite('chat asks for a person');
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000155a1", "page": "/", "greeting": "Hi"}') ->> 'token' as tok \gset
select app.chat_visitor_message(:'tok', 'How long does it take?');
select id as chat from app.chat_conversation where token = :'tok' \gset
insert into app.chat_message (conversation_id, sender, body, at) values (:'chat', 'ai', 'About two weeks.', now() + interval '1 second');
create function pg_temp.waits(p_chat uuid) returns boolean language sql as $$ select exists (select 1 from app._agent_work('sales') w where w.ref like 'chat:' || p_chat || '@%') $$;
-- the same moments, an hour ago
create function pg_temp.earlier() returns void language sql as $$
  update app.chat_message set at = at - interval '1 hour' where conversation_id = (select id from app.chat_conversation order by number desc limit 1);
  update app.reply_event set received_at = received_at - interval '1 hour', replied_at = replied_at - interval '1 hour' where ref = (select id::text from app.chat_conversation order by number desc limit 1) $$;
select pg_temp.earlier();
select test.eq('a visitor with an automatic answer waits for nobody', pg_temp.waits(:'chat'), false);
select app.chat_handoff(:'tok', 'asked for a person');
select test.eq('the watch has the chat open again', (select replied_at is null from app.reply_event where channel = 'chat' and ref = :'chat'), true);
select test.eq('a person gets the first ten minutes', pg_temp.waits(:'chat'), false);
update app.chat_conversation set visitor_seen_at = now() where id = :'chat';
select pg_temp.earlier();
select test.eq('after that the agent gets the chat', pg_temp.waits(:'chat'), true);
insert into app.chat_message (conversation_id, sender, body, at) values (:'chat', 'staff', 'Two weeks from the day you order.', now());
select test.eq('an answered chat waits for nobody', pg_temp.waits(:'chat'), false);
