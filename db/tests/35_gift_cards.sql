select test.suite('35 gift cards');
-- 0125: off by default; bought through the pay link; the balance never below zero, also with two uses at once; used on a
-- quote and an invoice; refunds go back on the card; free, void and give back; the books balance and 2300 is what is owed
\ir _jobs.psql
create function pg_temp.bal(p_number text) returns integer language sql as $$ select balance_cents from app.gift_card where number = p_number $$;
create function pg_temp.code(p_number text) returns text language sql as $$ select app.gift_code_text(code) from app.gift_card where number = p_number $$;
create function pg_temp.owed() returns bigint language sql as $$ select coalesce(sum(l.credit_cents - l.debit_cents), 0)::bigint from app.journal_line l where l.account_code = '2300' $$;
create function pg_temp.buy(p_amount text, p_tag text, p_more jsonb default '{}') returns text language plpgsql as $$
begin
  return public.server('gift_buy_begin', jsonb_build_object('token_sha256', pg_temp.sha('gift-' || p_tag), 'amount', p_amount, 'buyer_name', 'Bo Buyer', 'buyer_email', 'bo@example.test', 'to_name', 'Rita Receiver', 'to_email', p_tag || '@example.test', 'message', 'Enjoy') || p_more) ->> 'reference';
end $$;

select test.throws('off by default: none can be bought', $$select pg_temp.buy('50', 'gc-off')$$, 'not on sale');
select test.eq('and the shop says so', public.server('gift_shop') ->> 'on', 'false');
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"gift_cards_on","value":true}');
select test.throws('below the smallest amount', $$select pg_temp.buy('24.99', 'gc-low')$$, 'Choose an amount from');
select test.throws('above the largest amount', $$select pg_temp.buy('500.01', 'gc-high')$$, 'Choose an amount from');
select test.throws('a day in the past', $$select pg_temp.buy('50', 'gc-past', '{"send_on":"2020-01-01"}')$$, 'Choose a day from today');
select test.throws('an address that is not one', $$select pg_temp.buy('50', 'gc-bad', '{"to_email":"nope"}')$$, 'email address of the person');

select pg_temp.buy('100', 'gc1') as g1 \gset
select test.eq('an unpaid card holds nothing', (select status || ':' || balance_cents from app.gift_card where number = :'g1'), 'waiting:0');
select test.throws('and cannot be used', format($$select public.server('gift_balance', jsonb_build_object('code', %L))$$, pg_temp.code(:'g1')), 'was not found');
select test.eq('its pay page is a gift', public.server('pay_view', jsonb_build_object('token_sha256', pg_temp.sha('gift-gc1'))) ->> 'what', 'gift');
select pg_temp.pay(:'g1');
select test.eq('paid: the full amount is on it', (select status || ':' || balance_cents from app.gift_card where number = :'g1'), 'active:10000');
select app.gift_paid(:'g1', null);
select test.eq('told twice, loaded once', pg_temp.bal(:'g1'), 10000);
select test.eq('the receiver gets the code and the buyer a receipt', (select string_agg(template || '>' || to_address, ',' order by template) from app.notification_outbox where template like 'client_gift%'), 'client_gift_card>gc1@example.test,client_gift_card_bought>bo@example.test');
select test.eq('the code works typed in lower case with spaces', (public.server('gift_balance', jsonb_build_object('code', lower(replace(pg_temp.code(:'g1'), '-', ' ')))) ->> 'balance_cents')::integer, 10000);
select pg_temp.buy('25', 'gc-later', jsonb_build_object('send_on', ((now() at time zone 'America/Toronto')::date + 10)::text)) as gl \gset
select pg_temp.pay(:'gl');
select test.ok('a chosen day: the email waits until 9 that morning', (select (send_after at time zone 'America/Toronto') = (now() at time zone 'America/Toronto')::date + 10 + time '09:00' from app.notification_outbox where template = 'client_gift_card' and to_address = 'gc-later@example.test'));

