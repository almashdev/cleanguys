select test.suite('39 review of 0119 to 0133');
-- the faults found when the five branches of 0119 to 0133 were read together: each line failed before its fix
\ir _jobs.psql
create function pg_temp.sent(p_email text, p_unit text) returns jsonb language plpgsql as $$
declare r jsonb; q jsonb;
begin
  r := public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', p_email, 'name', 'Rhea View', 'city', 'Ajax'));
  q := pg_temp.d('js', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = r ->> 'number')));
  perform pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', q ->> 'id', 'lines', jsonb_build_array(jsonb_build_object('label', 'Gutter cleaning', 'unit', p_unit))));
  perform pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', q ->> 'id'));
  return q;
end $$;
create function pg_temp.sign(p_token text, p_n text) returns void language plpgsql as $$
declare b jsonb; v_id uuid; h text := pg_temp.sha(p_token || p_n);
begin
  b := public.server('quote_accept_begin', jsonb_build_object('token', p_token, 'date', ((now() at time zone 'America/Toronto')::date + 10)::text, 'terms', true));
  v_id := (public.server('kit_sign_request_create', jsonb_build_object('p', jsonb_build_object('token_sha256', h, 'kind', 'service_agreement', 'subject', 'quote:' || (b ->> 'number'),
    'party_id', b ->> 'party_id', 'signer_name', b ->> 'signer_name', 'signer_email', b ->> 'signer_email', 'fields', b -> 'fields', 'content_sha256', repeat('a', 64)))) #>> '{}')::uuid;
  perform public.server('quote_sign_link', jsonb_build_object('token', p_token, 'sign_request_id', v_id));
  perform public.server('kit_sign_complete', jsonb_build_object('p_token_sha256', h, 'p', jsonb_build_object('method', 'typed', 'signed_name', b ->> 'signer_name', 'consent', true,
    'consent_text', 'I agree to sign this document electronically, and that my electronic signature has the same effect as a signature on paper.', 'content_sha256', repeat('a', 64))));
end $$;

-- ------------------------------------------------------------------ a gift card on a quote that is priced again
select pg_temp.d('ja', 'staff_do', 'gift_free', '{"amount":"200","to_email":"rv1@example.test","reason":"Review"}') ->> 'number' as g \gset
select code as gc from app.gift_card where number = :'g' \gset
select pg_temp.sent('rv1@example.test', '1000') as q \gset
select pg_temp.sign(:'q'::jsonb ->> 'token', '1');
select public.server('gift_use', jsonb_build_object('on', 'quote', 'token', :'q'::jsonb ->> 'token', 'code', :'gc', 'amount', '150'));
select test.eq('less than the deposit: the quote waits', (select status from public.cleanguys_quotes where id = (:'q'::jsonb ->> 'id')::uuid), 'sent');
select pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', :'q'::jsonb ->> 'id', 'lines', '[{"label":"Gutter cleaning","unit":"520"}]'::jsonb));
select test.eq('priced again: the new deposit is below what is paid', (select deposit_cents between 1 and 14999 and signed_at is null from public.cleanguys_quotes where id = (:'q'::jsonb ->> 'id')::uuid), true);
select pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', :'q'::jsonb ->> 'id'));
select pg_temp.sign(:'q'::jsonb ->> 'token', '2');
select test.eq('signed again: the gift card covers the deposit and the job is booked', (select q.status || ':' || (q.deposit_paid_at is not null) || ':' || (q.job_id is not null) from public.cleanguys_quotes q where id = (:'q'::jsonb ->> 'id')::uuid), 'accepted:true:true');
select test.ok('the email after signing asks for no deposit', not exists (select 1 from app.notification_outbox where template = 'client_agreement_signed' and to_address = 'rv1@example.test' and vars ->> 'deposit' = (select app.money(deposit_cents) from public.cleanguys_quotes where id = (:'q'::jsonb ->> 'id')::uuid)));
-- the deposit made smaller by itself: never an odd database error on the pay button
select pg_temp.sent('rv2@example.test', '1000') as q2 \gset
select pg_temp.sign(:'q2'::jsonb ->> 'token', '1');
select public.server('gift_use', jsonb_build_object('on', 'quote', 'token', :'q2'::jsonb ->> 'token', 'code', :'gc', 'amount', '50'));
update public.cleanguys_quotes set deposit_cents = 4000 where id = (:'q2'::jsonb ->> 'id')::uuid;
select test.throws('nothing left of the deposit: said in plain words', format($$select public.server('deposit_begin', jsonb_build_object('token', %L, 'token_sha256', pg_temp.sha('rv2')))$$, :'q2'::jsonb ->> 'token'), 'gift card covers the deposit');

-- ------------------------------------------------------------------ takings: a gift card is counted when it is sold, not again when it is used
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"gift_cards_on","value":true}');
create temp table took as select coalesce(sum(amount_cad), 0) as cad from app.desk_receipts();
select public.server('gift_buy_begin', jsonb_build_object('token_sha256', pg_temp.sha('rv-gift'), 'amount', '80', 'buyer_name', 'Bo Buyer', 'buyer_email', 'bo-rv@example.test', 'to_name', 'Rita', 'to_email', 'rv-gift@example.test')) ->> 'reference' as gs \gset
select pg_temp.pay(:'gs');
select public.server('gift_use', jsonb_build_object('on', 'quote', 'token', :'q2'::jsonb ->> 'token', 'code', (select code from app.gift_card where number = :'gs')));
select test.eq('one $80 card, sold and used, is $80 of takings', (select sum(amount_cad) from app.desk_receipts()) - (select cad from took), 80::numeric);
select test.eq('the Admin money page names what was paid and how', (select (r ->> 'how' is not null)::text || ' ' || (r ->> 'amount_cad')::numeric::integer from jsonb_array_elements(pg_temp.d('ja', 'admin_read', 'desk', '{"view":"financials"}') -> 'recent') r where r ->> 'reference' = :'gs'), 'true 80');
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"gift_cards_on","value":false}');

