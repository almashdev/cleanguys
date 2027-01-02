-- 0267: the monthly statement of a crew company: each line once, carried forward, still being checked, not paid by the client, draft until Finance approves.
set timezone to 'America/Toronto';
select test.suite('crew statement');
\ir _jobs.psql
create temp table k as select (date_trunc('month', (now() at time zone 'America/Toronto')::date) - interval '1 month')::date as last, (date_trunc('month', (now() at time zone 'America/Toronto')::date) - interval '2 months')::date as before;
create function pg_temp.noon(p_month date, p_day integer) returns timestamptz language sql as $$ select ((p_month + p_day - 1) + time '12:00') at time zone 'America/Toronto' $$;
create temp table f as select pg_temp.company('stmt1') as a, pg_temp.company('stmt2') as b;
-- a finished job with its pay, worked out as the payout rule left it
create function pg_temp.done(p_fleet uuid, p_cents integer, p_status text, p_at timestamptz, p_job_status text default 'paid') returns uuid language plpgsql as $$
declare v_job uuid; v uuid;
begin
  insert into public.cleanguys_jobs (job_number, customer_email, service_type, service_address, status, quoted_amount_cad, fleet_id, scheduled_date, sub_done_at)
  values ('CG-J-' || nextval('app.job_number'), 'stmt.client@example.test', 'gutter_cleaning', '{}', p_job_status, 400, p_fleet, (p_at at time zone 'America/Toronto')::date, p_at) returning id into v_job;
  insert into app.sub_payout (job_id, fleet_id, gross_cents, payout_cents, kept_cents, rule, status, decided_at, created_at) values (v_job, p_fleet, 35398, p_cents, 35398 - p_cents, 'margin', p_status, case when p_status = 'approved' then p_at end, p_at) returning id into v;
  return v;
end $$;
create function pg_temp.out(p_pay uuid, p_at timestamptz) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into app.payout (party_id, reference, amount_cents, eligible_at, status, sent_at, transfer_id) select s.fleet_id, j.job_number, s.payout_cents, p_at, 'sent', p_at, 'hand:' || s.id from app.sub_payout s join public.cleanguys_jobs j on j.id = s.job_id where s.id = p_pay returning id into v;
  update app.sub_payout set payout_id = v where id = p_pay;
  return v;
end $$;
create function pg_temp.st(p uuid, p_month date) returns app.sub_statement language sql as $$ select s from app.sub_statement s where fleet_id = p and month = p_month $$;
create function pg_temp.say(s app.sub_statement) returns text language sql as $$ select s.opening_cents || ' + ' || s.earned_cents || ' + ' || s.tips_cents || ' - ' || s.paid_cents || ' = ' || s.closing_cents || ', open ' || s.uncollected_cents || ', waiting ' || jsonb_array_length(s.pending) || ', ' || s.status $$;

-- ---- by hand for company a. Before last month: 200.00 earned, 150.00 of an older job earned and paid: 200.00 is brought forward.
-- Last month: 100.01 (paid out), 80.00 (client has not paid), a tip of 12.50; the 200.00 and the 100.01 go out. 200 + 180.01 + 12.50 - 300.01 = 92.50
create temp table p as select pg_temp.done(a, 15000, 'approved', pg_temp.noon(k.before, 5)) as old_paid, pg_temp.done(a, 20000, 'approved', pg_temp.noon(k.before, 20)) as old_open, pg_temp.done(a, 10001, 'approved', pg_temp.noon(k.last, 3)) as j1,
  pg_temp.done(a, 8000, 'approved', pg_temp.noon(k.last, 28), 'invoiced') as j2, pg_temp.done(a, 7000, 'waiting', pg_temp.noon(k.last, 27), 'completed') as j3, pg_temp.done(a, 9000, 'approved', now()) as j4 from f, k;
select pg_temp.out(old_paid, pg_temp.noon(k.before, 9)), pg_temp.out(old_open, pg_temp.noon(k.last, 2)), pg_temp.out(j1, pg_temp.noon(k.last, 8)) from p, k;
with t as (insert into app.tip (job_id, amount_cents, source, status, paid_at) select s.job_id, 1250, 'link', 'paid', pg_temp.noon(k.last, 9) from app.sub_payout s, p, k where s.id = p.j1 returning id)
insert into app.tip_share (tip_id, kind, fleet_id, cents) select t.id, 'crew', f.a, 1250 from t, f;

