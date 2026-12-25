-- 0101: the kit 0.50.0 parts as wired here (REQ-112, REQ-103): the site reaches each through public.server, and nothing else.
select test.suite('kit 0.50.0');
insert into app.staff (id, email, name, role, active) values
  ('00000000-0000-4000-8000-000000500001', 'k50-adm@example.test', 'Kay Admin', 'admin', true), ('00000000-0000-4000-8000-000000500002', 'k50-fin@example.test', 'Kit Finance', 'finance', true),
  ('00000000-0000-4000-8000-000000500003', 'k50-sal@example.test', 'Kim Sales', 'sales', true);
create function pg_temp.srv(p_name text, p jsonb) returns jsonb language sql as $$ select public.server(p_name, jsonb_build_object('p', p)) $$;

-- payouts: the wallet pays what fits, a tried payout is never asked for by hand
insert into app.payout_bank (id, party_id, account_holder, institution_no, transit_no, account_no, account_last4, verified_at) values
  ('00000000-0000-4000-8000-000000500b01', '00000000-0000-4000-8000-000000500a01', 'Lee Park', '002', '11111', 'v1.a.b', '1111', now());
insert into app.payout (id, party_id, reference, amount_cents, eligible_at, approved_at, bank_id) values
  ('00000000-0000-4000-8000-000000500c01', '00000000-0000-4000-8000-000000500a01', 'K50-1', 90000, now() - interval '1 hour', now(), '00000000-0000-4000-8000-000000500b01'),
  ('00000000-0000-4000-8000-000000500c02', '00000000-0000-4000-8000-000000500a01', 'K50-2', 20000, now() - interval '1 hour', now(), '00000000-0000-4000-8000-000000500b01');
select test.eq('only the payout that fits the wallet goes', pg_temp.srv('kit_payout_awx_fit', '{"available_cents": 30000, "ids": ["00000000-0000-4000-8000-000000500c01", "00000000-0000-4000-8000-000000500c02"]}') -> 'send', '["00000000-0000-4000-8000-000000500c02"]'::jsonb);
select test.eq('one To do says what is missing', (select title from app.todo where source = 'payout_wallet' and done_at is null), 'Add $800.00 CAD to the Airwallex wallet: 1 approved payout waits. Then it goes by itself.');
select pg_temp.srv('kit_payout_awx_fit', '{"ids": []}');
select test.eq('nothing waits: it closes', (select count(*) from app.todo where source = 'payout_wallet' and done_at is null), 0::bigint);
create function pg_temp.claim() returns jsonb language sql as $$ select public.server('kit_payout_awx_claim', '{"p_id": "00000000-0000-4000-8000-000000500c02"}') $$;
update app.payout_switch set on_ = true where one;
select test.eq('a first try looks nothing up', pg_temp.claim() ->> 'recover', 'false');
select public.server('kit_payout_awx_result', '{"p_id": "00000000-0000-4000-8000-000000500c02", "p": {"transfer_id": "tr_k50_1", "status": "PROCESSING"}}'), public.server('kit_payout_awx_result', '{"p_id": "00000000-0000-4000-8000-000000500c02", "p": {"status": "FAILED"}}');
update app.payout set status = 'pending', approved_at = now(), bank_id = '00000000-0000-4000-8000-000000500b01' where id = '00000000-0000-4000-8000-000000500c02';
select test.eq('a failed transfer goes again under a new request id', pg_temp.claim() ->> 'request_id', 'payout_00000000000040008000000000500c02_1');
select public.server('kit_payout_awx_result', '{"p_id": "00000000-0000-4000-8000-000000500c02", "p": {"error": "fetch failed", "final": false}}');
update app.todo set done_at = now() - interval '2 days' where source like 'payout_failed:%';
update app.payout set eligible_at = now() - interval '1 minute' where id = '00000000-0000-4000-8000-000000500c02';
select public.server('kit_payout_awx_no_key', '{}'), public.server('kit_payouts_manual_todos', '{"p_limit": 500}');
select test.eq('switched off after a try: one To do that says do not pay by hand', (select string_agg(split_part(source, ':', 1) || ':' || split_part(source, ':', 3), ',') from app.todo where source like '%00000000-0000-4000-8000-000000500c02%' and done_at is null), 'payout_failed:unsure');
update app.payout set status = 'canceled' where reference like 'K50-%';
select test.eq('canceled: nothing is open', (select count(*) from app.todo where source like '%00000000-0000-4000-8000-000000500c0%' and done_at is null), 0::bigint);
update app.payout_switch set on_ = true where one;

