-- 0119: a void invoice, a closed quote, a cancelled job and a replaced tip take no money; what arrives all the same is Finance's to match.
select test.suite('35 closed things take no money');
\ir _jobs.psql
create function pg_temp.link(p_reference text) returns app.payment_request language sql as $$ select * from app.payment_request where reference = p_reference order by created_at desc, id limit 1 $$;
create function pg_temp.reply(p_id uuid, p_status text) returns jsonb language plpgsql as $$
declare r app.payment_request;
begin
  select * into r from app.payment_request where id = p_id;
  return public.server('kit_payreq_settle', jsonb_build_object('p_id', r.id, 'p_intent', jsonb_build_object('id', 'pi_' || left(replace(r.id::text, '-', ''), 20), 'status', p_status, 'amount', r.amount_cents, 'amount_received', r.amount_cents, 'charge_id', 'ch_' || left(r.id::text, 8))));
end $$;
create function pg_temp.attach(p_id uuid) returns void language sql as $$ select public.server('kit_payreq_attach', jsonb_build_object('p_id', p_id, 'p_intent', 'pi_' || left(replace(p_id::text, '-', ''), 20))) $$;
create function pg_temp.todos(p_id uuid) returns bigint language sql as $$ select count(*) from app.todo where kind = 'closed_link_paid' and role = 'finance' and done_at is null and detail like '%(link ' || left(p_id::text, 8) || ')' $$;
-- a signed quote waiting for its deposit
create function pg_temp.signed(p_email text) returns public.cleanguys_quotes language plpgsql as $$
declare r jsonb; q jsonb; v public.cleanguys_quotes;
begin
  r := public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', p_email, 'name', 'Test Client', 'phone', '+14165550144', 'city', 'Ajax'));
  q := pg_temp.d('js', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = r ->> 'number')));
  perform pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', q ->> 'id', 'lines', '[{"label":"Gutter cleaning","unit":"1000"}]'::jsonb));
  perform pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', q ->> 'id'));
  update public.cleanguys_quotes set signed_at = now(), chosen_date = (now() at time zone 'America/Toronto')::date + 9 where id = (q ->> 'id')::uuid returning * into v;
  perform pg_temp.sv('deposit_begin', jsonb_build_object('token', v.view_token, 'token_sha256', md5(p_email) || md5(p_email)));
  perform pg_temp.attach((pg_temp.link(v.number)).id);
  return v;
end $$;
create function pg_temp.token(p text) returns jsonb language sql as $$ select jsonb_build_object('token_sha256', md5(p) || md5(p)) $$;

-- ------------------------------------------------------------------ quotes
create temp table qd as select * from pg_temp.signed('decl@example.test');
select pg_temp.sv('quote_decline', jsonb_build_object('token', (select view_token from qd)));
select test.eq('declining closes the deposit link', (pg_temp.link((select number from qd))).status, 'canceled');
select test.eq('a card authorized on it is let go', pg_temp.reply((pg_temp.link((select number from qd))).id, 'requires_capture') ->> 'reason', 'canceled');
select test.eq('and leaves no to-do', pg_temp.todos((pg_temp.link((select number from qd))).id), 0::bigint);
select pg_temp.reply((pg_temp.link((select number from qd))).id, 'succeeded'); select pg_temp.reply((pg_temp.link((select number from qd))).id, 'succeeded');
select test.ok('money taken on it books no job', (select job_id is null and deposit_paid_at is null and status = 'declined' from public.cleanguys_quotes where id = (select id from qd)));
select test.eq('Finance gets one to-do', pg_temp.todos((pg_temp.link((select number from qd))).id), 1::bigint);
select test.throws('a declined quote cannot be booked by any path', format($$select app.quote_book('%s')$$, (select id from qd)), 'cannot be booked');

-- the second guard: a link that stayed open by some other way
create temp table qg as select * from pg_temp.signed('guard@example.test');
alter table public.cleanguys_quotes disable trigger quote_links_close;
update public.cleanguys_quotes set status = 'withdrawn' where id = (select id from qg);
alter table public.cleanguys_quotes enable trigger quote_links_close;
select test.eq('(the link is still open)', (pg_temp.link((select number from qg))).status, 'open');
select test.eq('a card on a withdrawn quote is let go before it is charged', pg_temp.reply((pg_temp.link((select number from qg))).id, 'requires_capture') ->> 'reason', 'canceled');
select test.eq('and the link closes', (pg_temp.link((select number from qg))).status, 'canceled');

