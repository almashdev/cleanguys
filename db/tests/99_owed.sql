select test.suite('99 what a client owes');
-- the limit on what staff take off alone has its own test (price_guard)
update app.settings set value = '100' where key = 'price_drop_max_pct';
-- 0168: every open amount in one list, a changed price that the offer and the invoice follow, quiet changes, no dead ends
\ir _jobs.psql
create function pg_temp.mails(p_to text, p_code text) returns bigint language sql as $$ select count(*) from app.notification_outbox where to_address = p_to and template = p_code $$;
create function pg_temp.last(p_to text, p_code text) returns jsonb language sql as $$ select vars from app.notification_outbox where to_address = p_to and template = p_code order by created_at desc, ctid desc limit 1 $$;
create function pg_temp.owed(p_to text) returns text language sql as $$ select coalesce(string_agg((x ->> 'kind') || ':' || (x ->> 'cents'), ',' order by x ->> 'kind', (x ->> 'cents')::int), 'none') from jsonb_array_elements(app.client_owed(p_to)) x $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
create function pg_temp.credit(p_job uuid) returns text language sql as $$ select coalesce(string_agg(amount_cents::text, ',' order by amount_cents), 'none') from app.refund_ask where job_id = p_job and kind = 'price' and status = 'waiting' $$;
create function pg_temp.price(p_job uuid, p_kind text, p_amount text, p_tell boolean default true) returns jsonb language sql as $$ select pg_temp.d('jd', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', p_job, 'kind', p_kind, 'label', 'Price change ' || p_amount, 'amount', p_amount, 'tell', p_tell)) $$;
create function pg_temp.quoted(p_email text, p_unit text) returns jsonb language plpgsql as $$
declare r jsonb; q jsonb;
begin
  r := public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', p_email, 'name', 'Olive Test', 'phone', '+15550100142', 'address', '12 Test Street', 'city', 'Ajax'));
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
select test.eq('done and not invoiced: staff see the rest, the client is asked for nothing', app.job_to_invoice((select id from j1)) || ':' || pg_temp.owed('ann.owed@example.test') || ':' || coalesce(pg_temp.sv('client_job', jsonb_build_object('email', 'ann.owed@example.test', 'id', (select id from j1))) #>> '{money,balance_cents}', 'not said'), '96050:none:not said');
select pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select id from j1)));
create temp table p1 as select view_token::text as token from public.cleanguys_invoices where job_id = (select id from j1);
select test.eq('its invoice is what is owed', pg_temp.owed('ann.owed@example.test'), 'invoice:96050');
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
select test.eq('one email, with what is left and the invoice to pay', (select v ->> 'left' || '|' || (v ->> 'later') || '|' || (v ->> 'pay_url' like '%/invoice/%') from pg_temp.last('ann.owed@example.test', 'client_extra_charge') v) || '|' || pg_temp.mails('ann.owed@example.test', 'client_invoice_ready'), '$917.00|false|true|1');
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
select pg_temp.d('jf', 'staff_do', 'refund_decide', jsonb_build_object('id', (select id from a2), 'approve', true, 'amount', '45.20'));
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
select pg_temp.d('jd', 'staff_do', 'job_schedule', jsonb_build_object('id', (select id from j5), 'date', pg_temp.today() + 6, 'fleet_id', (select id from c5), 'force', true, 'force_reason', 'Agreed with the crew', 'tell', false));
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
select test.eq('no quote: the charge is on top once', app.job_to_invoice((select id from j6)), 12430);
select pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select id from j6)));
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

-- ---------------------------------------------------------------- nobody is shown or emailed a debt they may not have
create function pg_temp.visit(p_tag text, p_cad numeric, p_status text default 'completed') returns uuid language sql as $$
  with c as (insert into public.cleanguys_customers (name, email) values ('Vic Test', p_tag || '.vis@example.test') returning id)
  insert into public.cleanguys_jobs (job_number, customer_id, customer_email, status, service_address, service_type, scheduled_date, quoted_amount_cad)
  select 'CG-J-' || upper(p_tag), id, p_tag || '.vis@example.test', p_status, '{"city":"Ajax"}', 'gutter_cleaning', pg_temp.today() - 2, p_cad from c returning id $$;
