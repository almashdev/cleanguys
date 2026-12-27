select test.suite('34 client rewards');
-- 0096: the tier from paid jobs, the one discount of a quote (the larger of code and tier), the birthday code: own, once, dated, consented
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:ra'), 'email', 'ra@example.test', 'name', 'Rae Admin', 'role', 'admin'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:rs'), 'email', 'rs@example.test', 'name', 'Rae Sales', 'role', 'sales'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:rd'), 'email', 'rd@example.test', 'name', 'Rae Dispatch', 'role', 'dispatch'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:rf'), 'email', 'rf@example.test', 'name', 'Rae Finance', 'role', 'finance'));
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
-- a paid job of p_dollars, p_days ago
create function pg_temp.paid_job(p_email text, p_no text, p_dollars numeric, p_days integer default 10) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.cleanguys_jobs (job_number, customer_id, customer_email, service_type, service_address, status, quoted_amount_cad)
  values (p_no, app.customer_for(p_email, 'Remy Test'), p_email, 'gutter_cleaning', '{"city":"Ajax"}', 'paid', p_dollars) returning id into v;
  insert into public.cleanguys_invoices (job_id, customer_email, amount_cad, status, paid_at) values (v, p_email, p_dollars, 'paid', now() - make_interval(days => p_days));
  return v;
end $$;
-- a quote of $p_dollars before tax, with a code, sent or left as a draft
create function pg_temp.quote(p_email text, p_dollars text, p_code text default null, p_send boolean default false, p_more jsonb default '{}') returns jsonb language plpgsql as $$
declare q jsonb; v_no text;
begin
  v_no := public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', p_email, 'name', 'Remy Test', 'city', 'Ajax')) ->> 'number';
  q := pg_temp.d('rs', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = v_no)));
  q := pg_temp.d('rs', 'staff_do', 'quote_save', jsonb_build_object('id', q ->> 'id', 'code', p_code, 'lines', jsonb_build_array(jsonb_build_object('label', 'Gutter cleaning', 'unit', p_dollars))) || p_more);
  if p_send then q := pg_temp.d('rs', 'staff_do', 'quote_send', jsonb_build_object('id', q ->> 'id')); end if;
  return q;
end $$;
create function pg_temp.tier(p_email text) returns text language sql as $$ select public.server('client_account', jsonb_build_object('email', p_email)) #>> '{rewards,tier}' $$;