create temp table qe as select * from pg_temp.signed('late@example.test');
update public.cleanguys_quotes set expires_at = now() - interval '1 minute' where id = (select id from qe);
select pg_temp.sv('job_quote_followups');
select test.eq('a deposit started before the last minute holds the quote', (select status from public.cleanguys_quotes where id = (select id from qe)), 'sent');
select test.throws('no second payment starts after it', format($$select public.server('deposit_begin', '{"token":"%s","token_sha256":"%s"}')$$, (select view_token from qe), repeat('e', 64)), 'not open any more');
select test.eq('and finishing it books the job', pg_temp.reply((pg_temp.link((select number from qe))).id, 'succeeded') ->> 'ok', 'true');
select test.ok('booked', (select job_id is not null and status = 'accepted' from public.cleanguys_quotes where id = (select id from qe)));
create temp table qx as select * from pg_temp.signed('gone@example.test');
update public.cleanguys_quotes set expires_at = now() - interval '3 hours' where id = (select id from qx);
update app.payment_request set expires_at = now() - interval '1 hour' where reference = (select number from qx);
select pg_temp.sv('job_quote_followups');
select test.eq('a card form left behind does not hold it', (select status from public.cleanguys_quotes where id = (select id from qx)), 'expired');
select test.eq('and its link closed', (pg_temp.link((select number from qx))).status, 'canceled');

create temp table qp as select * from pg_temp.signed('price@example.test');
select pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', (select id from qp), 'lines', '[{"label":"Gutter cleaning","unit":"1000"}]'::jsonb));
select test.ok('saved at the same price, the signature stays', (select signed_at is not null from public.cleanguys_quotes where id = (select id from qp)));
select pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', (select id from qp), 'lines', '[{"label":"Gutter cleaning","unit":"1400"}]'::jsonb));
select pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', (select id from qp)));
select test.throws('a new total needs a new signature before any deposit', format($$select public.server('deposit_begin', '{"token":"%s","token_sha256":"%s"}')$$, (select view_token from qp), repeat('a', 64)), 'Sign the service agreement first');
select test.eq('and the old deposit link is closed', (pg_temp.link((select number from qp))).status, 'canceled');

create temp table qc as select * from pg_temp.signed('leaver@example.test');
select pg_temp.sv('client_delete', '{"email":"leaver@example.test"}');
select test.eq('a deleted account closes its deposit link', (pg_temp.link((select number from qc))).status, 'canceled');

-- booked by staff without the deposit: the deposit may still be paid once
create temp table qb as select * from pg_temp.signed('staffbook@example.test');
select pg_temp.d('js', 'staff_do', 'quote_book_now', jsonb_build_object('id', (select id from qb), 'reason', 'Agreed on the phone'));
select test.eq('a deposit on a quote staff booked still counts', pg_temp.reply((pg_temp.link((select number from qb))).id, 'succeeded') ->> 'ok', 'true');
select test.ok('it is on the job', (select (app.job_money(job_id) ->> 'paid_cents')::integer = 28250 from public.cleanguys_quotes where id = (select id from qb)));

-- ------------------------------------------------------------------ invoices
create temp table jb as select pg_temp.booked('inv@example.test', 5) as id;
update public.cleanguys_jobs set status = 'completed' where id = (select id from jb);
create temp table iv as select pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select id from jb))) as i;
create function pg_temp.token_of(p_number text) returns text language sql as $$ select view_token::text from public.cleanguys_invoices where number = p_number $$;
select pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', pg_temp.token_of((select i ->> 'number' from iv)), 'tip', '20') || pg_temp.token('iv1'));
create temp table l1 as select * from pg_temp.link((select i ->> 'number' from iv)); select pg_temp.attach((select id from l1));
update public.cleanguys_invoices set status = 'void' where number = (select i ->> 'number' from iv);
select test.eq('voiding an invoice closes its card link', (select status from app.payment_request where id = (select id from l1)), 'canceled');
select test.eq('and the tip on it', (select status from app.tip where payment_request_id = (select id from l1)), 'void');
select pg_temp.reply((select id from l1), 'succeeded');
select test.eq('a void invoice stays void', (select status from public.cleanguys_invoices where number = (select i ->> 'number' from iv)), 'void');
select test.eq('Finance has the to-do', pg_temp.todos((select id from l1)), 1::bigint);
select app.manual_payment_record(test.id('staff:ja'), jsonb_build_object('reference', (select i ->> 'number' from iv), 'amount_cents', 90000, 'method', 'cash'));
select app.invoice_settle((select i ->> 'number' from iv));
select test.eq('not even money on its own number turns it paid', (select status from public.cleanguys_invoices where number = (select i ->> 'number' from iv)), 'void');
delete from app.payment where reference = (select i ->> 'number' from iv);

