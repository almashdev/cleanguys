-- Pay terms of a crew company (0260). The sums are worked by hand:
--   the client pays $376.69 with 13 percent HST: 376.69 / 1.13 = 333.353..., so $333.35 before tax.
--   72.5 percent of 333.35 = 241.67875: the company gets $241.68 and CleanGuys keeps 333.35 - 241.68 = $91.67.
--   7.5 percent of 91.67 = 6.87525: the commission is $6.88.
--   from 2 finished jobs on, 77.77 percent of 333.35 = 259.246295: $259.25, kept $74.10, commission 5.5575: $5.56.
--   no terms: 30 percent margin, 333.35 x 0.7 = 233.345: $233.35 (half a cent goes up).
select test.suite('99 supplier terms');
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:st' || k), 'email', 'st' || k || '@example.test', 'name', n, 'role', r)) is not null
  from (values ('a', 'Tia Admin', 'admin'), ('d', 'Tom Dispatch', 'dispatch'), ('f', 'Tess Finance', 'finance'), ('s', 'Ty Sales', 'sales')) x(k, n, r);
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:st' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.crew(p_name text, p_status text default 'active') returns uuid language sql as $$
  insert into public.cleanguys_fleets (slug, name, owner_email, contact_name, status, services, service_areas, applied_at) values (lower(replace(p_name, ' ', '-')), p_name, lower(replace(p_name, ' ', '-')) || '@example.test', 'Jo Terms', p_status, '{gutter-cleaning}', '{milton}', now()) returning id $$;
create function pg_temp.job(p_price numeric default 376.69) returns uuid language sql as $$
  insert into public.cleanguys_jobs (job_number, customer_email, service_type, service_address, status, quoted_amount_cad, preferred_date)
  values ('CG-J-' || nextval('app.job_number'), 'terms-client@example.test', 'gutter-cleaning', '{"line1":"1 Test Road","city":"Milton","postal":"L9T 1A1"}', 'quote_accepted', p_price, (now() at time zone 'America/Toronto')::date + 5) returning id $$;
create function pg_temp.offer(p_job uuid, p_fleet uuid, p_pay text default '') returns integer language plpgsql as $$
begin
  perform pg_temp.d('d', 'staff_do', 'job_offer', jsonb_build_object('id', p_job, 'mode', 'assigned', 'fleet_ids', jsonb_build_array(p_fleet), 'payout', p_pay));
  return (select payout_cents from app.job_offer where job_id = p_job and fleet_id = p_fleet and status = 'open');
end $$;
create function pg_temp.finish(p_job uuid) returns text language plpgsql as $$
begin
  update public.cleanguys_jobs set status = 'completed' where id = p_job;
  perform app.sub_job_finish(p_job);
  return (select gross_cents || ' ' || payout_cents || ' ' || kept_cents || ' ' || rule from app.sub_payout where job_id = p_job);
end $$;
create function pg_temp.assign(p_job uuid, p_fleet uuid) returns void language sql as $$
  select pg_temp.d('d', 'staff_do', 'job_schedule', jsonb_build_object('id', p_job, 'date', (now() at time zone 'America/Toronto')::date + 5, 'fleet_id', p_fleet, 'force', true)) $$;
create function pg_temp.approve(p_job uuid) returns void language sql as $$
  select pg_temp.d('a', 'staff_do', 'sub_payout_decide', jsonb_build_object('id', (select id from app.sub_payout where job_id = p_job), 'decision', 'approve')) $$;
create function pg_temp.terms(p_id uuid, p jsonb) returns jsonb language sql as $$ select pg_temp.d('a', 'admin_do', 'sub_pay_terms_set', jsonb_build_object('id', p_id) || p) $$;

select pg_temp.crew('Terms One') as one, pg_temp.crew('Terms Two') as two, pg_temp.crew('Terms New', 'applied') as fresh \gset
insert into app.sub_document (fleet_id, kind, file_key, expires_on, status) select f, k, 'sub-docs/' || f || '/' || k || '.pdf', (now() at time zone 'America/Toronto')::date + 200, 'approved' from unnest(array[:'one', :'two']::uuid[]) f, unnest(array['insurance', 'wsib']) k;
update public.cleanguys_fleets set agreement_signed_at = now(), legal_name = 'Terms Inc.', phone = '+15550100150', address = '1 Test Road', city = 'Milton', status = 'active' where id in (:'one', :'two');
insert into app.connect_account (account_id, party_id, payouts_enabled, details_submitted) values ('acct_st1', :'one', true, true), ('acct_st2', :'two', true, true);
update public.cleanguys_fleets set status = 'active' where id in (:'one', :'two');

