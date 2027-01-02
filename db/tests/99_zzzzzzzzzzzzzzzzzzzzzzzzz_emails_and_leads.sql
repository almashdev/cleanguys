-- 0219: the emails people expect. Each one goes once, to the right person, and not when a switch or the person says no.
select test.suite('emails and leads');
\ir _jobs.psql
create function pg_temp.sent(p_code text, p_to text) returns integer language sql as $$ select count(*)::integer from app.notification_outbox where template = p_code and to_address = p_to $$;
create function pg_temp.set(p_key text, p_value text) returns void language sql as $$ update app.settings set value = p_value::jsonb where key = p_key $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
create function pg_temp.at(p_day date, p_time time) returns timestamptz language sql as $$ select (p_day + p_time) at time zone 'America/Toronto' $$;
-- the day and the night of these tests do not depend on the hour they run
create or replace function app.hour_between(p_from integer, p_until integer) returns boolean language sql stable as $$ select coalesce(current_setting('el.night', true), '') <> '1' $$;
select pg_temp.company('el1');

-- ---- the account
select pg_temp.sv('client_welcome', '{"email":"el-new@example.test"}');
select pg_temp.sv('client_welcome', '{"email":"EL-new@example.test"}');
select test.eq('the first sign-in is welcomed once', pg_temp.sent('client_account_created', 'el-new@example.test'), 1);
select pg_temp.sv('client_welcome', '{"email":"el1@example.test"}');
select test.eq('a crew company is not welcomed as a client', pg_temp.sent('client_account_created', 'el1@example.test'), 0);
select pg_temp.sv('client_profile_save', '{"email":"el-new@example.test","name":"Nell New","phone":"416 555 0160"}');
select test.eq('a first phone number is no change', pg_temp.sent('account_security_notice', 'el-new@example.test'), 0);
select pg_temp.sv('client_profile_save', '{"email":"el-new@example.test","name":"Nell New","phone":"(416) 555-0160"}');
select test.eq('nor is the same number written another way', pg_temp.sent('account_security_notice', 'el-new@example.test'), 0);
select pg_temp.sv('client_profile_save', '{"email":"el-new@example.test","name":"Nell New","phone":"416 555 0161"}');
select test.eq('another number is told by email', pg_temp.sent('account_security_notice', 'el-new@example.test'), 1);

-- ---- a message from the website
select pg_temp.sv('submit_contact', '{"email":"el-msg@example.test","name":"Mo Message","message":"Do you do decks?","rate_key":"el1"}');
select pg_temp.sv('submit_contact', '{"email":"el-msg@example.test","name":"Mo Message","message":"And fences?","rate_key":"el1"}');
select test.eq('a message is answered once a day', pg_temp.sent('client_message_received', 'el-msg@example.test'), 1);
select test.ok('with nothing of what was typed', (select vars = '{}'::jsonb from app.notification_outbox where template = 'client_message_received' and to_address = 'el-msg@example.test'));
select app.email_suppress('el-gone@example.test', 'bounce');
select pg_temp.sv('submit_contact', '{"email":"el-gone@example.test","message":"Hello","rate_key":"el1"}');
select test.eq('an address that does not work gets nothing', pg_temp.sent('client_message_received', 'el-gone@example.test'), 0);

-- ---- a request we cannot do
select pg_temp.sv('submit_quote_request', '{"service":"gutter-cleaning","email":"el-no@example.test","name":"Nora No","city":"Ajax"}');
create temp table el_req as select id, lead_id from app.quote_request where email = 'el-no@example.test';
select test.throws('a reason is needed', format($$select pg_temp.d('js', 'staff_do', 'quote_request_decline', '{"id":"%s"}')$$, (select id from el_req)), 'Write the reason');
select test.throws('Dispatch does not decline requests', format($$select pg_temp.d('jd', 'staff_do', 'quote_request_decline', '{"id":"%s","message":"x"}')$$, (select id from el_req)), 'Your role does not include this');
select test.eq('a decline that is emailed says so', pg_temp.d('js', 'staff_do', 'quote_request_decline', jsonb_build_object('id', (select id from el_req), 'message', 'The roof is too steep for us.')) ->> 'emailed', 'true');
select pg_temp.sv('submit_quote_request', '{"service":"gutter-cleaning","email":"el-no2@example.test","name":"Nils No","city":"Ajax"}');
select app.email_suppress('el-no2@example.test', 'bounce');
select test.eq('one that cannot be emailed says that too', pg_temp.d('js', 'staff_do', 'quote_request_decline', jsonb_build_object('id', (select id from app.quote_request where email = 'el-no2@example.test'), 'message', 'Too far.')) ->> 'emailed', 'false');
select test.eq('the client reads why', (select vars ->> 'reason' from app.notification_outbox where template = 'client_request_declined' and to_address = 'el-no@example.test'), 'The roof is too steep for us.');
select test.eq('the request and its lead are closed', (select q.status || ' ' || l.status from app.quote_request q join app.lead l on l.id = q.lead_id where q.id = (select id from el_req)), 'declined lost');
select test.throws('it is declined once', format($$select pg_temp.d('js', 'staff_do', 'quote_request_decline', '{"id":"%s","message":"again"}')$$, (select id from el_req)), 'already');