-- a payout that does not go has a way out on Payouts to banks, for an Admin
create function pg_temp.adm(p_name text, p jsonb, p_who text default '1') returns jsonb language sql as $$
  select public.door(('00000000-0000-4000-8000-00000050000' || p_who)::uuid, 'aal2', case when p_name = 'payout_approvals' then 'admin_read' else 'admin_do' end, p_name, p) $$;
create function pg_temp.st(p_n text) returns text language sql as $$ select status || ':' || coalesce(request_id, '-') || ':' || coalesce(transfer_id, '-') from app.payout where reference = 'K50-' || p_n $$;
create function pg_temp.seen(p_n text) returns text language sql as $$ select f ->> 'status' from jsonb_array_elements(pg_temp.adm('payout_approvals', '{}') -> 'failed') f where f ->> 'reference' = 'K50-' || p_n $$;
create function pg_temp.open(p_n text) returns text language sql as $$ select string_agg(split_part(t.source, ':', 1) || ':' || split_part(t.source, ':', 3), ',') from app.todo t join app.payout o on t.source like '%:' || o.id || '%' where o.reference = 'K50-' || p_n and t.done_at is null $$;
insert into app.payout (id, party_id, reference, amount_cents, eligible_at, status, attempts, request_id, transfer_id, awx_status, sent_at, error) values
  ('00000000-0000-4000-8000-000000500c03', '00000000-0000-4000-8000-000000500a01', 'K50-3', 30000, now() - interval '1 hour', 'failed', 5, 'payout_k50_3', null, null, null, 'fetch failed'),
  ('00000000-0000-4000-8000-000000500c04', '00000000-0000-4000-8000-000000500a01', 'K50-4', 40000, now() - interval '1 hour', 'sent', 1, 'payout_k50_4', 'tr_k50_4', 'APPROVAL_REJECTED', now(), null),
  ('00000000-0000-4000-8000-000000500c05', '00000000-0000-4000-8000-000000500a01', 'K50-5', 50000, now() - interval '1 hour', 'sent', 1, 'payout_k50_5', 'tr_k50_5', 'PROCESSING', now(), null),
  ('00000000-0000-4000-8000-000000500c06', '00000000-0000-4000-8000-000000500a01', 'K50-6', 60000, now() - interval '1 hour', 'failed', 1, null, null, null, null, 'bad account');
select public.server('kit_payouts_manual_todos', '{"p_limit": 500}');
select test.eq('the page lists what has a way out, and no transfer on its way', concat_ws(',', pg_temp.seen('3'), pg_temp.seen('4'), pg_temp.seen('5'), pg_temp.seen('6')), 'failed,sent,failed');
select test.throws('Finance cannot release', $$select pg_temp.adm('payout_release', '{"id": "00000000-0000-4000-8000-000000500c03"}', '2')$$);
select test.throws('Finance cannot cancel', $$select pg_temp.adm('payout_cancel', '{"id": "00000000-0000-4000-8000-000000500c06", "reason": "Not owed"}', '2')$$);
select test.throws('a transfer on its way is left alone', $$select pg_temp.adm('payout_cancel', '{"id": "00000000-0000-4000-8000-000000500c05", "reason": "Not owed", "checked": true}')$$, 'cannot be changed now');
select pg_temp.adm('payout_release', '{"id": "00000000-0000-4000-8000-000000500c03"}');
select test.eq('released: it waits again and keeps its request id', pg_temp.st('3') || ' ' || coalesce(pg_temp.open('3'), 'none'), 'pending:payout_k50_3:- none');
select public.server('kit_payouts_manual_todos', '{"p_limit": 500}');
select test.eq('one To do: approve it', pg_temp.open('3'), 'payout_approve:');
select pg_temp.adm('payout_approve', '{"id": "00000000-0000-4000-8000-000000500c03"}');
select test.eq('approved: the first try is looked up', (select (c ->> 'recover') || ' ' || (c ->> 'request_id') from public.server('kit_payout_awx_claim', '{"p_id": "00000000-0000-4000-8000-000000500c03"}') c), 'true payout_k50_3');
select test.throws('not cancelled while it is being sent', $$select pg_temp.adm('payout_cancel', '{"id": "00000000-0000-4000-8000-000000500c03", "reason": "Not owed", "checked": true}')$$, 'being sent right now');
update app.payout set status = 'failed', claimed_at = null where reference = 'K50-3';
select test.throws('a cancel says why', $$select pg_temp.adm('payout_cancel', '{"id": "00000000-0000-4000-8000-000000500c03", "checked": true}')$$, 'Write the reason');
select test.throws('a tried payout is cancelled only after a look in Airwallex', $$select pg_temp.adm('payout_cancel', '{"id": "00000000-0000-4000-8000-000000500c03", "reason": "Paid another way"}')$$, 'request id payout_k50_3');
select pg_temp.adm('payout_cancel', '{"id": "00000000-0000-4000-8000-000000500c03", "reason": "Paid another way", "checked": true}');
select test.eq('cancelled with the tick, and the look is in the audit log', pg_temp.st('3') || ' ' || (select actor || ' ' || (detail ->> 'request_id') from app.audit_log where action = 'payout.airwallex_checked' and subject = '00000000-0000-4000-8000-000000500c03'),
  'canceled:payout_k50_3:- 00000000-0000-4000-8000-000000500001 payout_k50_3');
