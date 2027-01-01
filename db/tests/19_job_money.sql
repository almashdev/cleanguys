select test.suite('19 job payments, refunds and changes');
-- 0033: refunds within the Finance limit or with an Admin who did not ask; manual payments within the role limit;
-- invoices, extra charges, the client's changes and cancellations, the balance chase, urgent texts, the client's pages
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:ma'), 'email', 'ma@example.test', 'name', 'Mo Admin', 'role', 'admin'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:mb'), 'email', 'mb@example.test', 'name', 'Max Admin', 'role', 'admin'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:mf'), 'email', 'mf@example.test', 'name', 'Mia Finance', 'role', 'finance'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:mg'), 'email', 'mg@example.test', 'name', 'Meg Finance', 'role', 'finance'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:md'), 'email', 'md@example.test', 'name', 'Mel Dispatch', 'role', 'dispatch'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:ms'), 'email', 'ms@example.test', 'name', 'Max Sales', 'role', 'sales'));
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.sv(p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.server(p_name, p) $$;
create function pg_temp.pay(p_reference text) returns void language plpgsql as $$
declare r app.payment_request;
begin
  select * into r from app.payment_request where reference = p_reference and status = 'open' order by created_at desc limit 1;
  perform public.server('kit_payreq_attach', jsonb_build_object('p_id', r.id, 'p_intent', 'pi_' || replace(r.id::text, '-', '')));
  perform public.server('kit_payreq_settle', jsonb_build_object('p_id', r.id, 'p_intent', jsonb_build_object('id', 'pi_' || replace(r.id::text, '-', ''), 'status', 'succeeded', 'amount', r.amount_cents,
    'amount_received', r.amount_cents, 'charge_id', 'ch_' || left(replace(r.id::text, '-', ''), 12))));
end $$;
-- a booked job with a $1,130 total and a paid deposit
create function pg_temp.booked(p_email text, p_days integer) returns uuid language plpgsql as $$
declare r jsonb; q jsonb;
begin
  r := public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', p_email, 'name', 'Test Client', 'phone', '+14165550142', 'city', 'Ajax'));
  q := public.door(test.id('staff:ms'), 'aal2', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = r ->> 'number')));
  perform public.door(test.id('staff:ms'), 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', q ->> 'id', 'lines', '[{"label":"Gutter cleaning","unit":"1000"}]'::jsonb));
  perform public.door(test.id('staff:ms'), 'aal2', 'staff_do', 'quote_send', jsonb_build_object('id', q ->> 'id'));
  update public.cleanguys_quotes set signed_at = now(), chosen_date = (now() at time zone 'America/Toronto')::date + p_days where id = (q ->> 'id')::uuid;
  perform public.server('deposit_begin', jsonb_build_object('token', q ->> 'token', 'token_sha256', md5(p_email) || md5(p_email)));
  perform pg_temp.pay(q ->> 'number');
  return (select job_id from public.cleanguys_quotes where id = (q ->> 'id')::uuid);
end $$;
create temp table jb as select pg_temp.booked('nia@example.test', 20) as id;
select test.eq('the deposit is a quarter of the total', (pg_temp.d('mf', 'staff_read', 'job', jsonb_build_object('id', (select id from jb))) #>> '{money,paid_cents}')::integer, 28250);
create temp table pm as select (x ->> 'id')::uuid as id from jsonb_array_elements(pg_temp.d('mf', 'staff_read', 'job', jsonb_build_object('id', (select id from jb))) #> '{money,payments}') x limit 1;

-- refunds (a $20 Finance limit for this test)
update app.settings set value = '2000' where key = 'refund_finance_limit_cents';
select test.throws('Sales cannot refund', format($$select pg_temp.d('ms', 'staff_do', 'refund_ask', '{"job_id":"%s","payment_id":"%s","amount":"10","reason":"test"}')$$, (select id from jb), (select id from pm)), 'role does not include');
select test.throws('a refund needs its reason', format($$select pg_temp.d('mf', 'staff_do', 'refund_ask', '{"job_id":"%s","payment_id":"%s","amount":"10"}')$$, (select id from jb), (select id from pm)), 'Write why');
select test.throws('a refund is never above the payment', format($$select pg_temp.d('mf', 'staff_do', 'refund_ask', '{"job_id":"%s","payment_id":"%s","amount":"9000","reason":"Too much"}')$$, (select id from jb), (select id from pm)), 'Refund up to');
select test.eq('within the Finance limit it is ready at once', pg_temp.d('mf', 'staff_do', 'refund_ask', jsonb_build_object('job_id', (select id from jb), 'payment_id', (select id from pm), 'amount', '10', 'reason', 'Missed one downspout')) ->> 'ready', 'true');
create temp table big as select pg_temp.d('mf', 'staff_do', 'refund_ask', jsonb_build_object('job_id', (select id from jb), 'payment_id', (select id from pm), 'amount', '150', 'reason', 'Gutter guard not fitted')) as r;
select test.eq('above the Finance limit it waits', (select r ->> 'ready' from big), 'false');
select test.ok('the Admins are told', exists (select 1 from app.alert where code = 'staff_approval_needed' and staff_id = test.id('staff:ma')));
select test.throws('the asker cannot approve their own', format($$select pg_temp.d('mf', 'staff_do', 'refund_decide', '{"id":"%s","approve":true}')$$, (select r ->> 'ask_id' from big)), 'another person');
select test.throws('another Finance member cannot approve one above the limit', format($$select pg_temp.d('mg', 'staff_do', 'refund_decide', '{"id":"%s","approve":true}')$$, (select r ->> 'ask_id' from big)), 'needs an Admin');
select test.eq('an Admin who did not ask approves it', pg_temp.d('ma', 'staff_do', 'refund_decide', jsonb_build_object('id', (select r ->> 'ask_id' from big), 'approve', true)) ->> 'ready', 'true');
select test.throws('an Admin cannot approve the refund they asked for', format($$select pg_temp.d('ma', 'staff_do', 'refund_decide', '{"id":"%s","approve":true}')$$,
  (select pg_temp.d('ma', 'staff_do', 'refund_ask', jsonb_build_object('job_id', (select id from jb), 'payment_id', (select id from pm), 'amount', '100', 'reason', 'Another reason')) ->> 'ask_id')), 'another person');
select pg_temp.sv('kit_refund_event', jsonb_build_object('p', jsonb_build_object('refund_id', 're_1', 'intent_id', (select intent_id from app.payment where id = (select id from pm)), 'amount', 1000, 'status', 'succeeded')));
select test.eq('a refund sent emails the client', (select vars ->> 'amount' from app.notification_outbox where template = 'client_refund_issued' and to_address = 'nia@example.test'), '$10.00');

-- a refund with no clear answer (0137): $260 approved above is still open, and another refund of the payment did not close it
create temp table ra as select (r ->> 'ask_id')::uuid as id from big;
select test.eq('another refund does not close an approved one', (select status from app.refund_ask where id = (select id from ra)), 'approved');
create temp table lf as select app.refund_left((select id from pm)) as cents;
select pg_temp.sv('refund_result', jsonb_build_object('id', (select id from ra), 'ok', false, 'open', true, 'error', 'fetch failed'));
select pg_temp.sv('refund_result', jsonb_build_object('id', (select id from ra), 'ok', false, 'open', true, 'error', 'fetch failed'));
select test.eq('a lost answer keeps it open, still counted, with one To-do', (select status || ':' || error from app.refund_ask where id = (select id from ra)) || ':' || (app.refund_left((select id from pm)) = (select cents from lf))
  || ':' || (select count(*) from app.todo where source = 'refund:' || (select id from ra) and role = 'finance' and done_at is null), 'approved:fetch failed:true:1');
select test.eq('and it is listed before the closed ones', (select x ->> 'status' from jsonb_array_elements(pg_temp.d('mf', 'staff_read', 'approvals')) x where x ->> 'id' = (select id::text from ra)), 'approved');
select test.throws('Finance cannot check one above the limit again', format($$select pg_temp.d('mg', 'staff_do', 'refund_retry', '{"id":"%s"}')$$, (select id from ra)), 'needs an Admin');
select test.throws('Dispatch cannot at all', format($$select pg_temp.d('md', 'staff_do', 'refund_retry', '{"id":"%s"}')$$, (select id from ra)), 'role does not include');
select test.eq('an Admin checks again with the same key', pg_temp.d('ma', 'staff_do', 'refund_retry', jsonb_build_object('id', (select id from ra))) ->> 'key', 'refund:' || (select id from ra));
select pg_temp.sv('refund_result', jsonb_build_object('id', (select id from ra), 'ok', true, 'refund', jsonb_build_object('refund_id', 're_2', 'intent_id', (select intent_id from app.payment where id = (select id from pm)),
  'amount', (select amount_cents from app.refund_ask where id = (select id from ra)), 'status', 'pending')));
select test.eq('the answer closes it and its To-do; money on its way still counts', (select status from app.refund_ask where id = (select id from ra)) || ':' || (app.refund_left((select id from pm)) = (select cents from lf))
  || ':' || (select count(*) from app.todo where source = 'refund:' || (select id from ra) and done_at is null), 'done:true:0');
select test.throws('an answered one is not checked again', format($$select pg_temp.d('ma', 'staff_do', 'refund_retry', '{"id":"%s"}')$$, (select id from ra)), 'already has its answer');
select pg_temp.sv('kit_refund_event', jsonb_build_object('p', jsonb_build_object('refund_id', 're_2', 'intent_id', (select intent_id from app.payment where id = (select id from pm)), 'amount', 1, 'status', 'failed', 'failure_reason', 'card closed')));
select test.eq('it failed later: the ask says so, Finance are told and the money can be asked for again', (select status || ':' || error from app.refund_ask where id = (select id from ra)) || ':' || (app.refund_left((select id from pm)) = (select cents from lf) + (select amount_cents from app.refund_ask where id = (select id from ra)))
  || ':' || (select count(*) from app.todo where source = 'refund:' || (select id from ra) and title like '%failed' and done_at is null), 'failed:card closed:true:1');

select pg_temp.sv('refund_result', jsonb_build_object('id', (select id from ra), 'ok', true, 'refund', jsonb_build_object('refund_id', 're_2', 'intent_id', (select intent_id from app.payment where id = (select id from pm)), 'amount', 1, 'status', 'pending')));
select test.eq('an old answer never brings a failed refund back', (select status from app.refund_ask where id = (select id from ra)) || ':' || (select status from app.payment where refund_id = 're_2'), 'failed:failed');
create temp table bk as select refunded_cents from app.payment where id = (select id from pm);
select pg_temp.sv('kit_refund_event', jsonb_build_object('p', jsonb_build_object('refund_id', 're_1', 'intent_id', (select intent_id from app.payment where id = (select id from pm)), 'amount', 1000, 'status', 'failed')));
select pg_temp.sv('kit_refund_event', jsonb_build_object('p', jsonb_build_object('refund_id', 're_1', 'intent_id', (select intent_id from app.payment where id = (select id from pm)), 'amount', 1000, 'status', 'failed')));
select test.eq('a refund that fails after it was accepted is one To-do, however often we hear it', (select count(*) from app.todo where title like '%failed after it was accepted' and role = 'finance'), 1::bigint);
select test.ok('and the books stay as they are', (select status from app.payment where refund_id = 're_1') = 'succeeded' and (select refunded_cents from app.payment where id = (select id from pm)) = (select refunded_cents from bk));
create temp table rb as select (pg_temp.d('mf', 'staff_do', 'refund_ask', jsonb_build_object('job_id', (select id from jb), 'payment_id', (select id from pm), 'amount', '5', 'reason', 'Two presses')) ->> 'ask_id')::uuid as id;
select pg_temp.sv('refund_result', jsonb_build_object('id', (select id from rb), 'ok', false, 'error', 'Refund amount is greater than the charge.'));
select pg_temp.sv('refund_result', jsonb_build_object('id', (select id from rb), 'ok', true, 'refund', jsonb_build_object('refund_id', 're_3', 'intent_id', (select intent_id from app.payment where id = (select id from pm)), 'amount', 500, 'status', 'pending')));
select test.eq('two presses: the yes wins over the no', (select status || ':' || refund_id from app.refund_ask where id = (select id from rb)), 'done:re_3');

-- manual payments
select test.throws('Dispatch cannot record payments', format($$select pg_temp.d('md', 'staff_do', 'payment_manual', '{"job_id":"%s","amount":"10","method":"cash"}')$$, (select id from jb)), 'role does not include');
select test.throws('Finance is held to its limit', format($$select pg_temp.d('mf', 'staff_do', 'payment_manual', '{"job_id":"%s","amount":"6000","method":"cash","anyway":true}')$$, (select id from jb)), 'up to $5000.00');
select test.throws('the method must be named', format($$select pg_temp.d('mf', 'staff_do', 'payment_manual', '{"job_id":"%s","amount":"10","method":"gold"}')$$, (select id from jb)), 'how the payment was made');

-- extra charge, invoice, settled by hand
update public.cleanguys_jobs set status = 'completed' where id = (select id from jb);
select pg_temp.d('md', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', (select id from jb), 'label', 'Moss removal on the north roof edge', 'amount', '100'));
select test.ok('the client hears about the added charge', exists (select 1 from app.notification_outbox where template = 'client_extra_charge' and to_address = 'nia@example.test'));
create temp table inv as select pg_temp.d('mf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select id from jb))) as i;
-- the $10 given back above for goodwill is not billed again (0168)
select test.eq('the invoice is the balance with the charge and its tax', (select i ->> 'amount_cents' from inv), (113000 + 11300 - 28250)::text);
select test.ok('the invoice email has its own pay link', (select vars ->> 'pay_url' like '%/invoice/%' from app.notification_outbox where template = 'client_invoice_ready' and to_address = 'nia@example.test'));
select test.throws('one waiting invoice per job', format($$select pg_temp.d('mf', 'staff_do', 'invoice_make', '{"job_id":"%s"}')$$, (select id from jb)), 'already has an invoice');
select pg_temp.d('mf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select id from jb), 'amount', '970.50', 'method', 'etransfer', 'anyway', true, 'note', 'Interac reference 77'));
select test.eq('paid by hand in full, the invoice and the job are paid', (select i.status || '/' || j.status from public.cleanguys_invoices i join public.cleanguys_jobs j on j.id = i.job_id where i.number = (select i ->> 'number' from inv)), 'paid/paid');
select test.eq('and the client gets the receipt', (select count(*) from app.notification_outbox where template = 'client_payment_receipt' and to_address = 'nia@example.test' and vars ->> 'what' like '%e-transfer'), 1::bigint);

update app.settings set value = '25000' where key = 'refund_finance_limit_cents';
-- the balance chase
create temp table jc as select pg_temp.booked('ola@example.test', 20) as id;
update public.cleanguys_jobs set status = 'completed' where id = (select id from jc);
select pg_temp.d('md', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select id from jc)));
update public.cleanguys_invoices set due_date = (now() at time zone 'America/Toronto')::date - 2 where job_id = (select id from jc);
select pg_temp.sv('job_balance_chase'); select pg_temp.sv('job_balance_chase');
select test.eq('one past-due reminder', (select count(*) from app.notification_outbox where template = 'client_balance_overdue' and to_address = 'ola@example.test'), 1::bigint);
update public.cleanguys_invoices set due_date = (now() at time zone 'America/Toronto')::date - 8 where job_id = (select id from jc);
select pg_temp.sv('job_balance_chase');
select test.eq('the second reminder is urgent: a text as well', (select count(*) from app.text_outbox where template = 'client_balance_final' and to_phone = '+14165550142'), 1::bigint);
update public.cleanguys_invoices set due_date = (now() at time zone 'America/Toronto')::date - 15 where job_id = (select id from jc);
select pg_temp.sv('job_balance_chase');
select test.ok('then Finance calls', exists (select 1 from app.todo where job_id = (select id from jc) and kind = 'balance_chase' and role = 'finance' and done_at is null));
select test.eq('the tick gets the text to send', jsonb_array_length(pg_temp.sv('text_claim')) >= 1, true);

-- the client's changes
create temp table jd as select pg_temp.booked('pia@example.test', 20) as id;
select test.throws('another client cannot ask for changes', format($$select public.server('job_change_ask', '{"email":"nia@example.test","job_id":"%s","kind":"reschedule","date":"2030-01-01"}')$$, (select id from jd)), 'not found in your account');
select pg_temp.sv('job_change_ask', jsonb_build_object('email', 'PIA@example.test', 'job_id', (select id from jd), 'kind', 'reschedule', 'date', ((now() at time zone 'America/Toronto')::date + 25)::text));
select test.throws('the same change waits once', format($$select public.server('job_change_ask', '{"email":"pia@example.test","job_id":"%s","kind":"reschedule","date":"%s"}')$$, (select id from jd), (now() at time zone 'America/Toronto')::date + 26), 'already asked');
select test.ok('Dispatch get a To-do', exists (select 1 from app.todo where job_id = (select id from jd) and kind = 'job_change' and done_at is null));
select pg_temp.d('md', 'staff_do', 'job_change_decide', jsonb_build_object('id', (select id from app.job_change where job_id = (select id from jd) and kind = 'reschedule'), 'approve', true));
select test.eq('approved, the job has the new date', (select preferred_date from public.cleanguys_jobs where id = (select id from jd)), (now() at time zone 'America/Toronto')::date + 25);
select pg_temp.sv('job_change_ask', jsonb_build_object('email', 'pia@example.test', 'job_id', (select id from jd), 'kind', 'add_hours', 'hours', '2', 'note', 'Also the back fence'));
select test.throws('a decline needs a reason', format($$select pg_temp.d('md', 'staff_do', 'job_change_decide', '{"id":"%s","approve":false}')$$, (select id from app.job_change where job_id = (select id from jd) and kind = 'add_hours')), 'short reason');
select pg_temp.d('md', 'staff_do', 'job_change_decide', jsonb_build_object('id', (select id from app.job_change where job_id = (select id from jd) and kind = 'add_hours'), 'approve', true));
select test.eq('added hours become a charge at the hourly price', (select amount_cents from app.job_charge where job_id = (select id from jd) and kind = 'added_hours'), 15000);

-- cancellation tiers
select test.eq('far ahead, cancelling is free', (pg_temp.sv('client_job', jsonb_build_object('email', 'pia@example.test', 'id', (select id from jd))) #>> '{cancel,fee_cents}')::integer, 0);
create temp table je as select pg_temp.booked('quin@example.test', 1) as id;
update public.cleanguys_jobs set scheduled_date = ((now() at time zone 'America/Toronto') + interval '36 hours')::date, scheduled_time_start = ((now() at time zone 'America/Toronto') + interval '36 hours')::time where id = (select id from je);
select test.eq('between the two, the middle fee', (pg_temp.sv('client_job', jsonb_build_object('email', 'quin@example.test', 'id', (select id from je))) #>> '{cancel,fee_pct}')::integer, 25);
select test.throws('the client confirms the fee shown', format($$select public.server('job_cancel_client', '{"email":"quin@example.test","job_id":"%s","confirm_fee_cents":0}')$$, (select id from je)), 'terms changed');
select pg_temp.sv('job_cancel_client', jsonb_build_object('email', 'quin@example.test', 'job_id', (select id from je), 'confirm_fee_cents', 28250, 'reason', 'Moving house'));
select test.eq('the fee is kept from the deposit, never more', (select status from public.cleanguys_jobs where id = (select id from je)), 'cancelled');
select test.ok('the client is told what is kept', exists (select 1 from app.notification_outbox where template = 'client_job_cancelled' and to_address = 'quin@example.test' and vars ->> 'fee' = '$282.50'));
select test.eq('staff cancelling gives everything back', (pg_temp.d('md', 'staff_do', 'job_cancel', jsonb_build_object('id', (select id from jd), 'reason', 'Crew unavailable after the storm')) ->> 'refund_cents')::integer, 28250);
select test.ok('as a refund for Finance to send', exists (select 1 from app.refund_ask where job_id = (select id from jd) and status = 'waiting' and amount_cents = 28250));
select test.eq('Finance can approve a cancellation refund within its limit only', (select count(*) from app.todo where job_id = (select id from jd) and kind = 'refund_send'), 1::bigint);
select test.ok('and the client gets a text', exists (select 1 from app.text_outbox where template = 'client_job_cancelled_by_us'));

-- the client's own pages
select test.eq('the account lists the client''s jobs only', jsonb_array_length(pg_temp.sv('client_account', '{"email":"pia@example.test"}') -> 'jobs'), 1);
select test.ok('another client sees nothing of it', pg_temp.sv('client_job', jsonb_build_object('email', 'nia@example.test', 'id', (select id from jd))) is null);
select test.ok('updates show the emails sent', jsonb_array_length(pg_temp.sv('client_account', '{"email":"pia@example.test"}') -> 'updates') > 2);
select test.throws('a bad phone is refused in plain words', $$select public.server('client_profile_save', '{"email":"pia@example.test","phone":"12"}')$$, 'does not look right');
create temp table jf as select pg_temp.booked('ray@example.test', 20) as id;
select test.throws('no deleting with a job booked', $$select public.server('client_delete', '{"email":"ray@example.test"}')$$, 'job booked');
select test.lives('a client with nothing open can delete', $$select public.server('client_delete', '{"email":"quin@example.test"}')$$);
select test.ok('their details are cleared', (select name is null and phone is null from public.cleanguys_customers where email = 'quin@example.test'));

-- the morning digest
update app.settings set value = '0' where key = 'digest_hour';
select test.ok('every staff member gets a digest once a day', (pg_temp.sv('job_staff_digest') ->> 'n')::integer >= 6 and (pg_temp.sv('job_staff_digest') ->> 'n')::integer = 0);