-- ------------------------------------------------------------------ on an invoice: a part, then the rest by card
select pg_temp.booked('gcjob@example.test', 6) as job \gset
update public.cleanguys_jobs set status = 'completed' where id = :'job';
select pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', :'job')) ->> 'number' as inv \gset
select view_token as itok from public.cleanguys_invoices where number = :'inv' \gset
select public.server('invoice_pay_begin', jsonb_build_object('token', :'itok', 'token_sha256', pg_temp.sha('inv-old')));
select test.throws('more than the card holds is refused', format($$select public.server('gift_use', jsonb_build_object('on', 'invoice', 'token', %L, 'code', %L, 'amount', '100.01'))$$, :'itok', pg_temp.code(:'g1')), 'You can use up to');
select test.throws('a wrong code is refused', format($$select public.server('gift_use', jsonb_build_object('on', 'invoice', 'token', %L, 'code', 'GC-0000-0000-0000-0000'))$$, :'itok'), 'was not found');
select test.eq('part of it is used', public.server('gift_use', jsonb_build_object('on', 'invoice', 'token', :'itok', 'code', pg_temp.code(:'g1'), 'amount', '40'))::text, '{"left_cents": 6000, "used_cents": 4000}');
select test.eq('the card link made for the old amount is closed', (select status from app.payment_request where token_sha256 = pg_temp.sha('inv-old')), 'canceled');
select test.eq('the next card link asks for the rest', (public.server('invoice_pay_begin', jsonb_build_object('token', :'itok', 'token_sha256', pg_temp.sha('inv-new'))) ->> 'amount_cents')::integer, 84750 - 4000);
select test.eq('the invoice page shows it', public.server('invoice_view', jsonb_build_object('token', :'itok')) ->> 'gift_cents', '4000');
select pg_temp.pay(:'inv');
select test.eq('card and gift card together pay the invoice', (select status from public.cleanguys_invoices where number = :'inv'), 'paid');
select test.throws('nothing more on a paid invoice', format($$select public.server('gift_use', jsonb_build_object('on', 'invoice', 'token', %L, 'code', %L))$$, :'itok', pg_temp.code(:'g1')), 'Nothing is left');

-- ------------------------------------------------------------------ a refund goes back on the card, not to the processor
select id as gpay from app.payment where reference = :'inv' and method = 'gift_card' and kind = 'manual' \gset
select test.throws('not more than was used', format($$select pg_temp.d('jf', 'staff_do', 'refund_ask', jsonb_build_object('job_id', %L, 'payment_id', %L, 'amount', '40.01', 'reason', 'One window was missed'))$$, :'job', :'gpay'), 'Refund up to');
select test.eq('Finance refund it', pg_temp.d('jf', 'staff_do', 'refund_ask', jsonb_build_object('job_id', :'job', 'payment_id', :'gpay', 'amount', '15', 'reason', 'One window was missed')) ->> 'returned', 'true');
select test.eq('it is back on the card', pg_temp.bal(:'g1'), 7500);
select test.eq('the ask is done', (select status from app.refund_ask where payment_id = :'gpay'), 'done');
select test.eq('the client is told it is on the gift card', (select vars ->> 'gift' from app.notification_outbox where template = 'client_refund_issued' and to_address = 'gcjob@example.test'), 'true');

-- ------------------------------------------------------------------ on a quote: only once signed, for the deposit, and back when the quote ends
create function pg_temp.signed(p_email text) returns text language plpgsql as $$
declare r jsonb; q jsonb;
begin
  r := public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', p_email, 'name', 'Quinn Quote', 'city', 'Ajax'));
  q := pg_temp.d('js', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = r ->> 'number')));
  perform pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', q ->> 'id', 'lines', '[{"label":"Gutter cleaning","unit":"1000"}]'::jsonb));
  perform pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', q ->> 'id'));
  return q ->> 'token';