-- who, and wrong input
select test.throws('Dispatch sets no pay terms', format('select public.door(test.id(''staff:std''), ''aal2'', ''admin_do'', ''sub_pay_terms_set'', %L)', jsonb_build_object('id', :'one', 'kind', 'split', 'value', '80')));
select test.throws('Finance sets no pay terms', format('select public.door(test.id(''staff:stf''), ''aal2'', ''admin_do'', ''sub_pay_terms_set'', %L)', jsonb_build_object('id', :'one', 'kind', 'split', 'value', '80')));
select test.throws('over 100 percent', format('select pg_temp.terms(%L, ''{"kind":"split","value":"101"}'')', :'one'), 'from 0 to 100');
select test.throws('an empty share', format('select pg_temp.terms(%L, ''{"kind":"split","value":""}'')', :'one'), 'as a percent');
select test.throws('an empty amount', format('select pg_temp.terms(%L, ''{"kind":"rate","value":"0"}'')', :'one'), 'in dollars');
select test.throws('a step that pays less', format('select pg_temp.terms(%L, ''{"kind":"split","value":"72.5","tiers":[{"from":"2","value":"70"}]}'')', :'one'), 'pays more');
select test.throws('a step that starts lower', format('select pg_temp.terms(%L, ''{"kind":"split","value":"70","tiers":[{"from":"5","value":"75"},{"from":"5","value":"80"}]}'')', :'one'), 'starts at more');
select test.throws('a commission for nobody', format('select pg_temp.terms(%L, ''{"kind":"standard","commission":"5"}'')', :'one'), 'who brought');
select test.throws('terms need a choice', format('select pg_temp.terms(%L, ''{}'')', :'one'), 'how the company is paid');
select test.eq('nothing was saved', (select count(*) from app.sub_terms), 0::bigint);

-- no terms: the standard margin, as before
select pg_temp.job() as j0 \gset
select test.eq('no terms: the standard payout', pg_temp.offer(:'j0', :'two'), 23335);

-- at approval: the terms can be there before the company is approved
select pg_temp.terms(:'fresh', '{"kind":"split","value":"75"}') is not null;
select test.eq('terms set while the application waits', (select kind || value from app.sub_terms where fleet_id = :'fresh'), 'split7500');

select pg_temp.terms(:'one', jsonb_build_object('kind', 'split', 'value', '72.5', 'tiers', '[{"from":"2","value":"77.77"},{"from":"","value":""}]'::jsonb, 'brought_by', test.id('staff:sts'), 'commission', '7.5', 'tell', true)) is not null;
select test.eq('the company is told in one email', (select vars ->> 'terms' from app.notification_outbox where template = 'subcontractor_pay_terms' and to_address = 'terms-one@example.test'),
  '["You get 72.5 percent of the price before tax of each job.", "From 2 finished jobs in 90 days on: 77.77 percent."]');
select test.eq('pressed twice: nothing new and no second email', (pg_temp.terms(:'one', jsonb_build_object('kind', 'split', 'value', '72.5', 'tiers', '[{"from":"2","value":"77.77"}]'::jsonb, 'brought_by', test.id('staff:sts'), 'commission', '7.5', 'tell', true)) ->> 'same')
  || (select count(*) from app.sub_terms where fleet_id = :'one') || (select count(*) from app.notification_outbox where template = 'subcontractor_pay_terms'), 'true11');
select test.eq('the other company got no email', (select count(*) from app.sub_notice where fleet_id = :'two' and code like 'subcontractor_pay_terms%'), 0::bigint);

