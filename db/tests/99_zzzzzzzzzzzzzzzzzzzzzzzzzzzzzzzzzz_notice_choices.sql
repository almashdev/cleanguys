-- 0240: what each client and crew company gets, by kind. The outbox itself obeys; money, agreements, bookings and sign-in always come.
set timezone to 'America/Toronto';
select test.suite('notice choices');
\ir _jobs.psql
create temp table c as select pg_temp.company('nc1') one, pg_temp.company('nc2') two;
select test.eq('an email to a company is not one to a client', (select string_agg(code, ' ') from app.notification_catalogue where code like 'subcontractor\_%' and audience <> 'crew'), null);
update app.settings set value = '0' where key in ('push_quiet_from', 'push_quiet_until');   -- phone alerts at any hour of the run
select pg_temp.booked('ncc@example.test', 9);
create function pg_temp.row(p_list jsonb, p_kind text) returns jsonb language sql as $$ select x from jsonb_array_elements(p_list) x where x ->> 'kind' = p_kind $$;
create function pg_temp.mine() returns jsonb language sql as $$ select pg_temp.sv('client_notices', '{"email":"NCC@example.test"}') $$;
create function pg_temp.crew(p_tag text) returns jsonb language sql as $$ select pg_temp.sv('crew_notices', jsonb_build_object('session', pg_temp.sha('s-' || p_tag))) $$;
create function pg_temp.save(p text) returns jsonb language sql as $$ select pg_temp.sv('client_notices_save', jsonb_build_object('email', 'ncc@example.test', 'choices', p::jsonb)) -> 'choices' $$;
create function pg_temp.csave(p_tag text, p text) returns jsonb language sql as $$ select pg_temp.sv('crew_notices_save', jsonb_build_object('session', pg_temp.sha('s-' || p_tag), 'choices', p::jsonb)) -> 'choices' $$;
create function pg_temp.mail(p_code text, p_to text, p_key text) returns text language plpgsql as $$
begin
  perform app.notify(p_code, p_to, jsonb_build_object('title', 'T ' || p_key, 'job_number', 'CG-J-0', 'url', '/subcontractor/jobs'), 'nc:' || p_key);
  return (select status || coalesce(' ' || last_error, '') from app.notification_outbox where dedupe_key = 'nc:' || p_key);
end $$;

select test.eq('a client sees the three kinds and offers', (select string_agg(x ->> 'kind', ',') from jsonb_array_elements(pg_temp.mine()) x), 'visits,reminders,after,offers');
select test.eq('a crew sees its four kinds', (select string_agg(x ->> 'kind', ',') from jsonb_array_elements(pg_temp.crew('nc1')) x), 'crew_offers,crew_jobs,crew_site,crew_week');
select test.ok('with no choice everything comes', not exists (select 1 from jsonb_array_elements(pg_temp.mine() || pg_temp.crew('nc1')) x where x ->> 'kind' <> 'offers' and (x ->> 'email' <> 'now' or x ->> 'text' = 'false' or x ->> 'push' = 'false')));
select test.eq('an email leaves as before', pg_temp.mail('client_job_reminder', 'ncc@example.test', 'a1'), 'queued');
select test.ok('every code that always comes has no kind: money, agreements, bookings, sign-in', not exists (select 1 from app.notification_catalogue where kind is not null and (code ~ 'payment|invoice|balance|refund|deposit|agreement|booking_confirmed|payout|document|account|charge|etransfer' or audience not in ('client', 'crew'))));

-- refusals, in plain words
select test.throws('a notice about money cannot be chosen', $$select pg_temp.save('[{"kind":"payments","email":"off"}]')$$, 'always comes');
select test.throws('a crew kind is not a client kind', $$select pg_temp.save('[{"kind":"crew_offers","email":"off"}]')$$, 'always comes');
select test.throws('the day of a visit cannot wait for the daily email', $$select pg_temp.save('[{"kind":"visits","email":"day"}]')$$, 'Choose how the emails about "Your visit" come.');
select test.throws('changes to a crew''s jobs always come by email', $$select pg_temp.csave('nc1', '[{"kind":"crew_jobs","email":"off"}]')$$, 'always comes. You can turn its texts');
select test.throws('nothing chosen', $$select pg_temp.save('[]')$$, 'Nothing was chosen');
select test.throws('a crew without a session', $$select pg_temp.sv('crew_notices', '{"session":"nope"}')$$, 'ign');
select test.throws('a client without an address', $$select pg_temp.sv('client_notices', '{}')$$, 'Sign in again');
select test.throws('an address that is no crew', $$select pg_temp.sv('crew_notices', '{"crew_email":"ncc@example.test"}')$$, 'Sign in again');

