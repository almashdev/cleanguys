select test.suite('26 ledger');
-- 0046: every money event posts once and balances; entries are frozen; manual entries, reversals and expenses with
-- the audit log; month close and reopen; the reports and the GST/HST return; the monthly statement; roles
\ir _jobs.psql
select pg_temp.sv('job_ledger');
select test.eq('every money event of the other suites posts with no failure', (select count(*) from app.todo where kind = 'ledger_failed' and done_at is null), 0::bigint);
select test.eq('every payment is in the books', (select count(*) from app.payment x where x.kind in ('charge', 'manual', 'hold') and x.status = 'succeeded' and x.captured_cents > 0
  and not exists (select 1 from app.journal j where j.source_key = 'pay:' || x.id)), 0::bigint);
select test.eq('each entry balances', (select count(*) from (select journal_id from app.journal_line group by 1 having sum(debit_cents) <> sum(credit_cents)) x), 0::bigint);
select test.eq('the trial balance balances', (select sum((r ->> 'debit_cents')::bigint) = sum((r ->> 'credit_cents')::bigint) from jsonb_array_elements(pg_temp.d('jf', 'staff_read', 'accounting', '{"view":"tb"}') -> 'rows') r), true);
create temp table n0 as select count(*) c from app.journal;
select pg_temp.sv('job_ledger');
select test.eq('a second sweep posts nothing again', (select count(*) from app.journal) - (select c from n0), 0::bigint);

-- a deposit: card in, the card fee, revenue and HST
create temp table lj as select pg_temp.booked('ledger.a@example.test', 15) as a;
select pg_temp.sv('job_ledger');
create temp table lp as select x.id, x.captured_cents from app.payment x join public.cleanguys_quotes q on q.number = x.reference where q.job_id = (select a from lj);
select test.eq('the deposit splits into revenue and HST', (select string_agg(l.account_code || ':' || (l.debit_cents - l.credit_cents), ',' order by l.account_code) from app.journal j join app.journal_line l on l.journal_id = j.id where j.source_key = 'pay:' || (select id from lp)),
  '1000:' || (28250 - (round(28250 * 0.029) + 30)) || ',2100:-3250,4000:-25000,5000:' || (round(28250 * 0.029) + 30));

-- the subcontractor's cost when its payout is approved, then the payout sent
create temp table lc as select pg_temp.company('led1') as c1;
select pg_temp.d('jd', 'staff_do', 'job_schedule', jsonb_build_object('id', (select a from lj), 'fleet_id', (select c1 from lc), 'date', (now() at time zone 'America/Toronto')::date + 15, 'force', true, 'force_reason', 'Agreed with the crew'));
update public.cleanguys_jobs set status = 'in_progress' where id = (select a from lj);
insert into public.cleanguys_job_photos (job_id, fleet_id, photo_type, storage_key) select (select a from lj), (select c1 from lc), k, 'job-photos/' || (select a from lj) || '/' || k || '.jpg' from unnest(array['before', 'after']) k;
update public.cleanguys_jobs set sub_checklist = (select jsonb_object_agg(i::text, true) from generate_series(0, 20) i), scheduled_date = (now() at time zone 'America/Toronto')::date where id = (select a from lj);
select pg_temp.sv('sub_job_status', jsonb_build_object('session', pg_temp.sha('s-led1'), 'id', (select a from lj), 'status', 'completed'));
select pg_temp.d('ja', 'staff_do', 'sub_payout_decide', jsonb_build_object('id', (select id from app.sub_payout where job_id = (select a from lj)), 'decision', 'approve'));
select pg_temp.sv('job_ledger');
select test.eq('an approved payout is a cost and owed to the company', (select string_agg(l.account_code || ':' || (l.debit_cents - l.credit_cents), ',' order by l.account_code) from app.journal j join app.journal_line l on l.journal_id = j.id
  where j.source_key = 'sub_cost:' || (select id from app.sub_payout where job_id = (select a from lj))), '2000:-70000,5100:70000');
select test.ok('payouts owed lists the company', exists (select 1 from jsonb_array_elements(pg_temp.d('jf', 'staff_read', 'accounting', '{"view":"payouts"}') -> 'rows') r where (r ->> 'party_id')::uuid = (select c1 from lc) and (r ->> 'cents')::bigint = 70000));
update app.payout set status = 'sent', transfer_id = 'tr_led1', sent_at = now() where party_id = (select c1 from lc) and status = 'pending';
select pg_temp.sv('job_ledger');
select test.eq('a payout sent clears what is owed', (select coalesce(sum(credit_cents - debit_cents), 0) from app.journal_line where account_code = '2000' and party_id = (select c1 from lc)), 0::numeric);

