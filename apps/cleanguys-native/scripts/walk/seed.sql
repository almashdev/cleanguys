-- Made-up people and work for the app walk (scripts/walk.mjs): one person per role with real rows behind every screen.
-- Runs once on a fresh local database (scripts/local-db.sh reset). example.test addresses and 555 01xx numbers only.
\set ON_ERROR_STOP on
\ir ../../../../node_modules/@almash/kit/src/sql/test-helpers.sql
\ir ../../../../db/tests/_jobs.psql
create or replace function pg_temp.day(n integer) returns date language sql as $$ select (now() at time zone 'America/Toronto')::date + n $$;
create or replace function pg_temp.key(p text) returns text language sql as $$ select rpad('walk-' || p, 43, '0') $$;

-- crew companies: Alpha has work, Bravo is applying
create temp table co as select pg_temp.company('alpha') as id;
update public.cleanguys_fleets set name = 'Alpha Exterior', contact_name = 'Pat Alpha', teams = 2 where id = (select id from co);
insert into app.crew_hours (fleet_id, weekday, starts, ends) select (select id from co), d, '07:00', '20:00' from generate_series(0, 6) d on conflict do nothing;
insert into app.sub_session (token_sha256, fleet_id, expires_at) values (pg_temp.sha(pg_temp.key('crew')), (select id from co), now() + interval '30 days'), (pg_temp.sha(pg_temp.key('fleet')), (select id from co), now() + interval '30 days');
select pg_temp.sv('sub_apply', '{"company":"Bravo Windows","contact":"Bo Bravo","email":"bravo@example.test","phone":"416 555 0151","services":["window-cleaning"],"areas":["oakville"]}');

-- the client: Nia, with a job today, one booked, one offered to crews, one finished with an invoice, an open quote and a request
-- (the letter case differs because each booking's pay link hashes the address; the database keeps one client)
create temp table j as select 'today' as k, pg_temp.booked('nia@example.test', 0) as id;
insert into j select 'soon', pg_temp.booked('Nia@example.test', 9);
insert into j select 'done', pg_temp.booked('NIA@example.test', 2);
insert into j select 'offer', pg_temp.booked('omar@example.test', 12);
insert into j select 'paid', pg_temp.booked('NiA@example.test', 3);
update public.cleanguys_customers set name = 'Nia Test', address = '12 Test Lane', city = 'Ajax' where email = 'nia@example.test';
update public.cleanguys_customers set name = 'Omar Test' where email = 'omar@example.test';
update public.cleanguys_jobs set service_address = '{"line1":"12 Test Lane","city":"Ajax","postal":"L1S 1A1"}' where customer_email in ('nia@example.test', 'omar@example.test');
update public.cleanguys_jobs set fleet_id = (select id from co), status = 'assigned', scheduled_date = pg_temp.day(0), scheduled_time_start = '09:00', scheduled_time_end = '11:00', sub_payout_cents = 70000, fleet_payout_cad = 700, sub_accepted_at = now() where id = (select id from j where k = 'today');
update public.cleanguys_jobs set fleet_id = (select id from co), status = 'scheduled', scheduled_date = pg_temp.day(9), scheduled_time_start = '13:00', scheduled_time_end = '15:00', sub_payout_cents = 70000, fleet_payout_cad = 700 where id = (select id from j where k = 'soon');
update public.cleanguys_jobs set fleet_id = (select id from co), status = 'completed', scheduled_date = pg_temp.day(-3), sub_payout_cents = 70000, fleet_payout_cad = 700, sub_done_at = now() - interval '3 days' where id in (select id from j where k in ('done', 'paid'));
select pg_temp.d('jd', 'staff_do', 'job_offer', jsonb_build_object('id', (select id from j where k = 'offer')));
select pg_temp.d('jd', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', (select id from j where k = 'done'), 'label', 'Moss removal on the north roof edge', 'amount', '100'));
select pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', id)) from j where k in ('done', 'paid');
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', (select id from j where k = 'paid'), 'amount', '847.50', 'method', 'etransfer', 'note', 'Interac'));
select pg_temp.d('jf', 'staff_do', 'dispute_case_open', jsonb_build_object('job_id', (select id from j where k = 'done'), 'variant', 'etransfer_cash', 'reason', 'not_paid', 'amount', '960.50'));
select pg_temp.d('jf', 'staff_do', 'refund_ask', jsonb_build_object('job_id', (select id from j where k = 'soon'), 'payment_id', (select p.id from app.payment p where p.reference = (select q.number from public.cleanguys_quotes q where q.job_id = (select id from j where k = 'soon')) limit 1), 'amount', '260', 'reason', 'One side of the house was dropped from the order'));
select public.server('submit_quote_request', '{"service":"window-cleaning","email":"nia@example.test","name":"Nia Test","phone":"+14165550142","city":"Ajax","address":"12 Test Lane","message":"Two storey, 18 windows."}');
create temp table oq as select public.door(test.id('staff:js'), 'aal2', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where email = 'nia@example.test' order by number desc limit 1))) as q;
select pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', (select q ->> 'id' from oq), 'lines', '[{"label":"Window cleaning, 18 windows","unit":"420"},{"label":"Screens washed","unit":"60"}]'::jsonb));
select pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', (select q ->> 'id' from oq)));
select public.server('submit_quote_request', '{"service":"pressure-washing","email":"nia@example.test","name":"Nia Test","phone":"+14165550142","city":"Ajax","address":"12 Test Lane"}');
select public.server('submit_quote_request', '{"service":"driveway-sealing","email":"lee@example.test","name":"Lee Lead","phone":"+14165550143","city":"Oakville","message":"Double driveway"}');
select public.server('submit_contact', '{"email":"sam@example.test","name":"Sam Contact","message":"Do you clean gutters in winter?"}');