-- one offer to both: each company sees its own amount, and who takes it is paid that
select pg_temp.job() as j1 \gset
select pg_temp.d('d', 'staff_do', 'job_offer', jsonb_build_object('id', :'j1', 'mode', 'first_come')) is not null;
select test.eq('each company is offered its own pay', (select string_agg(f.name || ' ' || o.payout_cents, ', ' order by f.name) from app.job_offer o join public.cleanguys_fleets f on f.id = o.fleet_id where o.job_id = :'j1' and o.status = 'open' and f.id in (:'one', :'two')), 'Terms One 24168, Terms Two 23335');
select test.eq('Dispatch see both amounts', (select string_agg(m ->> 'payout_cents', ',' order by m ->> 'name') from jsonb_array_elements(pg_temp.d('d', 'staff_read', 'job_subs', jsonb_build_object('id', :'j1')) -> 'matching') m where m ->> 'name' like 'Terms %'), '24168,23335');
-- Dispatch types an amount: that one counts
select test.eq('a typed amount wins', pg_temp.offer(pg_temp.job(), :'one', '200'), 20000);

-- finished: first job at 72.5, second too (only one finished before it was taken), third at 77.77
select pg_temp.assign(:'j1', :'one') is not null;
select test.eq('the email says the company''s own amount', (select vars ->> 'payout' from app.notification_outbox where template = 'subcontractor_job_confirmed' and to_address = 'terms-one@example.test' order by created_at desc limit 1), '$241.68');
select test.eq('the first job by hand', pg_temp.finish(:'j1'), '33335 24168 9167 terms');
select pg_temp.job() as j2 \gset
select pg_temp.assign(:'j2', :'one') is not null;
select test.eq('the second job: one finished before it', pg_temp.finish(:'j2'), '33335 24168 9167 terms');
select pg_temp.job() as j3, pg_temp.job() as j4, pg_temp.job() as j5 \gset
select pg_temp.assign(:'j3', :'one') is not null;
select pg_temp.assign(:'j4', :'one') is not null;
-- the terms change after the company took the jobs: they keep the terms they were taken under
select pg_temp.terms(:'one', jsonb_build_object('kind', 'rate', 'value', '150', 'brought_by', test.id('staff:sts'), 'commission', '7.5')) is not null;
select test.eq('the third job: the better share, and not the new terms', pg_temp.finish(:'j3'), '33335 25925 7410 terms');
select pg_temp.assign(:'j5', :'one') is not null;
select test.eq('a job taken after the change gets the amount per job', pg_temp.finish(:'j5'), '33335 15000 18335 terms');
select pg_temp.job(113) as j6, pg_temp.job(0) as j7 \gset
select pg_temp.assign(:'j6', :'one') is not null; select pg_temp.assign(:'j7', :'one') is not null;
select test.eq('the amount is never more than the price before tax', pg_temp.finish(:'j6'), '10000 10000 0 terms');
select test.eq('a job for nothing has no payout', pg_temp.finish(:'j7'), null);
select test.eq('a finished job finished again has one payout', pg_temp.finish(:'j1') || (select count(*) from app.sub_payout where job_id = :'j1'), '33335 24168 9167 terms1');
-- moved to another company: that company's own pay
select pg_temp.assign(:'j4', :'two') is not null;
select test.eq('moved to a company without terms: the standard payout', pg_temp.finish(:'j4'), '33335 23335 10000 margin');
-- a large job does not overflow
select pg_temp.terms(:'two', '{"kind":"split","value":"90"}') is not null;
select pg_temp.job(56500) as j8 \gset
select pg_temp.assign(:'j8', :'two') is not null;
select test.eq('a $50,000 job', pg_temp.finish(:'j8'), '5000000 4500000 500000 terms');

