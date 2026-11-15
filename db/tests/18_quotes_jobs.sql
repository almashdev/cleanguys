select test.suite('18 quotes to booked jobs');
-- 0032: one quote per request with lines, HST, rush, a code and a hand-set price; sent, signed, deposit paid, booked
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:qa'), 'email', 'qa@example.test', 'name', 'Quinn Admin', 'role', 'admin'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:qs'), 'email', 'qs@example.test', 'name', 'Quin Sales', 'role', 'sales'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:qd'), 'email', 'qd@example.test', 'name', 'Quin Dispatch', 'role', 'dispatch'));
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.sv(p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.server(p_name, p) $$;
-- a stand-in for the processor: the intent the pay page would read back
create function pg_temp.pay(p_reference text) returns void language plpgsql as $$
declare r app.payment_request;
begin
  select * into r from app.payment_request where reference = p_reference and status = 'open' order by created_at desc limit 1;
  perform public.server('kit_payreq_attach', jsonb_build_object('p_id', r.id, 'p_intent', 'pi_' || replace(r.id::text, '-', '')));
  perform public.server('kit_payreq_settle', jsonb_build_object('p_id', r.id, 'p_intent', jsonb_build_object('id', 'pi_' || replace(r.id::text, '-', ''), 'status', 'succeeded', 'amount', r.amount_cents,
    'amount_received', r.amount_cents, 'charge_id', 'ch_' || left(replace(r.id::text, '-', ''), 12), 'card', jsonb_build_object('brand', 'visa', 'last4', '4242'))));
end $$;
-- the client signs the exact text shown (the hash stands for the content the page made)
create function pg_temp.sign(p_token text) returns void language plpgsql as $$
declare b jsonb; v_id uuid;
begin
  b := public.server('quote_accept_begin', jsonb_build_object('token', p_token, 'date', ((now() at time zone 'America/Toronto')::date + 10)::text, 'terms', true));
  v_id := (public.server('kit_sign_request_create', jsonb_build_object('p', jsonb_build_object('token_sha256', md5(p_token) || md5(p_token), 'kind', 'service_agreement', 'subject', 'quote:' || (b ->> 'number'),
    'party_id', b ->> 'party_id', 'signer_name', b ->> 'signer_name', 'signer_email', b ->> 'signer_email', 'fields', b -> 'fields', 'content_sha256', repeat('a', 64)))) #>> '{}')::uuid;
  perform public.server('quote_sign_link', jsonb_build_object('token', p_token, 'sign_request_id', v_id));
  perform public.server('kit_sign_complete', jsonb_build_object('p_token_sha256', md5(p_token) || md5(p_token), 'p', jsonb_build_object('method', 'typed', 'signed_name', b ->> 'signer_name', 'consent', true,
    'consent_text', 'I agree to sign this document electronically, and that my electronic signature has the same effect as a signature on paper.', 'content_sha256', repeat('a', 64))));
end $$;

create temp table r1 as select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"ria@example.test","name":"Ria Moss","phone":"+15550100201","city":"Oakville","address":"12 Test Lane"}') as j;
select test.throws('Dispatch cannot build quotes', format($$select pg_temp.d('qd', 'staff_do', 'quote_draft', '{"request_id":"%s"}')$$, (select j ->> 'lead_id' from r1)), 'role does not include');
create temp table qt as select pg_temp.d('qs', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = (select j ->> 'number' from r1)))) as q;
select test.eq('the draft carries the request number', (select q ->> 'number' from qt), (select j ->> 'number' from r1));
select test.eq('a second draft is the same quote', pg_temp.d('qs', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = (select j ->> 'number' from r1)))) ->> 'id', (select q ->> 'id' from qt));
select test.eq('no second request receipt for the staff quote', (select count(*) from app.notification_outbox where template = 'client_request_received' and to_address = 'ria@example.test'), 1::bigint);
select test.throws('an empty quote is refused', format($$select pg_temp.d('qs', 'staff_do', 'quote_save', '{"id":"%s","lines":[]}')$$, (select q ->> 'id' from qt)), 'at least one line');
select test.throws('a bad price names the line', format($$select pg_temp.d('qs', 'staff_do', 'quote_save', '{"id":"%s","lines":[{"label":"Gutters","unit":"abc"}]}')$$, (select q ->> 'id' from qt)), 'Line 1');
select test.eq('lines, add-on and HST add up', pg_temp.d('qs', 'staff_do', 'quote_save', jsonb_build_object('id', (select q ->> 'id' from qt), 'lines', '[{"label":"Gutter cleaning, two storey","unit":"300"},{"label":"Downspout flush","kind":"addon","quantity":"4","unit":"25"}]'::jsonb)) ->> 'total_cents', '45200');
select test.eq('rush adds its percent before tax', pg_temp.d('qs', 'staff_do', 'quote_save', jsonb_build_object('id', (select q ->> 'id' from qt), 'rush', true, 'lines', '[{"label":"Gutter cleaning","unit":"400"}]'::jsonb)) ->> 'total_cents', '56500');
select test.eq('a large job asks a deposit', (select deposit_cents from public.cleanguys_quotes where id = (select (q ->> 'id')::uuid from qt)), 14125);
select test.eq('a hand-set price replaces the price before tax', pg_temp.d('qs', 'staff_do', 'quote_save', jsonb_build_object('id', (select q ->> 'id' from qt), 'total', '500', 'lines', '[{"label":"Gutter cleaning","unit":"400"}]'::jsonb)) ->> 'total_cents', '56500');
select test.throws('an unknown code is refused', format($$select pg_temp.d('qs', 'staff_do', 'quote_save', '{"id":"%s","code":"NOPE1","lines":[{"label":"Gutters","unit":"400"}]}')$$, (select q ->> 'id' from qt)), 'not valid');
select pg_temp.d('qa', 'admin_do', 'promo_save', '{"code":"SPRING10","label":"10% off spring cleaning","percent":"10"}');
select test.eq('a seasonal code takes its percent off', pg_temp.d('qs', 'staff_do', 'quote_save', jsonb_build_object('id', (select q ->> 'id' from qt), 'code', 'spring10', 'lines', '[{"label":"Gutter cleaning","unit":"500"}]'::jsonb)) ->> 'discount_cents', '5000');
select test.eq('the old dollar column follows the total', (select quoted_amount_cad from public.cleanguys_quotes where id = (select (q ->> 'id')::uuid from qt)), 508.50::numeric);
select pg_temp.d('qs', 'staff_do', 'quote_send', jsonb_build_object('id', (select q ->> 'id' from qt)));
select test.eq('sending moves the request to quoted', (select status from app.quote_request where number = (select j ->> 'number' from r1)), 'quoted');
select test.ok('the quote email has the private link', (select vars ->> 'quote_url' like '%/q/' || (select q ->> 'token' from qt) from app.notification_outbox where template = 'client_quote_ready' and to_address = 'ria@example.test'));
select test.eq('the client sees the open quote by its link', pg_temp.sv('quote_view', jsonb_build_object('token', (select q ->> 'token' from qt))) ->> 'open', 'true');
select test.ok('the client view does not show who booked or why', not (pg_temp.sv('quote_view', jsonb_build_object('token', (select q ->> 'token' from qt))) ? 'book_reason'));
select test.throws('a date too soon is refused', format($$select public.server('quote_accept_begin', '{"token":"%s","date":"%s","terms":true}')$$, (select q ->> 'token' from qt), (now() at time zone 'America/Toronto')::date), 'Choose a date from');
select test.throws('the terms must be ticked', format($$select public.server('quote_accept_begin', '{"token":"%s","date":"%s"}')$$, (select q ->> 'token' from qt), (now() at time zone 'America/Toronto')::date + 10), 'Tick the box');
select test.throws('no deposit before signing', format($$select public.server('deposit_begin', '{"token":"%s","token_sha256":"%s"}')$$, (select q ->> 'token' from qt), repeat('b', 64)), 'Sign the service agreement first');
select pg_temp.sign((select q ->> 'token' from qt));
select test.ok('signed, the quote waits for its deposit', (select signed_at is not null and job_id is null from public.cleanguys_quotes where id = (select (q ->> 'id')::uuid from qt)));
select test.eq('the signed email asks for the deposit', (select vars ->> 'deposit' from app.notification_outbox where template = 'client_agreement_signed' and to_address = 'ria@example.test'), '$127.13');
select public.server('deposit_begin', jsonb_build_object('token', (select q ->> 'token' from qt), 'token_sha256', repeat('c', 64)));
select test.eq('the pay page knows it is a deposit', pg_temp.sv('pay_view', jsonb_build_object('token_sha256', repeat('c', 64))) ->> 'what', 'deposit');
select pg_temp.pay((select q ->> 'number' from qt));
select test.eq('paid, the job is booked for Dispatch, unscheduled', (select status from public.cleanguys_jobs where quote_id = (select (q ->> 'id')::uuid from qt)), 'quote_accepted');
select test.eq('with the date the client chose', (select preferred_date from public.cleanguys_jobs where quote_id = (select (q ->> 'id')::uuid from qt)), (now() at time zone 'America/Toronto')::date + 10);
select test.ok('and a Dispatch To-do to schedule it', exists (select 1 from app.todo t join public.cleanguys_jobs j on j.id = t.job_id where j.quote_id = (select (q ->> 'id')::uuid from qt) and t.kind = 'job_schedule' and t.role = 'dispatch' and t.done_at is null));
select test.ok('it is on the Dispatch list', exists (select 1 from jsonb_array_elements(pg_temp.d('qd', 'staff_read', 'jobs', '{"filter":"unscheduled"}')) x where x ->> 'id' = (select job_id::text from public.cleanguys_quotes where id = (select (q ->> 'id')::uuid from qt))));
select test.eq('the lead is won and the request accepted', (select l.status || '/' || r.status from app.quote_request r join app.lead l on l.id = r.lead_id where r.number = (select j ->> 'number' from r1)), 'won/accepted');
select test.eq('the client gets the receipt and the booking', (select string_agg(template, ',' order by template) from app.notification_outbox where to_address = 'ria@example.test' and template in ('client_payment_receipt', 'client_booking_confirmed')), 'client_booking_confirmed,client_payment_receipt');
select test.eq('the job request receipt is not sent again for a booked quote', (select count(*) from app.notification_outbox where template = 'client_request_received' and to_address = 'ria@example.test'), 1::bigint);
select test.eq('the code counts as used', (select uses from app.promo_code where code = 'SPRING10'), 1);
select test.throws('an accepted quote cannot be accepted again', format($$select public.server('quote_accept_begin', '{"token":"%s","date":"2030-01-01","terms":true}')$$, (select q ->> 'token' from qt)), 'already accepted');
update public.cleanguys_jobs set fleet_id = (select id from public.cleanguys_fleets limit 1), scheduled_date = preferred_date where quote_id = (select (q ->> 'id')::uuid from qt) and exists (select 1 from public.cleanguys_fleets);

