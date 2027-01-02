-- 0266: one billing schedule next to the repeat visits: an invoice after each visit or once a month, and a saved card charged only with the client's yes and both switches on.
set timezone to 'America/Toronto';
select test.suite('billing schedule');
\ir _jobs.psql
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
create function pg_temp.sent(p_code text, p_to text) returns integer language sql as $$ select count(*)::integer from app.notification_outbox where template = p_code and to_address = p_to and status = 'queued' $$;
-- a client whose job repeats every 2 weeks
create function pg_temp.rep(p_email text) returns uuid language plpgsql as $$
declare v uuid := pg_temp.booked(p_email, 13);
begin
  update public.cleanguys_customers set name = 'Ruth Vale' where email = p_email;
  return (pg_temp.d('jd', 'staff_do', 'series_make', jsonb_build_object('id', v, 'every_weeks', 2)) ->> 'id')::uuid;
end $$;
-- a visit of it that is done
create function pg_temp.visit(p_series uuid, p_in integer, p_price numeric) returns uuid language sql as $$
  insert into public.cleanguys_jobs (job_number, customer_id, customer_email, service_type, service_address, status, quoted_amount_cad, scheduled_date, series_id, occurrence_on)
  select 'CG-J-' || nextval('app.job_number'), s.customer_id, s.customer_email, s.service_type, s.service_address, 'completed', p_price, pg_temp.today() + p_in, s.id, pg_temp.today() + p_in from app.job_series s where s.id = p_series returning id $$;
create function pg_temp.save(p uuid, p_more jsonb) returns jsonb language sql as $$ select pg_temp.d('jf', 'staff_do', 'billing_save', jsonb_build_object('series_id', p) || p_more) $$;
create function pg_temp.bill(p uuid) returns uuid language sql as $$ select id from app.billing_schedule where series_id = p $$;
create function pg_temp.inv(p uuid) returns public.cleanguys_invoices language sql as $$ select i from public.cleanguys_invoices i where billing_id = pg_temp.bill(p) order by created_at desc, number desc limit 1 $$;
create function pg_temp.js(p uuid) returns text language sql as $$ select status || ' ' || app.job_to_invoice(id) from public.cleanguys_jobs where id = p $$;
create temp table s as select pg_temp.rep('bs1@example.test') as a, pg_temp.rep('bs2@example.test') as b, pg_temp.rep('bs3@example.test') as c;

-- ---- who, and wrong input
select test.eq('it ships off', (select string_agg(value::text, ',' order by key) from app.settings where key in ('billing_on', 'card_auto_on')), 'false,false');
select test.throws('Sales does not set billing', $$select pg_temp.d('js', 'staff_do', 'billing_save', jsonb_build_object('series_id', (select a from s), 'bill', 'month'))$$, 'Your role does not include this');
select test.throws('Dispatch does not read it', $$select pg_temp.d('jd', 'staff_read', 'billing')$$, 'Your role does not include this');
select test.throws('how is asked', $$select pg_temp.save((select a from s), '{}')$$, 'after each visit or once a month');
select test.throws('a day every month has', $$select pg_temp.save((select a from s), '{"bill":"month","month_day":"31"}')$$, '1 to 28');
select test.throws('days to pay', $$select pg_temp.save((select a from s), '{"bill":"visit","due_days":"90"}')$$, '0 to 60');
select pg_temp.save((select a from s), '{"bill":"month","month_day":"15","due_days":"10"}');
select pg_temp.save((select b from s), '{"bill":"visit","due_days":"0","auto_charge":"true"}');
select test.eq('the next day of the month comes', (select next_on > pg_temp.today() and next_on <= pg_temp.today() + 31 and extract(day from next_on) = 15 from app.billing_schedule where series_id = (select a from s)), true);
select test.eq('the day after January 15 is February 15, also from the 15th itself', app.month_day_after('2027-01-15', 15) || ' ' || app.month_day_after('2027-01-14', 15) || ' ' || app.month_day_after('2027-12-31', 1), '2027-02-15 2027-01-15 2028-01-01');