end $$;
select pg_temp.signed('gcq@example.test') as qt \gset
select test.throws('not before the agreement is signed', format($$select public.server('gift_use', jsonb_build_object('on', 'quote', 'token', %L, 'code', %L))$$, :'qt', pg_temp.code(:'g1')), 'Sign the agreement first');
update public.cleanguys_quotes set signed_at = now(), chosen_date = current_date + 9 where view_token = :'qt';
select public.server('gift_use', jsonb_build_object('on', 'quote', 'token', :'qt', 'code', pg_temp.code(:'g1')));
select test.eq('less than the deposit: not booked, the card is empty', (select status || ':' || pg_temp.bal(:'g1') from public.cleanguys_quotes where view_token = :'qt'), 'sent:0');
select test.eq('the deposit link asks for the rest', (public.server('deposit_begin', jsonb_build_object('token', :'qt', 'token_sha256', pg_temp.sha('dep-rest'))) ->> 'amount_cents')::integer, 28250 - 7500);
select test.throws('an empty card is refused', format($$select public.server('gift_use', jsonb_build_object('on', 'quote', 'token', %L, 'code', %L))$$, :'qt', pg_temp.code(:'g1')), 'used up');
update public.cleanguys_quotes set expires_at = now() - interval '1 minute' where view_token = :'qt';
select public.server('quote_view', jsonb_build_object('token', :'qt'));
select test.eq('the quote ends: the money is back on the card', (select status || ':' || pg_temp.bal(:'g1') from public.cleanguys_quotes where view_token = :'qt'), 'expired:7500');

select pg_temp.buy('500', 'gc2') as g2 \gset
select pg_temp.pay(:'g2');
select pg_temp.signed('gcq2@example.test') as qt2 \gset
update public.cleanguys_quotes set signed_at = now(), chosen_date = current_date + 9 where view_token = :'qt2';
select public.server('gift_use', jsonb_build_object('on', 'quote', 'token', :'qt2', 'code', pg_temp.code(:'g2'), 'amount', '300'));
select test.eq('the deposit is covered: the job is booked', (select q.status || ':' || j.status from public.cleanguys_quotes q join public.cleanguys_jobs j on j.id = q.job_id where q.view_token = :'qt2'), 'accepted:quote_accepted');
select job_id as job2 from public.cleanguys_quotes where view_token = :'qt2' \gset
select test.eq('and the job knows what is paid', (app.job_money(:'job2') ->> 'paid_cents')::integer, 30000);
select test.eq('more can go on the booked job', public.server('gift_use', jsonb_build_object('on', 'quote', 'token', :'qt2', 'code', pg_temp.code(:'g2'), 'amount', '50')) ->> 'left_cents', '15000');
select public.server('job_cancel_client', jsonb_build_object('email', 'gcq2@example.test', 'job_id', :'job2', 'confirm_fee_cents', 0));
select pg_temp.d('ja', 'staff_do', 'refund_decide', jsonb_build_object('id', id, 'approve', true)) from app.refund_ask where job_id = :'job2';
select test.eq('a cancelled job gives it all back on the card', pg_temp.bal(:'g2'), 50000);

-- a job paid in full by gift card is paid when it is done
select pg_temp.d('ja', 'staff_do', 'gift_free', '{"amount":"500","to_email":"gcfull@example.test","reason":"Test of a full payment"}') ->> 'number' as g3 \gset
insert into public.cleanguys_jobs (job_number, customer_id, customer_email, service_type, service_address, status, quoted_amount_cad)
  values ('CG-J-GCF', app.customer_for('gcfull@example.test', 'Fay Full'), 'gcfull@example.test', 'gutter_cleaning', '{"city":"Ajax"}', 'in_progress', 200) returning id as job3 \gset