-- the commission: off until an Admin turns it on
select pg_temp.approve(:'j1') is not null;
select test.eq('off: no commission', (select count(*) from app.sub_commission), 0::bigint);
select pg_temp.d('a', 'admin_do', 'setting_set', '{"key":"sub_commission_on","value":true}') is not null;
select pg_temp.approve(:'j2') is not null; select pg_temp.approve(:'j3') is not null; select pg_temp.approve(:'j6') is not null; select pg_temp.approve(:'j4') is not null;
select test.eq('7.5 percent of what is kept, by hand; nothing on a job where nothing is kept or nobody brought the company', (select string_agg(cents::text, ',' order by created_at) from app.sub_commission), '688,556');
select test.eq('the salesperson reads it', (pg_temp.d('s', 'staff_read', 'tips') #>> '{commission,mine_owed_cents}') || coalesce(pg_temp.d('s', 'staff_read', 'tips') #>> '{commission,all}', ' only theirs'), '1244 only theirs');
select test.throws('Sales do not mark it paid', format('select pg_temp.d(''s'', ''staff_do'', ''commission_paid'', %L)', jsonb_build_object('staff_id', test.id('staff:sts'))), 'role does not include');
select pg_temp.d('f', 'staff_do', 'commission_paid', jsonb_build_object('staff_id', test.id('staff:sts'))) is not null;
select test.throws('paid once', format('select pg_temp.d(''f'', ''staff_do'', ''commission_paid'', %L)', jsonb_build_object('staff_id', test.id('staff:sts'))), 'Nothing is owed');
-- an approved payout that is cancelled takes the commission back
update app.sub_payout set status = 'cancelled' where job_id = :'j3';
select test.eq('taken back', (select string_agg(kind || ' ' || cents, ',' order by created_at, cents desc) from app.sub_commission where payout_id = (select id from app.sub_payout where job_id = :'j3')), 'earned 556,back -556');
select test.throws('a person who owes is not paid', format('select pg_temp.d(''f'', ''staff_do'', ''commission_paid'', %L)', jsonb_build_object('staff_id', test.id('staff:sts'))), 'Nothing is owed');
-- its last day
select pg_temp.terms(:'one', jsonb_build_object('kind', 'split', 'value', '72.5', 'brought_by', test.id('staff:sts'), 'commission', '7.5', 'commission_until', (now() at time zone 'America/Toronto')::date - 1)) is not null;
select pg_temp.approve(:'j5') is not null;
select test.eq('no commission after its last day', (select count(*) from app.sub_commission where payout_id = (select id from app.sub_payout where job_id = :'j5')), 0::bigint);
-- the books
select app.ledger_sweep('{"no_statement":true}') is not null;
select test.eq('the books: cost 688 (556 came and went), owed to the person -556, the bank paid 1244',
  (select string_agg(account_code || ' ' || n, ', ' order by account_code) from (select l.account_code, sum(l.debit_cents - l.credit_cents) n from app.journal_line l join app.journal j on j.id = l.journal_id where j.source_key like 'commission%' group by 1) q), '1010 -1244, 2220 556, 5120 688');

-- the fee of its own site
select test.eq('the standard fee', app.wl_fee_bps(:'two'), 1000);
select pg_temp.terms(:'two', '{"kind":"split","value":"90","site_fee":"8.25"}') is not null;
select test.eq('the fee of the terms', app.wl_fee_bps(:'two'), 825);

-- who reads what
select test.eq('Dispatch read the terms and no commission', (select concat_ws('|', t ->> 'kind', t ->> 'now', t -> 'commission', t -> 'staff') from (select pg_temp.d('d', 'staff_read', 'sub', jsonb_build_object('id', :'one')) -> 'pay_terms' t) q), 'split|7250|null|null');
select test.eq('an Admin reads who brought it and the terms before', (select concat_ws('|', t #>> '{commission,name}', jsonb_array_length(t -> 'before')) from (select pg_temp.d('a', 'staff_read', 'sub', jsonb_build_object('id', :'one')) -> 'pay_terms' t) q), 'Ty Sales|2');
insert into app.sub_session (token_sha256, fleet_id, expires_at) values (encode(sha256('terms-one'), 'hex'), :'one', now() + interval '1 day');
select test.eq('the company reads its own words, without the commission', (select concat_ws('|', h #>> '{pay_terms,words,0}', h::text like '%commission%') from (select public.server('sub_home', jsonb_build_object('session', encode(sha256('terms-one'), 'hex'))) h) q), 'You get 72.5 percent of the price before tax of each job.|f');
select test.eq('every change is in the audit log', (select count(*) > 5 from app.audit_log where action = 'admin_do' and subject = 'sub_pay_terms_set'), true);
select pg_temp.d('a', 'admin_do', 'setting_set', '{"key":"sub_commission_on","value":false}') is not null;
select test.throws('a count of days that is no number', $$select pg_temp.d('a', 'admin_do', 'setting_set', '{"key":"sub_tier_days","value":"many"}')$$, 'whole number of days');