-- ---- three visits of 100.01 with HST in them: 300.03, before HST 265.51, HST 34.52. Lines 88.50, 88.51, 88.50
create temp table v as select pg_temp.visit((select a from s), 1, 100.01) as v1, pg_temp.visit((select a from s), 2, 100.01) as v2, pg_temp.visit((select a from s), 3, 100.01) as v3, pg_temp.visit((select a from s), 4, 100.01) as v4, pg_temp.visit((select b from s), 1, 226) as b1;
insert into app.job_issue (job_id, kind, body, by_kind) select v4, 'damage', 'A gutter came off', 'client' from v;
update app.billing_schedule set next_on = pg_temp.today() where series_id = (select a from s);
select pg_temp.sv('job_billing');
select test.eq('off: nothing is invoiced', (select count(*)::integer from public.cleanguys_invoices where billing_id is not null), 0);
update app.settings set value = 'true' where key = 'billing_on';
select test.eq('on: one monthly invoice and one for the visit', pg_temp.sv('job_billing') ->> 'made', '2');
select test.eq('again: nothing more', pg_temp.sv('job_billing') ->> 'made', '0');
select test.eq('the month by hand', (select (i).net_cents || ' ' || (i).tax_cents || ' ' || (i).amount_cad::numeric(9,2) || ' ' || (i).kind || ' ' || ((i).due_date - pg_temp.today()) || ' ' || (i).bill_name from (select pg_temp.inv((select a from s)) as i) x), '26551 3452 300.03 repeat 10 Ruth Vale');
select test.eq('its lines add up', (select string_agg(total_cents::text, ' ' order by position) from app.invoice_line where invoice_id = (pg_temp.inv((select a from s))).id), '8850 8851 8850');
select test.eq('a visit with an open problem waits', (select pg_temp.js(v4) from v), 'completed 10001');
select test.eq('the visits are invoiced and ask for nothing else', (select pg_temp.js(v1) || ', ' || pg_temp.js(v3) from v), 'invoiced 0, invoiced 0');
select test.eq('the next date moved on', (select next_on > pg_temp.today() from app.billing_schedule where series_id = (select a from s)), true);
select test.eq('the visit has its own invoice, due the same day', (select (i).kind || ' ' || (i).amount_cad::numeric(9,2) || ' ' || ((i).due_date - pg_temp.today()) from (select pg_temp.inv((select b from s)) as i) x), 'final 226.00 0');
select test.eq('each client got one email', pg_temp.sent('client_invoice_ready', 'bs1@example.test') || ' ' || pg_temp.sent('client_invoice_ready', 'bs2@example.test'), '1 1');
select test.throws('a visit on it gets no second invoice', $$select pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select v1 from v)))$$, 'on the monthly invoice');
select test.throws('its money is recorded on the invoice', $$select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select v1 from v), 'amount', '100.01', 'method', 'cash'))$$, 'Record the payment there');
select test.throws('its price does not go down meanwhile', $$insert into app.job_charge (job_id, kind, label, amount_cents, tax_cents) select v1, 'less', 'Less', -1000, -130 from v$$, 'Cancel that invoice first');

-- ---- paid in two parts, put right, paid again, cancelled: the visits follow
create function pg_temp.man(p uuid, p_amount text) returns jsonb language sql as $$ select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('invoice_id', p, 'amount', p_amount, 'method', 'cheque')) $$;
create temp table m as select (pg_temp.inv((select a from s))).id as id, (pg_temp.inv((select a from s))).number as n;
select pg_temp.man((select id from m), '100');
select test.eq('a part payment pays no visit yet', (select pg_temp.js(v1) from v), 'invoiced 0');
select pg_temp.man((select id from m), '200.03');
select test.eq('paid: every visit is paid and owes nothing', (select string_agg(j.status || ' ' || (app.job_money(j.id) ->> 'balance_cents'), ', ') from public.cleanguys_jobs j, v where j.id in (v1, v2, v3)), 'paid 0, paid 0, paid 0');
select pg_temp.sv('job_ledger');
select test.eq('the books: 265.51 and 34.52', (select string_agg(a || ':' || c, ' ' order by a) from (select l.account_code a, sum(l.credit_cents - l.debit_cents) c from app.journal j join app.journal_line l on l.journal_id = j.id where j.ref = (select n from m) and l.account_code in ('4000', '2100') group by 1) x), '2100:3452 4000:26551');
select test.eq('rewards count them', (app.reward_status('bs1@example.test') ->> 'paid_cents'), '30003');
-- $150.00 of the 300.03 goes back: a visit of 100.01 carries a third, $50.00, before tax $44.25. We kept $88.50 and the commission is $8.85: half, 4.425, is $4.43
create function pg_temp.month_back() returns text language plpgsql as $$
declare r text; y uuid;
begin
  begin
    insert into app.sub_payout (job_id, fleet_id, gross_cents, payout_cents, kept_cents, rule, status, decided_at) select v1, pg_temp.company('bs-crew'), 8850, 100, 8850, 'terms', 'approved', now() from v returning id into y;
    insert into app.sub_commission (payout_id, kind, staff_id, cents, bps) values (y, 'earned', test.id('staff:js'), 885, 1000);
    update app.payment set refunded_cents = 15000 where reference = (select n from m) and amount_cents = 20003;
    select count(*) || ' ' || min(role) || ' ' || min(substring(title from '\$[0-9.]+')) || ' ' || min(substring(detail from 'the commission is (\$[0-9]+\.[0-9]+)')) into r from app.todo where kind = 'commission_refund' and done_at is null and job_id = (select v1 from v);
    raise exception 'roll back %', r using errcode = 'P0009';
  exception when sqlstate 'P0009' then return replace(sqlerrm, 'roll back ', ''); end;
