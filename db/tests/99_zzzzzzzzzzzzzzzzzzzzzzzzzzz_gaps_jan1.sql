-- 0226: paid twice makes one Finance To do; a problem while the crew works; a new device; contact details; who waits; the chat's name.
set timezone to 'America/Toronto';
select test.suite('gaps of january 1');
\ir _jobs.psql
create function pg_temp.sent(p_code text, p_to text) returns integer language sql as $$ select count(*)::integer from app.notification_outbox where template = p_code and to_address = p_to $$;
create function pg_temp.over(p uuid) returns text language plpgsql as $$
begin
  set constraints all immediate; set constraints all deferred;
  return (select count(*) filter (where done_at is null) || ':' || coalesce(max(split_part(title, ' ', 1)) filter (where done_at is null), 'none') || ':' || count(*) from app.todo where job_id = p and kind = 'paid_over');
end $$;
create function pg_temp.hand(p uuid, p_cents integer, p_method text default 'etransfer') returns uuid language sql as $$
  insert into app.payment (reference, kind, method, status, amount_cents, captured_cents, recorded_by) select job_number, 'manual', p_method, 'succeeded', p_cents, p_cents, test.id('staff:jf') from public.cleanguys_jobs where id = p returning id $$;
create function pg_temp.card(p uuid, p_cents integer) returns uuid language sql as $$
  insert into app.payment (reference, kind, method, status, amount_cents, captured_cents, intent_id) select job_number, 'charge', 'card', 'succeeded', p_cents, p_cents, 'pi_' || gen_random_uuid() from public.cleanguys_jobs where id = p returning id $$;
create function pg_temp.back(p uuid, p_cents integer) returns void language sql as $$
  insert into app.payment (reference, kind, method, status, amount_cents, refund_id, parent_id, created_at) select reference, 'refund', method, 'succeeded', p_cents, 're_' || gen_random_uuid(), id, clock_timestamp() from app.payment where id = p;
  update app.payment set refunded_cents = refunded_cents + p_cents where id = p $$;