create function pg_temp.invoiced(p_job uuid, p_paid boolean) returns uuid language plpgsql as $$ declare i public.cleanguys_invoices; begin
  update public.cleanguys_jobs set status = 'completed' where id = p_job and status = 'quote_accepted';
  perform pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', p_job));
  if p_paid then perform pg_temp.carded(p_job); end if; return p_job; end $$;
create function pg_temp.carded(p_job uuid) returns void language plpgsql as $$ declare i public.cleanguys_invoices; begin
  select * into i from public.cleanguys_invoices where job_id = p_job and status not in ('paid', 'void');
  insert into app.payment (reference, kind, method, status, amount_cents, captured_cents, currency, intent_id, charge_id) select i.number, 'charge', 'card', 'succeeded', x, x, 'cad', 'pi_' || i.number, 'ch_' || i.number from (select app.invoice_left(i) x) y;
  perform app.invoice_settle(i.number); end $$;
create function pg_temp.asks(p_job uuid) returns text language sql as $$ select coalesce(string_agg(kind || ':' || status || ':' || amount_cents, ',' order by created_at, amount_cents), 'none') from app.refund_ask where job_id = p_job $$;
create temp table v as select 'gone' k, pg_temp.invoiced(pg_temp.visit('gone', 113), false) id;
select pg_temp.d('ja', 'admin_do', 'desk_invoice_void', jsonb_build_object('id', (select id from public.cleanguys_invoices where job_id = (select id from v where k = 'gone'))));
select pg_temp.price((select id from v where k = 'gone'), 'extra', '20');
select test.eq('an invoice staff cancelled is not asked for again, also after a change', pg_temp.owed('gone.vis@example.test') || ':' || (select count(*) from public.cleanguys_invoices where job_id = (select id from v where k = 'gone')), 'none:1');
select test.ok('and the email names no amount that is left', (pg_temp.last('gone.vis@example.test', 'client_extra_charge') ->> 'left') is null);
insert into v select 'outside', pg_temp.visit('outside', 113, 'paid');
update public.cleanguys_jobs set paid_outside_cents = 11300 where id = (select id from v where k = 'outside');
select test.eq('paid outside this site: nothing is owed or billed', pg_temp.owed('outside.vis@example.test') || ':' || app.job_to_invoice((select id from v where k = 'outside')), 'none:0');
select pg_temp.price((select id from v where k = 'outside'), 'extra', '10');
select test.eq('a new charge bills only itself', pg_temp.owed('outside.vis@example.test'), 'invoice:1130');
insert into v select 'gift', pg_temp.visit('gift', 113);
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select id from v where k = 'gift'), 'amount', '113', 'method', 'cash'));
update app.payment set refunded_cents = 3000 where reference = 'CG-J-GIFT';
select test.throws('goodwill on a job paid by hand with no invoice is never billed', format($$select pg_temp.d('jf', 'staff_do', 'invoice_make', '{"job_id":"%s"}')$$, (select id from v where k = 'gift')), 'Nothing is left to pay');
insert into v select 'part', pg_temp.invoiced(pg_temp.visit('part', 113), false);
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select id from v where k = 'part'), 'amount', '50', 'method', 'cash'));
update app.payment set refunded_cents = 5000 where reference = (select number from public.cleanguys_invoices where job_id = (select id from v where k = 'part'));
select test.eq('nor on an open invoice', pg_temp.owed('part.vis@example.test'), 'invoice:6300');
select pg_temp.carded((select id from v where k = 'part'));
select test.eq('and paying what it asks closes it', (select status from public.cleanguys_jobs where id = (select id from v where k = 'part')), 'paid');