-- the books never change
select test.throws('an entry cannot be changed', $$update app.journal set memo = 'changed' where id = (select min(id) from app.journal)$$, 'cannot be changed or removed');
select test.throws('a line cannot be removed', $$delete from app.journal_line where id = (select min(id) from app.journal_line)$$, 'cannot be changed or removed');
select test.throws('an entry that does not balance is refused', $$select app.ledger_post('test:unbalanced', 'manual', (now() at time zone 'America/Toronto')::date, null, 'Bad entry', '[{"a":"1010","cents":100},{"a":"3000","cents":-90}]')$$, 'does not balance');

-- manual entries, reversals, expenses and the audit log
select test.throws('Sales cannot read the books', $$select pg_temp.d('js', 'staff_read', 'accounting', '{"view":"tb"}')$$, 'role does not include');
select test.throws('debits must equal credits', $$select pg_temp.d('jf', 'staff_do', 'ledger_entry', '{"memo":"Opening cash","account_1":"1010","debit_1":"500","account_2":"3000","credit_2":"400"}')$$, 'must be equal');
create temp table me as select (pg_temp.d('jf', 'staff_do', 'ledger_entry', '{"memo":"Opening bank balance","account_1":"1010","debit_1":"500","account_2":"3000","credit_2":"500"}') ->> 'id')::bigint as id;
select pg_temp.d('jf', 'staff_do', 'ledger_entry', jsonb_build_object('action', 'reverse', 'id', (select id from me)));
select test.throws('an entry is reversed once', format($$select pg_temp.d('jf', 'staff_do', 'ledger_entry', '{"action":"reverse","id":"%s"}')$$, (select id from me)), 'already reversed');
select test.eq('the reversal cancels the entry', (select sum(l.debit_cents - l.credit_cents) from app.journal j join app.journal_line l on l.journal_id = j.id where (j.source_key = 'reverse:' || (select id from me) or j.id = (select id from me)) and l.account_code = '1010'), 0::numeric);
select test.throws('an expense needs its account', $$select pg_temp.d('jf', 'staff_do', 'expense_add', '{"spent_on":"2026-01-05","account":"4000","vendor":"Hardware Co","amount":"113","paid_from":"1010"}')$$, 'what the expense was for');
select pg_temp.d('jf', 'staff_do', 'expense_add', jsonb_build_object('spent_on', (now() at time zone 'America/Toronto')::date, 'account', '5200', 'vendor', 'Ladder Supply Co', 'amount', '113', 'tax', '13', 'paid_from', '1010'));
select test.ok('the GST/HST return counts the ITC', exists (select 1 from jsonb_array_elements(pg_temp.d('jf', 'staff_read', 'accounting', '{"view":"tax"}') -> 'lines') l where l ->> 'line' = '106' and (l ->> 'cents')::bigint >= 1300));
select test.ok('the return shows the tax collected', exists (select 1 from jsonb_array_elements(pg_temp.d('jf', 'staff_read', 'accounting', '{"view":"tax"}') -> 'lines') l where l ->> 'line' = '103' and (l ->> 'cents')::bigint > 0));
select test.eq('manual entries, reversals and expenses are in the audit log', (select count(*) from app.audit_log where action in ('ledger.entry', 'ledger.reverse', 'ledger.expense')) >= 3, true);
select test.ok('the journal view shows the audit log', jsonb_array_length(pg_temp.d('jf', 'staff_read', 'accounting', '{"view":"journal"}') -> 'audit') >= 3);
select test.eq('the P&L nets revenue less expenses', (select (r ->> 'net_cents')::bigint = (r ->> 'revenue_cents')::bigint - (r ->> 'expense_cents')::bigint from (select pg_temp.d('jf', 'staff_read', 'accounting', '{"view":"pl","from":"2020-01-01"}') r) x), true);
select test.eq('the balance sheet balances', (select (r ->> 'assets_cents')::bigint = (r ->> 'liabilities_cents')::bigint + (r ->> 'equity_cents')::bigint from (select pg_temp.d('jf', 'staff_read', 'accounting', '{"view":"bs"}') r) x), true);