insert into public.cleanguys_quotes (number, customer_email, customer_id, status, total_cents, job_id, signed_at) select 'CG-Q-GCF', customer_email, customer_id, 'accepted', 20000, id, now() from public.cleanguys_jobs where id = :'job3';
update public.cleanguys_jobs set quote_id = (select id from public.cleanguys_quotes where number = 'CG-Q-GCF') where id = :'job3';
select public.server('gift_use', jsonb_build_object('on', 'quote', 'token', (select view_token from public.cleanguys_quotes where number = 'CG-Q-GCF'), 'code', pg_temp.code(:'g3')));
update public.cleanguys_jobs set status = 'completed' where id = :'job3';
select test.eq('done and nothing left to pay: paid', (select status from public.cleanguys_jobs where id = :'job3'), 'paid');

-- ------------------------------------------------------------------ two uses at the same moment (two real connections)
create extension if not exists dblink;
create table public.zz_gift_race (inv text, tok uuid);
insert into public.cleanguys_jobs (job_number, customer_email, service_type, service_address, status, quoted_amount_cad) values ('CG-J-R1', 'race@example.test', 'gutter_cleaning', '{}', 'completed', 100), ('CG-J-R2', 'race@example.test', 'gutter_cleaning', '{}', 'completed', 100);
with i as (insert into public.cleanguys_invoices (job_id, customer_email, amount_cad, status, due_date) select id, customer_email, 100, 'sent', current_date from public.cleanguys_jobs where job_number in ('CG-J-R1', 'CG-J-R2') returning number, view_token) insert into public.zz_gift_race select * from i;
select pg_temp.buy('100', 'gc-race') as gr \gset
select pg_temp.pay(:'gr');
do $$
declare v_dsn text := format('host=127.0.0.1 port=%s dbname=%s user=postgres', current_setting('port'), current_database()); r record; n integer := 0;
begin
  for r in select tok, (select code from app.gift_card where to_email = 'gc-race@example.test') as code from public.zz_gift_race loop
    n := n + 1;
    perform dblink_connect('race' || n, v_dsn);
    perform dblink_exec('race' || n, 'begin');
    perform dblink_send_query('race' || n, format($q$select public.server('gift_use', jsonb_build_object('on', 'invoice', 'token', %L, 'code', %L))::text$q$, r.tok, r.code));
  end loop;
  -- the first holds the card; the second must be waiting for it, not reading the old balance
  perform pg_sleep(0.5);
  perform test.eq('the second use waits for the first', dblink_is_busy('race1') + dblink_is_busy('race2'), 1);
  n := case when dblink_is_busy('race1') = 0 then 1 else 2 end;
  perform x from dblink_get_result('race' || n) t(x text);
  perform x from dblink_get_result('race' || n) t(x text);
  perform dblink_exec('race' || n, 'commit');
  begin
    perform x from dblink_get_result('race' || (3 - n)) t(x text);
    perform test.ok('the second use is refused', false);
  exception when others then perform test.ok('the second use is refused', sqlerrm like '%used up%', sqlerrm);
  end;
  perform dblink_disconnect('race1'); perform dblink_disconnect('race2');
end $$;
select test.eq('two uses at once spend it once', (select pg_temp.bal(:'gr') || ':' || count(*) || ':' || sum(captured_cents) from app.payment where method = 'gift_card' and kind = 'manual' and reference in (select inv from public.zz_gift_race)), '0:1:10000');
select test.throws('the balance can never be written below zero', format('update app.gift_card set balance_cents = -1 where number = %L', :'gr'), 'gift_card_balance');
drop table public.zz_gift_race;
drop extension dblink;

