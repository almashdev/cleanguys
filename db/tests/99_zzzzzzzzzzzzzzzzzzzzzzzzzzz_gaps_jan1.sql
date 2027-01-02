-- 0230: paid twice makes one Finance To do; a problem while the crew works; a new device; contact details; who waits; the chat's name.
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
select test.ok('the client does not read that it is coming back: nobody decided that yet', app.job_refunds_client(a)::text not like '%"done": false%') from o;
select test.throws('above the refund limit Finance cannot record it as given back', format($$select pg_temp.d('jf', 'staff_do', 'refund_hand_done', jsonb_build_object('job_id', %L, 'amount', '947.50'))$$, a), 'A refund this size needs an Admin.') from o;
select pg_temp.d('ja', 'staff_do', 'refund_hand_done', jsonb_build_object('job_id', a, 'amount', '947.50')) from o;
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
-- the client keeps a part as credit: recorded, and the To do follows
create temp table o3 as select pg_temp.booked('ov6@example.test', 10) f, pg_temp.booked('ov7@example.test', 10) g, pg_temp.booked('ov8@example.test', 10) h;
select pg_temp.hand(f, 84750), pg_temp.hand(f, 20000) from o3;
create function pg_temp.keep(p uuid, p_amount text, p_note text default 'Keeps it for the spring visit') returns jsonb language sql as $$ select pg_temp.d('jf', 'staff_do', 'paid_over_keep', jsonb_build_object('job_id', p, 'amount', p_amount, 'note', p_note)) $$;
select test.throws('no more than was paid too much', format($$select pg_temp.keep(%L, '200.01')$$, f), 'Enter an amount up to $200.00.') from o3;
select test.throws('with what the client agreed to', format($$select pg_temp.keep(%L, '50', '')$$, f), 'Write what the client agreed to.') from o3;
select test.throws('Dispatch cannot', format($$select pg_temp.d('jd', 'staff_do', 'paid_over_keep', jsonb_build_object('job_id', %L, 'amount', '50', 'note', 'Keeps it'))$$, f), 'Your role does not include this.') from o3;
select pg_temp.keep(f, '150') from o3;
select test.eq('the rest stays on the To do and can go back by hand', pg_temp.over(f) || ':' || app.job_hand_back(f), '1:$50.00:1:5000') from o3;
select pg_temp.keep(f, '50') from o3;
select test.eq('all of it kept: closed, and the job shows it', pg_temp.over(f) || ':' || jsonb_array_length(pg_temp.d('ja', 'staff_read', 'job', jsonb_build_object('id', f)) -> 'kept'), '0:none:1:2') from o3;
-- a card refund on its way is not given back by hand too
create temp table y5 as select pg_temp.card(g, 84750) card from o3; select pg_temp.hand(g, 20000) from o3;
insert into app.payment (reference, kind, method, status, amount_cents, refund_id, parent_id) select reference, 'refund', 'card', 'pending', 15000, 're_wait', id from app.payment where id = (select card from y5);
select test.eq('only what is not on its way', pg_temp.over(g) || ':' || app.job_hand_back(g), '1:$200.00:1:5000') from o3;
update app.payment set status = 'succeeded' where refund_id = 're_wait'; update app.payment set refunded_cents = 15000 where id = (select card from y5);
select test.eq('it arrived: the To do says the rest', pg_temp.over(g) || ':' || app.job_hand_back(g), '1:$50.00:1:5000') from o3;
-- after all is settled, a goodwill refund and then a new double payment: the whole new one is too much
select pg_temp.back(card, 5000) from y5; select pg_temp.over(g) from o3; select pg_temp.back(card, 3000) from y5; select pg_temp.over(g) from o3; select pg_temp.hand(g, 30000) from o3;
select test.eq('goodwill is not taken off a later double payment', app.job_paid_over(g), 30000) from o3;
-- the first run: money that came and went before this was here
set session_replication_role = replica;
create temp table y6 as select pg_temp.card(h, 84750) one, pg_temp.card(h, 84750) two from o3; select pg_temp.back(two, 40000) from y6;
update app.payment set created_at = now() - interval '5 days' where reference = (select job_number from public.cleanguys_jobs, o3 where id = h);
set session_replication_role = origin;
select app.job_paid_over_sync(h) from o3;
select test.eq('partly refunded before: the To do asks for the rest', pg_temp.over(h), '1:$447.50:1') from o3;
select app.job_paid_over_sync(h) from o3;
select test.eq('and it says the same the next time', pg_temp.over(h), '1:$447.50:1') from o3;
delete from app.todo where job_id = (select h from o3) and kind = 'paid_over';
set session_replication_role = replica; select pg_temp.back(two, 44750) from y6; set session_replication_role = origin;
select app.job_paid_over_sync(h) from o3;
select test.eq('all refunded before: no To do', pg_temp.over(h), '0:none:0') from o3;
-- the worked example: price $1,130.00, $1,977.50 in, $847.50 back on the card
create function pg_temp.bal(p uuid) returns text language sql as $$ select (app.job_money(p) ->> 'balance_cents') || ':' || app.job_paid_over(p) $$;
create function pg_temp.fix(p_payment uuid, p jsonb) returns jsonb language sql as $$ select pg_temp.d('ja', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', p_payment, 'reason', 'It never arrived') || p) $$;
create temp table ow as select pg_temp.booked('ow1@example.test', 10) a, pg_temp.booked('ow2@example.test', 10) b, pg_temp.booked('ow3@example.test', 10) c, pg_temp.booked('ow4@example.test', 10) d, pg_temp.booked('ow5@example.test', 10) e, pg_temp.booked('ow6@example.test', 10) f;
create temp table w1 as select pg_temp.card(a, 84750) card, pg_temp.hand(a, 84750) hand from ow;
select test.eq('paid twice', pg_temp.over(a) || ' ' || pg_temp.bal(a), '1:$847.50:1 -84750:84750') from ow;
select pg_temp.back(card, 84750) from w1;
select test.eq('refunded on the card: the balance is zero too', pg_temp.over(a) || ' ' || pg_temp.bal(a), '0:none:1 0:0') from ow;
select pg_temp.d('ja', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', a, 'kind', 'extra', 'label', 'Downspouts', 'amount', '100')) from ow;
select test.eq('an extra of $113.00 is owed in full, and the next invoice asks for it', pg_temp.bal(a) || ' ' || app.job_to_invoice(a), '11300:0 11300') from ow;
-- taken back and recorded again
create temp table w2 as select pg_temp.card(b, 84750) card, pg_temp.hand(b, 84750) hand from ow; select pg_temp.over(b) from ow; select pg_temp.back(card, 84750) from w2; select pg_temp.over(b) from ow;
select pg_temp.fix(hand, '{"do": "take_back"}') from w2;
select test.eq('the e-Transfer never arrived: $847.50 is owed again', pg_temp.over(b) || ' ' || pg_temp.bal(b), '0:none:1 84750:0') from ow;
select pg_temp.hand(b, 84750) from ow;
select test.eq('recorded again: nothing is asked a second time', pg_temp.over(b) || ' ' || pg_temp.bal(b), '0:none:1 0:0') from ow;
-- what the client keeps follows the job: $1,330.00 on $1,130.00, $200.00 kept
create function pg_temp.kept(p uuid) returns text language sql as $$ select string_agg(left_cents || coalesce(' ' || changed_why, ''), ', ' order by created_at, id) from app.paid_over_keep where job_id = p $$;
create temp table w3 as select pg_temp.card(c, 84750) c1, pg_temp.hand(c, 20000) c2, pg_temp.card(d, 84750) d1, pg_temp.hand(d, 20000) d2, pg_temp.card(e, 84750) e1, pg_temp.card(e, 20000) e2 from ow;
select pg_temp.keep(c, '200'), pg_temp.keep(d, '200'), pg_temp.keep(e, '200') from ow; select pg_temp.over(c), pg_temp.over(d), pg_temp.over(e) from ow;
select pg_temp.d('ja', 'staff_do', 'job_cancel', jsonb_build_object('id', c, 'reason', 'The ladder truck broke down')) from ow;
select test.eq('cancelled: $1,330.00 goes back, so the credit ends', pg_temp.over(c) || ' ' || pg_temp.kept(c) || ' ' || (select string_agg(substring(title from '[$][0-9,.]+'), '') from app.todo where job_id = c and source = 'cancel'), '0:none:1 0 The job was cancelled: the money is in its refund $1,330.00') from ow;
select pg_temp.d('ja', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', d, 'kind', 'extra', 'label', 'Downspouts', 'amount', '100')) from ow;
select test.eq('an extra of $113.00 uses it: $87.00 is left', pg_temp.over(d) || ' ' || pg_temp.bal(d) || ' ' || pg_temp.kept(d), '0:none:1 -8700:0 8700 The price or a payment of the job changed') from ow;
select pg_temp.fix(d2, '{"do": "take_back"}') from w3;
select test.eq('the $200.00 never arrived: no credit, and $113.00 is owed', pg_temp.over(d) || ' ' || pg_temp.bal(d) || ' ' || left(pg_temp.kept(d), 2), '0:none:1 11300:0 0 ') from ow;
select pg_temp.back(e2, 5000) from w3;
select test.eq('$50.00 of it is refunded: $150.00 is kept', pg_temp.over(e) || ' ' || pg_temp.bal(e) || ' ' || left(pg_temp.kept(e), 5), '0:none:1 -15000:0 15000') from ow;
create function pg_temp.unkeep(p uuid, p_note text, p_who text default 'jf') returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_do', 'paid_over_keep_end', jsonb_build_object('job_id', p, 'id', (select id from app.paid_over_keep where job_id = p), 'note', p_note)) $$;
select test.throws('ending a credit needs a reason', format($$select pg_temp.unkeep(%L, '')$$, e), 'Write why the credit ends.') from ow;
select test.throws('and Finance', format($$select pg_temp.unkeep(%L, 'Wants it back', 'jd')$$, e), 'Your role does not include this.') from ow;
select pg_temp.unkeep(e, 'The client wants it back') from ow;
select test.eq('ended by Finance: the To do asks for the $150.00', pg_temp.over(e), '1:$150.00:2') from ow;
select test.throws('once', format($$select pg_temp.unkeep(%L, 'Wants it back')$$, e), 'This credit has ended already.') from ow;
-- a card payment in dispute is with the card company
create temp table w4 as select pg_temp.card(f, 84750) card, pg_temp.hand(f, 84750) hand, pg_temp.hand(f, 10000) more from ow;
select test.eq('$947.50 too much', pg_temp.over(f), '1:$947.50:1') from ow;
update app.payment set disputed = true where id = (select card from w4);
select test.eq('$847.50 of it is disputed: $100.00 to give back', pg_temp.over(f) || ':' || app.job_hand_back(f), '1:$100.00:1:10000') from ow;
update app.payment set disputed = false where id = (select card from w4);
select test.eq('the dispute is won: all of it again', pg_temp.over(f), '1:$947.50:1') from ow;
-- the first run puts each refund in the order it went: goodwill of before the double payment is not taken off
create temp table wg as select pg_temp.booked('ow7@example.test', 10) g; create temp table wg1 as select pg_temp.card(g, 84750) card from wg;
set session_replication_role = replica; update app.payment set created_at = now() - interval '9 days' where reference = (select job_number from public.cleanguys_jobs, wg where id = g) or id = (select card from wg1);
select pg_temp.back(card, 5000) from wg1; update app.payment set created_at = now() - interval '8 days' where kind = 'refund' and parent_id = (select card from wg1);
select pg_temp.hand(g, 84750) from wg; set session_replication_role = origin;
select app.job_paid_over_sync(g) from wg;
select test.eq('all $847.50 of the second payment is asked back', pg_temp.over(g), '1:$847.50:1') from wg;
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
insert into public.cleanguys_customers (email, name, phone) values ('rory@example.test', 'Rory Points', '416-555-0142');
create function pg_temp.op(p jsonb) returns text language sql as $$ select pg_temp.sv('kit_chat_open', jsonb_build_object('p', p)) ->> 'token' $$;
create function pg_temp.mine(p_token text, p_client text) returns boolean language sql as $$ select pg_temp.sv('chat_mine', jsonb_build_object('token', p_token, 'client', p_client))::boolean $$;
create temp table ch as select pg_temp.op('{"page":"/"}') tok, pg_temp.op('{"page":"/","client":"rory@example.test","name":"Somebody","email":"x@example.test"}') own, pg_temp.op('{"page":"/"}') left_by, pg_temp.op('{"page":"/"}') plain;
select test.eq('a signed-in client opens it as themselves, whatever the page says', (select name || ':' || email || ':' || client_email from app.chat_conversation where token = own), 'Rory Points:rory@example.test:rory@example.test') from ch;
select test.ok('a chat of nobody answers to whoever holds it', pg_temp.mine(tok, null)) from ch;
select test.ok('the visitor signs in: the chat goes on', pg_temp.mine(tok, 'Rory@example.test')) from ch;
select test.eq('and the desk sees the name, with no new opening', (select name || ':' || email from app.chat_conversation where token = tok), 'Rory Points:rory@example.test') from ch;
select test.ok('signed out: the key opens nothing', not pg_temp.mine(tok, null)) from ch;
select test.ok('the next client with the same browser: nothing', not pg_temp.mine(tok, 'pr2@example.test')) from ch;
select test.ok('opening with an old key gives a new chat, without the old words', pg_temp.op(jsonb_build_object('token', tok)) <> tok and pg_temp.op(jsonb_build_object('token', tok, 'client', 'pr2@example.test')) <> tok) from ch;
select test.ok('the client themselves goes on', pg_temp.op(jsonb_build_object('token', tok, 'client', 'rory@example.test')) = tok) from ch;
select pg_temp.sv('kit_chat_contact', jsonb_build_object('p_token', left_by, 'p', '{"email":"someone@example.test"}'::jsonb)) from ch;
select test.ok('a visitor left their address: another client who signs in does not get that chat', not pg_temp.mine(left_by, 'rory@example.test') and pg_temp.mine(left_by, 'someone@example.test')) from ch;
select test.ok('no key, no chat', not pg_temp.mine('x', null));
select pg_temp.sv('kit_chat_visitor_message', jsonb_build_object('p_token', tok, 'p_body', 'My number is 416 555 0177, are you there?')) from ch;
update app.chat_conversation set status = 'waiting', human_requested_at = now() - interval '90 minutes' where token = (select tok from ch);
create function pg_temp.waits(p_who text, p_kind text) returns text language sql as $$ select coalesce(string_agg((x ->> 'who') || '|' || (x ->> 'url') || '|' || (x ->> 'late'), ',' order by x ->> 'who'), 'none') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'unanswered') -> 'rows') x where x ->> 'kind' = p_kind $$;
select test.ok('a waiting chat is on Unanswered, late', pg_temp.waits('js', 'chat') like '%Rory Points|/staff/chat?c=' || (select id from app.chat_conversation where token = (select tok from ch)) || '|true%');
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
select pg_temp.mine(plain, 'pr1@example.test') from ch;
select pg_temp.sv('client_delete', '{"email":"pr1@example.test"}');
select test.eq('the devices go with the account', (select count(*) from app.known_device where who = 'client:pr1@example.test'), 0::bigint);
select test.eq('their chat stays for the team with no name, and opens for nobody', (select concat_ws(':', name, email, status) from app.chat_conversation where token = plain) || ':' || (pg_temp.mine(plain, 'pr1@example.test') or pg_temp.mine(plain, null)), 'closed:false') from ch;

-- ---- words the client reads on a cancellation and a price change
create temp table w as select pg_temp.booked('wd1@example.test', 10) a;
select test.throws('the reason of a cancellation', format($$select pg_temp.d('jd', 'staff_do', 'job_cancel', jsonb_build_object('id', %L, 'reason', 'Call Sam on 416-555-0188 instead'))$$, a), 'Take out 416-555-0188: a message to a client carries our own phone number only.') from w;
select test.throws('what a price change is for', format($$select pg_temp.d('jd', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', %L, 'kind', 'extra', 'label', 'Gate, ask jo@other.example.test', 'amount', '10'))$$, a), 'Take out jo@other.example.test: a message to a client carries our own address only.') from w;
select test.eq('neither was done', (select status from public.cleanguys_jobs where id = a) || ':' || (select count(*) from app.job_charge where job_id = a), 'quote_accepted:0') from w;

-- ---- a failed job stays visible until its next good run, and one that left the plan is forgotten
select pg_temp.sv('kit_heal_tick_report', '{"p":[{"name":"gap_daily","ok":false,"error":"x"},{"name":"gap_gone","ok":false,"error":"x"}]}');
update app.heal_tick_run set at = now() - interval '20 hours' where job in ('gap_daily', 'gap_gone');
select test.ok('a daily job that failed 20 hours ago is still a problem', exists (select 1 from app.heal_signals(now()) h where h::text like '%gap_daily%'));
select pg_temp.sv('kit_heal_tick_report', '{"p":[{"plan":["gap_daily","other"]}]}');
select test.eq('only the one that is gone is forgotten', (select string_agg(job, ',') from app.heal_tick_run where job like 'gap_%'), 'gap_daily');
delete from app.heal_tick_run where job like 'gap_%';