-- ---- a form that was not sent: only a person writes, once
insert into app.lead (id, name, email, form, source, waiting_alert_at) values (test.id('lead:el-un'), 'Una Unfinished', 'el-un@example.test', 'unfinished', 'unfinished_form', now()), (test.id('lead:el-web'), 'Web', 'el-web@example.test', 'contact', 'website', now());
select test.eq('nothing goes by itself', pg_temp.sent('client_continue_request', 'el-un@example.test'), 0);
select pg_temp.d('js', 'staff_do', 'lead_finish_link', jsonb_build_object('id', test.id('lead:el-un')));
select test.eq('Sales send the link', pg_temp.sent('client_continue_request', 'el-un@example.test'), 1);
select test.ok('the lead is contacted and comes back in two days', (select status = 'contacted' and follow_up_at > now() + interval '1 day' from app.lead where id = test.id('lead:el-un')));
select test.throws('not a second time', format($$select pg_temp.d('js', 'staff_do', 'lead_finish_link', '{"id":"%s"}')$$, test.id('lead:el-un')), 'already');
select test.throws('not for another kind of lead', format($$select pg_temp.d('js', 'staff_do', 'lead_finish_link', '{"id":"%s"}')$$, test.id('lead:el-web')), 'not sent');

-- ---- a lead nobody takes
insert into app.lead (id, name, email, form, source, created_at) values (test.id('lead:el-wait'), 'Wanda Waits', 'el-wait@example.test', 'contact', 'website', now() - interval '3 hours');
select app.job_request_waiting();
select app.job_request_waiting();
select test.eq('the alert comes once at first', (select waiting_alerts from app.lead where id = test.id('lead:el-wait')), 1);
update app.lead set waiting_alert_at = now() - interval '61 minutes' where id = test.id('lead:el-wait');
select app.job_request_waiting();
select test.eq('and again an hour later', (select waiting_alerts from app.lead where id = test.id('lead:el-wait')), 2);
select test.ok('then Admins hear it too', exists (select 1 from app.alert where staff_id = test.id('staff:ja') and code = 'staff_request_waiting' and url = '/staff/leads/' || test.id('lead:el-wait')));
update app.lead set waiting_alert_at = now() - interval '61 minutes', owner_id = test.id('staff:js') where id = test.id('lead:el-wait');
select app.job_request_waiting();
select test.eq('not once somebody has it', (select waiting_alerts from app.lead where id = test.id('lead:el-wait')), 2);

-- ---- signed, deposit not paid
select pg_temp.sv('submit_quote_request', '{"service":"gutter-cleaning","email":"el-dep@example.test","name":"Dee Deposit","city":"Ajax"}');
create temp table el_q as select (pg_temp.d('js', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where email = 'el-dep@example.test'))) ->> 'id')::uuid as id;
select pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', (select id from el_q), 'lines', '[{"label":"Gutter cleaning","unit":"1000"}]'::jsonb));
select pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', (select id from el_q)));
update public.cleanguys_quotes set signed_at = now() - interval '2 hours' where id = (select id from el_q);
select app.job_quote_followups();
select test.eq('not two hours after signing', pg_temp.sent('client_deposit_waiting', 'el-dep@example.test'), 0);
update public.cleanguys_quotes set signed_at = now() - interval '21 hours' where id = (select id from el_q);
select app.job_quote_followups(); select app.job_quote_followups();
select test.eq('the next day, once', pg_temp.sent('client_deposit_waiting', 'el-dep@example.test'), 1);