select test.eq('on its day it drafts for a company with something to show', (select app.statement_make(f.a, k.last) is not null from f, k), true);
select test.ok('and not for one with nothing', (select app.statement_make(f.b, k.last) is null from f, k));
select test.ok('once a month', (select app.statement_make(f.a, k.last) is null from f, k));
select test.eq('the statement is the one worked out by hand', (select pg_temp.say(pg_temp.st(a, last)) from f, k), '20000 + 18001 + 1250 - 30001 = 9250, open 15000, waiting 1, draft');
select test.eq('what came before is one amount, not lines', (select jsonb_array_length(app.statement_json(pg_temp.st(a, last)) -> 'lines') from f, k), 5);
select test.eq('the job of this month is not on it', (select count(*)::integer from app.sub_statement_line where ref_id = (select j4 from p)), 0);
-- the books say the same: what we owe a company for jobs and tips at the end of the month
select test.ok('it ends at what the payouts and tips add up to', (select (pg_temp.st(a, last)).closing_cents = 20000 + 10001 + 8000 + 15000 + 1250 - 15000 - 20000 - 10001 from f, k));

-- ---- who sees what
select test.throws('Sales does not read them', $$select pg_temp.d('js', 'staff_read', 'statements')$$, 'Your role does not include this');
select test.throws('Dispatch does not approve one', $$select pg_temp.d('jd', 'staff_do', 'statement_approve', '{}')$$, 'Your role does not include this');
select test.eq('a draft is not in the portal', pg_temp.sv('sub_statements', jsonb_build_object('session', pg_temp.sha('s-stmt1'))), '[]'::jsonb);
select test.ok('nor is its paper', coalesce(pg_temp.sv('sub_statement_paper', jsonb_build_object('session', pg_temp.sha('s-stmt1'), 'id', (select (pg_temp.st(a, last)).id from f, k))), 'null') = 'null'::jsonb);
select test.ok('Finance reads its paper', (select pg_temp.d('jf', 'staff_read', 'statement_paper', jsonb_build_object('id', (pg_temp.st(a, last)).id)) ->> 'note' like 'Draft. Not approved yet.%' from f, k));
select test.throws('no session, no statements', $$select pg_temp.sv('sub_statements', '{"session":"x"}')$$, 'Sign in again');

-- ---- the figures changed after it was opened: 70.00 is approved with a date of last month
update app.sub_payout set status = 'approved', decided_at = pg_temp.noon((select last from k), 29) where id = (select j3 from p);
select test.eq('approving the old figures is stopped', (select pg_temp.d('jf', 'staff_do', 'statement_approve', jsonb_build_object('id', (pg_temp.st(a, last)).id, 'closing_cents', 9250)) ->> 'changed' from f, k), 'true');
select test.eq('and the draft has the new ones', (select pg_temp.say(pg_temp.st(a, last)) from f, k), '20000 + 25001 + 1250 - 30001 = 16250, open 15000, waiting 0, draft');
select pg_temp.d('jf', 'staff_do', 'statement_approve', jsonb_build_object('id', (pg_temp.st(a, last)).id, 'closing_cents', 16250, 'note', 'Thank you for the busy month')) from f, k;
select test.eq('approved: the company sees it', (select (x ->> 'closing_cents') || ' ' || (x ->> 'note') from jsonb_array_elements(pg_temp.sv('sub_statements', jsonb_build_object('session', pg_temp.sha('s-stmt1')))) x), '16250 Thank you for the busy month');
select test.eq('another company does not', pg_temp.sv('sub_statements', jsonb_build_object('session', pg_temp.sha('s-stmt2'))), '[]'::jsonb);
select test.ok('nor its paper', coalesce(pg_temp.sv('sub_statement_paper', jsonb_build_object('session', pg_temp.sha('s-stmt2'), 'id', (select (pg_temp.st(a, last)).id from f, k))), 'null') = 'null'::jsonb);
select test.eq('one email and one notice', (select count(*)::integer from app.notification_outbox where template = 'subcontractor_statement_ready' and to_address = 'stmt1@example.test' and vars ->> 'left' = '$162.50') || ' ' || (select count(*) from app.sub_notice n, f where n.fleet_id = f.a and n.code like 'subcontractor_statement_ready%'), '1 1');
select test.throws('not approved twice', $$select pg_temp.d('jf', 'staff_do', 'statement_approve', jsonb_build_object('id', (select (pg_temp.st(a, last)).id from f, k), 'closing_cents', 16250))$$, 'already approved');
select test.throws('and it does not change any more', $$select pg_temp.d('jf', 'staff_do', 'statement_redo', jsonb_build_object('id', (select (pg_temp.st(a, last)).id from f, k)))$$, 'stays as it is');

