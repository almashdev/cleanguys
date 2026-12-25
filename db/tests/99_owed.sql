select test.suite('99 what a client owes');
-- 0159: every open amount in one list, a changed price that the offer and the invoice follow, quiet changes, no dead ends
\ir _jobs.psql
create function pg_temp.mails(p_to text, p_code text) returns bigint language sql as $$ select count(*) from app.notification_outbox where to_address = p_to and template = p_code $$;
create function pg_temp.last(p_to text, p_code text) returns jsonb language sql as $$ select vars from app.notification_outbox where to_address = p_to and template = p_code order by ctid desc limit 1 $$;
create function pg_temp.owed(p_to text) returns text language sql as $$ select coalesce(string_agg((x ->> 'kind') || ':' || (x ->> 'cents'), ',' order by x ->> 'kind', (x ->> 'cents')::int), 'none') from jsonb_array_elements(app.client_owed(p_to)) x $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
create function pg_temp.credit(p_job uuid) returns text language sql as $$ select coalesce(string_agg(amount_cents::text, ',' order by amount_cents), 'none') from app.refund_ask where job_id = p_job and kind = 'price' and status = 'waiting' $$;
create function pg_temp.price(p_job uuid, p_kind text, p_amount text, p_tell boolean default true) returns jsonb language sql as $$ select pg_temp.d('jd', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', p_job, 'kind', p_kind, 'label', 'Price change ' || p_amount, 'amount', p_amount, 'tell', p_tell)) $$;
create function pg_temp.quoted(p_email text, p_unit text) returns jsonb language plpgsql as $$
declare r jsonb; q jsonb;
begin
  r := public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', p_email, 'name', 'Olive Test', 'phone', '+15550100142', 'city', 'Ajax'));
  q := pg_temp.d('js', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = r ->> 'number')));
  perform pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', q ->> 'id', 'lines', jsonb_build_array(jsonb_build_object('label', 'Gutter cleaning', 'unit', p_unit), jsonb_build_object('label', 'Downspouts', 'unit', '100'))));
  perform pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', q ->> 'id'));
  return q;
end $$;

