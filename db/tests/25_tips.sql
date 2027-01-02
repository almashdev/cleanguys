select test.suite('25 tips');
-- 0045: tips at checkout, on the completion page and by link; cash and e-transfer; the split (sales and crew, the
-- company keeps a direct sale's half, one person who did both gets it all); Admin override; payouts and pay views
\ir _jobs.psql
create temp table tk as select pg_temp.company('tip1') as c1;
create function pg_temp.done(p_job uuid) returns void language plpgsql as $$
begin
  perform pg_temp.d('jd', 'staff_do', 'job_schedule', jsonb_build_object('id', p_job, 'fleet_id', (select c1 from tk), 'date', (now() at time zone 'America/Toronto')::date + 20, 'force', true, 'force_reason', 'Agreed with the crew'));
  update public.cleanguys_jobs set status = 'completed', sub_done_at = now() where id = p_job;
end $$;
create temp table tj as select pg_temp.booked('tip.a@example.test', 20) as a, pg_temp.booked('tip.b@example.test', 20, true) as b, pg_temp.booked('tip.c@example.test', 20) as c;
select pg_temp.done(a), pg_temp.done(b), pg_temp.done(c) from tj;

-- checkout: the invoice and a 15 percent tip in one card charge
select pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select a from tj)));
create temp table inv as select view_token::text as token, number from public.cleanguys_invoices where job_id = (select a from tj);
select test.eq('the invoice page offers 10, 15 and 20 percent of the price before tax', (pg_temp.sv('invoice_view', jsonb_build_object('token', (select token from inv))) #>> '{tip,choices,1,cents}')::integer, 15000);
select test.throws('a tip must be one of the choices', format($$select pg_temp.sv('invoice_pay_begin', '{"token":"%s","token_sha256":"%s","tip_pct":"12"}')$$, (select token from inv), repeat('a', 64)), 'one of the tips shown');
select test.throws('a tip has a ceiling', format($$select pg_temp.sv('invoice_pay_begin', '{"token":"%s","token_sha256":"%s","tip":"600"}')$$, (select token from inv), repeat('a', 64)), 'up to $500.00');
select test.eq('the pay link adds the tip', (pg_temp.sv('invoice_pay_begin', jsonb_build_object('token', (select token from inv), 'token_sha256', repeat('b', 64), 'tip_pct', '15')) ->> 'amount_cents')::integer, 84750 + 15000);
select pg_temp.pay((select number from inv));
select test.eq('the invoice is paid and the tip with it', (select status from public.cleanguys_invoices where number = (select number from inv)) || ':' || (select status from app.tip where job_id = (select a from tj)), 'paid:paid');
select test.eq('the job''s money leaves the tip out', (pg_temp.d('jf', 'staff_read', 'job', jsonb_build_object('id', (select a from tj))) -> 'money' ->> 'balance_cents')::integer, 0);
select test.eq('the job shows the tip', (pg_temp.d('jf', 'staff_read', 'job', jsonb_build_object('id', (select a from tj))) -> 'money' ->> 'tips_cents')::integer, 15000);
select test.eq('half to the salesperson, half to the crew', (select string_agg(kind || ':' || cents || ':' || coalesce(staff_id::text = test.id('staff:js')::text, fleet_id = (select c1 from tk))::text, ',' order by kind) from app.tip_share s join app.tip t on t.id = s.tip_id where t.job_id = (select a from tj)),
  'crew:7500:true,sales:7500:true');
select test.eq('the crew''s share is its own payout, not through the margin', (select amount_cents || ':' || status from app.payout where party_id = (select c1 from tk) and reference = (select number from app.tip where job_id = (select a from tj))), '7500:pending');
select test.ok('the client is thanked and the company told', exists (select 1 from app.notification_outbox where template = 'client_tip_thanks' and to_address = 'tip.a@example.test')
  and exists (select 1 from app.notification_outbox where template = 'subcontractor_tip' and to_address = 'tip1@example.test'));
select test.eq('the company''s pay view shows the tip', (pg_temp.sv('sub_earnings', jsonb_build_object('session', pg_temp.sha('s-tip1'))) #>> '{totals,tips}')::integer, 7500);
select test.eq('the job payout still counts the price only', (select gross_cents from app.sub_payout where job_id = (select a from tj)), null);

-- the job-done link: a tip of its own
select test.ok('the job-done email carries the tip link', exists (select 1 from app.notification_outbox where template = 'client_job_completed' and to_address = 'tip.b@example.test' and vars ->> 'tip_url' like '%/tip/%'));
create temp table tb as select tip_token::text as token from public.cleanguys_jobs where id = (select b from tj);
select test.eq('the tip page reads the job', pg_temp.sv('tip_page', jsonb_build_object('token', (select token from tb))) ->> 'done', 'true');
select test.throws('a tip needs an amount', format($$select pg_temp.sv('tip_begin', '{"token":"%s","token_sha256":"%s"}')$$, (select token from tb), repeat('c', 64)), 'Choose a tip');
select test.eq('a tip of their own', (pg_temp.sv('tip_begin', jsonb_build_object('token', (select token from tb), 'token_sha256', repeat('d', 64), 'tip', '25')) ->> 'amount_cents')::integer, 2500);
select test.eq('the pay page knows it is a tip', (pg_temp.sv('pay_view', jsonb_build_object('token_sha256', repeat('d', 64))) ->> 'what'), 'tip');
select pg_temp.pay((select number from app.tip where job_id = (select b from tj)));
select test.eq('a direct sale leaves the sales half with CleanGuys', (select string_agg(kind || ':' || cents, ',' order by kind) from app.tip_share s join app.tip t on t.id = s.tip_id where t.job_id = (select b from tj)), 'company:1250,crew:1250');

-- one person who sold and did the job gets it all
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:jt'), 'email', 'tip1@example.test', 'name', 'Pat Both', 'role', 'sales'));
update public.cleanguys_quotes set booked_by = test.id('staff:jt') where job_id = (select c from tj);
select test.throws('Sales cannot record a tip', format($$select pg_temp.d('js', 'staff_do', 'tip_record', '{"job_id":"%s","amount":"40","method":"cash"}')$$, (select c from tj)), 'role does not include');
select pg_temp.d('jd', 'staff_do', 'tip_record', jsonb_build_object('job_id', (select c from tj), 'amount', '40', 'method', 'cash'));
select test.eq('one who did both gets the whole tip', (select string_agg(kind || ':' || cents, ',') from app.tip_share s join app.tip t on t.id = s.tip_id where t.job_id = (select c from tj)), 'crew:4000');
select test.ok('a cash tip is money received by hand', exists (select 1 from app.payment p join app.tip t on t.payment_id = p.id where t.job_id = (select c from tj) and p.kind = 'manual' and p.method = 'cash' and p.amount_cents = 4000));

-- Admin override, while nothing is paid out
create temp table ta as select id from app.tip where job_id = (select a from tj);
select test.throws('Finance cannot change a split', format($$select pg_temp.d('jf', 'admin_do', 'tip_override', '{"id":"%s","shares":[]}')$$, (select id from ta)), null);
select test.throws('the shares must add up to the tip', format($$select pg_temp.d('ja', 'admin_do', 'tip_override', '{"id":"%s","shares":[{"kind":"crew","fleet_id":"%s","amount":"100"}]}')$$, (select id from ta), (select c1 from tk)), 'add up to');
select pg_temp.d('ja', 'admin_do', 'tip_override', jsonb_build_object('id', (select id from ta), 'shares', jsonb_build_array(jsonb_build_object('kind', 'crew', 'fleet_id', (select c1 from tk), 'amount', '120'), jsonb_build_object('kind', 'sales', 'staff_id', test.id('staff:js'), 'amount', '30'))));
select test.eq('the new split replaces the old', (select string_agg(kind || ':' || cents, ',' order by kind) from app.tip_share where tip_id = (select id from ta)), 'crew:12000,sales:3000');
select test.eq('the old crew payout is cancelled and a new one queued', (select string_agg(amount_cents || ':' || status, ',' order by created_at) from app.payout where party_id = (select c1 from tk) and reference like (select number from app.tip where id = (select id from ta)) || '%'), '7500:canceled,12000:pending');
select test.ok('the change is in the audit log', exists (select 1 from app.audit_log where action = 'tip.split'));
update app.payout set status = 'sent', transfer_id = 'tr_tip_test', sent_at = now() where party_id = (select c1 from tk) and amount_cents = 12000 and status = 'pending';
select test.throws('a split is final once paid out', format($$select pg_temp.d('ja', 'admin_do', 'tip_override', '{"id":"%s","shares":[{"kind":"company","amount":"150"}]}')$$, (select id from ta)), 'already paid out');

-- staff shares: owed, then paid with pay; everyone reads their own
select test.eq('the salesperson sees what is owed', (pg_temp.d('js', 'staff_read', 'tips') ->> 'mine_owed_cents')::integer, 3000);
select test.eq('Sales do not see every tip', pg_temp.d('js', 'staff_read', 'tips') -> 'all', 'null'::jsonb);
select test.ok('Finance see what is owed per person', exists (select 1 from jsonb_array_elements(pg_temp.d('jf', 'staff_read', 'tips') -> 'owed') x where (x ->> 'staff_id')::uuid = test.id('staff:js') and (x ->> 'cents')::integer = 3000));
select pg_temp.d('jf', 'staff_do', 'tip_staff_paid', jsonb_build_object('staff_id', test.id('staff:js')));
select test.eq('paid with pay, nothing owed', (pg_temp.d('js', 'staff_read', 'tips') ->> 'mine_owed_cents')::integer, 0);
update app.settings set value = 'false' where key = 'tips_on';
select test.throws('with tips off, no tip is taken', format($$select pg_temp.sv('tip_begin', '{"token":"%s","token_sha256":"%s","tip":"5"}')$$, (select token from tb), repeat('e', 64)), 'not taken right now');
update app.settings set value = 'true' where key = 'tips_on';