select test.eq('nothing is open for it', pg_temp.open('3'), null);
select test.eq('not approved in Airwallex: told', (select title from app.todo where source = 'payout_failed:00000000-0000-4000-8000-000000500c04:unpaid' and done_at is null), 'Airwallex did not approve the transfer for K50-4. Approve it there, or cancel it there and then release or cancel it on Payouts to banks.');
select test.throws('not sent again before the transfer is cancelled there', $$select pg_temp.adm('payout_release', '{"id": "00000000-0000-4000-8000-000000500c04"}')$$, 'Cancel the transfer tr_k50_4');
select pg_temp.adm('payout_release', '{"id": "00000000-0000-4000-8000-000000500c04", "checked": true}');
select test.eq('then it waits for an approval, its To do closed', pg_temp.st('4') || ' ' || coalesce(pg_temp.open('4'), 'none'), 'pending:-:- none');
select pg_temp.adm('payout_approve', '{"id": "00000000-0000-4000-8000-000000500c04"}');
select test.eq('and goes under a new request id', (select (c ->> 'recover') || ' ' || right(c ->> 'request_id', 5) from public.server('kit_payout_awx_claim', '{"p_id": "00000000-0000-4000-8000-000000500c04"}') c), 'false c04_1');
select pg_temp.adm('payout_cancel', '{"id": "00000000-0000-4000-8000-000000500c06", "reason": "Not owed"}');
select test.eq('one Airwallex never had is cancelled without the tick', pg_temp.st('6'), 'canceled:-:-');
update app.payout set status = 'canceled' where reference like 'K50-%';

-- a card payment that cannot open
select test.eq('a refused payment is told', pg_temp.srv('kit_card_payment_refused', '{"key": "K50-9", "reference": "K50-9", "what": "Deposit", "reason": "400 bad", "url": "/staff/payments"}') ->> 'alerted', 'true');
select test.eq('not twice in 30 minutes', pg_temp.srv('kit_card_payment_refused', '{"key": "K50-9", "reference": "K50-9", "reason": "400 bad"}') ->> 'alerted', 'false');
select test.eq('an alert for Admin and Finance, none for Sales', (select string_agg(s.name, ',' order by s.name) from app.alert a join app.staff s on s.id = a.staff_id where a.code = 'card_payment_refused' and s.email like 'k50-%'), 'Kay Admin,Kit Finance');
select test.eq('none for an agent', (select count(*) from app.alert where code = 'card_payment_refused' and app.is_agent(staff_id)), 0::bigint);
select test.eq('the site gets an empty list of addresses, never none', pg_temp.srv('kit_card_payment_refused', '{"key": "K50-10", "reference": "K50-10", "reason": "400 bad"}') -> 'to', '[]'::jsonb);
select test.eq('one email, to the Admin', (select string_agg(to_address || '|' || (vars ->> 'title'), ',') from app.notification_outbox where template = 'card_payment_refused' and to_address like 'k50-%' and vars ->> 'title' like 'K50-9:%'), 'k50-adm@example.test|K50-9: the customer cannot pay by card');
select test.eq('Finance has the To do', (select role || '|' || url from app.todo where source = 'card_refused:K50-9' and done_at is null), 'finance|/staff/payments');
insert into app.payment (reference, kind, status, amount_cents, captured_cents) values ('K50-9', 'charge', 'succeeded', 5000, 5000);
select test.eq('paid: it closes', (select count(*) from app.todo where source = 'card_refused:K50-9' and done_at is null), 0::bigint);

