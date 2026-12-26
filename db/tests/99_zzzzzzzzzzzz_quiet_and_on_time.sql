-- 0187: payout only for crews, one message to a chat that waits, no late mail, quiet phones at night, what an agent never says.
select test.suite('quiet and on time');

-- 1. the crew portal
insert into public.cleanguys_fleets (id, slug, name, owner_email, status, plan) values (test.id('fleet:qt'), 'qt-crew', 'Fleet QT', 'qt@example.test', 'active', 'free');
insert into public.cleanguys_jobs (id, job_number, customer_email, fleet_id, status, service_address, service_type, scheduled_date, quoted_amount_cad, final_amount_cad, sub_payout_cents) values
  (test.id('job:qt1'), 'QT-1', 'qtc@example.test', test.id('fleet:qt'), 'assigned', '{"line1":"1 Test Rd","city":"Ajax"}', 'window_cleaning', (now() at time zone 'America/Toronto')::date + 3, 777.77, null, 12345),
  (test.id('job:qt2'), 'QT-2', 'qtc@example.test', test.id('fleet:qt'), 'completed', '{"line1":"1 Test Rd","city":"Ajax"}', 'window_cleaning', (now() at time zone 'America/Toronto')::date - 3, 777.77, 888.88, null);
insert into app.sub_session (token_sha256, fleet_id, expires_at) values (encode(sha256('qt-session'), 'hex'), test.id('fleet:qt'), now() + interval '1 day');
create temp table qt as select op, public.server('fleet_app', jsonb_build_object('op', op, 'id', test.id('job:qt1'), 'session', encode(sha256('qt-session'), 'hex'))) as r from unnest(array['home', 'jobs', 'job', 'earnings']) op;
select test.eq('the price of the client is in no answer to a crew', (select count(*)::int from qt where r::text ~ '777\.77|888\.88|quoted|final_amount|fee_pct'), 0);
select test.eq('an open job shows the payout that was agreed', (select (r ->> 'fleet_payout_cad')::numeric from qt where op = 'job'), 123.45::numeric);
select test.ok('no payout yet reads as none', (select r #> '{jobs,0,fleet_payout_cad}' = 'null'::jsonb from qt where op = 'earnings'));

-- 2. a chat nobody answers
insert into app.staff (id, email, name, role, active) values (test.id('staff:qta'), 'qta@example.test', 'Quinn Admin', 'admin', true) on conflict do nothing;
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000187a1", "page": "/", "greeting": "Hi"}') ->> 'token' as tok \gset
select app.chat_visitor_message(:'tok', 'Can you come on Friday?');
select id as chat from app.chat_conversation where token = :'tok' \gset
select app.chat_handoff(:'tok', 'asked for a person');
update app.chat_conversation set visitor_seen_at = now() where id = :'chat';
create function pg_temp.holds(p uuid) returns integer language sql as $$ select count(*)::int from app.chat_message where conversation_id = p and meta ? 'hold' $$;
select app.chat_hold();
select test.eq('a chat of a moment ago gets nothing', pg_temp.holds(:'chat'), 0);
update app.chat_message set at = at - interval '61 minutes' where conversation_id = :'chat';
select app.chat_hold(); select app.chat_hold();
select test.eq('after an hour one message, not two', pg_temp.holds(:'chat'), 1);
select test.ok('the visitor reads it', app.chat_messages_json(:'chat', 0, false)::text like '%Thank you for waiting%');
select test.ok('the Admin is alerted once', (select count(*) = 1 from app.alert where staff_id = test.id('staff:qta') and url = '/staff/chat?c=' || :'chat' and title like 'A chat waited%'));
select test.ok('the chat still counts as unanswered', exists (select 1 from app._agent_chats_waiting() w where w.id = :'chat'));
select test.eq('nobody is emailed while the page is open', (select count(*)::int from app.notification_outbox where dedupe_key like 'chat_hold:%'), 0);
-- the visitor left an email and closed the page, then wrote nothing more: the next chat of the same kind goes by email
delete from app.chat_message where conversation_id = :'chat' and meta ? 'hold';
update app.chat_conversation set email = 'qtv@example.test', visitor_seen_at = now() - interval '30 minutes' where id = :'chat';
select app.chat_hold();
select test.eq('with the page closed it goes by email', (select count(*)::int from app.notification_outbox where to_address = 'qtv@example.test' and template = 'client_chat_reply' and vars ->> 'hold' = 'true'), 1);
-- left without an address: staff see a note, the visitor nothing
delete from app.chat_message where conversation_id = :'chat' and meta ? 'hold';
update app.chat_conversation set email = null where id = :'chat';
select app.chat_hold();
select test.ok('a visitor who left no address: a note for staff only', pg_temp.holds(:'chat') = 1 and app.chat_messages_json(:'chat', 0, false)::text not like '%Nobody answered%' and app.chat_messages_json(:'chat', 0, true)::text like '%Nobody answered%');
-- "thanks" after the answer of a person, and a chat that never asked for one: no message, no alert
insert into app.chat_message (conversation_id, sender, body, at) values (:'chat', 'staff', 'Friday works.', now() - interval '3 hours');
delete from app.chat_message where conversation_id = :'chat' and sender = 'visitor';
delete from app.chat_message where conversation_id = :'chat' and meta ? 'hold';
insert into app.chat_message (conversation_id, sender, body, at) values (:'chat', 'visitor', 'Great, thanks!', now() - interval '2 hours');
select app.chat_hold();
select test.eq('"thanks" gets no "we have not forgotten you"', pg_temp.holds(:'chat'), 0);
insert into app.chat_message (conversation_id, sender, body, at) values (:'chat', 'visitor', 'And how long does it take?', now() - interval '100 minutes');
update app.chat_conversation set human_requested_at = null where id = :'chat';
select app.chat_hold();
select test.eq('a chat that never asked for a person gets none', pg_temp.holds(:'chat'), 0);
update app.chat_conversation set human_requested_at = now() - interval '2 hours' where id = :'chat';
select app.chat_hold();
select test.eq('a new question after the answer does', pg_temp.holds(:'chat'), 1);
-- older than a day: never
delete from app.chat_message where conversation_id = :'chat' and meta ? 'hold';
update app.chat_message set at = at - interval '2 days' where conversation_id = :'chat';
select app.chat_hold();
select test.eq('an old chat is left alone', pg_temp.holds(:'chat'), 0);

-- 3. late mail
insert into app.notification_outbox (to_address, category, template, vars, dedupe_key, created_at, send_after) values
  ('late1@example.test', 'transactional', 'client_job_reminder', '{}', 'client_job_reminder:' || test.id('job:qt1') || ':' || (now() at time zone 'America/Toronto')::date, now() - interval '1 day', now() - interval '30 days'),
  ('late2@example.test', 'transactional', 'client_job_reminder', '{}', 'client_job_reminder:' || test.id('job:qt1') || ':' || ((now() at time zone 'America/Toronto')::date + 1), now() - interval '9 days', now() - interval '30 days'),
  ('late3@example.test', 'transactional', 'client_job_en_route', '{}', 'late3', now() - interval '3 hours', now() - interval '30 days'),
  ('late4@example.test', 'transactional', 'client_job_en_route', '{}', 'late4', now(), now() - interval '30 days'),
  ('late5@example.test', 'transactional', 'client_invoice_ready', '{}', 'late5', now() - interval '3 days', now() - interval '30 days');
create temp table qc as select string_agg(x ->> 'to_address', ',' order by x ->> 'to_address') as who from jsonb_array_elements(public.server('outbox_claim', '{"limit": 200}') -> 'rows') x where x ->> 'to_address' like 'late_@example.test';
select test.eq('only mail that is still true goes out', (select who from qc), 'late2@example.test,late4@example.test,late5@example.test');
select test.eq('the late ones say why', (select count(*)::int from app.notification_outbox where to_address in ('late1@example.test', 'late3@example.test') and status = 'suppressed' and last_error like 'Not sent in time%'), 2);

-- mail that the provider refuses: an empty claim still says why, until one leaves
update app.notification_outbox set sent_at = sent_at - interval '1 hour' where status = 'sent';
insert into app.notification_outbox (to_address, category, template, vars, dedupe_key, attempts, last_error, send_after) values ('ref@example.test', 'transactional', 'client_invoice_ready', '{}', 'ref1', 2, 'account paused', now() + interval '1 hour');
select test.ok('refused mail says why', public.server('outbox_claim', '{"limit": 1}') ->> 'refused' is not null);
insert into app.notification_outbox (to_address, category, template, vars, dedupe_key, status, sent_at) values ('ref2@example.test', 'transactional', 'client_invoice_ready', '{}', 'ref2', 'sent', now());
select test.ok('and stops once mail leaves', public.server('outbox_claim', '{"limit": 1}') ->> 'refused' is null);

-- 4. phones at night: noon and 23:30 and 03:00 Toronto of a day ahead
insert into app.push_device (token, kind, platform, email) values ('qt-phone-token-0123456789-0123456789', 'client', 'ios', 'qtp@example.test');
create function pg_temp.leaves(p_at timestamp, p_code text) returns text language plpgsql as $$ declare v timestamptz; begin
  insert into app.push_outbox (token, payload, send_after) values ('qt-phone-token-0123456789-0123456789', jsonb_build_object('code', p_code), p_at at time zone 'America/Toronto') returning send_after into v;
  return to_char(v at time zone 'America/Toronto', 'MM-DD HH24:MI'); end $$;
select test.eq('at noon an alert leaves at once', pg_temp.leaves('2031-03-05 12:00', 'client_invoice_ready'), '03-05 12:00');
select test.eq('late in the evening it waits for the morning', pg_temp.leaves('2031-03-05 23:30', 'client_invoice_ready'), '03-06 08:00');
select test.eq('and at night for the same morning', pg_temp.leaves('2031-03-06 03:00', 'subcontractor_job_offer:x'), '03-06 08:00');
select test.eq('at 8 the rest is over', pg_temp.leaves('2031-03-06 08:00', 'client_invoice_ready'), '03-06 08:00');
select test.eq('an urgent notice rings at night', pg_temp.leaves('2031-03-06 03:00', 'client_job_cancelled_by_us'), '03-06 03:00');
select test.eq('"Work has started" at night never rings the next morning', pg_temp.leaves('2031-03-05 23:30', 'client_job_started'), null);
select test.eq('nor does "tomorrow" on the day itself', pg_temp.leaves('2031-03-05 23:30', 'client_job_reminder'), null);
select test.eq('so does a test alert', pg_temp.leaves('2031-03-06 03:00', 'test'), '03-06 03:00');

-- 5. what an agent never says
create function pg_temp.said(p text) returns boolean language sql as $$ select coalesce(app._agent_text_error(null, p) like 'This business never says%', false) $$;
select test.eq('refused: ' || t, pg_temp.said(t), true) from unnest(array['We will refund you today.', 'I can credit your account now, and we''ll refund the deposit.', 'You will get a full refund.', 'Your refund is on its way.', 'We can pause the charge for now.',
  'We will waive the late fee.', 'Please wait with paying.', 'Hold off signing until Friday.', 'Do not pay yet.', 'Please don’t sign yet.', 'Nobody is here right now.', 'No one is available today.']) t;
select test.eq('allowed: ' || t, pg_temp.said(t), false) from unnest(array['Your invoice is in the email we sent. You can pay it there by card.', 'The crew comes on Friday and takes photos before and after.', 'A person on our team checks the refund question and answers you.',
  'You can sign the agreement on the page in that email.', 'We do not serve that address yet.', 'The deposit holds your date.']) t;