end $$;
select test.eq('money back on a monthly invoice asks about the commission of its visit', pg_temp.month_back(), '1 admin $50.00 $4.43');
select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', (select id from app.payment where reference = (select n from m) and amount_cents = 20003), 'do', 'take_back', 'reason', 'The cheque came back'));
select test.eq('a cheque that came back opens it and its visits again', (select i.status || ' ' || app.invoice_left(i) || ' ' || pg_temp.js(v1) from public.cleanguys_invoices i, v where i.id = (select id from m)), 'sent 20003 invoiced 0');
select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', (select id from app.payment where reference = (select n from m) and status = 'succeeded'), 'do', 'take_back', 'reason', 'Written on the wrong one'));
select pg_temp.d('jf', 'staff_do', 'invoice_void', jsonb_build_object('id', (select id from m), 'reason', 'Wrong month on it'));
select test.eq('cancelled: the visits wait for the next one', (select string_agg(pg_temp.js(j.id), ', ') from public.cleanguys_jobs j, v where j.id in (v1, v2, v3)), 'completed 10001, completed 10001, completed 10001');
update app.job_issue set status = 'closed' where job_id = (select v4 from v);
update app.billing_schedule set next_on = pg_temp.today() where series_id = (select a from s);
select pg_temp.sv('job_billing');
select test.eq('the next one has all four', (select (i).amount_cad::numeric(9,2) || ' ' || (i).title from (select pg_temp.inv((select a from s)) as i) x), '400.04 Gutter Cleaning, 4 visits');

-- ---- a visit on the monthly invoice whose job was paid through another invoice. 100.01 on the month, 56.50 for an extra on its own invoice
create temp table x1 as select v1 as id from v;
create temp table mi as select (pg_temp.inv((select a from s))).id as id;
create function pg_temp.extra(p_amount integer) returns uuid language sql as $$
  insert into app.job_charge (job_id, kind, label, amount_cents, tax_cents) select id, 'extra', 'Extra', p_amount, round(p_amount * 0.13) from x1;
  select (pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select id from x1))) ->> 'id')::uuid $$;
create temp table xi as select pg_temp.extra(5000) as id;
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select id from x1), 'amount', '56.50', 'method', 'cheque'));
select test.eq('its job says paid', (select status from public.cleanguys_jobs where id = (select id from x1)), 'paid');
select pg_temp.d('jf', 'staff_do', 'invoice_void', jsonb_build_object('id', (select id from mi), 'reason', 'Wrong month on it'));
select test.eq('the month is cancelled: every visit waits to be billed, this one too', (select string_agg(pg_temp.js(j.id), ', ') from public.cleanguys_jobs j, v where j.id in (v1, v2, v3, v4)), 'completed 10001, completed 10001, completed 10001, completed 10001');
-- the other way round: the month is cancelled while the extra invoice is open, and that one is paid after
update app.billing_schedule set next_on = pg_temp.today() where series_id = (select a from s);
select pg_temp.sv('job_billing');
update mi set id = (pg_temp.inv((select a from s))).id;
update xi set id = pg_temp.extra(5000);
select pg_temp.d('jf', 'staff_do', 'invoice_void', jsonb_build_object('id', (select id from mi), 'reason', 'Wrong month on it'));
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select id from x1), 'amount', '56.50', 'method', 'cheque'));
select test.eq('the visit still waits to be billed', (select pg_temp.js(id) from x1), 'completed 10001');
update app.billing_schedule set next_on = pg_temp.today() where series_id = (select a from s);
select pg_temp.sv('job_billing');
select test.eq('and is on the next one', (select (i).amount_cad::numeric(9,2) from (select pg_temp.inv((select a from s)) as i) x), 400.04::numeric(9,2));