-- who approves the refund of a lower price, and what they approve
insert into v select 'own', pg_temp.invoiced(pg_temp.booked('own.owed@example.test', 5), true);
-- one transaction gives both payments the same time: this order splits the refund over the two of them
update app.payment set created_at = created_at + interval '1 day' where reference = any (app.job_refs((select id from v where k = 'own'))) and amount_cents = 28250;
select pg_temp.d('ja', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', (select id from v where k = 'own'), 'kind', 'less', 'label', 'Half was done', 'amount', '700'));
select test.eq('who took the price down is who asked', (select s.name from app.refund_ask a join app.staff s on s.id = a.asked_by where a.job_id = (select id from v where k = 'own') and a.status = 'waiting' limit 1), 'Jo Admin');
create function pg_temp.approve(p_who text, p_job uuid, p_amount text) returns text language sql as $$ select format('select pg_temp.d(%L, ''staff_do'', ''refund_decide'', %L)', p_who, jsonb_strip_nulls(jsonb_build_object('id', (select id from app.refund_ask where job_id = p_job and status = 'waiting' order by amount_cents desc limit 1), 'approve', true, 'amount', p_amount))) $$;
select test.throws('one Admin alone cannot lower a price and approve a refund above the limit', pg_temp.approve('ja', (select id from v where k = 'own'), '508.50'), 'another person');
select test.eq('the page says so', (select string_agg(x ->> 'mine', ',') from jsonb_array_elements(pg_temp.d('ja', 'staff_read', 'approvals')) x where x ->> 'job_id' = (select id::text from v where k = 'own') and x ->> 'status' = 'waiting'), 'true,true');
select test.throws('Finance alone neither, above its limit', pg_temp.approve('jf', (select id from v where k = 'own'), '508.50'), 'needs an Admin');
insert into v select 'small', pg_temp.invoiced(pg_temp.booked('small.owed@example.test', 5), true);
select pg_temp.d('ja', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', (select id from v where k = 'small'), 'kind', 'less', 'label', 'A window', 'amount', '50'));
select test.throws('an approval names its amount', pg_temp.approve('ja', (select id from v where k = 'small'), null), 'names the amount');
select pg_temp.price((select id from v where k = 'small'), 'less', '100');
select test.throws('an amount that changed since is not approved', pg_temp.approve('ja', (select id from v where k = 'small'), '56.50'), 'The amount is now $169.50');
select test.lives('up to the limit one person may, as before', pg_temp.approve('ja', (select id from v where k = 'small'), '169.50'));
select test.eq('approved once', pg_temp.asks((select id from v where k = 'small')), 'price:approved:16950');
update app.refund_ask set status = 'failed' where job_id = (select id from v where k = 'small');
select test.eq('a refund the card company could not send waits again', pg_temp.asks((select id from v where k = 'small')), 'price:failed:16950,price:waiting:16950');
select test.ok('an approval and a price change take the job first', (select position('from public.cleanguys_jobs' in prosrc) < position('from app.refund_ask where id = (p ->> ''id'')::uuid for update' in prosrc) from pg_proc where oid = 'app.refund_decide(jsonb)'::regprocedure)
  and (select position('for update' in prosrc) < position('app.job_credit(' in prosrc) from pg_proc where oid = 'app.job_credit_sync(uuid)'::regprocedure));
insert into v select 'byhand', pg_temp.visit('byhand', 1130);
select pg_temp.d('ja', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select id from v where k = 'byhand'), 'amount', '1130', 'method', 'etransfer'));
select pg_temp.d('ja', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', (select id from v where k = 'byhand'), 'kind', 'less', 'label', 'Half', 'amount', '500'));
select test.throws('nor is money given back by hand recorded by who lowered the price, above the limit', format($$select pg_temp.d('ja', 'staff_do', 'refund_hand_done', '{"job_id":"%s","amount":"565"}')$$, (select id from v where k = 'byhand')), 'another person');

-- the sums after a price that went up and down, a goodwill refund, and a job with no price
insert into v select 'vee', pg_temp.invoiced(pg_temp.booked('vee.owed@example.test', 5), true);
select pg_temp.price((select id from v where k = 'vee'), 'extra', '50'); select pg_temp.price((select id from v where k = 'vee'), 'less', '100');
select test.lives('the refund of the difference is approved', pg_temp.approve('ja', (select id from v where k = 'vee'), '56.50'));
select pg_temp.price((select id from v where k = 'vee'), 'extra', '200');
select test.eq('a later charge asks for all of itself', pg_temp.owed('vee.owed@example.test'), 'invoice:22600');
insert into v select 'kind', pg_temp.invoiced(pg_temp.booked('kind.owed@example.test', 5), true);
update app.payment set refunded_cents = 11300 where reference = (select number from public.cleanguys_invoices where job_id = (select id from v where k = 'kind'));
select pg_temp.price((select id from v where k = 'kind'), 'less', '100');
select test.eq('goodwill never uses up a later price cut, and the email says it', pg_temp.credit((select id from v where k = 'kind')) || ':' || (pg_temp.last('kind.owed@example.test', 'client_extra_charge') ->> 'credit'), '11300:$113.00');
insert into v select 'noprice', pg_temp.visit('noprice', null);
select pg_temp.price((select id from v where k = 'noprice'), 'extra', '100'); select pg_temp.invoiced((select id from v where k = 'noprice'), false);
select test.eq('a job with no price counts its charge once', app.job_money((select id from v where k = 'noprice')) ->> 'total_cents' || ':' || pg_temp.owed('noprice.vis@example.test'), '11300:invoice:11300');
select pg_temp.carded((select id from v where k = 'noprice')); select pg_temp.price((select id from v where k = 'noprice'), 'less', '20');
select test.eq('and gives back what was taken off', pg_temp.owed('noprice.vis@example.test') || ':' || pg_temp.credit((select id from v where k = 'noprice')), 'none:2260');

-- a payment and a price change at the same moment (two sessions: the script in the review)
insert into v select 'now', pg_temp.invoiced(pg_temp.booked('now.owed@example.test', 5), false);
select pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', (select view_token from public.cleanguys_invoices where job_id = (select id from v where k = 'now')), 'token_sha256', repeat('7', 64)));
select pg_temp.sv('kit_payreq_attach', jsonb_build_object('p_id', id, 'p_intent', 'pi_owed7')) from app.payment_request where token_sha256 = repeat('7', 64);
select pg_temp.sv('kit_payreq_settle', jsonb_build_object('p_id', id, 'p_intent', jsonb_build_object('id', 'pi_owed7', 'status', 'requires_capture', 'amount', amount_cents))) from app.payment_request where token_sha256 = repeat('7', 64);
select test.throws('the price waits while the money is taken', format($$select pg_temp.price('%s', 'less', '100')$$, (select id from v where k = 'now')), 'paying right now');
select pg_temp.pay((select number from public.cleanguys_invoices where job_id = (select id from v where k = 'now')));
select pg_temp.price((select id from v where k = 'now'), 'less', '100');
select test.eq('then it goes down, with one refund', (select status from public.cleanguys_jobs where id = (select id from v where k = 'now')) || ':' || pg_temp.credit((select id from v where k = 'now')), 'paid:11300');

-- what hangs on the price: the thank-you to a friend, the partner's commission, the deposit link, the words about money by hand
insert into public.cleanguys_customers (name, email, refer_code) values ('Rae Test', 'rae.owed@example.test', 'RAEOWED1');
insert into v select 'friend', pg_temp.booked('friend.owed@example.test', 5);
insert into app.referral (referrer_id, friend_key, status) select id, app.email_key('friend.owed@example.test'), 'open' from public.cleanguys_customers where email = 'rae.owed@example.test';
update public.cleanguys_customers set phone = null where email in ('friend.owed@example.test', 'rae.owed@example.test');
select pg_temp.invoiced((select id from v where k = 'friend'), false);
select pg_temp.price((select id from v where k = 'friend'), 'less', '750');
select test.eq('paid because the price went down: the friend who sent them is thanked', (select status from public.cleanguys_jobs where id = (select id from v where k = 'friend')) || ':' || pg_temp.mails('rae.owed@example.test', 'client_referral_earned'), 'paid:1');
insert into v select 'partner', pg_temp.booked('partner.owed@example.test', 5);
insert into app.referral_partner (name, kind, email, code) values ('Pat Partner', 'other', 'pat.owed@example.test', 'PATOWE');
update app.lead set referral_partner_id = (select id from app.referral_partner where code = 'PATOWE') where id = (select lead_id from app.quote_request where email = 'partner.owed@example.test');
select pg_temp.price((select id from v where k = 'partner'), 'less', '500'); select pg_temp.invoiced((select id from v where k = 'partner'), true);
select test.eq('a partner earns on the price that was paid', (select sum(base_cents) from app.referral_earning where job_id = (select id from v where k = 'partner')), 50000::bigint);
create temp table q9 as select pg_temp.quoted('dep.owed@example.test', '900') as q;
update public.cleanguys_quotes set signed_at = now(), chosen_date = pg_temp.today() + 5 where id = (select (q ->> 'id')::uuid from q9);
select pg_temp.sv('deposit_begin', jsonb_build_object('token', (select q ->> 'token' from q9), 'token_sha256', repeat('8', 64)));
select pg_temp.d('js', 'staff_do', 'quote_book_now', jsonb_build_object('id', (select q ->> 'id' from q9), 'reason', 'Agreed on the phone'));
insert into v select 'dep', job_id from public.cleanguys_quotes where id = (select (q ->> 'id')::uuid from q9);
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select id from v where k = 'dep'), 'amount', '1130', 'method', 'cash'));
select test.eq('a deposit link takes nothing once the job is paid', app.payreq_due((select q ->> 'number' from q9)), 0);
select pg_temp.price((select id from v where k = 'dep'), 'less', '100');
select pg_temp.d('jf', 'staff_do', 'refund_hand_done', jsonb_build_object('job_id', (select id from v where k = 'dep'), 'amount', '113'));
update public.cleanguys_jobs set status = 'completed' where id = (select id from v where k = 'byhand');

