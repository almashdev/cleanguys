-- 0224: a bank email finds what a client owes, a person decides what is not certain, and a payment is put right without touching the crew's pay.
set timezone to 'America/Toronto';
select test.suite('e-transfer match');
\ir _jobs.psql
update app.staff set owner = true where id = test.id('staff:ja');
create function pg_temp.sent(p_code text, p_to text) returns integer language sql as $$ select count(*)::integer from app.notification_outbox where template = p_code and to_address = p_to and status = 'queued' $$;
create function pg_temp.take(p_ref text, p_cents integer, p_from text, p_memo text, p_bank text, p jsonb default '{}') returns text language sql as $$
  select pg_temp.sv('bank_receipt_take', jsonb_build_object('ref', p_ref, 'amount_cents', p_cents, 'sender_name', p_from, 'memo', p_memo, 'bank_reference', p_bank, 'sent_at', now(), 'verified', true, 'deposited', true) || p) #>> '{}' $$;
create function pg_temp.num(p uuid) returns text language sql as $$ select job_number from public.cleanguys_jobs where id = p $$;
create function pg_temp.st(p uuid) returns text language sql as $$ select j.status || '/' || coalesce((select string_agg(i.status || ' ' || round(i.amount_cad, 2), ',' order by i.created_at) from public.cleanguys_invoices i where i.job_id = j.id), 'none') || '/' || (app.job_money(j.id) ->> 'balance_cents') from public.cleanguys_jobs j where j.id = p $$;
-- a finished job with its invoice out: $847.50 is open
create function pg_temp.due(p_email text, p_name text) returns uuid language plpgsql as $$
declare v uuid := pg_temp.booked(p_email, 10);
begin
  update public.cleanguys_customers set name = p_name where email = p_email; update public.cleanguys_quotes set customer_name = p_name where job_id = v;
  update public.cleanguys_jobs set status = 'completed' where id = v;
  perform pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', v));
  return v;
end $$;
-- a signed quote whose $282.50 deposit is not paid
create function pg_temp.dep(p_email text, p_name text) returns uuid language plpgsql as $$
declare r jsonb; q jsonb;
begin
  r := public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', p_email, 'name', p_name, 'phone', '+14165550143', 'city', 'Ajax'));
  q := pg_temp.d('js', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = r ->> 'number')));
  perform pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', q ->> 'id', 'lines', '[{"label":"Gutter cleaning","unit":"1000"}]'::jsonb));
  perform pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', q ->> 'id'));
  update public.cleanguys_quotes set signed_at = now(), chosen_date = (now() at time zone 'America/Toronto')::date + 12 where id = (q ->> 'id')::uuid;
  return (q ->> 'id')::uuid;
end $$;
create function pg_temp.settle(p_ref text, p_item text) returns jsonb language sql as $$ select pg_temp.d('jf', 'staff_do', 'bank_receipt_settle', jsonb_build_object('id', (select id from app.bank_receipt where ref = p_ref), 'do', 'record', 'item', p_item)) $$;
create temp table s as select pg_temp.due('em1@example.test', 'Tara Vance') as a, pg_temp.due('em2@example.test', 'Omar Quill') as b, pg_temp.due('em3@example.test', 'Ines Roth') as c, pg_temp.due('em4@example.test', 'Hugo Lamb') as d, pg_temp.dep('em5@example.test', 'Dora Flint') as q1, pg_temp.dep('em6@example.test', 'Emil Gray') as q2;
create function pg_temp.inv(p uuid) returns text language sql as $$ select number from public.cleanguys_invoices where job_id = p order by created_at desc limit 1 $$;
create function pg_temp.item(p uuid) returns text language sql as $$ select 'invoice:' || id from public.cleanguys_invoices where job_id = p order by created_at desc limit 1 $$;

-- ---- the numbers in a message
select test.eq('a job and its own invoice are one number', app._bank_numbers('for ' || pg_temp.num(a) || ' / ' || pg_temp.inv(a)), array[replace(pg_temp.num(a), '-', '')]) from s;
select test.eq('written with spaces or small letters', app._bank_numbers(lower(replace(pg_temp.num(a), '-', ' '))), array[replace(pg_temp.num(a), '-', '')]) from s;
select test.eq('a house number is no job number', app._bank_numbers('12345 Main Street, j 5001'), '{}'::text[]);