-- off
select pg_temp.save('[{"kind":"visits","email":"off","text":false,"push":true},{"kind":"after","email":"day"}]');
select test.eq('what was chosen is shown again', pg_temp.row(pg_temp.mine(), 'visits') ->> 'email' || (pg_temp.row(pg_temp.mine(), 'visits') ->> 'text') || (pg_temp.row(pg_temp.mine(), 'after') ->> 'email'), 'offfalseday');
select test.eq('one that already waits stops too', (select status from app.notification_outbox where dedupe_key = 'nc:a1'), 'suppressed');
select test.eq('the outbox holds the next one back', pg_temp.mail('client_job_today', 'ncc@example.test', 'a2'), 'suppressed their choice: off');
select test.eq('another client still gets it', pg_temp.mail('client_job_today', 'ncc-other@example.test', 'a3'), 'queued');
select test.eq('a receipt comes all the same', pg_temp.mail('client_payment_receipt', 'ncc@example.test', 'a4'), 'queued');
select test.eq('a new day for the visit comes all the same', pg_temp.mail('client_date_proposed', 'ncc@example.test', 'a5'), 'queued');
insert into app.text_outbox (to_phone, template, outbox_id) select '+15550100171', 'client_job_en_route', id from app.notification_outbox where dedupe_key = 'nc:a2';
insert into app.text_outbox (to_phone, template, outbox_id) select '+15550100171', 'client_payment_failed', id from app.notification_outbox where dedupe_key = 'nc:a4';
select test.eq('its text is not sent, the one about a card is', (select string_agg(status, ',' order by template) from app.text_outbox where outbox_id in (select id from app.notification_outbox where dedupe_key in ('nc:a2', 'nc:a4'))), 'dropped,queued');
select public.server('push_register', jsonb_build_object('kind', 'client', 'email', 'ncc@example.test', 'token', repeat('n', 40), 'platform', 'ios', 'device', 'iPhone'));
select pg_temp.mail('client_job_started', 'ncc@example.test', 'a6');
select test.eq('the phone alert is its own choice: it still comes', (select count(*) from app.push_outbox where token = repeat('n', 40) and payload ->> 'code' = 'client_job_started'), 1::bigint);
select pg_temp.save('[{"kind":"visits","push":false}]');
select pg_temp.mail('client_job_completed', 'ncc@example.test', 'a7');
select test.eq('until it is switched off', (select count(*) from app.push_outbox where token = repeat('n', 40) and payload ->> 'code' = 'client_job_completed'), 0::bigint);
select test.ok('the account still lists what was switched off', (pg_temp.sv('client_account', '{"email":"ncc@example.test"}') -> 'updates')::text ~ 'today');

-- one email a day
select test.eq('it waits for the one email', pg_temp.mail('client_review_request', 'ncc@example.test', 'b1'), 'suppressed their choice: day');
select pg_temp.csave('nc1', '[{"kind":"crew_site","email":"day"},{"kind":"crew_offers","email":"off","text":false}]');
select pg_temp.mail('subcontractor_new_lead', 'nc1@example.test', 'b2'), pg_temp.mail('subcontractor_site_booking', 'nc1@example.test', 'b3');
select test.eq('another crew is not touched', pg_temp.mail('subcontractor_new_lead', 'nc2@example.test', 'b4'), 'queued');
select test.eq('a payout notice comes all the same', pg_temp.mail('subcontractor_job_confirmed', 'nc1@example.test', 'b5'), 'queued');
create temp table t as select ((now() at time zone 'America/Toronto')::date + 1)::timestamp as day;
select test.eq('not before the hour', (app.job_notice_day((day + interval '16 hours') at time zone 'America/Toronto') ->> 'n'), '0') from t;
select test.ok('at the hour', (app.job_notice_day((day + interval '17 hours 10 minutes') at time zone 'America/Toronto') ->> 'n')::integer >= 2) from t;
select test.eq('one email with both', (select string_agg((vars ->> 'count') || ':' || jsonb_array_length(vars -> 'lines') || ':' || status, ',') from app.notification_outbox where to_address = 'nc1@example.test' and template = 'subcontractor_day_summary'), '2:2:queued');
select test.eq('and one for the client', (select count(*) from app.notification_outbox where to_address = 'ncc@example.test' and template = 'client_day_summary'), 1::bigint);
select test.eq('a second run sends nothing', (app.job_notice_day((day + interval '17 hours 40 minutes') at time zone 'America/Toronto') ->> 'n'), '0') from t;

-- offers are the same consent as the Unsubscribe link
select pg_temp.save('[{"kind":"offers","email":"now"}]');
select test.eq('offers on', pg_temp.row(pg_temp.mine(), 'offers') ->> 'email', 'now');
select pg_temp.save('[{"kind":"offers","email":"off"}]');
select test.ok('offers off: unsubscribed', not app.email_may_send('ncc@example.test', 'marketing') and pg_temp.row(pg_temp.mine(), 'offers') ->> 'email' = 'off');
select test.ok('every change is in the audit log, without the address', exists (select 1 from app.audit_log where action = 'notice_choices' and subject = md5('ncc@example.test')) and not exists (select 1 from app.audit_log where action = 'notice_choices' and (subject like '%@%' or detail::text like '%@%')));
select test.ok('the outbox says which mail may carry the link to the choices', (select bool_and(case x ->> 'template' when 'client_payment_receipt' then not coalesce((x ->> 'tunable')::boolean, false) when 'client_date_proposed' then not coalesce((x ->> 'tunable')::boolean, false) when 'subcontractor_new_lead' then (x ->> 'tunable')::boolean else true end) from jsonb_array_elements(pg_temp.sv('outbox_claim', '{"limit":500}') -> 'rows') x));
set role authenticated;
select test.throws('a browser reads none of it', 'select * from app.notice_choice', 'denied');
reset role;