-- ---- the visit: who comes and where, the reminder after a move on the same day, and the morning
create temp table el_job as select pg_temp.booked('el-job@example.test', 5) as id;
update public.cleanguys_jobs set service_address = '{"line1":"12 Sample Street","city":"Ajax"}', fleet_id = (select id from public.cleanguys_fleets where owner_email = 'el1@example.test'), scheduled_date = pg_temp.today() + 5,
  scheduled_time_start = '09:00', scheduled_time_end = '11:00', status = 'assigned' where id = (select id from el_job);
update public.cleanguys_jobs set scheduled_time_start = '10:00', scheduled_time_end = '12:00' where id = (select id from el_job);
select test.eq('another time on the same day keeps its one reminder', (select count(*)::integer from app.notification_outbox where template = 'client_job_reminder' and to_address = 'el-job@example.test' and status = 'queued'), 1);
select test.ok('it says who comes and where', (select vars ->> 'crew' = 'Crew el1' and vars ->> 'address' = '12 Sample Street, Ajax' from app.notification_outbox where template = 'client_job_reminder' and to_address = 'el-job@example.test' and status = 'queued'));
select app.job_today_reminders(pg_temp.at(pg_temp.today() + 4, '07:10')), app.job_today_reminders(pg_temp.at(pg_temp.today() + 5, '06:50')), app.job_today_reminders(pg_temp.at(pg_temp.today() + 5, '10:10'));
select test.eq('not the day before, not too early, not too late', pg_temp.sent('client_job_today', 'el-job@example.test'), 0);
select app.job_today_reminders(pg_temp.at(pg_temp.today() + 5, '07:10')); select app.job_today_reminders(pg_temp.at(pg_temp.today() + 5, '07:25'));
select test.eq('on the morning of the visit, once', pg_temp.sent('client_job_today', 'el-job@example.test'), 1);
select pg_temp.set('job_today_hour', '0');
delete from app.notification_outbox where template = 'client_job_today';
select app.job_today_reminders(pg_temp.at(pg_temp.today() + 5, '00:10'));
select test.eq('0 turns it off', pg_temp.sent('client_job_today', 'el-job@example.test'), 0);
select pg_temp.set('job_today_hour', '7');

