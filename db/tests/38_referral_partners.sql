-- 0109: referral partners: a tagged lead, a commission when the job is done and paid, taken back on a refund, paid out only by Finance.
select test.suite('38 referral partners');
\ir _jobs.psql
create function pg_temp.no(p_sql text) returns text language plpgsql as $$ begin execute p_sql; return 'allowed'; exception when others then return sqlerrm; end $$;
create temp table r as select (pg_temp.d('js', 'staff_do', 'referral_add', '{"name":"Riley Realtor","kind":"realtor","email":"Riley.R@example.test","phone":"+14165550181"}') ->> 'id')::uuid as id;
create function pg_temp.code() returns text language sql as $$ select code from app.referral_partner where id = (select id from r) $$;
create function pg_temp.row() returns jsonb language sql as $$ select pg_temp.d('jf', 'staff_read', 'referrals', jsonb_build_object('id', (select id from r))) -> 'one' $$;
create function pg_temp.owed() returns bigint language sql as $$ select (pg_temp.row() ->> 'owed_cents')::bigint $$;
create function pg_temp.ask(p_email text, p_code text) returns uuid language plpgsql as $$ declare l uuid; begin
  l := (public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', p_email, 'name', 'New Client', 'city', 'Ajax', 'ref', p_code)) ->> 'lead_id')::uuid;
  return (select referral_partner_id from app.lead where id = l); end $$;

select test.ok('the invite carries the link, the code and the private page', (select vars ->> 'share_url' like '%/quote?ref=' || pg_temp.code() and vars ->> 'page_url' like '%/refer/%' and vars ->> 'percent' = '5%' from app.notification_outbox where template = 'referral_partner_invite' and to_address = 'riley.r@example.test'));
select test.ok('one partner for one email', pg_temp.no($$select pg_temp.d('js', 'staff_do', 'referral_add', '{"name":"Riley Again","kind":"other","email":"riley.r@example.test"}')$$) like '%already on the list%');
select test.ok('Dispatch have no part in it', pg_temp.no($$select pg_temp.d('jd', 'staff_read', 'referrals')$$) like '%role%');
select test.ok('Sales do not prepare payouts', pg_temp.no($$select pg_temp.d('js', 'staff_do', 'referral_payout')$$) like '%role%');

select test.ok('a wrong code never stops the client', pg_temp.ask('ref-wrong@example.test', 'NOPE99') is null);
select test.ok('a partner cannot refer themselves', pg_temp.ask('riley.r@example.test', pg_temp.code()) is null);
select test.eq('the lead is tagged, whatever the case of the code', pg_temp.ask('ref-c1@example.test', lower(pg_temp.code())), (select id from r));
-- _jobs.psql books through the same form on the same day: the tagged lead is the one that is used
create temp table j as select pg_temp.booked('ref-c1@example.test', 5) as id;
create function pg_temp.ref() returns text language sql as $$ select q.number from public.cleanguys_quotes q join public.cleanguys_jobs j on j.quote_id = q.id where j.id = (select id from j) $$;
select test.eq('a deposit earns nothing', pg_temp.owed(), 0::bigint);
update public.cleanguys_jobs set status = 'completed' where id = (select id from j);
select test.eq('a done job with money owing earns nothing', pg_temp.owed(), 0::bigint);
insert into app.payment (reference, party_id, kind, method, status, amount_cents, captured_cents, currency, recorded_by)
  select job_number, customer_id, 'manual', 'etransfer', 'succeeded', 84750, 84750, 'cad', test.id('staff:jf') from public.cleanguys_jobs where id = (select id from j);
select test.eq('done and paid: 5% of $1,000 before tax', pg_temp.owed(), 5000::bigint);
select test.eq('the partner is told once', (select count(*) from app.notification_outbox where template = 'referral_partner_earned' and vars ->> 'amount' = '$50.00'), 1::bigint);
update public.cleanguys_jobs set status = 'paid' where id = (select id from j);
select test.eq('and it is earned once', (select count(*) from app.referral_earning where job_id = (select id from j)), 1::bigint);
select test.eq('one To-do for Finance', (select count(*) from app.todo where kind = 'referral_payout' and done_at is null and source = 'referral:' || (select id from r)), 1::bigint);
select test.ok('nothing is queued by itself', not exists (select 1 from app.payout where party_id = (select id from r)));
select test.ok('an existing client is no referral', pg_temp.no(format($$select pg_temp.d('ja', 'staff_do', 'referral_lead', '{"id":"%s","code":"%s"}')$$, (select id from app.lead where id = (pg_temp.sv('submit_quote_request', '{"service":"window-cleaning","email":"ref-c1@example.test","phone":"+14165550199"}') ->> 'lead_id')::uuid), pg_temp.code())) ~ 'already');

select test.ok('the amount Finance saw is the amount prepared', pg_temp.no($$select pg_temp.d('jf', 'staff_do', 'referral_payout', jsonb_build_object('id', (select id from r), 'cents', 4000))$$) like '%changed to $50.00%');
select pg_temp.d('jf', 'staff_do', 'referral_payout', jsonb_build_object('id', (select id from r), 'cents', 5000));
select test.eq('one payout waits, held two weeks', (select status || ' ' || amount_cents || ' ' || (eligible_at > now() + interval '13 days') from app.payout where party_id = (select id from r)), 'pending 5000 true');
select test.ok('the To-do closed itself', not exists (select 1 from app.todo where kind = 'referral_payout' and done_at is null and source = 'referral:' || (select id from r)));
select test.ok('it cannot be prepared twice', pg_temp.no($$select pg_temp.d('jf', 'staff_do', 'referral_payout', jsonb_build_object('id', (select id from r), 'cents', 5000))$$) like '%owed $0.00%');
select test.eq('it is on the approval list under the partner''s name', (select x ->> 'company' from jsonb_array_elements(app.s_payout_approvals('{}') -> 'waiting') x where x ->> 'party_id' = (select id::text from r)), 'Riley Realtor');

-- half the money goes back before the payout leaves
update app.payment set refunded_cents = 56500 where reference = (select job_number from public.cleanguys_jobs where id = (select id from j)) and kind = 'manual';
select test.eq('half back, half the commission back', (select sum(cents) from app.referral_earning where job_id = (select id from j)), 2500::bigint);
select test.eq('the waiting payout is cancelled', (select status from app.payout where party_id = (select id from r)), 'canceled');
select test.eq('the rest is owed again', pg_temp.owed(), 2500::bigint);
select pg_temp.d('jf', 'staff_do', 'referral_payout', jsonb_build_object('id', (select id from r), 'cents', 2500));
update app.payout set eligible_at = now() - interval '1 minute' where party_id = (select id from r) and status = 'pending';
select app.payouts_manual_todos(50);
select test.eq('due, a person sends it like any payout without a bank account', (select count(*) from app.todo t join app.payout y on t.source = 'payout:' || y.id where y.party_id = (select id from r) and t.done_at is null), 1::bigint);
update app.payout set status = 'sent', transfer_id = 'manual:test-ref', sent_at = now() where party_id = (select id from r) and status = 'pending';
update app.payment set refunded_cents = captured_cents where reference in (select job_number from public.cleanguys_jobs where id = (select id from j) union select pg_temp.ref()) and kind in ('manual', 'charge');
select test.eq('all back after it was paid out: the next jobs make it up', pg_temp.owed(), -2500::bigint);
select test.eq('a sent payout is not touched', (select count(*) from app.payout where party_id = (select id from r) and status = 'sent'), 1::bigint);

select app.ledger_sweep('{"no_statement":true}');
select test.eq('the books: commissions net to nothing', (select coalesce(sum(l.debit_cents - l.credit_cents), 0)::bigint from app.journal_line l join app.journal g on g.id = l.journal_id where l.account_code = '5110' and g.kind = 'referral'), 0::bigint);
select test.eq('and the partner owes what was paid out', (select sum(credit_cents - debit_cents)::bigint from app.journal_line where account_code = '2000' and party_id = (select id from r)), -2500::bigint);

create temp table v as select pg_temp.sv('referral_view', jsonb_build_object('token', (select view_token from app.referral_partner where id = (select id from r)))) as x;
select test.ok('the partner sees numbers', (select x ->> 'first_name' = 'Riley' and (x ->> 'leads')::integer >= 1 and jsonb_array_length(x -> 'lines') = 3 from v));
select test.ok('and never the client, the job number or an id', (select x::text !~ 'ref-c1|Test Client|CG-J|CG-Q|"id"' from v));
create temp table old as select view_token as t from app.referral_partner where id = (select id from r);
select pg_temp.d('js', 'staff_do', 'referral_change', jsonb_build_object('id', (select id from r), 'do', 'new_link'));
select test.ok('a new private link ends the old one', coalesce(pg_temp.sv('referral_view', jsonb_build_object('token', (select t from old))), 'null') = 'null'::jsonb);
select test.ok('a bad link shows nothing', coalesce(pg_temp.sv('referral_view', '{"token":"x"}'), 'null') = 'null'::jsonb);
select pg_temp.d('js', 'staff_do', 'referral_change', jsonb_build_object('id', (select id from r), 'do', 'pause'));
select test.ok('a paused partner gets no new leads', pg_temp.ask('ref-c2@example.test', pg_temp.code()) is null);
select test.ok('no commission failed', not exists (select 1 from app.todo where kind = 'referral_failed'));
