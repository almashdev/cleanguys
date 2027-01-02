-- 0265: Finance writes an invoice to anyone: the total, the pay link, part payments, a refund, put right, cancel, reminders, the books; and a payment split over two numbers.
set timezone to 'America/Toronto';
select test.suite('invoice to anyone');
\ir _jobs.psql
create function pg_temp.wr(p_who text, p jsonb) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_do', 'invoice_write', p) $$;
create function pg_temp.body(p_email text, p_lines text, p jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('request_key', gen_random_uuid(), 'email', p_email, 'name', 'Ada Finch', 'company', 'Finch Plazas Inc.', 'title', 'Site visit and report', 'lines', p_lines::jsonb) || p $$;
create function pg_temp.iv(p uuid) returns text language sql as $$ select i.status || ' left ' || app.invoice_left(i) from public.cleanguys_invoices i where id = p $$;
create function pg_temp.man(p uuid, p_amount text, p_more jsonb default '{}') returns jsonb language sql as $$ select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('invoice_id', p, 'amount', p_amount, 'method', 'cheque') || p_more) $$;
create function pg_temp.fix(p uuid, p_more jsonb) returns jsonb language sql as $$ select pg_temp.d('jf', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', p, 'reason', 'Typed on the wrong one') || p_more) $$;
-- what the books hold for one number, by account, less what is left at zero
create function pg_temp.books(p_ref text) returns text language sql as $$
  select string_agg(a || ':' || c, ' ' order by a) from (select l.account_code a, sum(l.debit_cents - l.credit_cents) c from app.journal j join app.journal_line l on l.journal_id = j.id where j.ref = p_ref and l.account_code <> '5000' group by 1 having sum(l.debit_cents - l.credit_cents) <> 0) x $$;
create function pg_temp.even() returns boolean language sql as $$ select not exists (select 1 from app.journal_line group by journal_id having sum(debit_cents) <> sum(credit_cents)) $$;
create function pg_temp.sent(p_code text, p_to text) returns integer language sql as $$ select count(*)::integer from app.notification_outbox where template = p_code and to_address = p_to and status = 'queued' $$;

-- ---- by hand: 3 x 33.35 = 100.05 and a 10.05 discount, both with HST, and a 20.00 permit without: 110.00 before HST, HST 13% of 90.00 = 11.70, so 121.70
create temp table b as select pg_temp.body('ada@example.test', '[{"label":"Gutter guards","quantity":"3","unit":"33.35"},{"label":"City permit","unit":"20","taxed":false},{"label":"Discount","unit":"-10.05"}]') as p;
create temp table r as select pg_temp.wr('jf', (select p from b)) as x;
create temp table i as select (x ->> 'id')::uuid as id, x ->> 'number' as n from r;
select test.eq('the total is the one worked out by hand', (select x ->> 'amount_cents' from r), '12170');
select test.eq('net and HST are kept', (select net_cents || ' ' || tax_cents || ' ' || status || ' ' || kind || ' ' || coalesce(job_id::text, 'no job') from public.cleanguys_invoices where id = (select id from i)), '11000 1170 sent free no job');
select test.eq('due in the usual days when no date is given', (select due_date - (now() at time zone 'America/Toronto')::date from public.cleanguys_invoices where id = (select id from i)), app.setting_int('invoice_due_days', 14));
select test.eq('pressed twice it is the same invoice', (select pg_temp.wr('jf', p) ->> 'number' from b), (select n from i));
select test.eq('and there is one of it and one email', (select count(*)::integer from public.cleanguys_invoices where customer_email = 'ada@example.test') || ' ' || pg_temp.sent('client_invoice_ready', 'ada@example.test'), '1 1');
select test.ok('the email says what it is for and has the pay page', exists (select 1 from app.notification_outbox where template = 'client_invoice_ready' and to_address = 'ada@example.test' and vars ->> 'what' = 'Site visit and report' and vars ->> 'first_name' = 'Ada' and vars ->> 'pay_url' like '%/invoice/%' and vars ->> 'amount' = '$121.70'));
select test.eq('no client record is made of it', (select count(*)::integer from public.cleanguys_customers where email = 'ada@example.test'), 0);

-- ---- who may, and what is refused in plain words
select test.throws('Sales does not write one', $$select pg_temp.wr('js', pg_temp.body('x@example.test', '[{"label":"Visit","unit":"10"}]'))$$, 'Your role does not include this');
select test.throws('Dispatch does not read them', $$select pg_temp.d('jd', 'staff_read', 'invoices_any')$$, 'Your role does not include this');
select test.throws('Dispatch does not cancel one', $$select pg_temp.d('jd', 'staff_do', 'invoice_void', '{"id":"00000000-0000-4000-8000-000000000000","reason":"Not needed"}')$$, 'Your role does not include this');
select test.throws('no line', $$select pg_temp.wr('jf', pg_temp.body('x@example.test', '[]'))$$, 'Add at least one line');
select test.throws('no email', $$select pg_temp.wr('jf', pg_temp.body('', '[{"label":"Visit","unit":"10"}]'))$$, 'email address');
select test.throws('no name', $$select pg_temp.wr('jf', pg_temp.body('x@example.test', '[{"label":"Visit","unit":"10"}]', '{"name":"","company":" "}'))$$, 'name of the person or the company');
select test.throws('no price', $$select pg_temp.wr('jf', pg_temp.body('x@example.test', '[{"label":"Visit","unit":"10"},{"label":"Report","unit":"ten"}]'))$$, 'Line 2: write the price');
select test.throws('a strange quantity', $$select pg_temp.wr('jf', pg_temp.body('x@example.test', '[{"label":"Visit","quantity":"0","unit":"10"}]'))$$, 'Line 1: write how many');
select test.throws('a total of nothing', $$select pg_temp.wr('jf', pg_temp.body('x@example.test', '[{"label":"Visit","unit":"10"},{"label":"Discount","unit":"-10"}]'))$$, 'more than zero');
select test.throws('a due date in the past', $$select pg_temp.wr('jf', pg_temp.body('x@example.test', '[{"label":"Visit","unit":"10"}]', jsonb_build_object('due_date', (now() at time zone 'America/Toronto')::date - 1)))$$, 'in the past');
select test.throws('a due date that is no date', $$select pg_temp.wr('jf', pg_temp.body('x@example.test', '[{"label":"Visit","unit":"10"}]', '{"due_date":"soon"}'))$$, 'as a date');
-- a half cent goes up once, on the sum: 2.5 x 0.33 = 0.825 is 0.83, with HST 0.94
select test.eq('rounding', pg_temp.wr('jf', pg_temp.body('round@example.test', '[{"label":"Nails","quantity":"2,5","unit":"0.33"}]')) ->> 'amount_cents', '94');

-- ---- the page, the account and the paper
create temp table v as select pg_temp.sv('invoice_view', jsonb_build_object('token', view_token)) as x, view_token as t from public.cleanguys_invoices where id = (select id from i);
select test.eq('the page has its lines, HST and no tip', (select jsonb_array_length(x -> 'lines') || ' ' || (x ->> 'tax_cents') || ' ' || (x ->> 'service') || ' ' || coalesce(x ->> 'tip', 'no tip') || ' ' || (x ->> 'gift_ok') || ' ' || (x #>> '{money,balance_cents}') from v), '3 1170 Site visit and report no tip false 12170');
select test.eq('what you owe has it', (select string_agg((o ->> 'title') || ' ' || (o ->> 'cents'), ',') from jsonb_array_elements(app.client_owed('ada@example.test')) o), 'Site visit and report 12170');
select test.eq('the paper adds up', (select (x ->> 'name') || ' ' || (x ->> 'service') || ' ' || (x -> 'totals')::text from (select pg_temp.sv('invoice_paper', jsonb_build_object('token', t)) as x from v) y), 'Ada Finch, Finch Plazas Inc. Site visit and report [["Subtotal", 11000], ["HST 13%", 1170], ["Total", 12170]]');
select test.ok('a wrong link has no paper', pg_temp.sv('invoice_paper', '{"token":"00000000-0000-4000-8000-000000000000"}') is null or pg_temp.sv('invoice_paper', '{"token":"00000000-0000-4000-8000-000000000000"}') = 'null'::jsonb);
select test.throws('a gift card pays for a job', format($$select public.server('gift_use', '{"on":"invoice","token":"%s","code":"ABCD"}')$$, (select t from v)), 'not for this invoice');

-- ---- paid in three parts: by hand 40.00, 40.00 and by card 41.70. HST 11.70 x 40 / 121.70 = 3.85, then 7.69 - 3.85 = 3.84, then the rest 4.01
create temp table m1 as select (pg_temp.man((select id from i), '40') ->> 'id')::uuid as id;
select test.eq('a part payment leaves the rest', pg_temp.iv((select id from i)), 'sent left 8170');
select pg_temp.man((select id from i), '40.00', '{"anyway":"true"}');
select test.throws('never more than is open', $$select pg_temp.man((select id from i), '41.71')$$, 'Only $41.70 is open');
select test.throws('also not with anyway', $$select pg_temp.man((select id from i), '41.71', '{"anyway":"true"}')$$, 'Write a second invoice');
select test.throws('nor nothing', $$select pg_temp.man((select id from i), '0')$$, 'Enter the amount');
select test.throws('with money on it, it is not cancelled', $$select pg_temp.d('jf', 'staff_do', 'invoice_void', jsonb_build_object('id', (select id from i), 'reason', 'Written twice'))$$, '$80.00 is paid');
create temp table pb as select pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', (select t from v), 'token_sha256', md5('ia1') || md5('ia1'), 'tip_choice', '10')) as x;
select test.eq('the card page asks for the rest, with no tip', (select (x ->> 'amount_cents') || ' ' || (x ->> 'description') || ' ' || (x #>> '{party,name}') from pb), (select '4170 CleanGuys invoice ' || n || ' Ada Finch' from i));
select pg_temp.pay((select n from i));
select test.eq('it is paid', pg_temp.iv((select id from i)), 'paid left 0');
select test.eq('a receipt for each payment, and one thank you', pg_temp.sent('client_payment_receipt', 'ada@example.test') || ' ' || pg_temp.sent('client_invoice_paid', 'ada@example.test'), '3 1');
select pg_temp.sv('job_ledger'); select pg_temp.sv('job_ledger');
select test.eq('the three parts are 110.00 and 11.70 to the cent', (select string_agg(a || ':' || c, ' ' order by a) from (select l.account_code a, sum(l.credit_cents - l.debit_cents) c from app.journal j join app.journal_line l on l.journal_id = j.id where j.ref = (select n from i) and l.account_code in ('4000', '2100', '2400') and l.credit_cents + l.debit_cents > 0 group by 1) x), '2100:1170 4000:11000');
select test.eq('each part has its HST', (select string_agg((l.credit_cents)::text, ' ' order by j.id) from app.journal j join app.journal_line l on l.journal_id = j.id where j.ref = (select n from i) and l.account_code = '2100'), '385 384 401');
select test.ok('every entry balances', pg_temp.even());
select test.throws('paid stays paid', $$select pg_temp.man((select id from i), '1')$$, 'nothing open');

-- ---- money back on the card part: 10.00 of 41.70, and its HST with it (4.01 x 10 / 41.70 = 0.96)
create temp table cp as select id, intent_id from app.payment where reference = (select n from i) and kind = 'charge' and status = 'succeeded';
select test.throws('money by hand is not refunded to a card', $$select pg_temp.d('jf', 'staff_do', 'refund_ask', jsonb_build_object('invoice_id', (select id from i), 'payment_id', (select id from m1), 'amount', '5', 'reason', 'Too much'))$$, 'Only a card');
select test.throws('not more than it was', $$select pg_temp.d('jf', 'staff_do', 'refund_ask', jsonb_build_object('invoice_id', (select id from i), 'payment_id', (select id from cp), 'amount', '41.71', 'reason', 'Too much'))$$, 'Refund up to $41.70');
create temp table ra as select pg_temp.d('jf', 'staff_do', 'refund_ask', jsonb_build_object('invoice_id', (select id from i), 'payment_id', (select id from cp), 'amount', '10', 'reason', 'One guard was missing')) as x;
select test.eq('it is ready for the card company', (select (x ->> 'ready') || ' ' || (x ->> 'amount_cents') || ' ' || (x ->> 'intent_id') from ra), (select 'true 1000 ' || intent_id from cp));
select pg_temp.sv('refund_result', jsonb_build_object('id', (select x ->> 'ask_id' from ra), 'ok', true, 'refund', jsonb_build_object('refund_id', 're_ia1', 'intent_id', (select intent_id from cp), 'amount', 1000, 'status', 'succeeded')));
select pg_temp.sv('job_ledger');
select test.eq('the refund is in the books with its HST', (select string_agg(l.account_code || ':' || (l.debit_cents - l.credit_cents), ' ' order by l.account_code) from app.journal j join app.journal_line l on l.journal_id = j.id where j.ref = (select n from i) and j.kind = 'refund'), '1000:-1000 2100:96 4900:904');
select test.eq('approvals name the invoice', (select a ->> 'job_number' from jsonb_array_elements(pg_temp.d('ja', 'staff_read', 'approvals')) a where a ->> 'id' = (select x ->> 'ask_id' from ra)), (select n from i));
select test.ok('the hub reads approvals', jsonb_typeof(app.internal_approvals()) = 'array');

-- ---- put right: taken back, moved, split
create temp table o as select (pg_temp.wr('jf', pg_temp.body('otto@example.test', '[{"label":"Training day","unit":"200"}]', '{"name":"Otto Reed"}')) ->> 'id')::uuid as id;
create temp table w as select (pg_temp.wr('jf', pg_temp.body('wren@example.test', '[{"label":"Training day","unit":"100"}]', '{"name":"Wren Ash"}')) ->> 'id')::uuid as id;
create function pg_temp.num(p uuid) returns text language sql as $$ select number from public.cleanguys_invoices where id = p $$;
create temp table m2 as select (pg_temp.man((select id from o), '226') ->> 'id')::uuid as id;
select pg_temp.sv('job_ledger');
select test.eq('226.00 is 200.00 and HST 26.00', pg_temp.books(pg_temp.num((select id from o))), '1010:22600 2100:-2600 4000:-20000');
select test.throws('a split is less than the whole', $$select pg_temp.fix((select id from m2), jsonb_build_object('do', 'split', 'to', pg_temp.num((select id from w)), 'amount', '226'))$$, 'less than the $226.00');
select test.throws('and no more than the other asks for', $$select pg_temp.fix((select id from m2), jsonb_build_object('do', 'split', 'to', pg_temp.num((select id from w)), 'amount', '113.01'))$$, 'Only $113.00 is open');
select test.throws('a split needs its part', $$select pg_temp.fix((select id from m2), jsonb_build_object('do', 'split', 'to', pg_temp.num((select id from w))))$$, 'the part that moves');
select test.throws('and where it goes', $$select pg_temp.fix((select id from m2), '{"do":"split","amount":"5"}')$$, 'the other part belongs to');
select test.throws('Sales does not put it right', $$select pg_temp.d('js', 'staff_do', 'payment_fix', jsonb_build_object('payment_id', (select id from m2), 'reason', 'Wrong one', 'do', 'take_back'))$$, 'Your role does not include this');
select pg_temp.fix((select id from m2), jsonb_build_object('do', 'split', 'to', pg_temp.num((select id from w)), 'amount', '113'));
select test.eq('split: one is paid, the other asks for the rest', pg_temp.iv((select id from w)) || ', ' || pg_temp.iv((select id from o)), 'paid left 0, sent left 11300');
select pg_temp.sv('job_ledger'); select pg_temp.sv('job_ledger');
select test.eq('the books follow both', pg_temp.books(pg_temp.num((select id from o))) || ' / ' || pg_temp.books(pg_temp.num((select id from w))), '1010:11300 2100:-1300 4000:-10000 / 1010:11300 2100:-1300 4000:-10000');
select test.eq('it is written down as a split', (select kind || ' ' || amount_cents || ' ' || new_amount_cents from app.payment_fix where payment_id = (select id from m2)), 'split 22600 11300');
select test.throws('the old payment is not put right twice', $$select pg_temp.fix((select id from m2), '{"do":"take_back"}')$$, 'taken back already');
create function pg_temp.live(p uuid) returns uuid language sql as $$ select id from app.payment where reference = pg_temp.num(p) and status = 'succeeded' order by created_at desc limit 1 $$;
select pg_temp.fix(pg_temp.live((select id from o)), '{"do":"take_back"}');
select test.eq('taken back: all of it is open again', pg_temp.iv((select id from o)), 'sent left 22600');
select pg_temp.fix(pg_temp.live((select id from w)), jsonb_build_object('do', 'move', 'to', pg_temp.num((select id from o))));
select test.eq('moved: the first is open, the second has it', pg_temp.iv((select id from w)) || ', ' || pg_temp.iv((select id from o)), 'sent left 11300, sent left 11300');
select pg_temp.fix(pg_temp.live((select id from o)), '{"do":"amount","amount":"100"}');
select test.throws('the amount is not put above what is open', $$select pg_temp.fix(pg_temp.live((select id from o)), '{"do":"amount","amount":"226.01","anyway":"true"}')$$, 'more is open');
select pg_temp.sv('job_ledger');
select test.eq('the books still say the same', coalesce(pg_temp.books(pg_temp.num((select id from w))), 'nothing') || ' / ' || pg_temp.books(pg_temp.num((select id from o))), 'nothing / 1010:10000 2100:-1150 4000:-8850');
-- a job takes part of it, and a job gives part of it
create temp table jb as select pg_temp.booked('split.job@example.test', 9) as id;
update public.cleanguys_jobs set status = 'completed' where id = (select id from jb);
select pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select id from jb)));
select pg_temp.fix(pg_temp.live((select id from o)), jsonb_build_object('do', 'split', 'to', (select job_number from public.cleanguys_jobs where id = (select id from jb)), 'amount', '47.50'));
select test.eq('a job gets the part', (select app.invoice_left(x) from public.cleanguys_invoices x where job_id = (select id from jb)), 84750 - 4750);
select pg_temp.fix((select y.id from app.payment y join public.cleanguys_invoices x on x.number = y.reference where x.job_id = (select id from jb) and y.kind = 'manual' and y.status = 'succeeded'), jsonb_build_object('do', 'split', 'to', pg_temp.num((select id from o)), 'amount', '40'));
select test.eq('and gives some of it back', (select app.invoice_left(x) from public.cleanguys_invoices x where job_id = (select id from jb)) || ' ' || pg_temp.iv((select id from o)), (84750 - 750) || ' sent left ' || (22600 - 5250 - 4000));
select test.eq('the client reads one email for each', (select count(*)::integer from app.notification_outbox where template = 'client_payment_corrected' and to_address = 'split.job@example.test' and vars ->> 'kind' = 'split'), 1);
select pg_temp.sv('job_ledger');
select test.ok('every entry still balances', pg_temp.even());
select test.eq('nothing failed to post', (select count(*)::integer from app.todo where kind = 'ledger_failed' and done_at is null and title !~ 'sub_cost:'), 0); -- crew payouts other suites left without a day are not ours

-- ---- cancel
select test.throws('a reason is needed', $$select pg_temp.d('jf', 'staff_do', 'invoice_void', jsonb_build_object('id', (select id from w), 'reason', ' '))$$, 'Say why');
select pg_temp.d('jf', 'staff_do', 'invoice_void', jsonb_build_object('id', (select id from w), 'reason', 'Written to the wrong person'));
select test.eq('cancelled, and the client is told once', pg_temp.iv((select id from w)) || ' ' || pg_temp.sent('client_invoice_cancelled', 'wren@example.test'), 'void left 0 1');
select test.throws('not twice', $$select pg_temp.d('jf', 'staff_do', 'invoice_void', jsonb_build_object('id', (select id from w), 'reason', 'Written twice'))$$, 'already cancelled');
select test.throws('and nobody pays it', format($$select pg_temp.sv('invoice_pay_begin', '{"token":"%s","token_sha256":"%s"}')$$, (select view_token from public.cleanguys_invoices where id = (select id from w)), md5('ia2') || md5('ia2')), 'cancelled');
select test.throws('an invoice of a job is cancelled on the job', $$select pg_temp.d('jf', 'staff_do', 'invoice_void', jsonb_build_object('id', (select id from public.cleanguys_invoices where job_id = (select id from jb)), 'reason', 'Wrong'))$$, 'on the job');

-- ---- reminders: off, Finance gets a To do and the client nothing; on, the client hears it
create temp table k as select (pg_temp.wr('jf', pg_temp.body('kai@example.test', '[{"label":"Visit","unit":"50"}]', '{"name":"Kai Moss"}')) ->> 'id')::uuid as id;
select test.throws('no reminder on the day it was sent', $$select pg_temp.d('jf', 'staff_do', 'invoice_remind', jsonb_build_object('id', (select id from k)))$$, 'less than a day ago');
update public.cleanguys_invoices set due_date = (now() at time zone 'America/Toronto')::date - 1, created_at = now() - interval '20 days' where id = (select id from k);
select pg_temp.sv('job_balance_chase');
select test.eq('it ships off: a To do, no email', pg_temp.sent('client_balance_overdue', 'kai@example.test') || ' ' || (select string_agg(role || ' ' || replace(url, (select id::text from k), 'it'), ',') from app.todo where source = 'invoice:' || (select id from k) and done_at is null), '0 finance /staff/invoices?on=it');
select pg_temp.sv('job_balance_chase');
select test.eq('once', (select count(*)::integer from app.todo where source = 'invoice:' || (select id from k)), 1);
update public.cleanguys_invoices set last_reminded_at = null where id = (select id from k);
select pg_temp.d('jf', 'staff_do', 'invoice_remind', jsonb_build_object('id', (select id from k)));
select test.eq('a person can send one', pg_temp.sent('client_balance_overdue', 'kai@example.test'), 1);
select test.throws('one a day', $$select pg_temp.d('jf', 'staff_do', 'invoice_remind', jsonb_build_object('id', (select id from k)))$$, 'less than a day ago');
select pg_temp.man((select id from k), '56.50');
select test.eq('paid closes the To do', (select count(*)::integer from app.todo where source = 'invoice:' || (select id from k) and done_at is null), 0);
update app.settings set value = 'true' where key = 'invoice_any_reminders_on';
create temp table k2 as select (pg_temp.wr('jf', pg_temp.body('lena@example.test', '[{"label":"Visit","unit":"50"}]', '{"name":"Lena Fox"}')) ->> 'id')::uuid as id;
update public.cleanguys_invoices set due_date = (now() at time zone 'America/Toronto')::date - 1 where id = (select id from k2);
select pg_temp.sv('job_balance_chase');
select test.eq('on: the client gets the reminder, Finance nothing yet', pg_temp.sent('client_balance_overdue', 'lena@example.test') || ' ' || (select count(*) from app.todo where source = 'invoice:' || (select id from k2)), '1 0');
update app.settings set value = 'false' where key = 'invoice_any_reminders_on';

-- ---- a bank email finds it
insert into app.todo (title, kind, source, role, url) values ('Check the bank', 'etransfer_sent', 'etransfer:' || pg_temp.num((select id from k2)), 'finance', '/staff/payments');
select test.eq('Payments lists it when the client said it is sent', (select x ->> 'name' || ' ' || (x ->> 'cents') || ' ' || coalesce(x ->> 'job_id', 'no job') from jsonb_array_elements(pg_temp.d('jf', 'staff_read', 'bank_receipts') -> 'said') x where x ->> 'number' = pg_temp.num((select id from k2))), 'Lena Fox 5650 no job');
select test.eq('the bank reads its number', app._bank_numbers('for ' || pg_temp.num((select id from k2))), array[replace(pg_temp.num((select id from k2)), '-', '')]);
select test.eq('and what it asks for', (select number || ' ' || owed_cents || ' ' || names[1] from app._bank_owed() where item = 'invoice:' || (select id from k2)), pg_temp.num((select id from k2)) || ' 5650 Lena Fox');
select pg_temp.sv('bank_receipt_take', jsonb_build_object('ref', 'ia-1', 'amount_cents', 5650, 'sender_name', 'Lena Fox', 'memo', pg_temp.num((select id from k2)), 'bank_reference', 'IAREF0001', 'sent_at', now(), 'verified', true, 'deposited', true));
select pg_temp.d('jf', 'staff_do', 'bank_receipt_settle', jsonb_build_object('id', (select id from app.bank_receipt where ref = 'ia-1'), 'do', 'record', 'item', 'invoice:' || (select id from k2)));
select test.eq('a person records it', pg_temp.iv((select id from k2)), 'paid left 0');
select test.ok('the list for Finance reads', jsonb_array_length(pg_temp.d('jf', 'staff_read', 'invoices_any') -> 'invoices') >= 6);