-- ---- paid twice. The price is $1,130.00, the deposit of $282.50 is in
create temp table o as select pg_temp.booked('ov1@example.test', 10) a, pg_temp.booked('ov2@example.test', 10) b, pg_temp.booked('ov3@example.test', 10) c;
create temp table y as select pg_temp.card(a, 84750) card from o;
select test.eq('paid once in full: nothing to do', pg_temp.over(a), '0:none:0') from o;
create temp table y2 as select pg_temp.hand(a, 84750) hand from o;
select test.eq('the same amount again by e-Transfer: one To do with the amount', pg_temp.over(a), '1:$847.50:1') from o;
select test.eq('for Finance, with the job number, and it opens the job', (select role || '|' || (title = '$847.50 too much was paid on ' || (select job_number from public.cleanguys_jobs where id = a) || ': give it back or credit it') || '|' || (url = '/staff/jobs/' || a) from app.todo where job_id = a and kind = 'paid_over'), 'finance|true|true') from o;
select pg_temp.hand(a, 10000) from o;
select test.eq('more comes in: the same To do, the new amount', pg_temp.over(a), '1:$947.50:1') from o;
select test.eq('what was paid by hand can be recorded as given back', app.job_hand_back(a), 94750) from o;
select pg_temp.d('jf', 'staff_do', 'refund_hand_done', jsonb_build_object('job_id', a, 'amount', '947.50')) from o;
select test.eq('given back by hand: it closes by itself', pg_temp.over(a), '0:none:1') from o;
select test.eq('and nothing is left to give back or to pay', app.job_hand_back(a) || ':' || (app.job_money(a) ->> 'balance_cents'), '0:0') from o;
select pg_temp.hand(b, 84750) from o; create temp table y3 as select pg_temp.card(b, 84750) card from o;
select test.eq('the other way round: too', pg_temp.over(b), '1:$847.50:1') from o;
select pg_temp.back(card, 40000) from y3;
select test.eq('a part goes back on the card: the rest stays', pg_temp.over(b), '1:$447.50:1') from o;
select pg_temp.back(card, 44750) from y3;
select test.eq('all of it is back: closed', pg_temp.over(b), '0:none:1') from o;
-- a refund for another reason, then paid twice: the whole second payment is too much
create temp table y4 as select pg_temp.card(c, 84750) card from o;
select pg_temp.back(card, 5000) from y4; update app.payment set created_at = now() - interval '2 hours' where kind = 'refund' and parent_id = (select card from y4);
select test.eq('a refund of a job paid once is no To do', pg_temp.over(c), '0:none:0') from o;
select pg_temp.hand(c, 84750) from o;
select test.eq('an earlier refund for another reason is not taken off', pg_temp.over(c), '1:$847.50:1') from o;
update app.todo set done_at = now(), closed_by = test.id('staff:jf')::text where job_id = (select c from o) and kind = 'paid_over';
select pg_temp.card(c, 1) from o;
update app.payment set status = 'failed' where id = (select id from app.payment where amount_cents = 1 and reference = (select job_number from public.cleanguys_jobs, o where id = c));
select test.ok('closed by a person, the same amount does not open it again', pg_temp.over(c) like '0:none:%') from o;
select pg_temp.d('jf', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', c, 'kind', 'extra', 'label', 'Downspouts', 'amount', '750')) from o;
select test.eq('a higher price takes the money in', app.job_paid_over(c), 0) from o;
-- a lower price has its own refund: not twice
create temp table o2 as select pg_temp.booked('ov4@example.test', 10) d, pg_temp.booked('ov5@example.test', 10) e;
select pg_temp.card(d, 84750) from o2;
select pg_temp.d('ja', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', d, 'kind', 'less', 'label', 'Shorter job', 'amount', '100')) from o2;
select test.eq('a lower price is its own refund, no second To do', pg_temp.over(d), '0:none:0') from o2;
-- a fault in the check never stops the booking of money
alter function app.job_paid_over(uuid) rename to job_paid_over_x;
select pg_temp.card(e, 200000) from o2;
select test.eq('the payment is booked though the check fails', pg_temp.over(e) || ':' || (select count(*) from app.payment where amount_cents = 200000), '0:none:0:1') from o2;
alter function app.job_paid_over_x(uuid) rename to job_paid_over;
select app.job_paid_over_sync(e) from o2;
select pg_temp.d('ja', 'staff_read', 'job', jsonb_build_object('id', e)) is not null from o2;
update public.cleanguys_jobs set status = 'cancelled' where id = (select e from o2);
select test.eq('a cancelled job has its own refund', pg_temp.over(e), '0:none:1') from o2;

-- ---- a problem while the crew is at work
select pg_temp.company('gapcrew') as fl \gset
create temp table p as select pg_temp.booked('pr1@example.test', 10) a, pg_temp.booked('pr2@example.test', 10) b;
create function pg_temp.tell(p_email text, p_job uuid, p_kind text) returns jsonb language sql as $$ select pg_temp.sv('client_problem_add', jsonb_build_object('email', p_email, 'job_id', p_job, 'kind', p_kind, 'body', 'The ladder leans on the neighbour window.')) $$;
select test.throws('before the job day it is closed', format($$select pg_temp.tell('pr1@example.test', %L, 'other')$$, a), 'You can report a problem here while the crew is at work and once the job is done. Before that, call us.') from p;
update public.cleanguys_jobs set status = 'in_progress', fleet_id = :'fl', scheduled_date = current_date, scheduled_time_start = '00:00', scheduled_time_end = '23:59' where id = (select a from p);
select test.eq('at work: the page offers it, today', (m ->> 'running') || ':' || (m ->> 'report_until'), 'true:' || (now() at time zone 'America/Toronto')::date) from (select pg_temp.sv('client_job_more', jsonb_build_object('email', 'pr1@example.test', 'job_id', a)) m from p) x;
create temp table r as select pg_temp.tell('pr1@example.test', a, 'safety') r from p;
select test.ok('the answer says what happens, and 911 first', r ->> 'message' like 'Thank you. Our dispatch team has it now and the crew was told. If anyone is hurt or in danger, call 911 first.%') from r;
select test.eq('Dispatch is asked to call within 15 minutes', (select role || ':' || (title like 'Call the client now, the crew is at work on job %: something is not safe') || ':' || (due_at <= now() + interval '15 minutes') from app.todo where job_id = a and kind = 'job_issue' and done_at is null), 'dispatch:true:true') from p;
select test.eq('the alert says right now', (select count(*) from app.notification_outbox where template = 'staff_job_issue' and dedupe_key like 'staff_job_issue:' || (r ->> 'id') || '%') > 0, true) from r;
select test.eq('the crew is told once, without the client''s words', (select count(*) || ':' || bool_or(vars::text like '%neighbour%') || ':' || max(vars ->> 'about') from app.notification_outbox where template = 'subcontractor_client_problem' and to_address = 'gapcrew@example.test'), '1:false:something is not safe');
select test.eq('the crew''s phone gets a title of its own', app.push_title('subcontractor_client_problem:x'), 'A problem on your job');
update public.cleanguys_jobs set status = 'scheduled', scheduled_date = current_date, scheduled_time_start = '23:59:59' where id = (select b from p);
select test.eq('today, before its start: not yet', (pg_temp.sv('client_job_more', jsonb_build_object('email', 'pr2@example.test', 'job_id', b)) ->> 'running'), 'false') from p;
update public.cleanguys_jobs set status = 'completed', sub_done_at = now() where id = (select b from p);
select test.throws('not safe is for a job at work', format($$select pg_temp.tell('pr2@example.test', %L, 'safety')$$, b), 'Choose what the problem is about.') from p;
select test.ok('a finished job answers as before', pg_temp.tell('pr2@example.test', b, 'missed') ->> 'message' like '%within one business day.') from p;

-- ---- a new device
create function pg_temp.seen(p_email text, p_device text) returns text language sql as $$ select pg_temp.sv('client_signed_in', jsonb_build_object('email', p_email, 'device', p_device, 'label', 'Chrome on Windows<b>')) ->> 'told' $$;
select test.eq('the first device is only kept', pg_temp.seen('pr1@example.test', 'device-aaaa-1'), 'false');
select test.eq('the same device again: nothing', pg_temp.seen('PR1@example.test', 'device-aaaa-1'), 'false');
select test.eq('another device: told', pg_temp.seen('pr1@example.test', 'device-bbbb-2'), 'true');
select test.ok('the email names the device and the time, no code from outside', (select vars ->> 'change' ~ '^Someone signed in to your account from Chrome on Windowsb on [A-Z][a-z]+ \d+ at \d+:\d\d [ap]\.m\.$' from app.notification_outbox where template = 'account_security_notice' and to_address = 'pr1@example.test'));
select test.eq('once', pg_temp.seen('pr1@example.test', 'device-bbbb-2') || ':' || pg_temp.sent('account_security_notice', 'pr1@example.test'), 'false:1');
select pg_temp.seen('pr1@example.test', 'device-' || n) from generate_series(1000, 1005) n;
select test.eq('at most three a day', pg_temp.sent('account_security_notice', 'pr1@example.test'), 3);
select test.eq('only a hash is kept', (select count(*) from app.known_device where device like 'device-%'), 0::bigint);
select test.eq('a crew company: its first sign-in is kept', (select count(*) from app.known_device where who = 'crew:' || :'fl'), 1::bigint);
select pg_temp.sv('sub_login_begin', '{"email":"gapcrew@example.test","link":"https://x.example.test/l"}'::jsonb || jsonb_build_object('token_sha256', pg_temp.sha('again')));
select pg_temp.sv('sub_login_finish', jsonb_build_object('token_sha256', pg_temp.sha('again'), 'session_sha256', pg_temp.sha('s-again'), 'device', 'device-crew-9', 'label', 'the CleanGuys app on a phone'));
select test.eq('and a new one is told, to its own page', (select vars ->> 'url' from app.notification_outbox where template = 'account_security_notice' and to_address = 'gapcrew@example.test'), '/subcontractor');

-- ---- words to a client
create function pg_temp.bad(p text, g text default 'pat@example.test 416 555 0142') returns text language sql as $$ select coalesce(app.contact_out_error(p, g), 'ok') $$;
update app.settings set value = '"+14165550100"' where key = 'support_phone'; update app.settings set value = '"hello@cleanguys.ca"' where key = 'support_email';
select test.eq('somebody else''s address', pg_temp.bad('Write to jo@other.example.test.'), 'Take out jo@other.example.test: a message to a client carries our own address only.');
select test.eq('somebody else''s number', pg_temp.bad('Ring (416) 555-0188 please'), 'Take out (416) 555-0188: a message to a client carries our own phone number only.');
select test.eq('also in one piece after "call"', pg_temp.bad('call me at 4165550188'), 'Take out 4165550188: a message to a client carries our own phone number only.');
select test.eq('ours and theirs pass', pg_temp.bad('Reach us at hello@cleanguys.ca or 416-555-0100. We have pat@example.test and +1 416 555 0142.'), 'ok');
select test.eq('a file, a serial, a job and a tracking number pass', pg_temp.bad('See logo@2x.png, serial no 416-555-0188, job 416 555 0188, tracking number 4165550188.'), 'ok');
update app.settings set value = '""' where key = 'support_phone';
select test.eq('no number of ours in Settings refuses no number', pg_temp.bad('Ring (416) 555-0188'), 'ok');
update app.settings set value = '"+14165550100"' where key = 'support_phone';
select test.throws('the answer to a problem', format($$select pg_temp.d('jd', 'staff_do', 'job_issue_close', jsonb_build_object('id', %L, 'answer', 'Call Sam on 416-555-0188.'))$$, r ->> 'id'), 'Take out 416-555-0188: a message to a client carries our own phone number only.') from r;
select test.eq('it stays open', (select status from app.job_issue where id = (r ->> 'id')::uuid), 'open') from r;
select pg_temp.d('jd', 'staff_do', 'job_issue_close', jsonb_build_object('id', r ->> 'id', 'answer', 'We moved the ladder. Call us on 416-555-0100.')) from r;
select test.eq('with our number it goes', pg_temp.sent('client_problem_answered', 'pr1@example.test'), 1);

-- ---- the chat: the client's name, a reply with a stranger's number, and who waits
create temp table ch as select pg_temp.sv('kit_chat_open', '{"p":{"vid":"00000000-0000-4000-8000-0000000000a1","page":"/"}}') ->> 'token' tok;
select pg_temp.sv('kit_chat_open', jsonb_build_object('p', jsonb_build_object('token', tok, 'name', 'Rory Points', 'email', 'rory@example.test'))) from ch;
select test.eq('signed in after the chat began: the desk sees the name', (select name || ':' || email from app.chat_conversation where token = tok), 'Rory Points:rory@example.test') from ch;
select pg_temp.sv('kit_chat_open', jsonb_build_object('p', jsonb_build_object('token', tok, 'name', 'Other', 'email', 'other@example.test'))) from ch;
select test.eq('an address that is there stays', (select email from app.chat_conversation where token = tok), 'rory@example.test') from ch;
select pg_temp.sv('kit_chat_visitor_message', jsonb_build_object('p_token', tok, 'p_body', 'My number is 416 555 0177, are you there?')) from ch;
update app.chat_conversation set status = 'waiting', human_requested_at = now() - interval '90 minutes' where token = (select tok from ch);
create function pg_temp.waits(p_who text, p_kind text) returns text language sql as $$ select coalesce(string_agg((x ->> 'who') || '|' || (x ->> 'url') || '|' || (x ->> 'late'), ',' order by x ->> 'who'), 'none') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'unanswered') -> 'rows') x where x ->> 'kind' = p_kind $$;
select test.ok('a waiting chat is on Unanswered, late', pg_temp.waits('js', 'chat') like '%Rory Points|/staff/chat|true%');
create function pg_temp.say(p text) returns jsonb language sql as $$ select pg_temp.sv('kit_chat_staff_do', jsonb_build_object('p_by', test.id('staff:js'), 'p_action', 'reply', 'p', jsonb_build_object('id', (select id from app.chat_conversation where token = (select tok from ch)), 'body', p))) $$;
select test.throws('a chat answer with a stranger''s number', $$select pg_temp.say('Call Lee at 416 555 0188')$$, 'Take out 416 555 0188: a message to a client carries our own phone number only.');
select pg_temp.say('We call you on 416 555 0177.');
select test.ok('answered: off the list', pg_temp.waits('js', 'chat') not like '%Rory Points%');
select test.ok('an open problem is there for Dispatch', pg_temp.waits('jd', 'problem') like '%, job ' || (select job_number from public.cleanguys_jobs where id = b) || '|/staff/incidents|%') from p;
select test.eq('not for Sales, who cannot open it', pg_temp.waits('js', 'problem'), 'none');
insert into public.cleanguys_messages (job_id, sender_type, sender_email, message) select a, 'fleet', 'gapcrew@example.test', 'The gate is locked.' from p;
select test.ok('a crew message waits for an Admin', pg_temp.waits('ja', 'crew') like '%Crew gapcrew%|/admin/jobs/' || a || '|%') from p;
select test.eq('not for Dispatch', pg_temp.waits('jd', 'crew'), 'none');

-- ---- a deleted account leaves no device
update public.cleanguys_jobs set status = 'paid' where customer_email = 'pr1@example.test'; update public.cleanguys_invoices set status = 'paid' where customer_email = 'pr1@example.test';
select pg_temp.sv('client_delete', '{"email":"pr1@example.test"}');
select test.eq('the devices go with the account', (select count(*) from app.known_device where who = 'client:pr1@example.test'), 0::bigint);