-- ---- the next month: opening is the last closing, a payout that came back, a line that arrived late with an old date. 162.50 + 90.00 + 30.00 + 100.01 back = 382.51
create temp table late as select pg_temp.done(a, 3000, 'approved', pg_temp.noon(k.before, 10)) as id from f, k;
update app.payout set status = 'reversed', reversed_cents = 10001, updated_at = now() where id = (select payout_id from app.sub_payout where id = (select j1 from p));
create temp table n as select app.statement_make(f.a, (k.last + interval '1 month')::date) as id from f, k;
select test.eq('carried forward, each line once', (select pg_temp.say(s) from app.sub_statement s where id = (select id from n)), '16250 + 12000 + 0 - -10001 = 38251, open 0, waiting 0, draft');
select pg_temp.d('jf', 'staff_do', 'statement_redo', jsonb_build_object('id', (select id from n)));
select pg_temp.d('jf', 'staff_do', 'statement_redo', jsonb_build_object('id', (select id from n)));
select test.eq('worked out again it is the same', (select pg_temp.say(s) from app.sub_statement s where id = (select id from n)), '16250 + 12000 + 0 - -10001 = 38251, open 0, waiting 0, draft');
select test.eq('no job or payout is on two statements', (select count(*)::integer from (select kind, ref_id from app.sub_statement_line where kind in ('job', 'tip', 'payout') group by 1, 2 having count(*) > 1) x), 0);
select test.eq('all lines together are all the money between us', (select sum(l.cents) from app.sub_statement_line l join app.sub_statement s on s.id = l.statement_id, f where s.fleet_id = f.a), (select sum(s.payout_cents) + 1250 - (select sum(o.amount_cents - o.reversed_cents) from app.payout o, f where o.party_id = f.a) from app.sub_payout s, f where s.fleet_id = f.a and s.status = 'approved'));
-- ---- undone after it was stated: 700.00 approved on one statement, then cancelled by an Admin, ends at 0.00 on the next. The same for a tip and for a payout that never left
create temp table u as select pg_temp.company('stmt3') as c, pg_temp.company('stmt4') as d;
create temp table uj as select pg_temp.done(c, 70000, 'waiting', pg_temp.noon(k.last, 5)) as id from u, k;
select pg_temp.d('ja', 'staff_do', 'sub_payout_decide', jsonb_build_object('id', (select id from uj), 'decision', 'approve'));
update app.sub_payout set decided_at = pg_temp.noon((select last from k), 6) where id = (select id from uj);
create function pg_temp.ok_st(p_fleet uuid, p_month date) returns text language plpgsql as $$
declare s app.sub_statement;
begin
  perform app.statement_make(p_fleet, p_month); s := pg_temp.st(p_fleet, p_month);
  perform pg_temp.d('jf', 'staff_do', 'statement_approve', jsonb_build_object('id', s.id, 'closing_cents', s.closing_cents));
  return pg_temp.say(pg_temp.st(p_fleet, p_month));