-- ---- pause, resume, end
select pg_temp.d('jf', 'staff_do', 'billing_set', jsonb_build_object('id', pg_temp.bill((select b from s)), 'status', 'paused'));
create temp table b2 as select pg_temp.visit((select b from s), 5, 226) as id;
select pg_temp.sv('job_billing');
select test.eq('paused: the visit waits', pg_temp.js((select id from b2)), 'completed 22600');
select test.throws('paused is paused', $$select pg_temp.d('jf', 'staff_do', 'billing_set', jsonb_build_object('id', pg_temp.bill((select b from s)), 'status', 'paused'))$$, 'paused already');
select pg_temp.d('jf', 'staff_do', 'billing_set', jsonb_build_object('id', pg_temp.bill((select b from s)), 'status', 'active'));
select pg_temp.sv('job_billing');
select test.eq('resumed: it is invoiced', pg_temp.js((select id from b2)), 'invoiced 0');
select pg_temp.save((select c from s), '{"bill":"visit"}');
update app.job_series set status = 'ended' where id = (select c from s);
select pg_temp.sv('job_billing');
select test.eq('the repeat ended but its first job is ahead: the billing stays', (select status from app.billing_schedule where series_id = (select c from s)), 'active');
update public.cleanguys_jobs set status = 'cancelled' where series_id = (select c from s);
select pg_temp.sv('job_billing');
select test.eq('nothing left: it ends by itself', (select status from app.billing_schedule where series_id = (select c from s)), 'ended');