-- a small job: no deposit, booked on signing
create temp table r2 as select public.server('submit_quote_request', '{"service":"window-cleaning","email":"sam@example.test","name":"Sam Lee","city":"Ajax"}') as j;
create temp table q2 as select pg_temp.d('qs', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = (select j ->> 'number' from r2)))) as q;
select pg_temp.d('qs', 'staff_do', 'quote_save', jsonb_build_object('id', (select q ->> 'id' from q2), 'lines', '[{"label":"Window cleaning","unit":"180"}]'::jsonb));
select pg_temp.d('qs', 'staff_do', 'quote_send', jsonb_build_object('id', (select q ->> 'id' from q2)));
select pg_temp.sign((select q ->> 'token' from q2));
select test.eq('a small job is booked as soon as it is signed', (select status from public.cleanguys_quotes where id = (select (q ->> 'id')::uuid from q2)), 'accepted');

-- expiry: one reminder, then back to Sales as a lead
create temp table r3 as select public.server('submit_quote_request', '{"service":"window-cleaning","email":"tao@example.test","name":"Tao Wu","city":"Ajax"}') as j;
create temp table q3 as select pg_temp.d('qs', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = (select j ->> 'number' from r3)))) as q;
select pg_temp.d('qs', 'staff_do', 'quote_save', jsonb_build_object('id', (select q ->> 'id' from q3), 'lines', '[{"label":"Window cleaning","unit":"150"}]'::jsonb));
select pg_temp.d('qs', 'staff_do', 'quote_send', jsonb_build_object('id', (select q ->> 'id' from q3)));
update public.cleanguys_quotes set expires_at = now() + interval '2 days' where id = (select (q ->> 'id')::uuid from q3);
select pg_temp.sv('job_quote_followups'); select pg_temp.sv('job_quote_followups');
select test.eq('one reminder before the end', (select count(*) from app.notification_outbox where template = 'client_quote_reminder' and to_address = 'tao@example.test'), 1::bigint);
update public.cleanguys_quotes set expires_at = now() - interval '1 minute' where id = (select (q ->> 'id')::uuid from q3);
select pg_temp.sv('job_quote_followups');
select test.eq('past its time the quote expires', (select status from public.cleanguys_quotes where id = (select (q ->> 'id')::uuid from q3)), 'expired');
select test.eq('the lead goes back to Sales', (select l.status from app.quote_request r join app.lead l on l.id = r.lead_id where r.number = (select j ->> 'number' from r3)), 'contacted');
select test.ok('with a Sales To-do', exists (select 1 from app.todo where kind = 'quote_expired' and role = 'sales' and title like '%' || (select q ->> 'number' from q3) || '%'));
select test.eq('the client is told once', (select count(*) from app.notification_outbox where template = 'client_quote_expired' and to_address = 'tao@example.test'), 1::bigint);
select test.throws('an expired quote cannot be accepted', format($$select public.server('quote_accept_begin', '{"token":"%s","date":"2030-01-01","terms":true}')$$, (select q ->> 'token' from q3)), 'not open');
select test.eq('reopened, it is a draft again', pg_temp.d('qs', 'staff_do', 'quote_reopen', jsonb_build_object('id', (select q ->> 'id' from q3))) ->> 'status', 'pending');
select test.throws('book it now needs a reason', format($$select pg_temp.d('qs', 'staff_do', 'quote_book_now', '{"id":"%s"}')$$, (select q ->> 'id' from q3)), 'Write why');
select test.eq('book it now books the job', pg_temp.d('qs', 'staff_do', 'quote_book_now', jsonb_build_object('id', (select q ->> 'id' from q3), 'reason', 'Agreed on the phone')) ->> 'ok', 'true');
select test.eq('and keeps who and why', (select (select name from app.staff where id = booked_by) || ': ' || book_reason from public.cleanguys_quotes where id = (select (q ->> 'id')::uuid from q3)), 'Quin Sales: Agreed on the phone');

-- the client declines
create temp table r4 as select public.server('submit_quote_request', '{"service":"window-cleaning","email":"uma@example.test","name":"Uma Ray","city":"Ajax"}') as j;
create temp table q4 as select pg_temp.d('qs', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = (select j ->> 'number' from r4)))) as q;
select pg_temp.d('qs', 'staff_do', 'quote_save', jsonb_build_object('id', (select q ->> 'id' from q4), 'lines', '[{"label":"Window cleaning","unit":"150"}]'::jsonb));
select pg_temp.d('qs', 'staff_do', 'quote_send', jsonb_build_object('id', (select q ->> 'id' from q4)));
select pg_temp.sv('quote_decline', jsonb_build_object('token', (select q ->> 'token' from q4), 'reason', 'Found a later date elsewhere'));
select test.eq('a declined quote tells Sales with the reason', (select vars ->> 'reason' from app.notification_outbox where template = 'staff_quote_declined' limit 1), 'Found a later date elsewhere');