-- what the card company answers, and when. ans: the answer to one refund; went: what is on the list
create function pg_temp.ans(p_id uuid, p_ok boolean, p_refund text default null, p_status text default 'succeeded') returns void language sql as $$
  select public.server('refund_result', jsonb_build_object('id', a.id, 'ok', p_ok, 'error', case when p_ok then '' else 'no' end) || case when p_refund is null then '{}' else jsonb_build_object('refund', jsonb_build_object('refund_id', p_refund, 'intent_id', y.intent_id, 'charge_id', y.charge_id, 'status', p_status, 'amount', a.amount_cents)) end)
    from app.refund_ask a join app.payment y on y.id = a.payment_id where a.id = p_id $$;
create function pg_temp.fails(p_id uuid) returns void language sql as $$
  select public.server('kit_refund_event', jsonb_build_object('p', jsonb_build_object('refund_id', a.refund_id, 'intent_id', y.intent_id, 'charge_id', y.charge_id, 'status', 'failed', 'amount', a.amount_cents))) from app.refund_ask a join app.payment y on y.id = a.payment_id where a.id = p_id $$;
create function pg_temp.went(p_k text) returns text language sql as $$ select coalesce(string_agg(a.kind || ' ' || a.status || ' ' || a.amount_cents, ', ' order by a.created_at, a.status), 'none') from app.refund_ask a join v on v.id = a.job_id where v.k = p_k $$;
create function pg_temp.lowered(p_k text) returns uuid language plpgsql as $$ declare v_job uuid := pg_temp.booked(p_k || '.owed@example.test', 5); begin
  if p_k <> 'lost' then perform pg_temp.invoiced(v_job, true); end if;
  insert into v values (p_k, v_job); perform pg_temp.price(v_job, 'less', case when p_k = 'lost' then '900' else '100' end); execute pg_temp.approve('jf', v_job, case when p_k = 'lost' then '169.50' else '113' end);
  return (select id from app.refund_ask where job_id = v_job and status = 'approved'); end $$;