-- ---- nothing is recorded by itself until an owner turns it on
select test.eq('it ships off', (select by_itself from app.bank_receipt_setting), false);
select test.eq('off: it waits', pg_temp.take('em-1', 84750, 'Tara Vance', pg_temp.num(a), 'EMREF0001'), 'new') from s;
update app.bank_receipt set received_at = now() - interval '30 minutes' where ref = 'em-1';
select pg_temp.sv('job_bank_receipts'); select pg_temp.sv('job_bank_receipts');
select test.eq('it waits as one To do of Finance that opens Payments', (select string_agg(role || ' ' || replace(url, split_part(source, ':', 2), 'the payment'), ',') from app.todo where kind = 'bank_receipt' and done_at is null), 'finance /staff/payments?on=the payment');
select test.eq('Finance sees the job it is for', pg_temp.d('jf', 'staff_read', 'bank_receipts') #>> '{waiting,0,number}', pg_temp.num(a)) from s;
select test.throws('Sales does not read the bank emails', $$select pg_temp.d('js', 'staff_read', 'bank_receipts')$$, 'Your role does not include this');
select test.throws('Finance does not turn it on', $$select pg_temp.d('jf', 'staff_do', 'bank_receipt_switch', '{"on":true}')$$, 'Only an owner changes this.');
select test.throws('the same money typed by hand is stopped', format($$select pg_temp.d('jf', 'staff_do', 'payment_manual', '{"job_id":"%s","amount":"847.50","method":"etransfer"}')$$, (select a from s)), 'A bank email about $847.50 that may be this money waits on Payments. Record it there. If this is another one, tick "Record it anyway".');
select test.throws('the client is not told to send it again while it waits', format($$select pg_temp.d('jf', 'staff_do', 'etransfer_declined', '{"job_id":"%s","reason":"The answer was wrong"}')$$, (select a from s)), 'waits on Payments. Settle that one first, so the client does not pay twice.');
select pg_temp.settle('em-1', pg_temp.item(a)) from s;
select test.eq('a person records it: the invoice and the job are paid', pg_temp.st(a), 'paid/paid 847.50/0') from s;
select test.ok('with its bank reference and who did it', exists (select 1 from app.payment y, s where y.reference = pg_temp.inv(a) and y.bank_reference = 'EMREF0001' and y.method = 'etransfer' and y.recorded_by = test.id('staff:jf')));
select test.ok('the receipt says how the money came in', exists (select 1 from app.notification_outbox where template = 'client_payment_receipt' and to_address = 'em1@example.test' and vars ->> 'what' = 'Payment by e-transfer' and vars ->> 'amount' = '$847.50'));
select test.eq('its To do is closed', (select count(*)::integer from app.todo where kind = 'bank_receipt' and done_at is null), 0);

-- ---- on: only what is certain
select pg_temp.d('ja', 'staff_do', 'bank_receipt_switch', '{"on":true}');
select test.eq('the number and the amount', pg_temp.take('em-2', 84750, 'A Cousin', 'Invoice ' || pg_temp.inv(b), 'EMREF0002'), 'recorded') from s;
select test.eq('the job is paid', pg_temp.st(b), 'paid/paid 847.50/0') from s;
select test.ok('nobody is named as the one who recorded it', exists (select 1 from app.payment where bank_reference = 'EMREF0002' and recorded_by is null));
select test.eq('the same email again changes nothing', pg_temp.take('em-2', 84750, 'A Cousin', 'Invoice ' || pg_temp.inv(b), 'EMREF0002'), 'repeat') from s;
select test.eq('not proven: a person', pg_temp.take('em-3', 84750, 'Ines Roth', pg_temp.num(c), 'EMREF0003', '{"verified":false}'), 'new') from s;
select pg_temp.d('jf', 'staff_do', 'bank_receipt_settle', jsonb_build_object('id', (select id from app.bank_receipt where ref = 'em-3'), 'do', 'ignore', 'note', 'Not in the bank'));
select test.eq('another number than we know: a person', pg_temp.take('em-4', 84750, 'Ines Roth', 'CG-J-99999', 'EMREF0004'), 'new');
select test.eq('more than is open: a person', pg_temp.take('em-5', 90000, 'Ines Roth', pg_temp.num(c), 'EMREF0005'), 'new') from s;
update app.bank_receipt set status = 'ignored', how = 'by a person', settled_at = now(), note = 'test' where ref in ('em-4', 'em-5');

-- ---- a deposit
select test.eq('the deposit of a signed quote is owed, by the client''s full name', pg_temp.take('em-6', 28250, 'Dora Flint', null, 'EMREF0006'), 'recorded');
select test.eq('the quote is booked', (select (q.deposit_paid_at is not null) || ' ' || q.status || ' ' || (q.job_id is not null) from public.cleanguys_quotes q, s where q.id = s.q1), 'true accepted true');
select test.eq('and its receipt is sent', pg_temp.sent('client_payment_receipt', 'em5@example.test'), 1);
select test.ok('Finance sees the deposit that is still open', exists (select 1 from jsonb_array_elements(pg_temp.d('jf', 'staff_read', 'bank_receipts') -> 'said') x, s where x ->> 'quote_id' = s.q2::text and x ->> 'cents' = '28250' and x ->> 'said_at' is null));
create temp table tok as select view_token::text as t, number as n from public.cleanguys_quotes, s where id = s.q2;
select pg_temp.sv('deposit_begin', jsonb_build_object('token', t, 'token_sha256', pg_temp.sha('em6'))) from tok;
select pg_temp.sv('etransfer_sent', jsonb_build_object('token_sha256', pg_temp.sha('em6')));
select test.eq('"I sent it" opens Payments for a deposit', (select url from app.todo, tok where source = 'etransfer:' || n and done_at is null), (select '/staff/payments?on=' || n from tok));
select test.ok('no reminder and no expiry while Finance looks', (select app.deposit_started(n) from tok));
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('quote_id', q2, 'amount', '100', 'method', 'etransfer')) from s;
select test.ok('a part payment closes "I sent it" and the rest stays open', (select not app.etransfer_told(array[n]) and app.payreq_due(n) = 18250 and (pg_temp.sv('quote_view', jsonb_build_object('token', t)) ->> 'deposit_left_cents') = '18250' from tok));
select test.throws('not more than is open', format($$select pg_temp.d('jf', 'staff_do', 'payment_manual', '{"quote_id":"%s","amount":"282.50","method":"etransfer"}')$$, (select q2 from s)), 'Only $182.50 is open on');
select test.throws('a decline needs its reason', format($$select pg_temp.d('jf', 'staff_do', 'etransfer_declined', '{"ref":"%s","reason":"no"}')$$, (select n from tok)), 'Say what went wrong. The client reads it.');
select pg_temp.d('jf', 'staff_do', 'etransfer_declined', jsonb_build_object('ref', n, 'reason', 'The security answer was wrong.')) from tok;
select test.ok('the client hears why, and what is left, with the page to pay on', exists (select 1 from app.notification_outbox, tok where template = 'client_etransfer_declined' and to_address = 'em6@example.test' and vars ->> 'reason' = 'The security answer was wrong.' and vars ->> 'amount' = '$182.50' and vars ->> 'pay_url' like '%/q/' || t));
select test.throws('once, not twice', format($$select pg_temp.d('jf', 'staff_do', 'etransfer_declined', '{"ref":"%s","reason":"The answer was wrong"}')$$, (select n from tok)), 'The client was just told. Wait ten minutes');
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('quote_id', q2, 'amount', '182.50', 'method', 'etransfer')) from s;
select test.ok('the rest books it', (select job_id is not null and deposit_paid_at is not null from public.cleanguys_quotes, s where id = s.q2));
select test.throws('nothing is open, nothing is declined', format($$select pg_temp.d('jf', 'staff_do', 'etransfer_declined', '{"ref":"%s","reason":"The answer was wrong"}')$$, (select n from tok)), 'Nothing is open to pay on');