-- ------------------------------------------------------------------ the desk
select test.throws('Dispatch has no gift card desk', $$select pg_temp.d('jd', 'staff_read', 'gift_cards')$$, 'Your role does not include this');
select test.throws('Sales look cards up but give none', $$select pg_temp.d('js', 'staff_do', 'gift_free', '{"amount":"10","to_email":"x@example.test","reason":"Sorry"}')$$, 'Your role does not include this');
select test.throws('Finance give free cards up to their limit', $$select pg_temp.d('jf', 'staff_do', 'gift_free', '{"amount":"100.01","to_email":"x@example.test","reason":"Sorry"}')$$, 'up to $100.00');
select test.throws('and with a reason', $$select pg_temp.d('jf', 'staff_do', 'gift_free', '{"amount":"50","to_email":"x@example.test"}')$$, 'Write why');
select pg_temp.d('jf', 'staff_do', 'gift_free', '{"amount":"50","to_email":"sorry@example.test","reason":"Late crew"}') as gf \gset
select test.eq('a free card is ready at once', :'gf'::jsonb ->> 'balance_cents', '5000');
select test.ok('the desk never shows the whole code', (select r::text not like '%' || code || '%' and r::text not like '%' || app.gift_code_text(code) || '%' from app.gift_card, pg_temp.d('js', 'staff_read', 'gift_cards') r where number = :'gf'::jsonb ->> 'number'));
select test.eq('found by its code', jsonb_array_length(pg_temp.d('js', 'staff_read', 'gift_cards', jsonb_build_object('q', pg_temp.code(:'gf'::jsonb ->> 'number'))) -> 'rows'), 1);
select test.throws('void needs a reason', format($$select pg_temp.d('jf', 'staff_do', 'gift_void', jsonb_build_object('id', %L))$$, :'gf'::jsonb ->> 'id'), 'Write why');
select pg_temp.d('jf', 'staff_do', 'gift_void', jsonb_build_object('id', :'gf'::jsonb ->> 'id', 'reason', 'Sent to the wrong person'));
select test.eq('void: nothing left, and its email is stopped', (select g.status || ':' || g.balance_cents || ':' || o.status from app.gift_card g join app.notification_outbox o on o.dedupe_key = 'client_gift_card:' || g.id || ':first' where g.number = :'gf'::jsonb ->> 'number'), 'void:0:suppressed');
select test.eq('both are in the audit log', (select count(*) from app.audit_log where subject = :'gf'::jsonb ->> 'id' and action in ('gift_card.free', 'gift_card.void')), 2::bigint);
-- the 30 day limit of one Finance person: a card that was voided does not count, an Admin has none
update app.settings set value = '15000' where key = 'gift_free_month_cents';
select pg_temp.d('jf', 'staff_do', 'gift_free', '{"amount":"100","to_email":"m1@example.test","reason":"Late crew"}');
select test.throws('Finance stop at their 30 day limit', $$select pg_temp.d('jf', 'staff_do', 'gift_free', '{"amount":"50.01","to_email":"m2@example.test","reason":"Late crew"}')$$, 'more than the $150.00');
select pg_temp.d('jf', 'staff_do', 'gift_free', '{"amount":"50","to_email":"m3@example.test","reason":"Late crew"}');
select test.ok('an Admin may give one more', pg_temp.d('ja', 'staff_do', 'gift_free', '{"amount":"100","to_email":"m4@example.test","reason":"Late crew"}') ->> 'number' is not null);
update app.settings set value = '50000' where key = 'gift_free_month_cents';
-- a sold one: the money is owed until it is given back
select id as g1id from app.gift_card where number = :'g1' \gset
select pg_temp.d('jf', 'staff_do', 'gift_void', jsonb_build_object('id', :'g1id', 'reason', 'The buyer asked for it'));
select test.eq('a sold card that is voided is still owed', pg_temp.bal(:'g1'), 7500);
select pg_temp.d('jf', 'staff_do', 'gift_give_back', jsonb_build_object('id', :'g1id')) as gb \gset
select test.eq('it goes back to the card it was bought with', :'gb'::jsonb ->> 'amount_cents', '7500');
select test.eq('asked again after a lost answer: the same key', pg_temp.d('jf', 'staff_do', 'gift_give_back', jsonb_build_object('id', :'g1id')) ->> 'key', :'gb'::jsonb ->> 'key');
select public.server('kit_refund_event', jsonb_build_object('p', jsonb_build_object('refund_id', 're_g0', 'status', 'failed', 'amount', 7500, 'intent_id', :'gb'::jsonb ->> 'intent_id')));
select test.eq('asked again after a failed one: a new key', pg_temp.d('jf', 'staff_do', 'gift_give_back', jsonb_build_object('id', :'g1id')) ->> 'key', (:'gb'::jsonb ->> 'key') || ':1');
select public.server('kit_refund_event', jsonb_build_object('p', jsonb_build_object('refund_id', 're_g1', 'status', 'succeeded', 'amount', 7500, 'intent_id', :'gb'::jsonb ->> 'intent_id')));
select test.eq('given back: off the card and the to-do is done', pg_temp.bal(:'g1') || ':' || (select count(*) from app.todo where kind = 'gift_give_back' and done_at is null), '0:0');
select test.throws('and only once', format($$select pg_temp.d('jf', 'staff_do', 'gift_give_back', jsonb_build_object('id', %L))$$, :'g1id'), 'Nothing is left');
-- paid by e-transfer
select pg_temp.buy('60', 'gc-et') as ge \gset
select pg_temp.d('jf', 'staff_do', 'gift_mark_paid', jsonb_build_object('id', (select id from app.gift_card where number = :'ge'), 'method', 'etransfer'));
select test.eq('an e-transfer loads it, and its card link is closed', (select status || ':' || balance_cents || ':' || (select string_agg(status, ',') from app.payment_request where reference = :'ge') from app.gift_card where number = :'ge'), 'active:6000:canceled');
-- a dispute holds the card
update app.payment set disputed = true where reference = :'ge' and kind = 'manual';
select test.throws('a card whose payment is disputed cannot be used', format($$select public.server('gift_balance', jsonb_build_object('code', %L))$$, pg_temp.code(:'ge')), 'was not found');
update app.payment set disputed = false where reference = :'ge' and kind = 'manual';
select test.eq('and works again when the dispute is won', (select status from app.gift_card where number = :'ge'), 'active');