-- ---- a new date we ask for
create function pg_temp.ask(p_days integer) returns uuid language sql as $$ select (pg_temp.d('jd', 'staff_do', 'job_date_propose', jsonb_build_object('job_id', (select id from el_job), 'date', pg_temp.today() + p_days, 'note', 'Rain is on the way.')) ->> 'id')::uuid $$;
-- a working day of this crew, whatever day the tests run
create temp table el_days as select array_agg(d order by d) as d from generate_series(6, 20) d where app.crew_conflict((select id from public.cleanguys_fleets where owner_email = 'el1@example.test'), pg_temp.today() + d, '10:00', '12:00') is null;
select test.throws('Sales do not move jobs', format($$select pg_temp.d('js', 'staff_do', 'job_date_propose', '{"job_id":"%s","date":"%s"}')$$, (select id from el_job), pg_temp.today() + (select d[1] from el_days)), 'Your role does not include this');
create temp table el_open as select pg_temp.booked('el-open@example.test', 9) as id;
update public.cleanguys_jobs set scheduled_date = null where id = (select id from el_open);
select test.throws('a job with no day is not asked about', format($$select pg_temp.d('jd', 'staff_do', 'job_date_propose', '{"job_id":"%s","date":"%s"}')$$, (select id from el_open), pg_temp.today() + 8), 'no day yet');
create temp table el_p as select pg_temp.ask((select d[1] from el_days)) as id;
select test.eq('the client gets the question', pg_temp.sent('client_date_proposed', 'el-job@example.test'), 1);
select test.ok('the job has not moved', (select scheduled_date = pg_temp.today() + 5 from public.cleanguys_jobs where id = (select id from el_job)));
select test.ok('the client sees it on the job page', (select (app.client_job(jsonb_build_object('email', 'el-job@example.test', 'id', (select id from el_job))) -> 'proposal' ->> 'id')::uuid = (select id from el_p)));
select test.throws('nobody else answers it', format($$select public.server('job_date_answer', '{"email":"el-new@example.test","job_id":"%s","id":"%s","accept":true}')$$, (select id from el_job), (select id from el_p)), 'not found');
select app.job_date_watch();
select test.eq('no reminder at once', pg_temp.sent('client_date_reminder', 'el-job@example.test'), 0);
update app.date_proposal set created_at = now() - interval '25 hours', ends_at = now() + interval '47 hours' where id = (select id from el_p);
select app.job_date_watch(); select app.job_date_watch();
select test.eq('one reminder after a day', pg_temp.sent('client_date_reminder', 'el-job@example.test'), 1);
update app.date_proposal set ends_at = now() - interval '1 minute' where id = (select id from el_p);
select test.throws('too late to answer', format($$select public.server('job_date_answer', '{"email":"el-job@example.test","job_id":"%s","id":"%s","accept":true}')$$, (select id from el_job), (select id from el_p)), 'closed');
select set_config('el.night', '1', false);
select app.job_date_watch();
select test.ok('at night nobody is written to, and it waits', pg_temp.sent('client_date_expired', 'el-job@example.test') = 0 and (select status = 'waiting' from app.date_proposal where id = (select id from el_p)));
select set_config('el.night', '', false);
select app.job_date_watch(); select app.job_date_watch();
select test.eq('it closes with one email', pg_temp.sent('client_date_expired', 'el-job@example.test'), 1);
select test.ok('and Dispatch has a To do to call', exists (select 1 from app.todo where job_id = (select id from el_job) and title like 'Agree a day%' and done_at is null));
-- a yes, but the crew took another job that day since we asked
update el_p set id = pg_temp.ask((select d[1] from el_days));
insert into app.crew_time_off (fleet_id, from_day, to_day, reason) select id, pg_temp.today() + (select d[1] from el_days), pg_temp.today() + (select d[1] from el_days), 'el test' from public.cleanguys_fleets where owner_email = 'el1@example.test';
delete from app.todo where job_id = (select id from el_job) and title like 'Agree a day%';
select test.eq('a yes to a day the crew lost is no move', public.server('job_date_answer', jsonb_build_object('email', 'el-job@example.test', 'job_id', (select id from el_job), 'id', (select id from el_p), 'accept', true)) ->> 'status', 'clash');
select test.ok('the visit stays, the client hears we call, Dispatch has the To do', (select scheduled_date = pg_temp.today() + 5 from public.cleanguys_jobs where id = (select id from el_job))
  and exists (select 1 from app.notification_outbox where template = 'client_date_expired' and to_address = 'el-job@example.test' and vars ->> 'taken' = 'true')
  and exists (select 1 from app.todo where job_id = (select id from el_job) and title like 'Agree a day%' and detail like '%no longer available%' and done_at is null));
delete from app.crew_time_off where reason = 'el test';
-- no, then yes
update el_p set id = pg_temp.ask((select d[1] from el_days));
select public.server('job_date_answer', jsonb_build_object('email', 'el-job@example.test', 'job_id', (select id from el_job), 'id', (select id from el_p), 'accept', false, 'note', 'Any Friday'));
select test.ok('a no leaves the day', (select scheduled_date = pg_temp.today() + 5 from public.cleanguys_jobs where id = (select id from el_job)));
update el_p set id = pg_temp.ask((select d[2] from el_days));
select public.server('job_date_answer', jsonb_build_object('email', 'el-job@example.test', 'job_id', (select id from el_job), 'id', (select id from el_p), 'accept', true));
select test.ok('a yes moves it', (select scheduled_date = pg_temp.today() + (select d[2] from el_days) from public.cleanguys_jobs where id = (select id from el_job)));
select test.eq('the crew company hears the new day', pg_temp.sent('subcontractor_job_moved', 'el1@example.test'), 1);
select test.ok('it is not one of the client''s own moves', (select from_us and status = 'approved' from app.job_change where job_id = (select id from el_job)) and not exists (select 1 from app.todo where job_id = (select id from el_job) and kind = 'job_change' and done_at is null));
select test.throws('an answer counts once', format($$select public.server('job_date_answer', '{"email":"el-job@example.test","job_id":"%s","id":"%s","accept":false}')$$, (select id from el_job), (select id from el_p)), 'closed');
-- the client asks a day of their own: ours closes
select pg_temp.ask((select d[3] from el_days));
select public.server('job_change_ask', jsonb_build_object('email', 'el-job@example.test', 'job_id', (select id from el_job), 'kind', 'reschedule', 'date', pg_temp.today() + 30, 'anyway', '1'));
select test.ok('a day of their own closes ours', not exists (select 1 from app.date_proposal where job_id = (select id from el_job) and status = 'waiting'));
select test.throws('and is answered first', $$select pg_temp.ask(20)$$, 'Answer that first');
-- their day passes with no answer
update app.job_change set created_at = now() - interval '5 hours' where job_id = (select id from el_job) and status = 'waiting';
select app.job_date_watch(); select app.job_date_watch();
select test.ok('Dispatch hears it once more after four hours', (select count(*) = 1 from app.alert where staff_id = test.id('staff:jd') and title like '%still waits for an answer' and url = '/staff/jobs/' || (select id from el_job)));
update app.job_change set new_date = pg_temp.today() - 1 where job_id = (select id from el_job) and status = 'waiting';
select set_config('el.night', '1', false);
select app.job_date_watch();
select test.eq('not at night', pg_temp.sent('client_change_expired', 'el-job@example.test'), 0);
select set_config('el.night', '', false);
select app.job_date_watch(); select app.job_date_watch();
select test.eq('a day that passed is closed with a word', pg_temp.sent('client_change_expired', 'el-job@example.test'), 1);