-- payments the site does not know
create function pg_temp.open_ids() returns text language sql as $$ select coalesce(string_agg(intent_id, ',' order by intent_id), '') from app.payment_unlinked where intent_id like 'int_k50%' and resolution is null $$;
select pg_temp.srv('kit_payment_intent_event', jsonb_build_object('id', i, 'status', 'requires_capture', 'amount', 4000)) from unnest(array['int_k50_1', 'int_k50_2']) i;
select pg_temp.srv('kit_payment_intent_event', '{"id": "int_k50_1", "status": "canceled", "amount": 4000}');
select test.eq('an authorization that was let go leaves the list', pg_temp.open_ids(), 'int_k50_2');

-- the chat still answers what the site knows while it waits
select pg_temp.srv('kit_chat_open', '{"vid": "00000000-0000-4000-8000-000000500e01", "page": "/"}') ->> 'token' as tok \gset
select public.server('kit_chat_handoff', jsonb_build_object('p_token', :'tok', 'p_reason', 'asked for a person'));
select test.eq('a waiting chat takes known facts only', public.server('kit_chat_visitor_message', jsonb_build_object('p_token', :'tok', 'p_body', 'Do you clean gutters?')) ->> 'facts_only', 'true');
select test.ok('the known answer is kept', public.server('kit_chat_ai_reply', jsonb_build_object('p_token', :'tok', 'p', '{"body": "Yes, we do.", "facts_only": true}'::jsonb)) ->> 'id' is not null);
select test.eq('and the chat still waits', (select status from app.chat_conversation where token = :'tok'), 'waiting');

-- a new academy section keeps the portal open for staff who had finished (undone at the end)
begin;
create function pg_temp.seed(p_sections jsonb) returns jsonb language sql as $$
  select app.learn_seed(jsonb_build_object('academy', jsonb_build_object('paths', jsonb_build_array(jsonb_build_object('code', 'k50', 'title', 'Sales', 'roles', '["sales"]'::jsonb, 'sections', p_sections)),
    'sections', (select jsonb_agg(jsonb_build_object('slug', s, 'title', s, 'lessons', '[]'::jsonb, 'questions', (select jsonb_agg(jsonb_build_object('prompt', 'Question ' || i, 'options', '["Right", "Wrong"]'::jsonb, 'answer', 0)) from generate_series(1, 5) i))) from unnest(array['k50-one', 'k50-two']) s)))) $$;
select pg_temp.seed('["k50-one"]');
update app.learn_setting set gate = true where id;
select app.learn_attempt('00000000-0000-4000-8000-000000500003', 'k50-one', '{"answers": [0, 0, 0, 0, 0]}');
select pg_temp.seed('["k50-one", "k50-two"]');
create temp table k50_gate as select app.learn_gate('00000000-0000-4000-8000-000000500003') ->> 'blocked' as v;
insert into app.staff (id, email, name, role, active) values ('00000000-0000-4000-8000-000000500004', 'k50-new@example.test', 'Kai New', 'sales', true);
select v || ' ' || (app.learn_gate('00000000-0000-4000-8000-000000500004') ->> 'blocked') as gates from k50_gate \gset
rollback;
select test.eq('finished stays open, a new person is held', :'gates', 'false true');

-- the caller's company for the hub
insert into public.cleanguys_customers (name, email, company_name) values ('Cora Client', 'k50-cora@example.test', ' Oak Plaza Ltd ');
select test.eq('the lookup says the company', app.api_customer_lookup('{"email": "k50-cora@example.test"}') ->> 'company', 'Oak Plaza Ltd');

delete from public.cleanguys_customers where email = 'k50-cora@example.test';
delete from app.payment_unlinked where intent_id like 'int_k50%';
delete from app.payment where reference = 'K50-9';
delete from app.payout where reference like 'K50-%';
delete from app.payout_bank where id = '00000000-0000-4000-8000-000000500b01';
delete from app.todo where source like 'payout_failed:%' or source = 'payout_wallet' or source like 'card_refused:%';
delete from app.notification_outbox where template = 'card_payment_refused';
delete from app.alert where code = 'card_payment_refused';
update app.staff set active = false where email like 'k50-%';