-- what the newer pages show: gift cards on sale (one paid, one free, one waiting), a referral partner with a lead, price ranges, a
-- windy day on today's job, a gate code for the crew, and a client's report on a finished job
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"gift_cards_on","value":true}');
select public.server('gift_buy_begin', jsonb_build_object('token_sha256', pg_temp.sha('gift-' || k), 'amount', a, 'buyer_name', 'Bo Buyer', 'buyer_email', 'bo@example.test', 'to_name', 'Rita Receiver', 'to_email', 'rita@example.test', 'message', 'Enjoy')) ->> 'reference' as ref from (values ('paid', '100'), ('waits', '50')) g(k, a);
select pg_temp.pay((select number from app.gift_card where amount_cents = 10000));
select pg_temp.d('jf', 'staff_do', 'gift_free', '{"amount":"25","to_name":"Nia Test","to_email":"nia@example.test","message":"Sorry for the wait","reason":"The crew came late"}');
select pg_temp.d('js', 'staff_do', 'referral_add', '{"name":"Riley Realtor","kind":"realtor","email":"riley@example.test","phone":"+14165550181"}');
select pg_temp.d('js', 'staff_do', 'referral_add', '{"name":"Parkside Property Management","kind":"property_manager","email":"park@example.test"}');
-- a crew company finder with one company that is new and one that Sales talk to
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"crew_finder_fee_cents","value":10000}'), pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"crew_finders_on","value":true}');
select pg_temp.d('js', 'staff_do', 'referral_add', '{"name":"Fay Finder","kind":"crew_finder","email":"fay@example.test"}');
select public.server('crew_lead_add', jsonb_build_object('token', (select view_token from app.referral_partner where email = 'fay@example.test'), 'company', c, 'contact', w, 'phone', p, 'email', m, 'city', 'Oakville', 'agreed', 'on'))
  from (values ('Blue Hose Washing', 'Bea Hose', '+1 416 555 0191', 'blue-hose@example.test'), ('Tall Ladder Co', 'Lou Ladder', '+1 416 555 0192', 'tall-ladder@example.test')) x(c, w, p, m);
select pg_temp.d('js', 'staff_do', 'crew_lead_do', jsonb_build_object('id', id, 'do', d)) from app.crew_lead, (values (1, 'take'), (2, 'talked')) x(n, d) where company = 'Tall Ladder Co' order by n;
select pg_temp.d('js', 'staff_do', 'referral_lead', jsonb_build_object('id', (select lead_id from app.quote_request where email = 'lee@example.test'), 'code', (select code from app.referral_partner where email = 'riley@example.test')));
select pg_temp.d('ja', 'admin_do', 'quote_rate_save', jsonb_build_object('slug', slug, 'base', '180', 'storey', '60', 'medium_pct', '20', 'large_pct', '50', 'xlarge_pct', '90', 'spread_pct', '15')) from app.service where slug in ('window-cleaning', 'gutter-cleaning');
select public.server('submit_quote_request', '{"service":"window-cleaning","services":["window-cleaning","gutter-cleaning"],"details":{"storeys":"2","property":"medium"},"access_notes":"Gate code 4417, dog in the yard","email":"max@example.test","name":"Max Many","phone":"+14165550144","city":"Ajax","address":"14 Test Lane","message":"Both before the long weekend, please."}');
update app.quote_request set access_notes = 'Gate code 4417, dog in the yard' where id = (select q.quote_request_id from public.cleanguys_quotes q where q.job_id = (select id from j where k = 'today'));
select pg_temp.sv('weather_save', jsonb_build_object('stations', jsonb_build_array(jsonb_build_object('name', 'Ajax', 'lat', 43.86, 'lng', -79.04, 'days',
  (select jsonb_agg(jsonb_build_object('day', pg_temp.day(n), 'wet_pct', case when n < 2 then 80 else 0 end, 'wind_kmh', case when n < 2 then 60 else 10 end, 'low_c', 5, 'high_c', 12, 'text', case when n < 2 then 'Rain and strong wind.' else 'Sunny.' end)) from generate_series(0, 6) n)))));