-- ---- the week of a crew company
create temp table el_mon as select (date_trunc('week', now() at time zone 'America/Toronto')::date + 7 * (1 + (pg_temp.today() + (select d[2] from el_days) - date_trunc('week', now() at time zone 'America/Toronto')::date) / 7 - 1)) as d;
select app.job_crew_week(pg_temp.at((select d from el_mon) + 1, '09:30')), app.job_crew_week(pg_temp.at((select d from el_mon), '07:30'));
select test.eq('not on another day, not before nine', pg_temp.sent('subcontractor_week', 'el1@example.test'), 0);
select app.job_crew_week(pg_temp.at((select d from el_mon), '09:30')); select app.job_crew_week(pg_temp.at((select d from el_mon), '10:00'));
select test.eq('Monday morning, once', pg_temp.sent('subcontractor_week', 'el1@example.test'), 1);
select test.eq('with the job ahead', (select vars ->> 'ahead' from app.notification_outbox where template = 'subcontractor_week' and to_address = 'el1@example.test'), '1');
select pg_temp.company('el2');
select pg_temp.set('crew_week_on', 'false');
select app.job_crew_week(pg_temp.at((select d from el_mon) + 7, '09:30'));
select test.eq('the switch stops it', pg_temp.sent('subcontractor_week', 'el1@example.test'), 1);
select pg_temp.set('crew_week_on', 'true');
select test.eq('a company with nothing to say gets nothing', pg_temp.sent('subcontractor_week', 'el2@example.test'), 0);

-- ---- a change of the terms
select test.throws('only an Admin announces it', format($$select pg_temp.d('jd', 'admin_do', 'sub_terms_announce', '{"title":"Photos","detail":"Photos within one day.","effective_on":"%s"}')$$, pg_temp.today() + 14), 'for administrators');
select test.throws('with fourteen days of notice', format($$select pg_temp.d('ja', 'admin_do', 'sub_terms_announce', '{"title":"Photos","detail":"Photos within one day.","effective_on":"%s"}')$$, pg_temp.today() + 13), 'time to read');
select pg_temp.d('ja', 'admin_do', 'sub_terms_announce', jsonb_build_object('title', 'Photos within a day', 'detail', 'Send the photos of a job within one day.', 'effective_on', pg_temp.today() + 14));
select test.eq('each company is told once', pg_temp.sent('subcontractor_terms_change', 'el1@example.test') + pg_temp.sent('subcontractor_terms_change', 'el2@example.test'), 2);
select test.throws('the same change is announced once', format($$select pg_temp.d('ja', 'admin_do', 'sub_terms_announce', '{"title":"Photos within a day","detail":"Send the photos of a job within one day.","effective_on":"%s"}')$$, pg_temp.today() + 14), 'already');
select pg_temp.d('ja', 'admin_do', 'sub_terms_cancel', jsonb_build_object('id', (select id from app.sub_terms_notice where title = 'Photos within a day')));
select test.eq('and hears when it is off', pg_temp.sent('subcontractor_terms_cancelled', 'el1@example.test'), 1);