-- ------------------------------------------------------------------ several services on one job
select public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'services', '["gutter-cleaning","window-cleaning"]'::jsonb, 'email', 'rv3@example.test', 'name', 'Two Things', 'city', 'Ajax')) ->> 'number' as rq \gset
select pg_temp.d('js', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = :'rq'))) as q3 \gset
insert into public.cleanguys_jobs (job_number, quote_id, customer_id, customer_email, service_type, service_address, status, quoted_amount_cad)
  values ('CG-J-RV3', (:'q3'::jsonb ->> 'id')::uuid, app.customer_for('rv3@example.test', 'Two Things'), 'rv3@example.test', 'gutter_cleaning', '{"line1":"3 Test Lane","city":"Ajax"}', 'completed', 100) returning id as j3 \gset
update app.quote_request set status = 'accepted' where number = :'rq';
select public.server('client_book_again', jsonb_build_object('email', 'rv3@example.test', 'job_id', :'j3')) ->> 'number' as again \gset
select test.eq('book it again asks for every service of the job', (select array_to_string(service_slugs, ',') from app.quote_request where number = :'again'), 'gutter-cleaning,window-cleaning');
select test.eq('and the job page names them all', public.server('client_job_more', jsonb_build_object('email', 'rv3@example.test', 'job_id', :'j3')) ->> 'service', app.services_of((:'q3'::jsonb ->> 'id')::uuid, 'gutter_cleaning'));