-- month close: manual entries refused, automatic ones land on the next open day; only an Admin reopens
create temp table lm as select (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date as m;
select test.throws('the month in progress cannot close', format($$select pg_temp.d('jf', 'staff_do', 'ledger_period', '{"month":"%s"}')$$, (now() at time zone 'America/Toronto')::date), 'has ended');
select pg_temp.d('jf', 'staff_do', 'ledger_entry', jsonb_build_object('memo', 'Bank fee last month', 'posted_on', (select m from lm) + 3, 'account_1', '5270', 'debit_1', '4', 'account_2', '1010', 'credit_2', '4'));
update app.ledger_period set statement_at = null where month = (select m from lm);
select pg_temp.sv('job_ledger');
select test.ok('Finance get the month''s statement', exists (select 1 from app.notification_outbox where template = 'staff_ledger_statement' and to_address = 'jf@example.test'));
select pg_temp.d('jf', 'staff_do', 'ledger_period', jsonb_build_object('month', (select m from lm)));
select test.throws('a closed month takes no manual entry', format($$select pg_temp.d('jf', 'staff_do', 'ledger_entry', '{"memo":"Late","posted_on":"%s","account_1":"5270","debit_1":"1","account_2":"1010","credit_2":"1"}')$$, (select m from lm) + 5), 'is closed');
create temp table la as select app.ledger_post('test:late-auto', 'payment', (select m from lm) + 5, null, 'Late card payment', '[{"a":"1000","cents":100},{"a":"2400","cents":-100}]') as id;
select test.eq('an automatic entry for a closed month lands after it', (select posted_on from app.journal where id = (select id from la)), ((select m from lm) + interval '1 month')::date);
select test.throws('Finance cannot reopen a month', format($$select pg_temp.d('jf', 'staff_do', 'ledger_period', '{"month":"%s","action":"reopen"}')$$, (select m from lm)), 'Only an Admin');
select pg_temp.d('ja', 'staff_do', 'ledger_period', jsonb_build_object('month', (select m from lm), 'action', 'reopen'));
select test.eq('an Admin reopens it', (select closed_at from app.ledger_period where month = (select m from lm)), null);

-- 0052: the books run the @almash/ledger package, and every date is the business's own (Toronto), never the server's UTC
select test.eq('the package posts: ledger_currency is CAD', app.ledger_currency(), 'CAD');
select test.eq('the package: base amounts stay as they are', app.ledger_base(1234, 'cad', (now() at time zone 'America/Toronto')::date), 1234::bigint);
select test.eq('a report without dates ends on the business day, not the UTC day', (app.ledger_report('{"view":"tb"}') ->> 'to')::date, (now() at time zone 'America/Toronto')::date);
select test.eq('the package split keeps every cent', (select sum((e ->> 'cents')::bigint) from jsonb_array_elements(app.ledger_alloc(1001, '[{"a":"4000","cents":1},{"a":"2100","cents":1},{"a":"2000","cents":1}]'::jsonb, -1)) e), -1001::bigint);
select test.ok('the general ledger names a staff member a line is owed to', exists (select 1 from app.ledger_parties where id = (select id from app.staff limit 1)));
select test.throws('a manual entry needs Finance or Admin through the package check', $$select set_config('app.staff_role', 'sales', true), app.need_role('admin', 'finance')$$, 'cannot do this');
create temp table tz1 as select pg_temp.booked('ledger.tz@example.test', 17) as a;
create temp table tz2 as select ((date_trunc('month', now() at time zone 'America/Toronto') - interval '3 months')::date + 8) as d;
-- the payment arrives at 23:30 Toronto time: that is already the next day in UTC
update app.payment x set updated_at = ((select d from tz2) + time '23:30') at time zone 'America/Toronto' from public.cleanguys_quotes q where q.number = x.reference and q.job_id = (select a from tz1);
select test.eq('the test payment is on the next day in UTC', (select (x.updated_at at time zone 'UTC')::date from app.payment x join public.cleanguys_quotes q on q.number = x.reference where q.job_id = (select a from tz1)), (select d + 1 from tz2));
select pg_temp.sv('job_ledger');
select test.eq('an evening payment is booked on its Toronto day', (select j.posted_on from app.journal j join app.payment x on j.source_key = 'pay:' || x.id join public.cleanguys_quotes q on q.number = x.reference where q.job_id = (select a from tz1)), (select d from tz2));
select test.eq('its event day is the Toronto day too', (select j.event_on from app.journal j join app.payment x on j.source_key = 'pay:' || x.id join public.cleanguys_quotes q on q.number = x.reference where q.job_id = (select a from tz1)), (select d from tz2));