-- ---- the fee of a partner site: its own, or the standard one
insert into app.sub_site (fleet_id, slug, brand_name, fee_bps) select id, 'el-one', 'El One', null from public.cleanguys_fleets where owner_email = 'el1@example.test'
  union all select id, 'el-two', 'El Two', 800 from public.cleanguys_fleets where owner_email = 'el2@example.test';
create temp table el_fee as select value #>> '{}' as v from app.settings where key = 'wl_platform_fee_pct';
select pg_temp.d('ja', 'admin_do', 'setting_set', jsonb_build_object('key', 'wl_platform_fee_pct', 'value', (select v::integer from el_fee)));
select test.eq('the same fee again tells nobody', pg_temp.sent('subcontractor_fee_change', 'el1@example.test'), 0);
select pg_temp.d('ja', 'admin_do', 'setting_set', jsonb_build_object('key', 'wl_platform_fee_pct', 'value', (select v::integer + 2 from el_fee)));
select test.eq('a new standard fee is told to a site without its own, with both figures', (select vars ->> 'was' || ' ' || (vars ->> 'fee') from app.notification_outbox where template = 'subcontractor_fee_change' and to_address = 'el1@example.test'), (select v || ' ' || (v::integer + 2) from el_fee));
select test.eq('and not to one with a fee of its own', pg_temp.sent('subcontractor_fee_change', 'el2@example.test'), 0);
select pg_temp.d('ja', 'admin_do', 'wl_site', jsonb_build_object('fleet_id', (select id from public.cleanguys_fleets where owner_email = 'el2@example.test'), 'fee_pct', '9'));
select test.eq('its own fee changed: told', pg_temp.sent('subcontractor_fee_change', 'el2@example.test'), 1);
select pg_temp.d('ja', 'admin_do', 'setting_set', jsonb_build_object('key', 'wl_platform_fee_pct', 'value', (select v::integer from el_fee)));
delete from app.sub_site where slug in ('el-one', 'el-two');

-- ---- book again: an offer email
update public.cleanguys_jobs set status = 'paid', scheduled_date = pg_temp.today() - 61 where id = (select id from el_job);
update app.job_change set status = 'withdrawn' where job_id = (select id from el_job);
update app.quote_request set created_at = now() - interval '70 days' where email = 'el-job@example.test';
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('el-job@example.test', 'cleanguys', 'email', 'granted', 'express');
create temp table el_was as select key, value from app.settings where key in ('marketing_on', 'mailing_address');
select pg_temp.set('marketing_on', 'false'), pg_temp.set('mailing_address', '"1 Test Street"');
select app.job_book_again();
select test.eq('off while offer emails are off', pg_temp.sent('client_book_again', 'el-job@example.test'), 0);
select pg_temp.set('marketing_on', 'true');
insert into app.sub_rating (job_id, fleet_id, by_kind, stars) select id, fleet_id, 'client', 2 from public.cleanguys_jobs where id = (select id from el_job);
select app.job_book_again();
select test.eq('not to somebody who was not happy', pg_temp.sent('client_book_again', 'el-job@example.test'), 0);
delete from app.sub_rating where job_id = (select id from el_job);
select app.job_book_again(); select app.job_book_again();
select test.eq('once to a happy client who agreed', pg_temp.sent('client_book_again', 'el-job@example.test'), 1);
select test.ok('with a way out', (select unsubscribe_url is not null from app.notification_outbox where template = 'client_book_again' and to_address = 'el-job@example.test'));
delete from app.notification_outbox where template = 'client_book_again';
insert into app.contact_consent (email, brand_id, channel, status, basis, at) values ('el-job@example.test', 'cleanguys', 'email', 'withdrawn', 'express', now() + interval '1 second');
select app.job_book_again();
select test.eq('not after they said stop', pg_temp.sent('client_book_again', 'el-job@example.test'), 0);
update app.settings s set value = w.value from el_was w where w.key = s.key;