-- ---- the card: asked only when both switches are on, kept only with the yes
create function pg_temp.tok(p uuid) returns uuid language sql as $$ select view_token from public.cleanguys_invoices where id = p $$;
create temp table bi as select id, number from public.cleanguys_invoices where job_id = (select b1 from v);
create temp table bj as select id, number from public.cleanguys_invoices where job_id = (select id from b2);
select test.ok('switch off: the client is not asked', pg_temp.sv('invoice_view', jsonb_build_object('token', pg_temp.tok((select id from bi)))) ->> 'card_offer' is null);
select test.throws('and cannot save one', $$select pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', pg_temp.tok((select id from bi)), 'token_sha256', md5('bs1') || md5('bs1'), 'save_card', 'true'))$$, 'not offered');
update app.settings set value = 'true' where key = 'card_auto_on';
select test.ok('on: the words are on the page', pg_temp.sv('invoice_view', jsonb_build_object('token', pg_temp.tok((select id from bi)))) ->> 'card_offer' like 'Keep this card and charge it for my repeat visits (CG-R-%');
select test.ok('a schedule without it does not ask', pg_temp.sv('invoice_view', jsonb_build_object('token', pg_temp.tok((pg_temp.inv((select a from s))).id))) ->> 'card_offer' is null);
select test.ok('no yes, no charge', pg_temp.sv('card_charge_claim') is null or pg_temp.sv('card_charge_claim') = 'null'::jsonb);
-- pays without the yes: no card is kept
select pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', pg_temp.tok((select id from bi)), 'token_sha256', md5('bs2') || md5('bs2'), 'save_card', 'true'));
select test.eq('a yes waits for the payment', (select status from app.card_consent), 'pending');
create function pg_temp.payc(p_reference text) returns void language plpgsql as $$
declare r app.payment_request;
begin
  select * into r from app.payment_request where reference = p_reference and status = 'open' order by created_at desc limit 1;
  perform public.server('kit_payreq_attach', jsonb_build_object('p_id', r.id, 'p_intent', 'pi_' || replace(r.id::text, '-', '')));
  perform public.server('kit_payreq_settle', jsonb_build_object('p_id', r.id, 'p_intent', jsonb_build_object('id', 'pi_' || replace(r.id::text, '-', ''), 'status', 'succeeded', 'amount', r.amount_cents, 'amount_received', r.amount_cents,
    'charge_id', 'ch_' || left(replace(r.id::text, '-', ''), 12), 'customer_id', 'cus_bs2', 'method_id', 'pm_bs2', 'card', '{"brand":"visa","last4":"4242","exp_month":4,"exp_year":2031,"funding":"credit"}'::jsonb)));
end $$;
select pg_temp.payc((select number from bi));
select test.eq('paid: the yes counts, with its words and its card', (select status || ' ' || card_last4 || ' ' || method_id || ' ' || (words like 'Keep this card%') from app.card_consent), 'on 4242 pm_bs2 true');
select test.eq('and the client gets it in writing', pg_temp.sent('client_card_on', 'bs2@example.test'), 1);
select test.eq('the account shows it', (select x #>> '{billing,card,last4}' from jsonb_array_elements(pg_temp.sv('client_account', '{"email":"bs2@example.test"}') -> 'series') x), '4242');

-- ---- a charge: refused, tried again, refused, and the third time it works
create function pg_temp.claim() returns jsonb language sql as $$ select nullif(pg_temp.sv('card_charge_claim'), 'null'::jsonb) $$;
create function pg_temp.res(c jsonb, p jsonb) returns text language sql as $$ select pg_temp.sv('card_charge_result', jsonb_build_object('invoice_id', c ->> 'invoice_id', 'attempt', c ->> 'attempt') || p) ->> 'result' $$;
create temp table c1 as select pg_temp.claim() as x;
select test.eq('the invoice that is due is claimed, for what is left', (select (x ->> 'reference') || ' ' || (x ->> 'amount_cents') || ' ' || (x ->> 'method_id') || ' ' || (x ->> 'attempt') from c1), (select number || ' 22600 pm_bs2 1' from bj));
select test.ok('only once while it runs', pg_temp.claim() is null);
select test.throws('the client does not pay it twice', $$select pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', pg_temp.tok((select id from bj)), 'token_sha256', md5('bs3') || md5('bs3')))$$, 'being charged');
select test.throws('nor does Finance record it meanwhile', $$select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select id from b2), 'amount', '226', 'method', 'cash', 'anyway', 'true'))$$, 'being charged');
select test.eq('declined', (select pg_temp.res(x, '{"ok":false,"reason":"card_declined","error":"Your card was declined."}') from c1), 'refused');
select test.eq('the client is told when it is tried again', (select count(*)::integer from app.notification_outbox where template = 'client_payment_failed' and to_address = 'bs2@example.test' and vars ? 'again'), 1);
select test.eq('an old answer changes nothing', (select pg_temp.res(x, '{"ok":false,"reason":"card_declined"}') from c1), 'stale');
select test.ok('not before its day', pg_temp.claim() is null);
update app.auto_charge set next_try_at = now() - interval '1 minute';
create temp table c2 as select pg_temp.claim() as x;
select test.ok('the next try has a new key', (select (c2.x ->> 'charge_key') <> (c1.x ->> 'charge_key') and c2.x ->> 'attempt' = '2' from c1, c2));
select test.eq('no answer is no answer', (select pg_temp.res(x, '{"ok":false,"reason":"error","error":"fetch failed"}') from c2), 'unknown');
update app.auto_charge set claimed_at = now() - interval '11 minutes';
-- (a retry is allowed only while everything still holds: one thing off at a time, on a copy that is rolled back)
create function pg_temp.off(p_what text) returns text language plpgsql as $$
declare v jsonb; r text; t text;
begin
  begin
    execute p_what;
    v := pg_temp.claim();
    select string_agg(x.title, '; ') into t from app.todo x where x.kind = 'auto_charge' and x.done_at is null and x.role = 'finance';
    r := case when v is null then 'not charged, ' else 'CHARGED, ' end || (select status from app.auto_charge where invoice_id = (select id from bj)) || ', ' || coalesce(t, 'no To do');
    if pg_temp.claim() is not null then r := r || ', CHARGED later'; end if;
    raise exception 'roll back %', r using errcode = 'P0009';
  exception when sqlstate 'P0009' then return replace(replace(sqlerrm, 'roll back ', ''), (select number from bj), 'INV'); end;
end $$;
select test.eq('the client turned the card off meanwhile: no retry, Finance looks', pg_temp.off($$select pg_temp.sv('client_card_off', jsonb_build_object('id', (select id from app.card_consent where status = 'on'), 'email', 'bs2@example.test'))$$), 'not charged, stopped, Check at the card company if INV was charged');
select test.eq('the card switch is off', pg_temp.off($$update app.settings set value = 'false' where key = 'card_auto_on'$$), 'not charged, stopped, Check at the card company if INV was charged');
select test.eq('the billing switch is off', pg_temp.off($$update app.settings set value = 'false' where key = 'billing_on'$$), 'not charged, stopped, Check at the card company if INV was charged');
select test.eq('the schedule is paused', pg_temp.off($$select pg_temp.d('jf', 'staff_do', 'billing_set', jsonb_build_object('id', pg_temp.bill((select b from s)), 'status', 'paused'))$$), 'not charged, stopped, Check at the card company if INV was charged');
select test.eq('a refused one that waits for its next day stops as well', pg_temp.off($$update app.auto_charge set claimed_at = null, doubt_since = null; update app.settings set value = 'false' where key = 'card_auto_on'$$), 'not charged, stopped, The saved card did not pay INV');
select test.eq('it is asked again with the same key', (select (pg_temp.claim() ->> 'charge_key') = (c2.x ->> 'charge_key') from c2), true);
-- the money came in and the answer was lost: the processor's own message wrote it down
select pg_temp.sv('kit_payment_record', jsonb_build_object('p', jsonb_build_object('reference', (select number from bj), 'party_id', (select x ->> 'party_id' from c2), 'kind', 'charge', 'off_session', true, 'intent', jsonb_build_object('id', 'pi_bs_auto', 'status', 'succeeded', 'amount', 22600, 'amount_received', 22600, 'charge_id', 'ch_bs_auto', 'card', '{"brand":"visa","last4":"4242"}'::jsonb))));
update app.auto_charge set claimed_at = now() - interval '11 minutes';
select test.ok('the next run settles it and charges nothing', pg_temp.claim() is null);
select test.eq('paid once, with one receipt', (select i.status || ' ' || (select count(*) from app.payment y where y.reference = i.number and y.status = 'succeeded') || ' ' || pg_temp.sent('client_payment_receipt', 'bs2@example.test') || ' ' || (select status from app.auto_charge where invoice_id = i.id) from public.cleanguys_invoices i where i.id = (select id from bj)), 'paid 1 3 paid');
select test.eq('a late answer settles nothing twice', (select pg_temp.res(x, '{"ok":true}') from c2), 'paid');

-- ---- a card that asks the client to confirm stops at once; a yes taken back stops the next one
create temp table b3 as select pg_temp.visit((select b from s), 6, 113) as id;
select pg_temp.sv('job_billing');
select test.ok('the invoice says the card is charged', exists (select 1 from app.notification_outbox where template = 'client_invoice_ready' and to_address = 'bs2@example.test' and vars ->> 'note' like '%ending 4242 is charged on the due date%'));
create temp table c3 as select pg_temp.claim() as x;
select test.eq('needs the client', (select pg_temp.res(x, '{"ok":false,"reason":"authentication_required","error":"The bank asks the client."}') from c3), 'refused');
select test.eq('Finance has a To do and there is no next try', (select count(*) from app.todo where kind = 'auto_charge' and done_at is null and role = 'finance') || ' ' || (select status from app.auto_charge where invoice_id = (select (x ->> 'invoice_id')::uuid from c3)), '1 stopped');
select test.ok('it is not claimed again', pg_temp.claim() is null);
create temp table b4 as select pg_temp.visit((select b from s), 7, 113) as id;
select pg_temp.sv('job_billing');
select test.throws('another client does not turn it off', $$select pg_temp.sv('client_card_off', jsonb_build_object('id', (select id from app.card_consent where status = 'on'), 'email', 'bs1@example.test'))$$, 'not found in your account');
select pg_temp.sv('client_card_off', jsonb_build_object('id', (select id from app.card_consent where status = 'on'), 'email', 'bs2@example.test'));
select test.ok('taken back: nothing is charged', pg_temp.claim() is null);
select test.eq('the client gets that in writing', pg_temp.sent('client_card_off', 'bs2@example.test'), 1);
select test.ok('the list for Finance reads', jsonb_array_length(pg_temp.d('jf', 'staff_read', 'billing') -> 'series') >= 3);
select pg_temp.sv('job_ledger');
select test.ok('every entry balances', not exists (select 1 from app.journal_line group by journal_id having sum(debit_cents) <> sum(credit_cents)));
select test.eq('nothing failed to post or to invoice', (select count(*)::integer from app.todo where kind in ('ledger_failed', 'billing_failed') and done_at is null and title !~ 'sub_cost:'), 0); -- crew payouts other suites left without a day are not ours
update app.settings set value = 'false' where key in ('billing_on', 'card_auto_on');