-- ------------------------------------------------------------------ referral partners
select (pg_temp.d('js', 'staff_do', 'referral_add', '{"name":"Rory Review","kind":"realtor","email":"rory.r@example.test","phone":"+14165550191"}') ->> 'id')::uuid as r \gset
select code as rc from app.referral_partner where id = :'r' \gset
create function pg_temp.tag(p_email text, p_phone text, p_code text) returns uuid language plpgsql as $$ declare l uuid; begin
  l := (public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', p_email, 'name', 'New Client', 'phone', p_phone, 'city', 'Ajax', 'ref', p_code)) ->> 'lead_id')::uuid;
  return (select referral_partner_id from app.lead where id = l); end $$;
insert into public.cleanguys_customers (email, name, phone) values ('old-client@example.test', 'Old Client', '(416) 555-0192') returning id as oc \gset
insert into public.cleanguys_jobs (job_number, customer_id, customer_email, service_type, service_address, status, quoted_amount_cad) values ('CG-J-RVO', :'oc', 'old-client@example.test', 'gutter_cleaning', '{}', 'paid', 100);
select test.ok('an existing client with a new email and the phone written another way is no referral', pg_temp.tag('new-mail@example.test', '+14165550192', :'rc') is null);
select test.ok('a partner cannot refer themselves with a plus address', pg_temp.tag('rory.r+me@example.test', '', :'rc') is null);
select test.eq('a new client is one', pg_temp.tag('rv-new@example.test', '+14165550193', :'rc'), :'r'::uuid);

select pg_temp.booked('rv-new@example.test', 5) as j4 \gset
update public.cleanguys_jobs set status = 'completed' where id = :'j4';
insert into app.payment (reference, party_id, kind, method, status, amount_cents, captured_cents, currency, recorded_by)
  select job_number, customer_id, 'manual', 'etransfer', 'succeeded', 84750, 84750, 'cad', test.id('staff:jf') from public.cleanguys_jobs where id = :'j4';
select test.eq('earned', (select sum(cents)::integer from app.referral_earning where job_id = :'j4'), 5000);
select app.ledger_sweep('{"limit":100000,"no_statement":true}');
select test.eq('the books carry the commission, in balance', (select string_agg(l.account_code || ':' || (l.debit_cents - l.credit_cents), ',' order by l.account_code) from app.journal g join app.journal_line l on l.journal_id = g.id where g.kind = 'referral' and g.ref = (select job_number from public.cleanguys_jobs where id = :'j4')), '2000:-5000,5110:5000');
select test.eq('and nothing failed to post', (select count(*) from app.todo where kind = 'ledger_failed' and done_at is null), 0::bigint);

-- a payout Airwallex may already hold is never cancelled by a refund: the money would leave and still be owed
select pg_temp.d('jf', 'staff_do', 'referral_payout', jsonb_build_object('id', :'r', 'cents', 5000)) ->> 'payout_id' as po \gset
update app.payout set status = 'failed', request_id = 'req-rv', error = 'No answer' where id = :'po';
select test.eq('the approval list names the partner on a failed payout', (select x ->> 'company' from jsonb_array_elements(app.s_payout_approvals('{}') -> 'failed') x where x ->> 'id' = :'po'), 'Rory Review');
update app.payment set refunded_cents = captured_cents where kind in ('charge', 'manual') and reference in (select job_number from public.cleanguys_jobs where id = :'j4' union select q.number from public.cleanguys_quotes q where q.job_id = :'j4');
select test.eq('tried and unsure: a refund leaves the payout for a person', (select status from app.payout where id = :'po'), 'failed');
select test.eq('and the partner owes it back', app.referral_owed(:'r'), -5000::bigint);

-- ------------------------------------------------------------------ a card payment and a gift card on one job at the same moment take their locks in one order
create extension if not exists dblink;
do $out$
declare v_dsn text := format('host=127.0.0.1 port=%s dbname=%s user=postgres', current_setting('port'), current_database()); v_inv text; v_tok uuid; v_code text;
begin
  perform dblink_connect('lk1', v_dsn); perform dblink_connect('lk2', v_dsn);
  perform dblink_exec('lk1', $q$insert into public.cleanguys_jobs (job_number, customer_email, service_type, service_address, status, quoted_amount_cad) values ('CG-J-LK', 'lock@example.test', 'gutter_cleaning', '{}', 'completed', 100)$q$);
  perform dblink_exec('lk1', $q$insert into public.cleanguys_invoices (job_id, customer_email, amount_cad, status, due_date) select id, customer_email, 100, 'sent', current_date from public.cleanguys_jobs where job_number = 'CG-J-LK'$q$);
  select number, view_token into v_inv, v_tok from dblink('lk1', $q$select i.number, i.view_token from public.cleanguys_invoices i join public.cleanguys_jobs j on j.id = i.job_id where j.job_number = 'CG-J-LK'$q$) t(number text, view_token uuid);
  -- the card payment holds the job
  perform dblink_exec('lk1', 'begin'); perform dblink_exec('lk1', $q$do $x$ begin perform 1 from public.cleanguys_jobs where job_number = 'CG-J-LK' for update; end $x$$q$);
  perform dblink_send_query('lk2', format($q$select public.server('gift_use', jsonb_build_object('on', 'invoice', 'token', %L, 'code', 'GC-0000-0000-0000-0000'))::text$q$, v_tok));
  perform pg_sleep(0.4);
  -- the gift card must be waiting for the job, not holding the invoice the card payment asks for next
  begin
    perform dblink_exec('lk1', format($q$do $x$ begin perform 1 from public.cleanguys_invoices where number = %L for update nowait; end $x$$q$, v_inv));
    perform test.ok('the gift card waits for the job before it takes the invoice', dblink_is_busy('lk2') = 1);
  exception when others then perform test.ok('the gift card waits for the job before it takes the invoice', false, sqlerrm);
  end;
  perform dblink_exec('lk1', 'rollback');
  begin perform x from dblink_get_result('lk2') t(x text); exception when others then null; end;
  perform dblink_disconnect('lk1'); perform dblink_disconnect('lk2');
end $out$;
drop extension dblink;