create temp table iw as select pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select id from jb))) as i;
select pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', pg_temp.token_of((select i ->> 'number' from iw))) || pg_temp.token('iw1'));
create temp table l2 as select * from pg_temp.link((select i ->> 'number' from iw)); select pg_temp.attach((select id from l2));
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select id from jb), 'amount', '100', 'method', 'cash'));
select test.eq('a payment by hand closes the link for the old amount', (select status from app.payment_request where id = (select id from l2)), 'canceled');
select test.eq('and the next link asks for what is left', (pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', pg_temp.token_of((select i ->> 'number' from iw))) || pg_temp.token('iw2')) ->> 'amount_cents')::integer, 84750 - 10000);

-- the processor's event finds a payment that was on its way when the link closed
create temp table l3 as select * from pg_temp.link((select i ->> 'number' from iw)); select pg_temp.attach((select id from l3));
select pg_temp.reply((select id from l3), 'processing');
select app.payreq_close(array[(select i ->> 'number' from iw)]);
select pg_temp.sv('kit_payment_intent_event', jsonb_build_object('p', jsonb_build_object('id', 'pi_' || left(replace((select id::text from l3), '-', ''), 20), 'status', 'succeeded', 'amount', 74750, 'amount_received', 74750)));
select test.eq('money on its way when the link closed is a to-do', pg_temp.todos((select id from l3)), 1::bigint);

-- matching money nobody booked
insert into app.payment_unlinked (intent_id, amount_cents, currency, status, description) values ('pi_unlinked_1', 5000, 'cad', 'succeeded', 'Test'), ('pi_unlinked_2', 700, 'cad', 'succeeded', 'Test');
select test.throws('Dispatch cannot match money', $$select pg_temp.d('jd', 'staff_do', 'payment_match', '{"intent_id":"pi_unlinked_1","reference":"X"}')$$, 'role does not include');
select test.throws('an unknown number is refused', $$select pg_temp.d('jf', 'staff_do', 'payment_match', '{"intent_id":"pi_unlinked_1","reference":"CG-J-0"}')$$, 'No job has the number');
create temp table jm as select pg_temp.booked('match@example.test', 6) as id;
select pg_temp.d('jf', 'staff_do', 'payment_match', jsonb_build_object('intent_id', 'pi_unlinked_1', 'reference', lower((select job_number from public.cleanguys_jobs where id = (select id from jm)))));
select test.eq('matched money is on the job', (app.job_money((select id from jm)) ->> 'paid_cents')::integer, 28250 + 5000);
select test.throws('once only', $$select pg_temp.d('jf', 'staff_do', 'payment_match', '{"intent_id":"pi_unlinked_1","given_back":true}')$$, 'already dealt with');
select pg_temp.d('jf', 'staff_do', 'payment_match', '{"intent_id":"pi_unlinked_2","given_back":true}');
select test.eq('money given back leaves the list', (select count(*) from app.payment_unlinked where intent_id = 'pi_unlinked_2' and resolution = 'ignored'), 1::bigint);

-- ------------------------------------------------------------------ paid stays paid, cancelled jobs, tips
create temp table jp as select pg_temp.booked('paid@example.test', 5) as id;
update public.cleanguys_jobs set status = 'completed' where id = (select id from jp);
create temp table ip as select pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select id from jp))) as i;
select pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', pg_temp.token_of((select i ->> 'number' from ip))) || pg_temp.token('ip1'));
select pg_temp.pay((select i ->> 'number' from ip));
select test.eq('an open invoice still turns paid', (select status from public.cleanguys_invoices where number = (select i ->> 'number' from ip)), 'paid');
select test.throws('and cannot be voided or sent again', format($$update public.cleanguys_invoices set status = 'void' where number = '%s'$$, (select i ->> 'number' from ip)), 'stays paid');
select pg_temp.sv('tip_begin', jsonb_build_object('token', (select tip_token from public.cleanguys_jobs where id = (select id from jp)), 'tip', '20') || pg_temp.token('tip1'));
create temp table t1 as select * from app.payment_request where token_sha256 = md5('tip1') || md5('tip1');
select pg_temp.sv('tip_begin', jsonb_build_object('token', (select tip_token from public.cleanguys_jobs where id = (select id from jp)), 'tip', '30') || pg_temp.token('tip2'));
select test.eq('choosing another tip closes the first link', (select status from app.payment_request where id = (select id from t1)), 'canceled');
select pg_temp.pay((select reference from app.payment_request where token_sha256 = md5('tip2') || md5('tip2')));
select test.eq('the second is paid', (select count(*) from app.tip where job_id = (select id from jp) and status = 'paid'), 1::bigint);

create temp table qk as select * from pg_temp.signed('cancel@example.test');
select pg_temp.d('js', 'staff_do', 'quote_book_now', jsonb_build_object('id', (select id from qk), 'reason', 'Agreed on the phone'));
select pg_temp.d('jd', 'staff_do', 'job_cancel', jsonb_build_object('id', (select job_id from public.cleanguys_quotes where id = (select id from qk)), 'reason', 'The client moved'));
select test.eq('a cancelled job closes its deposit link', (pg_temp.link((select number from qk))).status, 'canceled');
select test.ok('nothing else on it can be paid', not app.payreq_payable((select number from qk)));
select test.ok('browser roles cannot call the new functions', not has_function_privilege('authenticated', 'app.payment_match(jsonb)', 'execute') and not has_function_privilege('anon', 'app.payreq_close(text[])', 'execute'));
-- suite 99 counts these To-dos from zero
delete from app.todo where kind = 'closed_link_paid';