select public.server('client_problem_add', jsonb_build_object('email', 'nia@example.test', 'job_id', (select id from j where k = 'paid'), 'kind', 'missed', 'body', 'The back gutter was not cleaned.'));

-- staff on their phones: one app sign-in per role, checked with the hub far in the future so the walk never waits on it
select public.server('staff_app_session_start', jsonb_build_object('token_sha256', pg_temp.sha(pg_temp.key(r.role)), 'staff_id', s.id, 'sid', 'walk-' || r.role, 'aal', 'aal2', 'sfa', extract(epoch from now())::bigint, 'mv', 1, 'device', 'Walk phone'))
  from (values ('admin', 'ja'), ('sales', 'js'), ('dispatch', 'jd'), ('finance', 'jf')) r(role, who) join app.staff s on s.id = test.id('staff:' || r.who);
update app.staff_app_session set checked_at = now() + interval '7 days', expires_at = now() + interval '7 days' where sid like 'walk-%';

-- the investor
insert into app.investor (name, email) values ('Ina Investor', 'ina@example.test');
select app.investor('library_save', jsonb_build_object('staff', test.id('staff:ja'), 'kind', 'business_plan', 'title', 'Business plan', 'file_kind', 'pdf', 'b64', encode(convert_to('%PDF-1.4 walk', 'UTF8'), 'base64')));
select app.investor('library_save', jsonb_build_object('staff', test.id('staff:ja'), 'kind', 'pitch_deck', 'title', 'Pitch deck', 'file_kind', 'link', 'link_url', 'https://example.test/deck'));
insert into app.investor_session (token_sha256, investor_id, expires_at) select pg_temp.sha(pg_temp.key('investor')), id, now() + interval '7 days' from app.investor where email = 'ina@example.test';
-- a partner site
update public.cleanguys_fleets set slug = 'alpha-exterior' where id = (select id from co);

-- the "how did we do" email goes out a day after a job is done, and its page opens with the token made then
select app.job_reviews();

-- what the walk opens, as JSON on the last line
select jsonb_build_object('today', (select id from j where k = 'today'), 'soon', (select id from j where k = 'soon'), 'done', (select id from j where k = 'done'), 'offer', (select id from j where k = 'offer'), 'paid', (select id from j where k = 'paid'),
  'company', (select id from co), 'quote_token', (select q ->> 'token' from oq), 'quote', (select q ->> 'id' from oq), 'invoice_token', (select view_token from public.cleanguys_invoices where job_id = (select id from j where k = 'done')),
  'paid_invoice_token', (select view_token from public.cleanguys_invoices where job_id = (select id from j where k = 'paid')),
  'request_token', (select view_token from app.quote_request where email = 'nia@example.test' order by number desc limit 1),
  'tip_token', (select tip_token from public.cleanguys_jobs where id = (select id from j where k = 'done')), 'review_token', (select token from app.job_review_ask where job_id = (select id from j where k = 'done')), 'lead', (select lead_id from app.quote_request where email = 'lee@example.test'), 'lead_many', (select lead_id from app.quote_request where email = 'max@example.test'), 'request_many', (select view_token from app.quote_request where email = 'max@example.test'), 'partner', (select id from app.referral_partner where email = 'riley@example.test'), 'finder_token', (select view_token from app.referral_partner where email = 'fay@example.test'), 'crew_lead', (select id from app.crew_lead where company = 'Tall Ladder Co'), 'partner_token', (select view_token from app.referral_partner where email = 'riley@example.test'), 'dispute', (select id from app.dispute_case limit 1));
