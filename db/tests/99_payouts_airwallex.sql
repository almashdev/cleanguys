-- REQ-088 (0074): subcontractor payouts through Airwallex. The company gives a bank account (the number is encrypted by the
-- server), an Admin verifies it, a payout Finance approves is then claimed once and sent; no verified bank keeps the To do.
select test.suite('payouts airwallex');
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:pwa'), 'email', 'pwa@example.test', 'name', 'Pia Admin', 'role', 'admin'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:pwf'), 'email', 'pwf@example.test', 'name', 'Fay Finance', 'role', 'finance'));
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.sha(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
select public.server('sub_apply', '{"company":"Crew Bank","contact":"Bo Bank","email":"bank@example.test","phone":"416 555 0170","services":["gutter-cleaning"],"areas":["oakville"]}');
create temp table cb as select id from public.cleanguys_fleets where owner_email = 'bank@example.test';
select public.server('sub_login_begin', jsonb_build_object('email', 'bank@example.test', 'token_sha256', pg_temp.sha('lb'), 'link', 'https://x.example.test/l'));
select public.server('sub_login_finish', jsonb_build_object('token_sha256', pg_temp.sha('lb'), 'session_sha256', pg_temp.sha('sb')));
select test.throws('an applicant cannot give a bank account yet', format($$select public.server('sub_bank_save', '{"session":"%s","account_holder":"Bo Bank","institution_no":"004","transit_no":"12345","account_no":"v1.a.b","account_last4":"4567"}')$$, pg_temp.sha('sb')), 'once your application is approved');
select pg_temp.d('pwa', 'staff_do', 'sub_decide', jsonb_build_object('id', (select id from cb), 'approve', true));
select test.throws('the transit number is checked', format($$select public.server('sub_bank_save', '{"session":"%s","account_holder":"Bo Bank","institution_no":"004","transit_no":"12","account_no":"v1.a.b","account_last4":"4567"}')$$, pg_temp.sha('sb')), '5 digits');
select test.eq('no bank yet: the payouts step is open', public.server('sub_home', jsonb_build_object('session', pg_temp.sha('sb'))) #>> '{steps,payouts}', 'false');
select public.server('sub_bank_save', jsonb_build_object('session', pg_temp.sha('sb'), 'account_holder', 'Bo Bank', 'institution_no', '004', 'transit_no', '12345', 'account_no', 'v1.aaa.bbb', 'account_last4', '4567'));
select test.eq('a bank account completes the payouts step', public.server('sub_home', jsonb_build_object('session', pg_temp.sha('sb'))) #>> '{steps,payouts}', 'true');
select test.eq('the company sees the last four digits, not verified', public.server('sub_bank', jsonb_build_object('session', pg_temp.sha('sb'))) ->> 'last4' || ':' || (public.server('sub_bank', jsonb_build_object('session', pg_temp.sha('sb'))) ->> 'verified'), '4567:false');
select test.eq('the Admins get a To do to verify it', (select count(*) from app.todo t join app.payout_bank b on t.source = 'payout_bank:' || b.id where b.party_id = (select id from cb) and t.done_at is null), 1::bigint);
select test.eq('the Admin sees the bank to verify with the company', (pg_temp.d('pwa', 'admin_read', 'payout_approvals') -> 'banks' -> 0 ->> 'company'), 'Crew Bank');
select test.throws('Finance cannot verify a bank', format($$select pg_temp.d('pwf', 'admin_do', 'payout_bank_verify', '{"id":"%s"}')$$, (select id from app.payout_bank where party_id = (select id from cb))), 'administrators');

-- a payout Finance approves before the bank is verified stays a hand payment
insert into public.cleanguys_jobs (id, customer_email, service_address, service_type, job_number) values
  ('00000000-0000-4000-8000-0000000000c1', 'c1@example.test', '{}', 'gutter-cleaning', 'CG-PW1'), ('00000000-0000-4000-8000-0000000000c2', 'c2@example.test', '{}', 'gutter-cleaning', 'CG-PW2');
insert into app.sub_payout (id, job_id, fleet_id, gross_cents, payout_cents, kept_cents, rule) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000c1', (select id from cb), 30000, 20000, 10000, 'margin'),
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000c2', (select id from cb), 15000, 10000, 5000, 'margin');
select pg_temp.d('pwf', 'staff_do', 'sub_payout_decide', '{"id":"00000000-0000-4000-8000-0000000000d1","decision":"approve"}');
create temp table y1 as select payout_id as id from app.sub_payout where id = '00000000-0000-4000-8000-0000000000d1';
select test.ok('unverified bank: not approved for Airwallex', (select approved_at is null from app.payout where id = (select id from y1)));
update app.payout set eligible_at = now() - interval '1 minute' where id = (select id from y1);
select public.server('kit_payouts_manual_todos', '{"p_limit": 500}');
select test.eq('it waits for an Admin approval (bank not verified: hand payment)', (select count(*) from app.todo where source = 'payout:' || (select id from y1)), 1::bigint);

-- verified: a payout Finance approves is sent through Airwallex
select pg_temp.d('pwa', 'admin_do', 'payout_bank_verify', jsonb_build_object('id', (select id from app.payout_bank where party_id = (select id from cb))));
select test.eq('verifying closes the To do', (select count(*) from app.todo t join app.payout_bank b on t.source = 'payout_bank:' || b.id where b.party_id = (select id from cb) and t.done_at is null), 0::bigint);
select test.eq('staff Payouts count the verified bank as ready', (select (x ->> 'payouts_ready') from jsonb_array_elements(pg_temp.d('pwf', 'staff_read', 'sub_payouts') -> 'rows') x where x ->> 'job_number' = 'CG-PW2'), 'true');
select pg_temp.d('pwf', 'staff_do', 'sub_payout_decide', '{"id":"00000000-0000-4000-8000-0000000000d2","decision":"approve"}');
create temp table y2 as select payout_id as id from app.sub_payout where id = '00000000-0000-4000-8000-0000000000d2';
select test.ok('Finance''s approval approves it for Airwallex, tied to the verified bank', (select approved_by = test.id('staff:pwf') and bank_id is not null from app.payout where id = (select id from y2)));
select test.eq('not before the hold', public.server('kit_payout_awx_claim', jsonb_build_object('p_id', (select id from y2))) ->> 'reason', 'Not due yet');
update app.payout set eligible_at = now() - interval '1 minute' where id = (select id from y2);
select public.server('kit_payouts_manual_todos', '{"p_limit": 500}');
select test.eq('no hand To do for it', (select count(*) from app.todo where source in ('payout:' || (select id from y2), 'payout_approve:' || (select id from y2))), 0::bigint);
select test.ok('due through the server entry', (public.server('kit_payout_awx_due', '{}') -> 'send') ? (select id::text from y2));
select test.eq('claimed once, with its own request id', public.server('kit_payout_awx_claim', jsonb_build_object('p_id', (select id from y2))) #>> '{bank,account_last4}', '4567');
select test.eq('a second run cannot claim it', public.server('kit_payout_awx_claim', jsonb_build_object('p_id', (select id from y2))) ->> 'reason', 'Another run is sending it');
select public.server('kit_payout_awx_beneficiary', jsonb_build_object('p_id', (select id from y2), 'p_beneficiary', 'ben_cg_1'));
select test.eq('the transfer is recorded as sent', public.server('kit_payout_awx_result', jsonb_build_object('p_id', (select id from y2), 'p', '{"transfer_id":"tr_cg_1","status":"PROCESSING"}'::jsonb)) #>> '{}', 'sent');
select test.eq('the company is told', (select count(*) from app.notification_outbox where template = 'subcontractor_payout_sent' and to_address = 'bank@example.test'), 1::bigint);
select test.eq('the beneficiary is kept for the next payout', (select beneficiary_id from app.payout_bank where party_id = (select id from cb) and is_current), 'ben_cg_1');

-- the Admin approves the earlier one on Admin, Payouts
select pg_temp.d('pwa', 'admin_do', 'payout_approve', jsonb_build_object('id', (select id from y1)));
select test.eq('the Admin approval retires the hand To do without recording a hand payment', (select count(*) from app.todo where source = 'payout:' || (select id from y1) and done_at is null)
  || ':' || (select status || ':' || coalesce(transfer_id, '-') from app.payout where id = (select id from y1)), '0:pending:-');
select test.ok('approved for Airwallex', (select approved_at is not null from app.payout where id = (select id from y1)));
select pg_temp.d('pwa', 'admin_do', 'payout_switch', '{"on": false}');
select test.eq('switched off: nothing is claimed', public.server('kit_payout_awx_claim', jsonb_build_object('p_id', (select id from y1))) ->> 'reason', 'Airwallex payouts are switched off');
select pg_temp.d('pwa', 'admin_do', 'payout_switch', '{"on": true}');
select test.throws('a browser role cannot read the bank table', $$set local role anon; select count(*) from app.payout_bank$$, 'permission denied');

-- the switch goes off (no key) and on again: the hand To do came first, so Airwallex never claims it
select public.server('kit_payout_awx_no_key', '{}');
select test.eq('no key: the switch is off', (pg_temp.d('pwa', 'admin_read', 'payout_approvals') ->> 'on'), 'false');
update app.payout set eligible_at = now() - interval '1 minute' where id = (select id from y1);
select public.server('kit_payouts_manual_todos', '{"p_limit": 500}');
select test.eq('switched off: the approved payout gets its hand To do', (select count(*) from app.todo where source = 'payout:' || (select id from y1) and done_at is null), 1::bigint);
select pg_temp.d('pwa', 'admin_do', 'payout_switch', '{"on": true}');
select test.eq('on again: never claimed while its hand To do is open', public.server('kit_payout_awx_claim', jsonb_build_object('p_id', (select id from y1))) ->> 'reason', 'A hand payment To do is open for it');
-- a new bank account takes the approval off payouts tied to the old one
insert into app.payout (id, party_id, reference, amount_cents, eligible_at) values ('00000000-0000-4000-8000-0000000000e1', (select id from cb), 'TIP-PW', 900, now() + interval '1 day');
select pg_temp.d('pwa', 'admin_do', 'payout_approve', '{"id":"00000000-0000-4000-8000-0000000000e1"}');
select public.server('sub_bank_save', jsonb_build_object('session', pg_temp.sha('sb'), 'account_holder', 'Bo Bank', 'institution_no', '010', 'transit_no', '54321', 'account_no', 'v1.ccc.ddd', 'account_last4', '9876'));
select test.ok('a new bank account clears the old approval', (select approved_at is null and bank_id is null from app.payout where id = '00000000-0000-4000-8000-0000000000e1'));
select test.throws('the Admin approval waits for the new account to be verified', $$select pg_temp.d('pwa', 'admin_do', 'payout_approve', '{"id":"00000000-0000-4000-8000-0000000000e1"}')$$, 'no verified');

-- 0101 (kit 0.50): the wallet pays what fits, a failed transfer goes again under a new request id, a tried payout is never paid by hand
insert into app.payout_bank (id, party_id, account_holder, institution_no, transit_no, account_no, account_last4, verified_at) values
  ('00000000-0000-4000-8000-0000000101b1', '00000000-0000-4000-8000-0000000101a1', 'Lee Park', '002', '11111', 'v1.a.b', '1111', now());
insert into app.payout (id, party_id, reference, amount_cents, eligible_at, approved_at, bank_id) values
  ('00000000-0000-4000-8000-0000000101c1', '00000000-0000-4000-8000-0000000101a1', 'FIT-1', 90000, now() - interval '1 hour', now(), '00000000-0000-4000-8000-0000000101b1'),
  ('00000000-0000-4000-8000-0000000101c2', '00000000-0000-4000-8000-0000000101a1', 'FIT-2', 20000, now() - interval '1 hour', now(), '00000000-0000-4000-8000-0000000101b1');
select test.eq('only the payout that fits the wallet goes', public.server('kit_payout_awx_fit', '{"p": {"available_cents": 30000, "ids": ["00000000-0000-4000-8000-0000000101c1", "00000000-0000-4000-8000-0000000101c2"]}}') -> 'send', '["00000000-0000-4000-8000-0000000101c2"]'::jsonb);
select test.eq('one To do says what is missing', (select title from app.todo where source = 'payout_wallet' and done_at is null), 'Add $800.00 CAD to the Airwallex wallet: 1 approved payout waits. Then it goes by itself.');
select public.server('kit_payout_awx_fit', '{"p": {"ids": []}}');
select test.eq('nothing waits: it closes', (select count(*) from app.todo where source = 'payout_wallet' and done_at is null), 0::bigint);
create function pg_temp.claim_fit() returns jsonb language sql as $$ select public.server('kit_payout_awx_claim', '{"p_id": "00000000-0000-4000-8000-0000000101c2"}') $$;
select test.eq('a first try looks nothing up', pg_temp.claim_fit() ->> 'recover', 'false');
select public.server('kit_payout_awx_result', '{"p_id": "00000000-0000-4000-8000-0000000101c2", "p": {"transfer_id": "tr_fit_1", "status": "PROCESSING"}}');
select public.server('kit_payout_awx_result', '{"p_id": "00000000-0000-4000-8000-0000000101c2", "p": {"status": "FAILED"}}');
update app.payout set status = 'pending', approved_at = now(), bank_id = '00000000-0000-4000-8000-0000000101b1' where id = '00000000-0000-4000-8000-0000000101c2';
select test.eq('a failed transfer goes again under a new request id', pg_temp.claim_fit() ->> 'request_id', 'payout_000000000000400080000000000101c2_1');
select public.server('kit_payout_awx_result', '{"p_id": "00000000-0000-4000-8000-0000000101c2", "p": {"error": "fetch failed", "final": false}}');
update app.todo set done_at = now() - interval '2 days' where source like 'payout_failed:%';
update app.payout set eligible_at = now() - interval '1 minute' where id = '00000000-0000-4000-8000-0000000101c2';
select public.server('kit_payout_awx_no_key', '{}'), public.server('kit_payouts_manual_todos', '{"p_limit": 500}');
select test.eq('switched off after a try: one To do, and it is no hand payment', (select string_agg(split_part(source, ':', 1) || ':' || split_part(source, ':', 3), ',') from app.todo where source like '%00000000-0000-4000-8000-0000000101c2%' and done_at is null), 'payout_failed:unsure');
update app.payout set status = 'canceled' where reference like 'FIT-%';
select test.eq('canceled: nothing is open', (select count(*) from app.todo where source like '%00000000-0000-4000-8000-0000000101c%' and done_at is null), 0::bigint);
update app.payout_switch set on_ = true where one;