end $$;
select test.eq('700.00 is on the approved statement', (select pg_temp.ok_st(c, last) from u, k), '0 + 70000 + 0 - 0 = 70000, open 0, waiting 0, approved');
select pg_temp.d('ja', 'admin_do', 'payout_cancel', jsonb_build_object('id', (select payout_id from app.sub_payout where id = (select id from uj)), 'reason', 'The work was not done'));
select test.eq('cancelled: the next one takes it back', (select pg_temp.ok_st(c, (last + interval '1 month')::date) from u, k), '70000 + -70000 + 0 - 0 = 0, open 0, waiting 0, approved');
select test.ok('with a line that says so', (select (x ->> 'label') like 'Taken back: Job %' and (x ->> 'cents')::integer = -70000 and x ->> 'kind' = 'job_back' from u, k, jsonb_array_elements(app.statement_json(pg_temp.st(u.c, (k.last + interval '1 month')::date)) -> 'lines') x));
select test.ok('once: the month after has nothing', (select app.statement_make(c, (last + interval '2 months')::date) is null from u, k));
-- a tip of 20.00 for company c, split again by an Admin after it was stated: 5.00 stays with c, 15.00 is for company d
create temp table ut (id uuid);
with t as (insert into app.tip (job_id, amount_cents, source, status, paid_at) select s.job_id, 2000, 'link', 'paid', pg_temp.noon(k.last, 9) from app.sub_payout s, uj, k where s.id = uj.id returning id) insert into ut select id from t;
insert into app.tip_share (tip_id, kind, fleet_id, cents) select ut.id, 'crew', u.c, 2000 from ut, u;
select test.eq('the tip is stated', (select pg_temp.ok_st(c, (last + interval '2 months')::date) from u, k), '0 + 0 + 2000 - 0 = 2000, open 0, waiting 0, approved');
select pg_temp.d('ja', 'admin_do', 'tip_override', jsonb_build_object('id', (select id from ut), 'shares', jsonb_build_array(jsonb_build_object('kind', 'crew', 'fleet_id', (select c from u), 'amount', '5.00'), jsonb_build_object('kind', 'crew', 'fleet_id', (select d from u), 'amount', '15.00'))));
select test.eq('split again: the old share back, the new one in', (select pg_temp.ok_st(c, (last + interval '3 months')::date) from u, k), '2000 + 0 + -1500 - 0 = 500, open 0, waiting 0, approved');
select test.eq('and the other company has its part', (select pg_temp.ok_st(d, (last + interval '3 months')::date) from u, k), '1500 + 0 + 0 - 0 = 1500, open 0, waiting 0, approved');
-- 5.00 goes out, is stated, and turns out not to have left; then it goes out after all
update app.payout set status = 'sent', sent_at = now(), transfer_id = 'hand:u' where party_id = (select c from u) and amount_cents = 500;
select test.eq('paid', (select pg_temp.ok_st(c, (last + interval '4 months')::date) from u, k), '500 + 0 + 0 - 500 = 0, open 0, waiting 0, approved');
update app.payout set status = 'failed', transfer_id = null, sent_at = null where party_id = (select c from u) and amount_cents = 500;
select test.eq('not sent after all: owed again', (select pg_temp.ok_st(c, (last + interval '5 months')::date) from u, k), '0 + 0 + 0 - -500 = 500, open 0, waiting 0, approved');
update app.payout set status = 'sent', sent_at = now(), transfer_id = 'hand:v' where party_id = (select c from u) and amount_cents = 500;
select test.eq('sent again', (select pg_temp.ok_st(c, (last + interval '6 months')::date) from u, k), '500 + 0 + 0 - 500 = 0, open 0, waiting 0, approved');
select test.eq('every line says what it is', (select string_agg(regexp_replace(l.label, ' CG-[A-Z]-[0-9-]+.*', ''), ' | ' order by s.month, l.id) from app.sub_statement_line l join app.sub_statement s on s.id = l.statement_id, u where s.fleet_id = u.c and l.kind ~ '^payout'), 'Paid to you, | Not sent after all, | Sent again,');

-- ---- a number is used only for a statement that is there
create temp table nn as select last_value as n from app.sub_statement_number;
select app.statement_make(pg_temp.company('stmt5'), last) from k;
select test.eq('nothing to state: no number is used up', (select last_value from app.sub_statement_number), (select n from nn));
select test.ok('and the numbers follow each other', (select count(*) = max(substr(number, 6)::integer) - min(substr(number, 6)::integer) + 1 from app.sub_statement));

select test.ok('the list for Finance reads', jsonb_array_length(pg_temp.d('jf', 'staff_read', 'statements') -> 'statements') >= 2);

-- ---- the monthly run: off, then on
delete from app.sub_statement where fleet_id = (select a from f);
update app.settings set value = '1' where key = 'statement_day';
update app.settings set value = 'false' where key = 'statements_on';
select test.eq('off: no draft', pg_temp.sv('job_statements') ->> 'made', '0');
update app.settings set value = 'true' where key = 'statements_on';
select test.ok('on: a draft for the month before', (pg_temp.sv('job_statements') ->> 'made')::integer >= 1 and (select (pg_temp.st(a, last)).status = 'draft' from f, k));
select test.eq('again: none', pg_temp.sv('job_statements') ->> 'made', '0');
select test.eq('one To do for Finance, and no company is told', (select count(*)::integer from app.todo where kind = 'statements' and role = 'finance' and done_at is null) || ' ' || (select count(*) from app.notification_outbox where template = 'subcontractor_statement_ready' and to_address = 'stmt1@example.test'), '1 1');
update app.settings set value = '3' where key = 'statement_day';