-- ------------------------------------------------------------------ the books
select app.ledger_sweep('{"limit":100000,"no_statement":true}');
select test.eq('every event posted', (select count(*) from app.todo where kind = 'ledger_failed' and done_at is null), 0::bigint);
select test.eq('2300 is exactly what clients can still spend or are owed', pg_temp.owed(), (select sum(balance_cents)::bigint from app.gift_card));
select test.eq('a sale is no revenue and no HST', (select string_agg(l.account_code || ':' || (l.credit_cents - l.debit_cents), ',' order by l.account_code) from app.journal j join app.journal_line l on l.journal_id = j.id where j.ref = :'ge' and j.kind = 'payment'), '1010:-6000,2300:6000');
select test.eq('a use is: the balance goes down, revenue and HST go up', (select string_agg(l.account_code || ':' || (l.credit_cents - l.debit_cents), ',' order by l.account_code) from app.journal j join app.journal_line l on l.journal_id = j.id where j.source_key = 'pay:' || :'gpay'), '2100:460,2300:-4000,4000:3540');
select test.eq('the moves of every card add up to its balance', (select count(*) from app.gift_card g where g.balance_cents <> (select coalesce(sum(cents), 0) from app.gift_move where card_id = g.id)), 0::bigint);
select test.ok('no browser role reaches a gift function', not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname like 'gift\_%' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))));
-- the switch off again stops selling, never using
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"gift_cards_on","value":false}');
select test.eq('off: a card that was sold still works', public.server('gift_balance', jsonb_build_object('code', pg_temp.code(:'ge'))) ->> 'balance_cents', '6000');