-- ---- put right: taken back
create temp table crew as select pg_temp.company('emc') as f;
insert into app.sub_payout (job_id, fleet_id, gross_cents, payout_cents, kept_cents, rule) select s.b, crew.f, 100000, 70000, 30000, 'margin' from s, crew;
update public.cleanguys_jobs set fleet_id = f, fleet_payout_cad = 700 from s, crew where id = s.b;
create temp table before as select to_jsonb(x) as p, (select updated_at from public.cleanguys_jobs where id = s.b) as u from app.sub_payout x, s where x.job_id = s.b;
select pg_temp.sv('job_ledger', '{"no_statement":true}');
select app.ledger_sweep('{"no_statement":true}');
update public.cleanguys_invoices set due_date = current_date - 30 from s where job_id = s.b;
create temp table pb as select id from app.payment where bank_reference = 'EMREF0002';
select test.throws('the amount of a bank email stays', format($$select pg_temp.d('jf', 'staff_do', 'payment_fix', '{"payment_id":"%s","amount":"800","reason":"typed wrong"}')$$, (select id from pb)), 'This amount comes from the bank email, so it is right.');
select test.throws('a reason is needed', format($$select pg_temp.d('jf', 'staff_do', 'payment_fix', '{"payment_id":"%s"}')$$, (select id from pb)), 'Say why it is put right.');
select test.throws('Dispatch does not put payments right', format($$select pg_temp.d('jd', 'staff_do', 'payment_fix', '{"payment_id":"%s","reason":"wrong job"}')$$, (select id from pb)), 'Your role does not include this');
select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', id, 'reason', 'It was for another client.')) from pb;
select test.eq('the invoice is open again and the job owes again', pg_temp.st(b), 'invoiced/sent 847.50/84750') from s;
select test.ok('the client''s list shows it', (select pg_temp.sv('invoice_view', jsonb_build_object('token', i.view_token)) ->> 'left_cents' = '84750' and app.client_owed('em2@example.test') #>> '{0,cents}' = '84750' from public.cleanguys_invoices i, s where i.job_id = s.b));
select test.ok('the bank match finds it again', exists (select 1 from app._bank_owed() o, s where o.item = pg_temp.item(s.b) and o.owed_cents = 84750));
select test.ok('the reminders count from today', (select i.due_date = (now() at time zone 'America/Toronto')::date + app.setting_int('invoice_due_days', 14) and i.reminder_count = 0 from public.cleanguys_invoices i, s where i.job_id = s.b));
select test.ok('the old payment stays, marked taken back', (select y.status = 'canceled' and y.error = 'Taken back: It was for another client.' from app.payment y, pb where y.id = pb.id));
select test.ok('the client does not see it in the payments', not exists (select 1 from s, jsonb_array_elements(app.job_money_client(s.b) -> 'payments') x, pb where x ->> 'id' = pb.id::text));
select test.eq('the bank email is closed, and can be opened by nobody by itself', (select status || ' ' || coalesce(payer_of, 'none') from app.bank_receipt where ref = 'em-2'), 'ignored none');
select test.ok('the client is told, with what is open', exists (select 1 from app.notification_outbox where template = 'client_payment_corrected' and to_address = 'em2@example.test' and vars ->> 'amount' = '$847.50' and vars ->> 'left' = '$847.50' and vars ->> 'pay_url' like '%/invoice/%'));
select test.eq('the books are turned round', (select coalesce(sum(l.debit_cents - l.credit_cents) filter (where l.account_code = '1010'), 0)::integer from app.journal j join app.journal_line l on l.journal_id = j.id, pb where j.source_key in ('pay:' || pb.id, 'payback:' || pb.id)), 0);
select test.eq('both entries are there', (select count(*)::integer from app.journal, pb where source_key in ('pay:' || pb.id, 'payback:' || pb.id)), 2);
select test.ok('the crew''s pay is the same', (select to_jsonb(x) = before.p from app.sub_payout x, s, before where x.job_id = s.b));
select test.ok('the crew''s month is the same', (select j.updated_at = before.u from public.cleanguys_jobs j, s, before where j.id = s.b));
select test.eq('Finance is asked to look at it once', (select count(*)::integer from app.todo, s where source = 'crew_pay_look:' || s.b and role = 'finance' and url like '/staff/payouts?on=%' and done_at is null), 1);
select test.throws('it is taken back once', format($$select pg_temp.d('jf', 'staff_do', 'payment_fix', '{"payment_id":"%s","reason":"wrong again"}')$$, (select id from pb)), 'This payment was taken back already.');
select pg_temp.sv('job_balance_chase');
select test.eq('no reminder goes today', pg_temp.sent('client_balance_overdue', 'em2@example.test'), 0);

-- ---- put right: moved, and the known payer with it
select pg_temp.d('ja', 'staff_do', 'bank_receipt_switch', '{"on":false}');
create temp table pa as select id from app.payment where bank_reference = 'EMREF0001';
select test.throws('a form that changes the amount without one never takes the payment back', format($$select pg_temp.d('jf', 'staff_do', 'payment_fix', '{"payment_id":"%s","do":"amount","amount":"","reason":"typed wrong"}')$$, (select id from pa)), 'Enter the right amount, in dollars.');
select test.throws('a move needs a number', format($$select pg_temp.d('jf', 'staff_do', 'payment_fix', '{"payment_id":"%s","do":"move","to":" ","reason":"wrong job"}')$$, (select id from pa)), 'Write the job, invoice or quote number it belongs to.');
select test.throws('a form says what to do', format($$select pg_temp.d('jf', 'staff_do', 'payment_fix', '{"payment_id":"%s","do":"","reason":"wrong job"}')$$, (select id from pa)), 'Choose what to do.');
select test.throws('no such number', format($$select pg_temp.d('jf', 'staff_do', 'payment_fix', '{"payment_id":"%s","to":"CG-J-1","reason":"wrong job"}')$$, (select id from pa)), 'There is no job, invoice or quote CG-J-1.');
select test.throws('not onto its own job', format($$select pg_temp.d('jf', 'staff_do', 'payment_fix', '{"payment_id":"%s","to":"%s","reason":"wrong job"}')$$, (select id from pa), (select pg_temp.num(a) from s)), 'already.');
select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', pa.id, 'to', lower(pg_temp.num(s.c)), 'reason', 'It was for the other job.')) from pa, s;
select test.eq('the right job is paid', pg_temp.st(c), 'paid/paid 847.50/0') from s;
select test.eq('the wrong one owes again', pg_temp.st(a), 'invoiced/sent 847.50/84750') from s;
select test.ok('the bank reference, the email and the known payer go along', exists (select 1 from app.bank_receipt b join app.payment y on y.id::text = b.payment_ref, s where b.ref = 'em-1' and b.status = 'recorded' and y.bank_reference = 'EMREF0001' and y.reference = pg_temp.inv(s.c) and b.payer_of = app._bank_name('Ines Roth')));
select test.throws('it cannot be typed again on that job', format($$select pg_temp.d('jf', 'staff_do', 'payment_manual', '{"job_id":"%s","amount":"847.50","method":"etransfer"}')$$, (select c from s)), 'An e-Transfer of $847.50 is on');
select test.ok('both clients are told', pg_temp.sent('client_payment_corrected', 'em1@example.test') = 1 and pg_temp.sent('client_payment_receipt', 'em3@example.test') = 2);

-- ---- put right: another amount
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', d, 'amount', '847.50', 'method', 'cash')) from s;
create temp table pd as select y.id from app.payment y, s where y.reference = pg_temp.inv(s.d) and y.kind = 'manual';
select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', id, 'amount', '800', 'reason', 'The client gave 800.')) from pd;
select test.eq('the difference is open on the same invoice', pg_temp.st(d) || '/' || (select app.invoice_left(i) from public.cleanguys_invoices i where i.job_id = s.d), 'invoiced/sent 847.50/4750/4750') from s;
select test.eq('the day it came in stays', (select count(*)::integer from app.payment y, s where y.reference = pg_temp.inv(s.d) and y.status = 'succeeded' and y.amount_cents = 80000 and y.created_at = (select created_at from app.payment, pd where app.payment.id = pd.id)), 1);
select test.throws('more than is open needs the tick', format($$select pg_temp.d('jf', 'staff_do', 'payment_fix', '{"payment_id":"%s","amount":"900","reason":"The client gave 900"}')$$, (select y.id from app.payment y, s where y.reference = pg_temp.inv(s.d) and y.status = 'succeeded')), 'more is open on');
select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', y.id, 'amount', '847.50', 'reason', 'It was right after all.')) from app.payment y, s where y.reference = pg_temp.inv(s.d) and y.status = 'succeeded';
select test.eq('put right again, the job is paid', pg_temp.st(d), 'paid/paid 847.50/0') from s;
select test.eq('the history keeps both', (select count(*)::integer from app.payment_fix f, s where f.job_id = s.d), 2);

-- ---- put right: the deposit of a booked job
create temp table dq as select q.id, q.number, q.view_token::text as t, q.job_id, y.id as pay from public.cleanguys_quotes q join s on s.q1 = q.id join app.payment y on y.reference = q.number;
select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', pay, 'reason', 'It was another client''s.')) from dq;
select test.ok('the job stays booked and the deposit is owed again', (select q.deposit_paid_at is null and q.status = 'accepted' and j.status <> 'cancelled' and app.deposit_back(q) from public.cleanguys_quotes q join dq on dq.id = q.id join public.cleanguys_jobs j on j.id = q.job_id));
select test.eq('the client''s list asks for it', app.client_owed('em5@example.test') #>> '{0,cents}', '28250');
select test.eq('the page can take it again', pg_temp.sv('deposit_begin', jsonb_build_object('token', t, 'token_sha256', pg_temp.sha('em5b'))) ->> 'amount_cents', '28250') from dq;
select test.eq('and the bank match knows the deposit as a part', (select o.owed_cents || ' ' || o.parts[1] from app._bank_owed() o, dq where o.item = 'job:' || dq.job_id), '113000 28250');
select pg_temp.d('ja', 'staff_do', 'bank_receipt_switch', '{"on":true}');
select test.eq('the right one records it', pg_temp.take('em-7', 28250, 'Dora Flint', (select number from dq), 'EMREF0007'), 'recorded');
select test.ok('the deposit is paid again', (select q.deposit_paid_at is not null from public.cleanguys_quotes q join dq on dq.id = q.id));

-- ---- paid on the job before there was an invoice
create temp table ni as select pg_temp.booked('em7@example.test', 10) as j;
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', j, 'amount', '847.50', 'method', 'bank')) from ni;
update public.cleanguys_jobs set status = 'completed' from ni where id = j;
select app.gift_job_paid(j) from ni;
select test.eq('it is paid with no invoice', pg_temp.st(j), 'paid/none/0') from ni;
select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', y.id, 'reason', 'The bank sent it back.')) from ni join app.payment y on y.reference = pg_temp.num(ni.j);
select test.eq('taken back: an invoice carries what is open', pg_temp.st(j), 'invoiced/sent 847.50/84750') from ni;
select test.ok('with one email, the one about the correction', (select pg_temp.sent('client_invoice_ready', 'em7@example.test') = 0 and pg_temp.sent('client_payment_corrected', 'em7@example.test') = 1));

-- ---- two open records of one person go to a person
create temp table two as select pg_temp.due('em8@example.test', 'Pia Stone') as x, pg_temp.due('em9@example.test', 'Pia Stone') as y;
select test.eq('no number, two that fit: a person', pg_temp.take('em-8', 84750, 'Pia Stone', null, 'EMREF0008'), 'new');

-- ---- what the client wrote
insert into public.cleanguys_messages (job_id, sender_type, sender_email, message) select x, 'customer', 'em8@example.test', 'I sent $847.50 today' from two;
insert into public.cleanguys_messages (job_id, sender_type, sender_email, message) select x, 'admin', 'staff', 'Thank you' from two;
select test.eq('the client''s words, ours apart', (select count(*) filter (where not w.mine) || ' ' || count(*) filter (where w.mine) from two, app._bank_words('job:' || two.x, now() - interval '1 day', now() + interval '1 minute') w), '1 1');
-- told: no reminder for three days, then it goes on
update public.cleanguys_invoices set due_date = current_date - 3 from two where job_id = two.x;
insert into app.todo (title, source, kind, role, url) select 'Check the bank', 'etransfer:' || pg_temp.inv(x), 'etransfer_sent', 'finance', '/staff/payments' from two;
select pg_temp.sv('job_balance_chase');
select test.eq('nobody is chased while Finance looks', pg_temp.sent('client_balance_overdue', 'em8@example.test'), 0);
update app.todo set created_at = now() - interval '4 days' from two where source = 'etransfer:' || pg_temp.inv(x);
select pg_temp.sv('job_balance_chase');
select test.eq('after three days the reminder goes', pg_temp.sent('client_balance_overdue', 'em8@example.test'), 1);

-- ---- two open invoices on one job: the one that is named gets the money
update app.bank_receipt set status = 'ignored', how = 'by a person', settled_at = now(), note = 'test' where status = 'new';
create function pg_temp.split(p uuid) returns void language plpgsql as $$ begin -- $500.00 on the first, $347.50 on a newer one
  update public.cleanguys_invoices set amount_cad = 500 where job_id = p;
  insert into public.cleanguys_invoices (job_id, customer_email, amount_cad, status, due_date, kind) select id, customer_email, 347.50, 'sent', current_date + 14, 'extra' from public.cleanguys_jobs where id = p;
  update public.cleanguys_invoices set created_at = now() - interval '2 days' where job_id = p and amount_cad = 500; end $$;
create function pg_temp.of(p uuid, p_amount numeric) returns public.cleanguys_invoices language sql as $$ select * from public.cleanguys_invoices where job_id = p and amount_cad = p_amount $$;
create temp table iv as select pg_temp.due('iv1@example.test', 'Vera Long') as a, pg_temp.due('iv2@example.test', 'Karl Short') as b, pg_temp.due('iv3@example.test', 'Lena Wide') as c;
select pg_temp.split(a), pg_temp.split(b), pg_temp.split(c) from iv;
insert into app.todo (title, source, kind, role, url, job_id) select 'Check the bank', 'etransfer:' || n, 'etransfer_sent', 'finance', '/staff/payments', a from iv, lateral (values ((pg_temp.of(a, 500)).number), ((pg_temp.of(a, 347.50)).number)) v(n);
select pg_temp.take('iv-1', 50000, 'Vera Long', null, 'IVREF0001', '{"verified":false}');
select pg_temp.settle('iv-1', 'invoice:' || (pg_temp.of(a, 500)).id) from iv;
select test.eq('a bank email pays the invoice that was chosen, not the newest', pg_temp.st(a), 'invoiced/paid 500.00,sent 347.50/34750') from iv;
select test.ok('"I sent it" of the other invoice stays', (select not app.etransfer_told(array[(pg_temp.of(a, 500)).number]) and app.etransfer_told(array[(pg_temp.of(a, 347.50)).number]) from iv));
select test.ok('Payments knows which invoice each line is', exists (select 1 from jsonb_array_elements(pg_temp.d('jf', 'staff_read', 'bank_receipts') -> 'said') x, iv where x ->> 'invoice_id' = (pg_temp.of(iv.a, 347.50)).id::text));
select test.throws('a paid invoice takes nothing more', format($$select pg_temp.d('jf', 'staff_do', 'payment_manual', '{"job_id":"%s","invoice_id":"%s","amount":"10","method":"cash"}')$$, a, (pg_temp.of(a, 500)).id), 'That invoice has nothing open. Load the page again.') from iv;
select test.throws('an invoice of another job is refused', format($$select pg_temp.d('jf', 'staff_do', 'payment_manual', '{"job_id":"%s","invoice_id":"%s","amount":"10","method":"cash"}')$$, a, (pg_temp.of(b, 500)).id), 'That invoice has nothing open. Load the page again.') from iv;
create temp table ivp as select y.id from app.payment y where y.bank_reference = 'IVREF0001';
select test.throws('a move to a job with two open asks which', format($$select pg_temp.d('jf', 'staff_do', 'payment_fix', '{"payment_id":"%s","do":"move","to":"%s","reason":"wrong job"}')$$, (select id from ivp), pg_temp.num(b)), 'has more than one open invoice. Write the invoice number.') from iv;
select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', ivp.id, 'do', 'move', 'to', (pg_temp.of(b, 500)).number, 'reason', 'It was for the other client.')) from ivp, iv;
select test.eq('it is on the invoice that was written', pg_temp.st(b), 'invoiced/paid 500.00,sent 347.50/34750') from iv;
select test.ok('the email shows what is open on the invoice it came from', (select vars ->> 'left' = '$500.00' and vars ->> 'pay_url' like '%/invoice/' || (pg_temp.of(iv.a, 500)).view_token from app.notification_outbox, iv where template = 'client_payment_corrected' and to_address = 'iv1@example.test'));
select test.throws('a paid invoice is no place to move to', format($$select pg_temp.d('jf', 'staff_do', 'payment_fix', '{"payment_id":"%s","do":"move","to":"%s","reason":"wrong job"}')$$, (select y.id from app.payment y where y.reference = pg_temp.inv(s.d) and y.status = 'succeeded'), (pg_temp.of(iv.b, 500)).number), 'Nothing is open to pay on') from iv, s;
select test.throws('a decline with two open and nothing said asks which', format($$select pg_temp.d('jf', 'staff_do', 'etransfer_declined', '{"job_id":"%s","reason":"The answer was wrong"}')$$, c), 'has more than one open invoice. Choose the one the e-Transfer was for.') from iv;
insert into app.todo (title, source, kind, role, url) select 'Check the bank', 'etransfer:' || (pg_temp.of(c, 500)).number, 'etransfer_sent', 'finance', '/staff/payments' from iv;
select pg_temp.d('jf', 'staff_do', 'etransfer_declined', jsonb_build_object('job_id', c, 'reason', 'The answer was wrong.')) from iv;
select test.ok('the one the client said is sent', (select vars ->> 'amount' = '$500.00' and vars ->> 'pay_url' like '%/invoice/' || (pg_temp.of(iv.c, 500)).view_token from app.notification_outbox, iv where template = 'client_etransfer_declined' and to_address = 'iv3@example.test'));
select pg_temp.d('jf', 'staff_do', 'etransfer_declined', jsonb_build_object('job_id', c, 'ref', (pg_temp.of(c, 347.50)).number, 'reason', 'The answer was wrong.')) from iv;
select test.ok('or the one that is named', exists (select 1 from app.notification_outbox, iv where template = 'client_etransfer_declined' and to_address = 'iv3@example.test' and vars ->> 'amount' = '$347.50' and vars ->> 'pay_url' like '%/invoice/' || (pg_temp.of(iv.c, 347.50)).view_token));

-- ---- a deposit in two kinds of money
create or replace function app.hour_between(p_from integer, p_until integer) returns boolean language sql stable as $$ select true $$;
create temp table de as select n, pg_temp.dep('de' || n || '@example.test', 'Dee ' || (array['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'])[n]) as id from generate_series(1, 9) n;
create function pg_temp.dq(p_n integer) returns public.cleanguys_quotes language sql as $$ select q.* from public.cleanguys_quotes q join de on de.id = q.id where de.n = p_n $$;
create function pg_temp.hand(p_n integer, p_amount text) returns jsonb language sql as $$ select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('quote_id', (select id from de where n = p_n), 'amount', p_amount, 'method', 'etransfer')) $$;
create function pg_temp.back(p_n integer, p_do text) returns jsonb language sql as $$ select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', (select y.id from app.payment y where y.reference = (pg_temp.dq(p_n)).number and y.kind = 'manual' and y.method = 'etransfer' and y.status = 'succeeded'), 'do', p_do, 'reason', 'Put right in the test.')) $$;
-- part by e-Transfer, the rest by card; then the e-Transfer turns out wrong
select pg_temp.hand(1, '100');
select pg_temp.sv('deposit_begin', jsonb_build_object('token', (pg_temp.dq(1)).view_token, 'token_sha256', pg_temp.sha('de1')));
select pg_temp.pay((pg_temp.dq(1)).number);
select test.ok('the two together book it', (pg_temp.dq(1)).job_id is not null);
select pg_temp.back(1, 'take_back');
select test.eq('the card part still counts: only the rest is asked for again', app.payreq_due((pg_temp.dq(1)).number), 10000);
select test.ok('the quote page says the same', pg_temp.sv('quote_view', jsonb_build_object('token', (pg_temp.dq(1)).view_token)) ->> 'deposit_left_cents' = '10000');
-- part by e-Transfer, the rest by gift card
select pg_temp.d('ja', 'staff_do', 'gift_free', '{"amount":"500","to_email":"de-gift@example.test","reason":"Test"}') ->> 'number' as g \gset
select code as gc from app.gift_card where number = :'g' \gset
update public.cleanguys_quotes set deposit_cents = 90000 where id = (pg_temp.dq(2)).id;
select pg_temp.hand(2, '800');
select test.throws('a gift card never takes more than is left of the price', format($$select public.server('gift_use', jsonb_build_object('on', 'quote', 'token', %L, 'code', %L, 'amount', '500'))$$, (pg_temp.dq(2)).view_token, :'gc'), 'You can use up to $330.00 here.');
select public.server('gift_use', jsonb_build_object('on', 'quote', 'token', (pg_temp.dq(2)).view_token, 'code', :'gc', 'amount', '100'));
select test.ok('an e-Transfer and a gift card that cover the deposit book the job', (pg_temp.dq(2)).job_id is not null and (pg_temp.dq(2)).deposit_paid_at is not null);
-- paid before it is signed again: signing books it
select pg_temp.hand(3, '100');
update public.cleanguys_quotes set signed_at = null, deposit_cents = 10000, sign_request_id = null where id = (pg_temp.dq(3)).id;
update public.cleanguys_quotes set signed_at = now() where id = (pg_temp.dq(3)).id;
select test.throws('a covered deposit is not charged again', format($$select public.server('deposit_begin', jsonb_build_object('token', %L, 'token_sha256', pg_temp.sha('de3')))$$, (pg_temp.dq(3)).view_token), 'What you paid covers the deposit. Call or email us and we book your day.');
update public.cleanguys_quotes set signed_at = null where id = (pg_temp.dq(3)).id;
with sr as (insert into app.sign_request select (jsonb_populate_record(x, jsonb_build_object('id', gen_random_uuid(), 'token_sha256', pg_temp.sha('de3s'), 'subject', 'quote:' || (pg_temp.dq(3)).id, 'status', 'open', 'signed_at', null))).* from app.sign_request x limit 1 returning id)
update public.cleanguys_quotes set sign_request_id = sr.id from sr where cleanguys_quotes.id = (pg_temp.dq(3)).id;
update app.sign_request set status = 'signed' where token_sha256 = pg_temp.sha('de3s');
select test.ok('signing a quote whose deposit is in books it', (pg_temp.dq(3)).job_id is not null);

-- ---- part of a deposit, and the quote runs past its day
select pg_temp.hand(4, '100');
update public.cleanguys_quotes set expires_at = now() - interval '1 hour' where id = (pg_temp.dq(4)).id;
select pg_temp.sv('job_quote_followups');
select test.ok('it stays open, with no end day', (select v ->> 'open' = 'true' and v ->> 'expires_at' is null and v ->> 'status' = 'sent' from pg_temp.sv('quote_view', jsonb_build_object('token', (pg_temp.dq(4)).view_token)) v));
select test.eq('the client''s list still asks for the rest', app.client_owed('de4@example.test') #>> '{0,cents}', '18250');
select test.eq('and it can be paid', pg_temp.sv('deposit_begin', jsonb_build_object('token', (pg_temp.dq(4)).view_token, 'token_sha256', pg_temp.sha('de4'))) ->> 'amount_cents', '18250');
select test.eq('no reminder on the same day', pg_temp.sent('client_deposit_waiting', 'de4@example.test'), 0);
update app.payment set updated_at = now() - interval '21 hours' where reference = (pg_temp.dq(4)).number;
select pg_temp.sv('job_quote_followups'); select pg_temp.sv('job_quote_followups');
select test.ok('a day later: once, for the rest', (select count(*) = 1 and bool_and(vars ->> 'deposit' = '$182.50' and vars ->> 'paid' = '$100.00' and not vars ? 'valid_until') from app.notification_outbox where template = 'client_deposit_waiting' and to_address = 'de4@example.test'));
update app.payment set updated_at = now() - interval '5 days' where reference = (pg_temp.dq(4)).number;
select pg_temp.sv('job_quote_followups'); select pg_temp.sv('job_quote_followups');
select test.eq('and once more', pg_temp.sent('client_deposit_waiting', 'de4@example.test'), 2);
update app.payment set updated_at = now() - interval '8 days' where reference = (pg_temp.dq(4)).number;
select pg_temp.sv('job_quote_followups'); select pg_temp.sv('job_quote_followups');
select test.eq('then Finance, once, and no third email', (select count(*) || ' ' || max(role) || ' ' || max(url) || ' ' || pg_temp.sent('client_deposit_waiting', 'de4@example.test') from app.todo where source like 'deposit_part:' || (pg_temp.dq(4)).id || ':%' and done_at is null), '1 finance /staff/payments?on=' || (pg_temp.dq(4)).number || ' 2');
select pg_temp.hand(4, '182.50');
select test.ok('the rest books it and closes the To do', (pg_temp.dq(4)).job_id is not null and not exists (select 1 from app.todo where kind = 'deposit_part' and done_at is null and source like 'deposit_part:' || (pg_temp.dq(4)).id || ':%'));

-- ---- a quote that ends with part of its deposit paid
select pg_temp.hand(5, '100'); select pg_temp.hand(6, '100');
select pg_temp.d('js', 'staff_do', 'quote_withdraw', jsonb_build_object('id', (pg_temp.dq(5)).id, 'reason', 'We cannot come'));
select pg_temp.sv('quote_decline', jsonb_build_object('token', (pg_temp.dq(6)).view_token, 'reason', 'Changed my mind'));
select test.eq('Finance has to give it back or move it', (select string_agg(title || ' ' || role, ', ' order by title) from app.todo where kind = 'deposit_give_back' and done_at is null), 'Give back or move $100.00: quote ' || (pg_temp.dq(5)).number || ' was taken back finance, Give back or move $100.00: quote ' || (pg_temp.dq(6)).number || ' was declined finance');
select test.eq('Payments shows both', (select count(*)::integer from jsonb_array_elements(pg_temp.d('jf', 'staff_read', 'bank_receipts') -> 'loose') x where x ->> 'reference' in ((pg_temp.dq(5)).number, (pg_temp.dq(6)).number)), 2);
select pg_temp.back(5, 'gave_back');
select test.ok('given back: the email says so, with nothing to pay and no page', (select vars ->> 'kind' = 'gave_back' and not vars ? 'left' and not vars ? 'pay_url' from app.notification_outbox where template = 'client_payment_corrected' and to_address = 'de5@example.test'));
select pg_temp.back(6, 'take_back');
select test.ok('a payment that was never there, on a closed quote: no amount and no page either', (select not vars ? 'left' and not vars ? 'pay_url' from app.notification_outbox where template = 'client_payment_corrected' and to_address = 'de6@example.test'));
select test.eq('both To dos are closed', (select count(*)::integer from app.todo where kind = 'deposit_give_back' and done_at is null), 0);
select test.throws('money on a job is given back from the job', format($$select pg_temp.d('jf', 'staff_do', 'payment_fix', '{"payment_id":"%s","do":"gave_back","reason":"wrong job"}')$$, y.id), 'Give money back from the job.') from app.payment y where y.reference = (pg_temp.dq(4)).number and y.status = 'succeeded' limit 1;
select pg_temp.hand(7, '100'); select pg_temp.back(7, 'take_back');
select test.ok('on an open quote the email still says what is left, with the page', (select vars ->> 'left' = '$282.50' and vars ->> 'pay_url' like '%/q/%' from app.notification_outbox where template = 'client_payment_corrected' and to_address = 'de7@example.test'));

-- ---- "I sent it" on a quote past its day
select pg_temp.sv('deposit_begin', jsonb_build_object('token', (pg_temp.dq(8)).view_token, 'token_sha256', pg_temp.sha('de8')));
select pg_temp.sv('etransfer_sent', jsonb_build_object('token_sha256', pg_temp.sha('de8')));
update app.payment_request set status = 'canceled' where token_sha256 = pg_temp.sha('de8');
update public.cleanguys_quotes set expires_at = now() - interval '4 days' where id = (pg_temp.dq(8)).id;
update app.todo set created_at = now() - interval '5 days' where source = 'etransfer:' || (pg_temp.dq(8)).number;
select pg_temp.sv('job_quote_followups');
select test.eq('it does not end while Finance still looks, five days on', (pg_temp.dq(8)).status, 'sent');
select pg_temp.d('jf', 'staff_do', 'etransfer_declined', jsonb_build_object('ref', (pg_temp.dq(8)).number, 'reason', 'The answer was wrong.'));
select pg_temp.sv('job_quote_followups');
select test.ok('told to send it again: the page is open for five more days', (pg_temp.dq(8)).expires_at > now() + interval '4 days' and pg_temp.sv('quote_view', jsonb_build_object('token', (pg_temp.dq(8)).view_token)) ->> 'open' = 'true');
update public.cleanguys_quotes set expires_at = now() - interval '1 minute' where id = (pg_temp.dq(8)).id;
select test.throws('a quote that really ended is not declined into a closed page', format($$select pg_temp.d('jf', 'staff_do', 'etransfer_declined', '{"ref":"%s","reason":"The answer was wrong"}')$$, (pg_temp.dq(8)).number), 'is not open any more. Sales sends a fresh one.');

-- ---- a commission counts money that was taken back as missing
create temp table rp as select (pg_temp.d('js', 'staff_do', 'referral_add', '{"name":"Rory Realtor","kind":"realtor","email":"rory@example.test","phone":"+14165550182"}') ->> 'id')::uuid as id;
create temp table rj as select pg_temp.due('rp1@example.test', 'Rita Field') as j;
update app.lead set referral_partner_id = rp.id from rp, rj, public.cleanguys_quotes q join app.quote_request x on x.id = q.quote_request_id where q.job_id = rj.j and lead.id = x.lead_id;
create function pg_temp.com() returns bigint language sql as $$ select coalesce(sum(e.cents), 0)::bigint from app.referral_earning e, rj where e.job_id = rj.j $$;
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', j, 'amount', '847.50', 'method', 'etransfer')) from rj;
select test.eq('paid: the whole commission', pg_temp.com(), 5000::bigint);
select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', y.id, 'do', 'take_back', 'reason', 'It never came in.')) from rj, app.payment y where y.reference = pg_temp.inv(rj.j) and y.status = 'succeeded';
select test.eq('taken back: only the part that is paid', pg_temp.com(), 1250::bigint);
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', j, 'amount', '847.50', 'method', 'cash', 'anyway', true)) from rj;
select test.eq('paid again: whole again', pg_temp.com(), 5000::bigint);

-- a payment raised and then taken back: all of it is missing, the rise does not count against it
select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', y.id, 'do', 'amount', 'amount', '500', 'reason', 'It was 500.')) from rj, app.payment y where y.reference = pg_temp.inv(rj.j) and y.status = 'succeeded';
select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', y.id, 'do', 'amount', 'amount', '847.50', 'reason', 'It was all of it.')) from rj, app.payment y where y.reference = pg_temp.inv(rj.j) and y.status = 'succeeded';
delete from app.payment_fix f using rj where f.job_id = rj.j and f.kind <> 'amount';
delete from app.payment_fix f using rj where f.job_id = rj.j and f.new_amount_cents = 50000;
select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', y.id, 'do', 'take_back', 'reason', 'It never came in.')) from rj, app.payment y where y.reference = pg_temp.inv(rj.j) and y.status = 'succeeded';
select test.eq('a rise does not hide what was taken back', pg_temp.com(), 1250::bigint);
-- the old and the new amount are never counted together, and never both missing
create temp table rk as select pg_temp.due('rp2@example.test', 'Ralf Meadow') as j;
update app.lead set referral_partner_id = rp.id from rp, rk, public.cleanguys_quotes q join app.quote_request x on x.id = q.quote_request_id where q.job_id = rk.j and lead.id = x.lead_id;
create function pg_temp.earned() returns text language sql as $$ select count(*) || ' ' || coalesce(sum(e.cents), 0) from app.referral_earning e, rk where e.job_id = rk.j $$;
create function pg_temp.fixk(p_amount text) returns jsonb language sql as $$ select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', y.id, 'do', 'amount', 'amount', p_amount, 'anyway', true, 'reason', 'Typed wrong.')) from rk, app.payment y where y.reference = pg_temp.inv(rk.j) and y.status = 'succeeded' $$;
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', j, 'amount', '500', 'method', 'cash')) from rk;
select pg_temp.fixk('600');
select test.eq('an amount put right on a job that still owes makes no commission', pg_temp.earned(), '0 0');
select pg_temp.fixk('847.50');
select test.eq('the whole amount does, once', pg_temp.earned(), '1 5000');
select pg_temp.fixk('900');
select test.eq('and a later change of a paid job does not take it away in between', pg_temp.earned(), '1 5000');

-- ---- the first reminder of a deposit a gift card paid in part
select public.server('gift_use', jsonb_build_object('on', 'quote', 'token', (pg_temp.dq(9)).view_token, 'code', :'gc', 'amount', '100'));
update public.cleanguys_quotes set signed_at = now() - interval '21 hours' where id = (pg_temp.dq(9)).id;
select pg_temp.sv('job_quote_followups');
select test.ok('it asks for what is left', (select vars ->> 'deposit' = '$182.50' and vars ->> 'paid' = '$100.00' from app.notification_outbox where template = 'client_deposit_waiting' and to_address = 'de9@example.test'));

-- ---- the books: a payment on a job number
create temp table lj as select pg_temp.booked('lj1@example.test', 10) as j;
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', j, 'amount', '100', 'method', 'cash')) from lj;
select app.ledger_sweep('{"no_statement":true}');
select test.ok('it is posted on the job, not on Unallocated', (select count(*) > 0 and bool_and(l.account_code <> '2400') from app.journal g join app.journal_line l on l.journal_id = g.id, app.payment y, lj where g.source_key = 'pay:' || y.id and y.reference = pg_temp.num(lj.j)));

-- ---- the crew's pay: when it goes, or that it went
create temp table cp as select pg_temp.due('cp1@example.test', 'Cora Bell') as a, pg_temp.due('cp2@example.test', 'Cody Hill') as b, pg_temp.due('cp3@example.test', 'Cleo Park') as c;
create function pg_temp.crew(p_job uuid, p_status text, p_days integer) returns text language plpgsql as $$
declare v uuid; f uuid := (select f from crew);
begin
  if p_status is not null then insert into app.payout (party_id, reference, amount_cents, eligible_at, status, transfer_id, sent_at) values (f, 'test ' || p_job, 70000, now() + make_interval(days => p_days), p_status, case p_status when 'sent' then 'manual:test' end, case p_status when 'sent' then now() + make_interval(days => p_days) end) returning id into v; end if;
  insert into app.sub_payout (job_id, fleet_id, gross_cents, payout_cents, kept_cents, rule, status, payout_id) values (p_job, f, 100000, 70000, 30000, 'margin', case when v is null then 'waiting' else 'approved' end, v);
  perform pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', p_job, 'amount', '847.50', 'method', 'cash'));
  perform pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', y.id, 'do', 'take_back', 'reason', 'It never came in.')) from app.payment y where y.reference = pg_temp.inv(p_job) and y.status = 'succeeded';
  return (select title || ' | ' || detail from app.todo where source = 'crew_pay_look:' || p_job and done_at is null);
end $$;
select test.ok('not approved yet', pg_temp.crew(a, null, 0) like '%before it goes out | %is due $700.00. It waits for approval, so it has not gone. %') from cp;
select test.ok('approved: the day it goes', pg_temp.crew(b, 'pending', 3) like '%before it goes out | %It goes out on ' || to_char((now() + interval '3 days') at time zone 'America/Toronto', 'FMMonth FMDD') || '. %') from cp;
select test.ok('gone: Finance hears it too', pg_temp.crew(c, 'sent', -2) like '%: it went out already | %got $700.00. It went out on ' || to_char((now() - interval '2 days') at time zone 'America/Toronto', 'FMMonth FMDD') || '. %') from cp;
create or replace function app.hour_between(p_from integer, p_until integer) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$ select extract(hour from now() at time zone 'America/Toronto') between p_from and p_until $$;
revoke all on function app.hour_between(integer, integer) from public, anon, authenticated, service_role;


-- ---- who may
select test.ok('an agent is never asked', not exists (select 1 from app.agent_role r where app._bank_may(r.staff_id)));
update app.bank_receipt_setting set by_itself = false where true;