create temp table n as select k, pg_temp.lowered(k) a from unnest(array['twice', 'lost', 'nocard', 'big']) k;
-- two presses: the second is refused, then the yes of the first is written down
select pg_temp.ans(a, false) from n where k = 'twice';
select test.eq('a refused refund of a lower price waits again', pg_temp.went('twice'), 'price failed 11300, price waiting 11300');
select pg_temp.ans(a, true, 're_owed_twice') from n where k = 'twice';
select test.eq('it went through after all: the second one is taken away', pg_temp.went('twice') || ':' || app.job_credit((select id from v where k = 'twice')), 'price done 11300, price withdrawn 11300:0');
select test.ok('and so is its To do', not exists (select 1 from app.todo where source = 'price:' || (select id from v where k = 'twice') and done_at is null));
-- it fails after its job was cancelled (a deposit of $282.50, the price down to $113.00)
select pg_temp.ans(a, true, 're_owed_lost', 'pending') from n where k = 'lost';
select pg_temp.d('jd', 'staff_do', 'job_cancel', jsonb_build_object('id', id, 'reason', 'Rain all week')) from v where k = 'lost';
select pg_temp.fails(a) from n where k = 'lost';
select test.ok('no To do says it waits on Approvals when it does not', (select detail like '%send it by e-Transfer and record it.' from app.todo where source = 'refund:' || (select a from n where k = 'lost') and done_at is null));
select test.lives('it is sent by e-Transfer and written down', format($$select pg_temp.d('jf', 'staff_do', 'refund_etransfer', '{"id":"%s"}')$$, (select a from n where k = 'lost')));
-- a card that cannot take money back
select pg_temp.ans(a, true, 're_owed_nocard', 'pending') from n where k = 'nocard';
select pg_temp.fails(a) from n where k = 'nocard';
select test.ok('the To do says it waits again', (select detail like '%waits on Approvals again.' from app.todo where source = 'refund:' || (select a from n where k = 'nocard') and done_at is null));
select test.ok('Approvals offers to record an e-Transfer on the failed one only', (select bool_and((x ->> 'by_hand')::boolean = (x ->> 'id' = (select a::text from n where k = 'nocard'))) from jsonb_array_elements(pg_temp.d('jf', 'staff_read', 'approvals')) x where x ->> 'job_id' = (select id::text from v where k = 'nocard')));
select test.throws('Dispatch cannot record it', format($$select pg_temp.d('jd', 'staff_do', 'refund_etransfer', '{"id":"%s"}')$$, (select a from n where k = 'nocard')), 'role');
select pg_temp.d('jf', 'staff_do', 'refund_etransfer', jsonb_build_object('id', a)) from n where k = 'nocard';
select test.eq('recorded once: nothing waits and nothing is owed either way', pg_temp.went('nocard') || ':' || app.job_credit((select id from v where k = 'nocard')) || ':' || pg_temp.owed('nocard.owed@example.test'), 'price done 11300, price withdrawn 11300:0:none');
select test.eq('the client reads how it came back', pg_temp.last('nocard.owed@example.test', 'client_refund_issued') ->> 'method' || ':' || (pg_temp.last('nocard.owed@example.test', 'client_refund_issued') ->> 'amount'), 'etransfer:$113.00');
select test.throws('not a second time', format($$select pg_temp.d('jf', 'staff_do', 'refund_etransfer', '{"id":"%s"}')$$, (select a from n where k = 'nocard')), 'cannot be recorded');
select public.server('job_ledger');
select test.eq('the books take it from the bank', (select max(l.account_code) from app.journal g join app.journal_line l on l.journal_id = g.id join app.payment y on g.source_key = 'refund:' || y.id where y.refund_id = 'etransfer:' || (select a from n where k = 'nocard') and l.credit_cents > 0 and l.account_code < '1100'), '1010');
-- the price went up again in the meantime: what failed is not owed any more
select pg_temp.ans(a, false) from n where k = 'big';
select pg_temp.price((select id from v where k = 'big'), 'extra', '100');
select test.throws('a refund that is not owed any more is not recorded', format($$select pg_temp.d('jf', 'staff_do', 'refund_etransfer', '{"id":"%s"}')$$, (select a from n where k = 'big')), 'cannot be recorded');
-- the client cancels late: the refund by the terms has the lower price in it, so the failed one is not sent beside it
insert into v select 'late', pg_temp.booked('late.owed@example.test', 5);
select pg_temp.price((select id from v where k = 'late'), 'less', '768');
select pg_temp.approve('jf', (select id from v where k = 'late'), '20.34') as go \gset
:go;
create temp table late as select id a from app.refund_ask where job_id = (select id from v where k = 'late') and status = 'approved';
select pg_temp.ans(a, false) from late;
update public.cleanguys_jobs set scheduled_date = pg_temp.today() where id = (select id from v where k = 'late');
select pg_temp.sv('job_cancel_client', jsonb_build_object('email', 'late.owed@example.test', 'job_id', (select id from v where k = 'late'), 'confirm_fee_cents', 13108));
select test.eq('a late cancellation pays back all but its fee, once', pg_temp.went('late'), 'price failed 2034, price withdrawn 2034, asked waiting 15142');
select test.eq('Approvals offers no e-Transfer on the failed one', (select bool_or((x ->> 'by_hand')::boolean) from jsonb_array_elements(pg_temp.d('jf', 'staff_read', 'approvals')) x where x ->> 'job_id' = (select id::text from v where k = 'late')), false);
select test.throws('and none is recorded', format($$select pg_temp.d('jf', 'staff_do', 'refund_etransfer', '{"id":"%s"}')$$, (select a from late)), 'cannot be recorded');
-- the person who took a large amount off cannot record a new cut alone on the refund that failed before
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:jb'), 'email', 'jb@example.test', 'name', 'Jo Second', 'role', 'admin'));
insert into v select 'alone', pg_temp.booked('alone.owed@example.test', 5);
select pg_temp.invoiced((select id from v where k = 'alone'), true);
create function pg_temp.boss(p_kind text) returns jsonb language sql as $$ select pg_temp.d('ja', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', (select id from v where k = 'alone'), 'kind', p_kind, 'label', 'Price change', 'amount', '300')) $$;
select pg_temp.boss('less');
select pg_temp.approve('jb', (select id from v where k = 'alone'), '339') as go \gset
:go;
create temp table alone as select id a from app.refund_ask where job_id = (select id from v where k = 'alone') and status = 'approved';
select pg_temp.ans(a, false) from alone;
select pg_temp.boss('extra');
select pg_temp.boss('less');
select test.throws('who lowered the price does not record it alone', format($$select pg_temp.d('ja', 'staff_do', 'refund_etransfer', '{"id":"%s"}')$$, (select a from alone)), 'another person');
select test.lives('another Admin records it', format($$select pg_temp.d('jb', 'staff_do', 'refund_etransfer', '{"id":"%s"}')$$, (select a from alone)));
select test.eq('once', app.job_credit((select id from v where k = 'alone')), 0);
-- the answers take the job before the refund and the payment (two sessions: the script in the review)
select test.ok('an answer of the card company takes the job first', (select bool_and(position('from public.cleanguys_jobs' in prosrc) between 1 and position('into ' || case proname when 'refund_event' then 'v_parent' else 'a' end || ' from' in prosrc)) from pg_proc where oid in ('app.refund_event(jsonb)'::regprocedure, 'app.refund_result(jsonb)'::regprocedure, 'app.refund_etransfer(jsonb)'::regprocedure)));
-- an open invoice that a refund from before left with nothing to pay
insert into v select 'zero', pg_temp.invoiced(pg_temp.booked('zero.owed@example.test', 5), false);
insert into app.payment (reference, kind, method, status, amount_cents, captured_cents, refunded_cents, currency) select number, 'charge', 'card', 'succeeded', 84750, 84750, 84750, 'cad' from public.cleanguys_invoices where job_id = (select id from v where k = 'zero');
update public.cleanguys_invoices set due_date = pg_temp.today() - 3 where job_id = (select id from v where k = 'zero');
select public.server('job_balance_chase');
select test.eq('nobody is reminded of $0.00', pg_temp.mails('zero.owed@example.test', 'client_balance_overdue'), 0::bigint);
update app.settings set value = '30' where key = 'price_drop_max_pct';