-- ------------------------------------------------------------------ the tier
select test.eq('no paid job: Member', (select r ->> 'tier' || ':' || (r ->> 'percent') from app.reward_status('remy@example.test') r), 'Member:0');
select test.eq('a Member quote has no discount', pg_temp.quote('remy@example.test', '400') ->> 'discount_cents', '0');
select pg_temp.paid_job('remy@example.test', 'RW-1', 200);
select test.eq('one paid job: the way to Silver is one more job or the money left', (public.server('client_account', '{"email":"remy@example.test"}') #> '{rewards,next}')::text, '{"jobs": 1, "tier": "Silver", "cents": 55000, "percent": 5}');
select pg_temp.paid_job('remy@example.test', 'RW-OLD', 900, 400);
select test.eq('a job paid over 12 months ago does not count', pg_temp.tier('remy@example.test'), 'Member');
create temp table rj as select pg_temp.paid_job('remy@example.test', 'RW-2', 200) as id;
select test.eq('two paid jobs: Silver', pg_temp.tier('remy@example.test'), 'Silver');
insert into app.payment (reference, kind, method, status, amount_cents, captured_cents, refunded_cents, recorded_by) values ('RW-2', 'manual', 'cash', 'succeeded', 20000, 20000, 20000, test.id('staff:ra'));
select test.eq('a job refunded in full stops counting', pg_temp.tier('remy@example.test'), 'Member');
update app.payment set refunded_cents = 0 where reference = 'RW-2';
select pg_temp.paid_job('gil@example.test', 'RW-3', 2000);
select test.eq('money alone reaches Gold, and Gold is the top', (select r ->> 'tier' || coalesce(r ->> 'next', '') from app.reward_status('gil@example.test') r), 'Gold');
insert into public.cleanguys_jobs (job_number, customer_email, service_type, service_address, status) select 'RW-U' || n, 'uli@example.test', 'gutter_cleaning', '{}', 'completed' from generate_series(1, 6) n;
select test.eq('unpaid jobs count for nothing', pg_temp.tier('uli@example.test'), 'Member');

-- ------------------------------------------------------------------ the discount
create temp table q1 as select pg_temp.quote('remy@example.test', '400') as q;
select test.eq('Silver takes 5 percent off before tax', (select q ->> 'discount_cents' || '/' || (q ->> 'total_cents') || '/' || (q ->> 'discount_label') from q1), '2000/42940/Rewards, 5% off');
select test.eq('saving again does not take it twice', pg_temp.d('rs', 'staff_do', 'quote_save', jsonb_build_object('id', (select q ->> 'id' from q1), 'lines', '[{"label":"Gutter cleaning","unit":"400"}]'::jsonb)) ->> 'total_cents', '42940');
select test.eq('Gold takes 8 percent off', pg_temp.quote('gil@example.test', '400') ->> 'discount_cents', '3200');
select test.eq('a hand-set price stands as typed', pg_temp.quote('gil@example.test', '400', null, false, '{"total":"350"}') ->> 'discount_cents', '0');
select pg_temp.d('ra', 'admin_do', 'promo_save', jsonb_build_object('code', 'HOLIDAY10', 'label', '10% off for the holidays', 'percent', '10', 'starts_on', pg_temp.today()::text, 'ends_on', (pg_temp.today() + 5)::text));
select pg_temp.d('ra', 'admin_do', 'promo_save', '{"code":"SMALL3","label":"3% off","percent":"3"}');
select pg_temp.d('ra', 'admin_do', 'promo_save', jsonb_build_object('code', 'OLDHOLIDAY', 'label', 'Last holiday', 'percent', '10', 'ends_on', (pg_temp.today() - 1)::text));
select pg_temp.d('ra', 'admin_do', 'promo_save', '{"code":"HUGE","label":"$1000 off","amount":"1000"}');
select test.eq('a holiday code beats the tier and is the only discount', pg_temp.quote('gil@example.test', '400', 'HOLIDAY10') ->> 'discount_cents', '4000');
select test.eq('the tier beats a smaller code', (select q ->> 'discount_cents' || '/' || (q ->> 'discount_label') from pg_temp.quote('gil@example.test', '400', 'SMALL3') q), '3200/Rewards, 8% off');
select test.throws('a holiday code past its date is refused', $$select pg_temp.quote('gil@example.test', '400', 'OLDHOLIDAY')$$, 'not valid');
select test.eq('a discount never goes below zero', (select q ->> 'discount_cents' || '/' || (q ->> 'total_cents') from pg_temp.quote('gil@example.test', '400', 'HUGE') q), '40000/0');
update app.settings set value = '900' where key = 'rewards_gold_pct';
select test.eq('a mistyped percent is held at 50', pg_temp.quote('gil@example.test', '400') ->> 'discount_cents', '20000');
update app.settings set value = '-5' where key = 'rewards_gold_pct';
select test.eq('and never adds to the price', pg_temp.quote('gil@example.test', '400') ->> 'total_cents', '45200');
update app.settings set value = '8' where key = 'rewards_gold_pct';
create temp table q2 as select pg_temp.quote('gil@example.test', '400', null, true) as q;
select test.throws('a code worth less than the tier is not spent', format($$select public.server('quote_code', '{"token":"%s","code":"SMALL3"}')$$, (select q ->> 'token' from q2)), 'already takes as much off');
update app.settings set value = 'false' where key = 'rewards_on';
select test.eq('a sent quote keeps its tier when the client adds a better code', public.server('quote_code', jsonb_build_object('token', (select q ->> 'token' from q2), 'code', 'HOLIDAY10')) ->> 'discount_cents', '4000');
select test.eq('kept at 8 percent', (select tier_bps from public.cleanguys_quotes where id = (select (q ->> 'id')::uuid from q2)), 800);
select test.eq('switched off: no tier on a new quote', pg_temp.quote('gil@example.test', '400') ->> 'discount_cents', '0');
select test.ok('and nothing in the account', public.server('client_account', '{"email":"gil@example.test"}') -> 'rewards' = 'null'::jsonb);
update app.settings set value = 'true' where key = 'rewards_on';
create temp table q3 as select pg_temp.quote('gil@example.test', '100', 'SMALL3') as q;
select pg_temp.d('rs', 'staff_do', 'quote_book_now', jsonb_build_object('id', (select q ->> 'id' from q3), 'reason', 'Agreed on the phone'));
select test.eq('a code the tier beat is not counted as used', (select uses from app.promo_code where code = 'SMALL3'), 0);
select test.throws('no discount on a quote that is already a job', format($$select public.server('quote_code', '{"token":"%s","code":"HOLIDAY10"}')$$, (select q ->> 'token' from q3)), 'not open');
select test.throws('nor by a save', format($$select pg_temp.d('rs', 'staff_do', 'quote_save', '{"id":"%s","code":"HOLIDAY10","lines":[{"label":"Gutters","unit":"100"}]}')$$, (select q ->> 'id' from q3)), 'cannot be changed');

create temp table q4 as select pg_temp.quote('gil@example.test', '400') as q;
update app.settings set value = '20' where key = 'rewards_gold_pct';
select test.eq('a draft gets the tier of the day it is sent', pg_temp.d('rs', 'staff_do', 'quote_send', jsonb_build_object('id', (select q ->> 'id' from q4))) ->> 'discount_cents', '8000');
update app.settings set value = '8' where key = 'rewards_gold_pct';
select test.eq('and keeps it when it is sent again', pg_temp.d('rs', 'staff_do', 'quote_send', jsonb_build_object('id', (select q ->> 'id' from q4))) ->> 'discount_cents', '8000');

-- ------------------------------------------------------------------ the birthday
insert into public.cleanguys_customers (email, name) values ('bea@example.test', 'Bea Test'), ('ned@example.test', 'Ned Test');
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('bea@example.test', 'cleanguys', 'email', 'granted', 'express');
insert into app.contact_consent (email, brand_id, channel, status, basis, at) values ('ned@example.test', 'cleanguys', 'email', 'granted', 'implied', now() - interval '7 months');
update app.settings set value = '"1 Test Street, Toronto"' where key = 'mailing_address';
update app.settings set value = 'true' where key = 'marketing_on';
select test.throws('a day that does not exist is refused', $$select public.server('client_profile_save', '{"email":"bea@example.test","name":"Bea","birthday":"02-30"}')$$, 'a month and a day');
select test.throws('a year is refused', $$select public.server('client_profile_save', '{"email":"bea@example.test","name":"Bea","birthday":"1990-05-01"}')$$, 'a month and a day');
select public.server('client_profile_save', jsonb_build_object('email', e, 'name', 'Test Client', 'birthday', to_char(pg_temp.today(), 'MM-DD'))) from unnest(array['bea@example.test', 'ned@example.test']) e;
select public.server('client_profile_save', '{"email":"bea@example.test","name":"Bea Test"}');
select test.eq('an app that sends no birthday keeps it', (select birthday from public.cleanguys_customers where email = 'bea@example.test'), to_char(pg_temp.today(), 'MM-DD'));
select public.server('job_birthdays'); select public.server('job_birthdays');
create temp table bc as select p.code, k.email, p.ends_on from app.promo_code p join public.cleanguys_customers k on k.id = p.customer_id;
select test.eq('one code each, however often the job runs', (select string_agg(email, ',' order by email) from bc), 'bea@example.test,ned@example.test');
select test.eq('good for 30 days', (select ends_on from bc where email = 'bea@example.test'), pg_temp.today() + 30);
select test.eq('emailed only where marketing consent stands', (select string_agg(to_address, ',') from app.notification_outbox where template = 'client_birthday_code'), 'bea@example.test');
select test.ok('the email carries an unsubscribe link and no birthday', (select unsubscribe_url is not null and vars::text not like '%birthday%' from app.notification_outbox where template = 'client_birthday_code'));
select test.eq('without consent the code still shows in the account', public.server('client_account', '{"email":"ned@example.test"}') #>> '{rewards,codes,0,code}', (select code from bc where email = 'ned@example.test'));
select public.server('client_profile_save', jsonb_build_object('email', 'bea@example.test', 'name', 'Bea', 'birthday', to_char(pg_temp.today() - 1, 'MM-DD')));
select public.server('job_birthdays');
select test.eq('a changed birthday gives no second code', (select count(*) from app.promo_code p join public.cleanguys_customers k on k.id = p.customer_id where k.email = 'bea@example.test'), 1::bigint);
select test.throws('another client cannot use it', format($$select pg_temp.quote('gil@example.test', '400', '%s')$$, (select code from bc where email = 'bea@example.test')), 'not valid');
create temp table b1 as select pg_temp.quote('bea@example.test', '400', (select code from bc where email = 'bea@example.test'), true) as q;
select test.eq('its own client gets 10 percent off', (select q ->> 'discount_cents' from b1), '4000');
select test.throws('it cannot sit on two quotes at once', format($$select pg_temp.quote('bea@example.test', '300', '%s')$$, (select code from bc where email = 'bea@example.test')), 'not valid');
create temp table b2 as select pg_temp.quote('bea@example.test', '300') as q;
select test.throws('the table itself refuses a second quote', format($$update public.cleanguys_quotes set discount_code = %L, discount_kind = 'birthday' where id = %L$$, (select code from bc where email = 'bea@example.test'), (select q ->> 'id' from b2)), 'birthday_once');
select pg_temp.d('rs', 'staff_do', 'quote_withdraw', jsonb_build_object('id', (select q ->> 'id' from b1)));
create temp table b3 as select pg_temp.quote('bea@example.test', '300', (select code from bc where email = 'bea@example.test')) as q;
select test.eq('a withdrawn quote gives it back', (select q ->> 'discount_cents' from b3), '3000');
select test.eq('and reopened, that quote is priced without it', pg_temp.d('rs', 'staff_do', 'quote_reopen', jsonb_build_object('id', (select q ->> 'id' from b1))) ->> 'total_cents', '45200');
select pg_temp.d('rs', 'staff_do', 'quote_book_now', jsonb_build_object('id', (select q ->> 'id' from b3), 'reason', 'Agreed on the phone'));
select test.eq('booked, it is used', (select uses from app.promo_code where code = (select code from bc where email = 'bea@example.test')), 1);
select test.throws('used once, it is over', format($$select pg_temp.quote('bea@example.test', '400', '%s')$$, (select code from bc where email = 'bea@example.test')), 'not valid');
select test.eq('and gone from the account', (public.server('client_account', '{"email":"bea@example.test"}') #> '{rewards,codes}')::text, '[]');
update public.cleanguys_jobs set scheduled_date = pg_temp.today() + 5 where quote_id = (select (q ->> 'id')::uuid from b3);
select pg_temp.d('rd', 'staff_do', 'series_make', jsonb_build_object('id', (select id from public.cleanguys_jobs where quote_id = (select (q ->> 'id')::uuid from b3)), 'every_weeks', '4'));
select test.eq('the visits that repeat after it are at the full price', (select total_cents from app.job_series where customer_email = 'bea@example.test'), 33900);
-- the same once the job is invoiced with an extra charge on it
insert into public.cleanguys_customers (email, name, birthday) values ('ivy@example.test', 'Ivy Test', to_char(pg_temp.today(), 'MM-DD'));
select public.server('job_birthdays');
create function pg_temp.bcode(p_email text) returns text language sql as $$ select p.code from app.promo_code p join public.cleanguys_customers k on k.id = p.customer_id where k.email = p_email $$;
create temp table i0 as select pg_temp.quote('ivy@example.test', '500', pg_temp.bcode('ivy@example.test'), false, '{"total":"450"}') as q;
select test.eq('a set price takes no code off and leaves the birthday code free', (select discount_cents || ':' || coalesce(discount_kind, 'none') from public.cleanguys_quotes where id = (select (q ->> 'id')::uuid from i0)), '0:none');
-- signed, expired, and the code went to another quote: a deposit that lands after that books nothing (0119); one that was
-- started in time keeps its signed price
create temp table i1 as select pg_temp.quote('ivy@example.test', '600', pg_temp.bcode('ivy@example.test'), true) as q;
update public.cleanguys_quotes set status = 'expired' where id = (select (q ->> 'id')::uuid from i1);
create temp table i2 as select pg_temp.quote('ivy@example.test', '300', pg_temp.bcode('ivy@example.test'), true) as q;
select test.throws('an expired quote is not booked by a late deposit', $$select app.quote_book((select (q ->> 'id')::uuid from i1))$$, 'cannot be booked');
update public.cleanguys_quotes set status = 'sent', discount_kind = 'code' where id = (select (q ->> 'id')::uuid from i1);
select test.eq('a deposit started in time books the first quote at its signed price', (select (app.quote_book((select (q ->> 'id')::uuid from i1))).quoted_amount_cad), 610.20);
update public.cleanguys_jobs set status = 'completed', scheduled_date = pg_temp.today() + 1 where quote_id = (select (q ->> 'id')::uuid from i1);
insert into app.job_charge (job_id, kind, label, amount_cents, tax_cents) select id, 'extra', 'Test extra', 10000, 1300 from public.cleanguys_jobs where quote_id = (select (q ->> 'id')::uuid from i1);
select pg_temp.d('rf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', (select id from public.cleanguys_jobs where quote_id = (select (q ->> 'id')::uuid from i1))));
select pg_temp.d('rd', 'staff_do', 'series_make', jsonb_build_object('id', (select id from public.cleanguys_jobs where quote_id = (select (q ->> 'id')::uuid from i1)), 'every_weeks', '4'));
select test.eq('repeated after the invoice: full price and the extra charge, no birthday discount', (select total_cents from app.job_series where customer_email = 'ivy@example.test'), 79100);
update app.promo_code set starts_on = pg_temp.today() - 31, ends_on = pg_temp.today() - 1 where code = (select code from bc where email = 'ned@example.test');
select test.throws('past its end date it is refused', format($$select pg_temp.quote('ned@example.test', '400', '%s')$$, (select code from bc where email = 'ned@example.test')), 'not valid');
select public.server('client_delete', '{"email":"ned@example.test"}');
select test.ok('deleting the account removes the birthday', (select birthday is null from public.cleanguys_customers where email = 'ned@example.test'));
select test.eq('clients'' own codes are not on the promo list', (select count(*) from jsonb_array_elements(pg_temp.d('ra', 'admin_read', 'promos')) x where x ->> 'code' like 'BDAY%'), 0::bigint);

-- ------------------------------------------------------------------ who sees and who sets
select test.eq('Sales sees the tier on the lead', pg_temp.d('rs', 'staff_read', 'lead', jsonb_build_object('id', (select id from app.lead where email = 'gil@example.test' order by created_at desc limit 1))) #>> '{rewards,tier}', 'Gold');
select test.eq('and on the quote', pg_temp.d('rs', 'staff_read', 'quote', jsonb_build_object('id', (select q ->> 'id' from q1))) #>> '{rewards,tier}', 'Silver');
select test.eq('Finance sees it on the job', pg_temp.d('rf', 'staff_read', 'job', jsonb_build_object('id', (select id from rj))) #>> '{rewards,tier}', 'Silver');
select test.eq('Admin too', pg_temp.d('ra', 'staff_read', 'job', jsonb_build_object('id', (select id from rj))) #>> '{rewards,tier}', 'Silver');
select test.ok('Dispatch does not', pg_temp.d('rd', 'staff_read', 'job', jsonb_build_object('id', (select id from rj))) -> 'rewards' = 'null'::jsonb);
select test.ok('no staff page carries the birthday', pg_temp.d('ra', 'staff_read', 'job', jsonb_build_object('id', (select id from rj)))::text not like '%birthday%');
select test.throws('only an Admin sets the amounts', $$select pg_temp.d('rs', 'admin_do', 'setting_set', '{"key":"rewards_gold_pct","value":"50"}')$$, 'administrators');
update app.settings set value = '""' where key = 'mailing_address';
update app.settings set value = 'false' where key = 'marketing_on';

-- ------------------------------------------------------------------ a greeting on every holiday (0170). People on .example: the greeting leaves test addresses out
insert into public.cleanguys_customers (email, name) select x || '@greet.example', initcap(x) || ' Test' from unnest(array['ana', 'cap', 'nora', 'owes', 'upset', 'partner', 'ra']) x;
insert into public.cleanguys_customers (email, name) values ('gtest@example.test', 'Test Address');
insert into app.contact_consent (email, brand_id, channel, status, basis) select email, 'cleanguys', 'email', 'granted', 'express' from public.cleanguys_customers where (email like '%@greet.example' and email not like 'nora@%') or email = 'gtest@example.test';
update app.staff set email = 'ra@greet.example' where id = test.id('staff:ra');
insert into public.cleanguys_jobs (id, job_number, customer_email, service_type, service_address, status) select test.id('gj:' || x), 'GH-' || x, x || '@greet.example', 'gutter_cleaning', '{}', 'invoiced' from unnest(array['owes', 'upset']) x;
insert into public.cleanguys_invoices (job_id, customer_email, amount_cad, status) values (test.id('gj:owes'), 'owes@greet.example', 90, 'sent');
insert into app.job_issue (job_id, by_kind, kind, body) values (test.id('gj:upset'), 'client', 'missed', 'The back gutter was missed.');
insert into public.cleanguys_quotes (customer_email, status, site_id) values ('partner@greet.example', 'accepted', test.id('fleet:a'));
select test.eq('only a client who owes nothing and has no open complaint: no staff, no test address, no client of a partner only',
  (select string_agg(email, ',' order by email) from app.greeting_people() where email like '%greet.example' or email = 'gtest@example.test'), 'ana@greet.example,cap@greet.example,nora@greet.example');
select test.eq('it is on (0207), with no points', app.greeting_list() #>> '{settings,enabled}' || ':' || (app.greeting_list() #>> '{settings,points}'), 'true:0');
update app.greeting_settings set enabled = false where id;
select test.throws('Sales cannot change it', $$select pg_temp.d('rs', 'admin_do', 'greeting_save', '{"enabled":true}')$$, 'administrators');
select test.throws('a discount over the limit is refused in plain words', $$select pg_temp.d('ra', 'admin_do', 'greeting_save', '{"discount_bps":5000}')$$, 'outside its limits');
select pg_temp.d('ra', 'admin_do', 'greeting_save', '{"enabled":true}');
select test.eq('the audit log keeps the values before and after', (select (detail #>> '{old,enabled}') || '>' || (detail #>> '{new,enabled}') from app.audit_log where action = 'greeting_save' order by id desc limit 1), 'false>true');
create temp table gt as select '2027-07-01 12:00-04'::timestamptz as t;
select app.text_stops_set('[]');   -- the hub sent the STOP list: greetings wait for it (0178)
select test.eq('no mailing address: nothing opens', app.greeting_open((select t from gt)) || ':' || (select count(*) from app.greeting_run), 'held:0');
update app.settings set value = '"1 Test Street, Toronto"' where key = 'mailing_address';
select test.ok('the address is enough: Send offer emails is another switch (0207)', app.greeting_open((select t from gt)) like 'canada_day: %' and not app.setting_bool('marketing_on', false));
-- half of the day's sending limit is kept for sign-in links, invoices and job notices
create function pg_temp.mail_today() returns integer language sql as $$ select count(*)::integer from app.notification_outbox where status = 'queued' and send_after < date_trunc('day', now()) + interval '1 day' or status = 'sent' and provider = 'ses' and sent_at >= date_trunc('day', now()) $$;
create temp table cap0 as select value from app.settings where key = 'ses_daily_cap';
update app.settings set value = to_jsonb(2 * pg_temp.mail_today() + 1) where key = 'ses_daily_cap';
select test.eq('the mail of the day is at half of the limit: no greeting is taken', app.greeting_tick_next(200, (select t from gt)), '[]'::jsonb);
update app.settings set value = to_jsonb(2 * (pg_temp.mail_today() + 1)) where key = 'ses_daily_cap';
select test.eq('room for one: one is taken of the two who wait', jsonb_array_length(app.greeting_tick_next(200, (select t from gt))), 1);
insert into app.notification_outbox (to_address, category, template) values ('room@example.test', 'account', 'account_sign_in_link');
select test.eq('a waiting sign-in link counts', app.greeting_tick_next(200, (select t from gt)), '[]'::jsonb);
update app.notification_outbox set status = 'sent', provider = 'ses', sent_at = now() where to_address = 'room@example.test';
select test.eq('and so does one that was sent', app.greeting_tick_next(200, (select t from gt)), '[]'::jsonb);
update app.notification_outbox set sent_at = now() - interval '1 day' where to_address = 'room@example.test';
select test.eq('one of yesterday does not', jsonb_array_length(app.greeting_tick_next(200, (select t from gt))), 1);
update app.settings set value = '100000' where key = 'ses_daily_cap';   -- the other suites left mail waiting
create temp table gn as select x as r from jsonb_array_elements(app.greeting_tick_next(200, (select t from gt))) x;
select test.eq('only who agreed is greeted, with the code and no points', (select string_agg(concat_ws(':', r ->> 'email', r #>> '{offer,code}', r ->> 'points'), ',' order by r ->> 'email') from gn where r ->> 'email' like '%greet.example'), 'ana@greet.example:CANADADAYGIFT27:0,cap@greet.example:CANADADAYGIFT27:0');
select test.ok('each email has its one-click unsubscribe link and the mailing address', (select bool_and(r ->> 'unsubscribe' ~ '/api/unsubscribe\?t=[0-9a-f-]{36}$' and r ->> 'mailing_address' = '1 Test Street, Toronto') from gn));
create function pg_temp.gq() returns text language sql as $$ select public.server('greeting_queue', (select jsonb_build_object('run', r ->> 'run_id', 'email', r ->> 'email', 'subject', 'Happy Canada Day', 'html', '<p>Hi</p>', 'text', 'Hi', 'unsubscribe', r ->> 'unsubscribe') from gn where r ->> 'email' = 'ana@greet.example'))::text $$;
select test.eq('queued once, never twice', pg_temp.gq() || ':' || pg_temp.gq(), 'true:false');
-- Send offer emails is off: the greeting leaves, an offer email waits. Taken back after the look.
begin;
insert into app.notification_outbox (to_address, category, template, unsubscribe_url) values ('offer@example.test', 'marketing', 'client_birthday_code', 'https://example.test/u');
update app.notification_outbox set status = 'suppressed' where status = 'queued' and coalesce(template, '') not in ('holiday_greeting', 'client_birthday_code');
select string_agg(x ->> 'template', ',') as left_now from jsonb_array_elements(app.outbox_claim(50) -> 'rows') x \gset
rollback;
select test.eq('with offer emails off a greeting leaves and an offer waits', :'left_now', 'holiday_greeting');
update app.notification_outbox set created_at = now() - interval '1 day' where template = 'holiday_greeting';
update app.settings set value = '""' where key = 'mailing_address';
select test.eq('with no address nothing opens', public.server('greeting_open') #>> '{}', 'held');
select test.eq('and what was held past its day is dropped', (select status from app.notification_outbox where template = 'holiday_greeting'), 'suppressed');
select test.eq('the address taken away in between: nobody more is taken', app.greeting_tick_next(200, (select t from gt)), '[]'::jsonb);
-- the code at the quote
select app.greeting_code('TESTDAYGIFT', 'Test Day greeting', 1000, 5000, now(), now() + interval '14 days');
select test.eq('a name that is taken gives no code', app.greeting_code('HOLIDAY10', 'Test', 1000, 5000, now(), now() + interval '14 days'), false);
create temp table g1 as select pg_temp.quote('ana.greet@example.test', '1000', 'TESTDAYGIFT', true) as q;
select test.eq('10 percent stops at its limit', (select q ->> 'discount_cents' from g1), '5000');
select test.throws('one client, one quote', $$select pg_temp.quote('ana.greet@example.test', '300', 'TESTDAYGIFT')$$, 'not valid');
select test.throws('a +tag is the same client', $$select pg_temp.quote('ana.greet+2@example.test', '300', 'TESTDAYGIFT')$$, 'not valid');
select test.eq('another client has it too', pg_temp.quote('bo.greet@example.test', '300', 'TESTDAYGIFT') ->> 'discount_cents', '3000');
select test.throws('no second code on top', format($$select public.server('quote_code', '{"token":"%s","code":"SMALL3"}')$$, (select q ->> 'token' from g1)), 'already takes as much off');
select test.eq('never added to the tier: the larger one only', pg_temp.quote('gil@example.test', '1000', 'TESTDAYGIFT') ->> 'discount_label', 'Rewards, 8% off');
select pg_temp.d('rs', 'staff_do', 'quote_book_now', jsonb_build_object('id', (select q ->> 'id' from g1), 'reason', 'Agreed on the phone'));
select test.throws('booked, it is used for that client', $$select pg_temp.quote('ana.greet@example.test', '300', 'TESTDAYGIFT')$$, 'not valid');
update public.cleanguys_jobs set scheduled_date = pg_temp.today() + 5 where quote_id = (select (q ->> 'id')::uuid from g1);
select pg_temp.d('rd', 'staff_do', 'series_make', jsonb_build_object('id', (select id from public.cleanguys_jobs where quote_id = (select (q ->> 'id')::uuid from g1)), 'every_weeks', '4'));
select test.eq('the visits that repeat after it are at the full price', (select total_cents from app.job_series where customer_email = 'ana.greet@example.test'), 113000);
create temp table g2 as select pg_temp.quote('cy.greet@example.test', '300', 'TESTDAYGIFT') as q;
select pg_temp.d('rs', 'staff_do', 'quote_book_now', jsonb_build_object('id', (select q ->> 'id' from g2), 'reason', 'Agreed on the phone'));
select test.throws('booked: not a second time', $$select pg_temp.quote('cy.greet@example.test', '300', 'TESTDAYGIFT')$$, 'not valid');
select pg_temp.d('rd', 'staff_do', 'job_cancel', jsonb_build_object('id', (select job_id from public.cleanguys_quotes where id = (select (q ->> 'id')::uuid from g2)), 'reason', 'The client moved the work'));
select test.eq('the job is cancelled and its quote stays accepted: the client has the code again', (select status from public.cleanguys_quotes where id = (select (q ->> 'id')::uuid from g2)) || ':' || (pg_temp.quote('cy.greet@example.test', '300', 'TESTDAYGIFT') ->> 'discount_cents'), 'accepted:3000');
-- the state other suites start from
update app.settings set value = (select value from cap0) where key = 'ses_daily_cap';
update app.staff set email = 'ra@example.test' where id = test.id('staff:ra');
update app.greeting_settings set enabled = false where id;
update app.settings set value = '""' where key = 'mailing_address';
-- a deleted account leaves the greetings too (0207)
select test.ok('she was greeted', exists (select 1 from app.greeting_send where email = 'cap@greet.example'));
select public.server('client_delete', '{"email":"cap@greet.example"}');
select test.ok('deleted: no greeting row is left', not exists (select 1 from app.greeting_send where email = 'cap@greet.example'));
update public.cleanguys_quotes set status = 'withdrawn' where customer_email = 'partner@greet.example';