-- B, the offer: any saved change of a quote that is out is its next version
create temp table q1 as select pg_temp.quoted('olive.owed@example.test', '900') as q;
create temp table k as select (q ->> 'id')::uuid id, q ->> 'token' token, q ->> 'number' number from q1;
select test.eq('the first quote is emailed once', pg_temp.mails('olive.owed@example.test', 'client_quote_ready'), 1::bigint);
select test.eq('an unsigned quote is not owed yet', pg_temp.owed('olive.owed@example.test'), 'none');
update public.cleanguys_quotes set signed_at = now(), chosen_date = pg_temp.today() + 9 where id = (select id from k);
select test.eq('a signed quote owes its deposit', pg_temp.owed('olive.owed@example.test'), 'quote:28250');
select test.eq('another client sees none of it', pg_temp.owed('someone@example.test'), 'none');
select pg_temp.sv('deposit_begin', jsonb_build_object('token', (select token from k), 'token_sha256', repeat('1', 64)));
create temp table s1 as select pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', (select id from k), 'note', 'The back wall is in it now.', 'lines', '[{"label":"Gutter cleaning","unit":"1000"},{"label":"Downspouts","unit":"100"}]'::jsonb)) as r;
select test.eq('a changed quote stays open at its new price', (select r ->> 'status' || ':' || (r ->> 'total_cents') from s1), 'sent:124300');
select test.eq('the other line keeps its price', (select r #>> '{lines,1,total_cents}' from s1), '10000');
select test.eq('the page shows the same amount', pg_temp.sv('quote_view', jsonb_build_object('token', (select token from k))) ->> 'total_cents', '124300');
select test.eq('the old pay link is closed', (select status from app.payment_request where token_sha256 = repeat('1', 64)), 'canceled');
select test.ok('the client signs the new price', (select signed_at is null from public.cleanguys_quotes where id = (select id from k)));
select test.eq('one more email', pg_temp.mails('olive.owed@example.test', 'client_quote_ready'), 2::bigint);
select test.eq('with the message, the old and the new amount', (select v ->> 'note' || '|' || (v ->> 'was') || '|' || (v ->> 'amount') from pg_temp.last('olive.owed@example.test', 'client_quote_ready') v), 'The back wall is in it now.|$1,130.00|$1,243.00');
select pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', (select id from k), 'note', 'The back wall is in it now.', 'lines', '[{"label":"Gutter cleaning","unit":"1000"},{"label":"Downspouts","unit":"100"}]'::jsonb));
select test.eq('saved with nothing changed: no email', pg_temp.mails('olive.owed@example.test', 'client_quote_ready'), 2::bigint);
-- E, the quiet edit
select pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', (select id from k), 'tell', false, 'lines', '[{"label":"Gutter cleaning","unit":"1100"},{"label":"Downspouts","unit":"100"}]'::jsonb));
select test.eq('saved without the email: none goes out', (select count(*) from app.notification_outbox where to_address = 'olive.owed@example.test' and template <> 'client_request_received'), 2::bigint);
select test.eq('the quote says so', pg_temp.d('js', 'staff_read', 'quote', jsonb_build_object('id', (select id from k))) ->> 'emailed', 'false');
select test.ok('and its history', exists (select 1 from app.activity where url = '/staff/quotes/' || (select id from k) and summary like '%changed from $1,243.00 to $1,356.00 (not emailed)'));
select pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', (select id from k)));
select test.eq('staff send it from the quote', pg_temp.mails('olive.owed@example.test', 'client_quote_ready') || ':' || (pg_temp.d('js', 'staff_read', 'quote', jsonb_build_object('id', (select id from k))) ->> 'emailed'), '3:true');
-- a code that has ended stays agreed on a quote that is out
insert into app.promo_code (code, label, percent_bps) values ('OWED10', 'Ten percent', 1000);
select pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', (select id from k), 'code', 'OWED10', 'lines', '[{"label":"Gutter cleaning","unit":"900"},{"label":"Downspouts","unit":"100"}]'::jsonb));
update app.promo_code set active = false where code = 'OWED10';
select test.eq('an ended code still counts on it', pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', (select id from k), 'code', 'OWED10', 'lines', '[{"label":"Gutter cleaning","unit":"1100"},{"label":"Downspouts","unit":"100"}]'::jsonb)) ->> 'discount_cents', '12000');

-- D, the day that passed and the closed quote
update public.cleanguys_quotes set signed_at = now(), chosen_date = pg_temp.today() - 1 where id = (select id from k);
select test.throws('no deposit for a day that has passed', format($$select pg_temp.sv('deposit_begin', '{"token":"%s","token_sha256":"%s"}')$$, (select token from k), repeat('2', 64)), 'Pick a new day');
select test.ok('the page knows it', (pg_temp.sv('quote_view', jsonb_build_object('token', (select token from k))) ->> 'day_passed')::boolean);
select test.throws('a new day is not in the past', format($$select pg_temp.sv('quote_day', '{"token":"%s","date":"%s"}')$$, (select token from k), pg_temp.today() - 3), 'Choose a date from');
select pg_temp.sv('quote_day', jsonb_build_object('token', (select token from k), 'date', pg_temp.today() + 12));
select test.lives('then the deposit is paid', format($$select pg_temp.sv('deposit_begin', '{"token":"%s","token_sha256":"%s"}')$$, (select token from k), repeat('2', 64)));
select test.throws('an open quote is not asked for again', format($$select pg_temp.sv('quote_again', '{"token":"%s"}')$$, (select token from k)), 'not closed');
select pg_temp.d('js', 'staff_do', 'quote_withdraw', jsonb_build_object('id', (select id from k)));
select pg_temp.sv('quote_again', jsonb_build_object('token', (select token from k))); select pg_temp.sv('quote_again', jsonb_build_object('token', (select token from k)));
select test.eq('a withdrawn quote is asked for again, one To do', (select count(*) from app.todo where source = 'quote_again:' || (select id from k) and done_at is null), 1::bigint);
select test.eq('the page says it was asked', pg_temp.sv('quote_view', jsonb_build_object('token', (select token from k))) ->> 'asked_again', 'true');
select pg_temp.d('js', 'staff_do', 'quote_reopen', jsonb_build_object('id', (select id from k)));
select pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', (select id from k), 'lines', '[{"label":"Gutter cleaning","unit":"900"}]'::jsonb));
select pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', (select id from k)));
select test.eq('sent again, the To do is done', (select count(*) from app.todo where source = 'quote_again:' || (select id from k) and done_at is null), 0::bigint);
update public.cleanguys_quotes set chosen_date = pg_temp.today() - 2, preferred_date = pg_temp.today() - 4 where id = (select id from k);
select pg_temp.d('js', 'staff_do', 'quote_book_now', jsonb_build_object('id', (select id from k), 'reason', 'Agreed on the phone'));
select test.ok('no booking email names a day that has passed', (pg_temp.last('olive.owed@example.test', 'client_booking_confirmed') ->> 'date') is null);
select test.throws('a booked quote points to its job', format($$select pg_temp.d('js', 'staff_do', 'quote_save', '{"id":"%s","lines":[{"label":"Gutters","unit":"1"}]}')$$, (select id from k)), 'Change the price on its job');

-- A, a finished job: nothing before the work is done, then the rest, also without an invoice
create temp table j1 as select pg_temp.booked('ann.owed@example.test', 5) as id;
select test.eq('booked with its deposit paid: nothing is due', pg_temp.owed('ann.owed@example.test'), 'none');
select pg_temp.price((select id from j1), 'extra', '100');
select test.eq('a charge before the work waits for the end', pg_temp.owed('ann.owed@example.test'), 'none');
select test.eq('its email has the new total and what is left', (select v ->> 'total' || '|' || (v ->> 'left') || '|' || (v ->> 'later') from pg_temp.last('ann.owed@example.test', 'client_extra_charge') v), '$1,243.00|$960.50|true');
update public.cleanguys_jobs set status = 'completed' where id = (select id from j1);
select test.eq('done and not invoiced: the rest is owed', pg_temp.owed('ann.owed@example.test'), 'job:96050');
create temp table p1 as select pg_temp.sv('job_pay_open', jsonb_build_object('email', 'ann.owed@example.test', 'job_id', (select id from j1))) ->> 'token' as token;
select test.eq('Pay makes the invoice for it', pg_temp.owed('ann.owed@example.test'), 'invoice:96050');
select test.eq('pressed again, the same invoice', pg_temp.sv('job_pay_open', jsonb_build_object('email', 'ann.owed@example.test', 'job_id', (select id from j1))) ->> 'token', (select token from p1));
select test.throws('never for another client', format($$select pg_temp.sv('job_pay_open', '{"email":"olive.owed@example.test","job_id":"%s"}')$$, (select id from j1)), 'not found');
create temp table n1 as select number, id from public.cleanguys_invoices where job_id = (select id from j1);
-- a part payment, and a pay link that never takes more than is left
select pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', (select token from p1), 'token_sha256', repeat('3', 64)));
insert into app.payment (reference, kind, method, status, amount_cents, captured_cents, recorded_by) values ((select number from n1), 'manual', 'cash', 'succeeded', 10000, 10000, test.id('staff:jf'));
select pg_temp.sv('kit_payreq_attach', jsonb_build_object('p_id', id, 'p_intent', 'pi_owed1')) from app.payment_request where token_sha256 = repeat('3', 64);
select test.eq('asked just before the money is taken, a link for too much is closed', (select pg_temp.sv('kit_payreq_settle', jsonb_build_object('p_id', id, 'p_intent', jsonb_build_object('id', 'pi_owed1', 'status', 'requires_capture', 'amount', amount_cents))) ->> 'reason' from app.payment_request where token_sha256 = repeat('3', 64)), 'canceled');
select test.eq('the list, the invoice and the account all show what is left', pg_temp.owed('ann.owed@example.test') || '|' || (pg_temp.sv('invoice_view', jsonb_build_object('token', (select token from p1))) ->> 'left_cents') || '|' || (pg_temp.sv('client_account', '{"email":"ann.owed@example.test"}') #>> '{invoices,0,left_cents}'), 'invoice:86050|86050|86050');
select test.ok('the row says what is paid', app.client_owed('ann.owed@example.test') #>> '{0,note}' like '%$100.00 of $960.50 is paid');
select test.eq('Pay again asks what is left', pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', (select token from p1), 'token_sha256', repeat('4', 64))) ->> 'amount_cents', '86050');
-- a charge while the invoice is open goes on that invoice, in one email
select pg_temp.price((select id from j1), 'extra', '50');
select test.eq('an added charge is on the open invoice', pg_temp.owed('ann.owed@example.test'), 'invoice:91700');
select test.eq('the link of the old amount is closed', (select status from app.payment_request where token_sha256 = repeat('4', 64)), 'canceled');
select test.eq('one email, with what is left and the invoice to pay', (select v ->> 'left' || '|' || (v ->> 'later') || '|' || (v ->> 'pay_url' like '%/invoice/%') from pg_temp.last('ann.owed@example.test', 'client_extra_charge') v) || '|' || pg_temp.mails('ann.owed@example.test', 'client_invoice_ready'), '$917.00|false|true|0');
select pg_temp.price((select id from j1), 'less', '50');
select test.eq('a lower price lowers the open invoice', pg_temp.owed('ann.owed@example.test') || '|' || pg_temp.credit((select id from j1)), 'invoice:86050|none');
-- the e-Transfer that was sent
select pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', (select token from p1), 'token_sha256', repeat('5', 64)));
select pg_temp.sv('etransfer_sent', jsonb_build_object('token_sha256', repeat('5', 64))); select pg_temp.sv('etransfer_sent', jsonb_build_object('token_sha256', repeat('5', 64)));
select test.eq('the list says it is on its way, Finance has one To do', (app.client_owed('ann.owed@example.test') #>> '{0,told}') || (select count(*) from app.todo where source = 'etransfer:' || (select number from n1)), 'true1');
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select id from j1), 'amount', '860.50', 'method', 'etransfer'));
select test.eq('recorded: paid, nothing owed, the To do done', pg_temp.owed('ann.owed@example.test') || ':' || (select status from public.cleanguys_jobs where id = (select id from j1)) || ':' || (select count(*) from app.todo where source = 'etransfer:' || (select number from n1) and done_at is null), 'none:paid:0');

-- B after payment: a lower price waits as one refund that follows later changes, never more than the change
create temp table j2 as select pg_temp.booked('ben.owed@example.test', 5) as id;
update public.cleanguys_jobs set status = 'completed' where id = (select id from j2);
select pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select id from j2)));
select pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', (select view_token from public.cleanguys_invoices where job_id = (select id from j2)), 'token_sha256', repeat('6', 64)));
select pg_temp.pay((select number from public.cleanguys_invoices where job_id = (select id from j2)));
select pg_temp.price((select id from j2), 'less', '100');
select test.eq('one refund waits for a person, nothing is sent', pg_temp.credit((select id from j2)) || ':' || (select count(*) from app.payment where kind = 'refund' and reference = any (app.job_refs((select id from j2)))), '11300:0');
select test.eq('the email says what comes back', (select v ->> 'credit' || (v ->> 'less') || (v ->> 'left') from pg_temp.last('ben.owed@example.test', 'client_extra_charge') v), '$113.00true$0.00');
select test.eq('the client reads it on the job', pg_temp.sv('client_job', jsonb_build_object('email', 'ben.owed@example.test', 'id', (select id from j2))) #>> '{refunds,0,cents}', '11300');
select pg_temp.price((select id from j2), 'less', '50');
select test.eq('a second change moves the same refund', pg_temp.credit((select id from j2)), '16950');
select pg_temp.price((select id from j2), 'extra', '30');
select test.eq('and back down, with nothing owed', pg_temp.credit((select id from j2)) || ':' || pg_temp.owed('ben.owed@example.test'), '13560:none');
select pg_temp.price((select id from j2), 'extra', '200');
select test.eq('dearer than the credit: the refund is gone and only the rest is owed', pg_temp.credit((select id from j2)) || ':' || pg_temp.owed('ben.owed@example.test'), 'none:invoice:9040');
select pg_temp.price((select id from j2), 'less', '80');
select test.eq('covered again: no invoice is left', pg_temp.owed('ben.owed@example.test') || ':' || pg_temp.credit((select id from j2)) || ':' || (select status from public.cleanguys_jobs where id = (select id from j2)), 'none:none:paid');
select pg_temp.price((select id from j2), 'less', '40');
create temp table a2 as select id from app.refund_ask where job_id = (select id from j2) and status = 'waiting';
select pg_temp.d('jf', 'staff_do', 'refund_decide', jsonb_build_object('id', (select id from a2), 'approve', true));
select test.eq('approved, it is not asked for twice', pg_temp.credit((select id from j2)), 'none');
select pg_temp.price((select id from j2), 'extra', '10');
select test.eq('a charge while the refund is on its way is owed in full', pg_temp.owed('ben.owed@example.test'), 'invoice:1130');
-- a goodwill refund is never billed again
create temp table j3 as select pg_temp.booked('cal.owed@example.test', 5) as id;
update public.cleanguys_jobs set status = 'completed' where id = (select id from j3);
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select id from j3), 'amount', '847.50', 'method', 'cash'));
select test.eq('paid by hand with no invoice: the job is paid', (select status from public.cleanguys_jobs where id = (select id from j3)), 'paid');
select pg_temp.price((select id from j3), 'less', '1000');
select test.eq('the card part waits as a refund, the cash part for Finance', pg_temp.credit((select id from j3)) || ':' || app.job_hand_back((select id from j3)), '28250:84750');
select test.throws('the amount given back must be the one owed', format($$select pg_temp.d('jf', 'staff_do', 'refund_hand_done', '{"job_id":"%s","amount":"100"}')$$, (select id from j3)), '$847.50');
select test.throws('Dispatch cannot record it', format($$select pg_temp.d('jd', 'staff_do', 'refund_hand_done', '{"job_id":"%s","amount":"847.50"}')$$, (select id from j3)), 'role');
select pg_temp.d('jf', 'staff_do', 'refund_hand_done', jsonb_build_object('job_id', (select id from j3), 'amount', '847.50'));
select test.eq('given back once', app.job_hand_back((select id from j3)) || ':' || (select count(*) from app.todo where source = 'price_hand:' || (select id from j3) and done_at is null) || ':' || pg_temp.credit((select id from j3)), '0:0:28250');
create temp table j4 as select pg_temp.booked('dee.owed@example.test', 5) as id;
update public.cleanguys_jobs set status = 'completed' where id = (select id from j4);
select pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select id from j4)));
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select id from j4), 'amount', '847.50', 'method', 'cash'));
update app.payment set refunded_cents = 5000 where reference = (select number from public.cleanguys_invoices where job_id = (select id from j4));
select test.eq('money given back for goodwill is not owed again', pg_temp.owed('dee.owed@example.test'), 'none');
select test.throws('and staff cannot bill it by mistake', format($$select pg_temp.d('jf', 'staff_do', 'invoice_make', '{"job_id":"%s"}')$$, (select id from j4)), 'Nothing is left to pay');
select pg_temp.price((select id from j4), 'extra', '20');
select test.eq('a new charge bills only itself', pg_temp.owed('dee.owed@example.test'), 'invoice:2260');
select test.throws('a price cannot go below zero', format($$select pg_temp.price('%s', 'less', '5000')$$, (select id from j4)), 'whole job');