-- ---- an email that does not arrive
insert into app.notification_outbox (to_address, category, template, vars, status, sent_at, message_id) values ('el-wait@example.test', 'transactional', 'client_message_received', '{}', 'sent', now(), 'el-m1');
update app.notification_outbox set status = 'sent', sent_at = now(), message_id = 'el-m2' where template = 'client_message_received' and to_address = 'el-msg@example.test';
-- the topic is shared: somebody we never wrote to, and a complaint about the email of another company to a person we both know
insert into app.lead (id, name, email, form, source, waiting_alert_at) values (test.id('lead:el-other'), 'Otto Other', 'el-other@example.test', 'contact', 'website', now());
select public.server('mail_event', '{"events":[{"kind":"bounce","email":"el-other@example.test","message_id":"not-ours"},{"kind":"complaint","email":"el-msg@example.test","message_id":"not-ours"}]}');
select test.ok('an email of another company changes nothing here', app.email_may_send('el-other@example.test', 'transactional') and app.email_may_send('el-msg@example.test', 'transactional')
  and not exists (select 1 from app.todo where kind = 'mail_undelivered' and lead_id = test.id('lead:el-other'))
  and not exists (select 1 from jsonb_array_elements(pg_temp.d('ja', 'admin_read', 'logs') -> 'undelivered') u where u ->> 'address' in ('el-other@example.test', 'el-msg@example.test')));
select public.server('mail_event', '{"events":[{"kind":"bounce","email":"EL-wait@example.test","message_id":"el-m1"},{"kind":"bounce","email":"el-wait@example.test","message_id":"el-m1"},{"kind":"complaint","email":"el-msg@example.test","message_id":"el-m2"},{"kind":"open","email":"el1@example.test","message_id":"el-m1"}]}');
select test.eq('a bounce stops email and opens one To do for Sales', (select count(*)::integer from app.todo where kind = 'mail_undelivered' and lead_id = test.id('lead:el-wait') and role = 'sales' and done_at is null), 1);
select test.ok('a complaint stops email and asks nobody to chase', not app.email_may_send('el-msg@example.test', 'transactional') and not exists (select 1 from app.todo t join app.lead l on l.id = t.lead_id where t.kind = 'mail_undelivered' and l.email = 'el-msg@example.test'));
select test.ok('anything else changes nothing', app.email_may_send('el1@example.test', 'transactional'));
select test.ok('the Admin sees both', (select count(*) = 2 from jsonb_array_elements(pg_temp.d('ja', 'admin_read', 'logs') -> 'undelivered') u where u ->> 'address' in ('el-wait@example.test', 'el-msg@example.test')));
select pg_temp.d('ja', 'admin_do', 'email_allow', '{"address":"el-wait@example.test"}');
select test.ok('an address that bounced can be allowed again', app.email_may_send('el-wait@example.test', 'transactional'));
select test.throws('one that complained cannot', $$select pg_temp.d('ja', 'admin_do', 'email_allow', '{"address":"el-msg@example.test"}')$$, 'bounced');
insert into app.notification_outbox (to_address, category, template, vars, status, sent_at, message_id) values ('js@example.test', 'staff', 'staff_request_waiting', '{}', 'sent', now(), 'el-m3');
select public.server('mail_event', '{"events":[{"kind":"bounce","email":"js@example.test","message_id":"el-m3"}]}');
select test.ok('the address of a member of staff goes to an Admin', exists (select 1 from app.todo where kind = 'mail_undelivered' and role = 'admin' and done_at is null));
create function pg_temp.fail(p_error text) returns void language sql as $$ select public.server('outbox_result', jsonb_build_object('outcomes', (select jsonb_agg(jsonb_build_object('id', id, 'status', 'failed', 'error', p_error)) from app.notification_outbox
  where template = 'client_deposit_waiting' and to_address = 'el-dep@example.test' or template = 'client_continue_request' and to_address = 'el-un@example.test'))) $$;
create function pg_temp.chase() returns integer language sql as $$ select count(*)::integer from app.todo t join app.lead l on l.id = t.lead_id where t.kind = 'mail_undelivered' and l.email in ('el-dep@example.test', 'el-un@example.test') $$;
select pg_temp.fail('SES 400 MessageRejected: Email address is not verified.'), pg_temp.fail('SES 403 AccountSuspendedException: paused');
select test.eq('a reason of our own asks nobody for another address', pg_temp.chase(), 0);
select test.eq('it is one To do for the Admins, however many people', (select count(*)::integer from app.todo where kind = 'mail_failed' and role = 'admin' and done_at is null), 1);
select pg_temp.fail('SES 400 BadRequestException: Missing final ''@domain''');
select test.eq('an address that is wrong does', pg_temp.chase(), 2);

create or replace function app.hour_between(p_from integer, p_until integer) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$ select extract(hour from now() at time zone 'America/Toronto') between p_from and p_until $$;
revoke all on function app.hour_between(integer, integer) from public, anon, authenticated, service_role;