-- E on a job: the price and the day saved without an email, then sent with one button
create temp table j5 as select pg_temp.booked('eve.owed@example.test', 5) as id;
create temp table c5 as select pg_temp.company('owedcrew') as id;
create temp table m5 as select count(*) n from app.notification_outbox where to_address = 'eve.owed@example.test';
select pg_temp.price((select id from j5), 'extra', '60', false);
select pg_temp.d('jd', 'staff_do', 'job_schedule', jsonb_build_object('id', (select id from j5), 'date', pg_temp.today() + 6, 'fleet_id', (select id from c5), 'force', true, 'tell', false));
select test.eq('no email of either change', (select count(*) from app.notification_outbox where to_address = 'eve.owed@example.test' and template <> 'client_job_reminder'), (select n from m5));
select test.eq('the job says so', pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', (select id from j5))) ->> 'not_emailed', 'true');
select test.eq('and its history, twice', (select count(*) from app.activity where url = '/staff/jobs/' || (select id from j5) and summary like '%(not emailed)'), 2::bigint);
select pg_temp.d('jd', 'staff_do', 'job_tell', jsonb_build_object('job_id', (select id from j5)));
select test.eq('one button sends both', pg_temp.mails('eve.owed@example.test', 'client_extra_charge') || ':' || pg_temp.mails('eve.owed@example.test', 'client_job_scheduled'), '1:1');
select test.throws('and only once', format($$select pg_temp.d('jd', 'staff_do', 'job_tell', '{"job_id":"%s"}')$$, (select id from j5)), 'already has every change');
-- approved hours: one email, not two
insert into app.job_change (job_id, kind, hours) values ((select id from j5), 'add_hours', 2);
select pg_temp.d('jd', 'staff_do', 'job_change_decide', jsonb_build_object('id', (select id from app.job_change where job_id = (select id from j5)), 'approve', true));
select test.eq('the answer carries the price', pg_temp.mails('eve.owed@example.test', 'client_extra_charge') || ':' || (pg_temp.last('eve.owed@example.test', 'client_change_approved') ->> 'total') || ':' || (pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', (select id from j5))) ->> 'not_emailed'), '1:$1,367.30:false');
-- a cancelled job owes nothing and keeps no price refund beside its own
select pg_temp.price((select id from j5), 'less', '1100');
select test.eq('a refund waits for the lower price', pg_temp.credit((select id from j5)), '15820');
select pg_temp.d('jd', 'staff_do', 'job_cancel', jsonb_build_object('id', (select id from j5), 'reason', 'Test'));
select test.eq('cancelled: one refund of all that was paid, nothing owed', (select string_agg(kind || ':' || amount_cents, ',') from app.refund_ask where job_id = (select id from j5) and status = 'waiting') || '|' || pg_temp.owed('eve.owed@example.test'), 'asked:28250|none');
-- a job without a quote (a repeat visit): added charges count once, before and after its invoice is paid
create temp table j6 as with c as (insert into public.cleanguys_customers (name, email) values ('Fern Test', 'fern.owed@example.test') returning id), j as (
  insert into public.cleanguys_jobs (job_number, customer_id, customer_email, status, service_address, service_type, scheduled_date, quoted_amount_cad, final_amount_cad)
  select 'CG-J-OWED6', id, 'fern.owed@example.test', 'completed', '{"city":"Ajax"}', 'gutter_cleaning', pg_temp.today() - 2, 113, 113 from c returning id) select id from j;
select pg_temp.price((select id from j6), 'extra', '10');
select test.eq('no quote: the charge is on top once', pg_temp.owed('fern.owed@example.test'), 'job:12430');
select pg_temp.sv('job_pay_open', jsonb_build_object('email', 'fern.owed@example.test', 'job_id', (select id from j6)));
select test.eq('and still once on its invoice', pg_temp.owed('fern.owed@example.test') || '|' || (app.job_money((select id from j6)) ->> 'total_cents'), 'invoice:12430|12430');
insert into app.payment (reference, kind, method, status, amount_cents, captured_cents, currency) select number, 'charge', 'card', 'succeeded', 12430, 12430, 'cad' from public.cleanguys_invoices where job_id = (select id from j6);
select app.invoice_settle(number) from public.cleanguys_invoices where job_id = (select id from j6);
select pg_temp.price((select id from j6), 'extra', '50');
select pg_temp.price((select id from j6), 'less', '70');
select test.eq('no quote: more, then less, leaves one refund of the difference', app.job_money((select id from j6)) ->> 'total_cents' || '|' || pg_temp.owed('fern.owed@example.test') || '|' || pg_temp.credit((select id from j6)), '10170|none|2260');
-- a client who said an e-Transfer was sent, then paid by card: a later charge does not read as sent
select pg_temp.price((select id from j6), 'extra', '100');
insert into app.todo (title, priority, source, kind, role, job_id) values ('Check the bank', 1, 'etransfer:' || (select number from public.cleanguys_invoices where job_id = (select id from j6) and status = 'paid' limit 1), 'etransfer_sent', 'finance', (select id from j6));
select test.eq('an older e-Transfer note is not about the new invoice', app.client_owed('fern.owed@example.test') #>> '{0,told}', 'false');
