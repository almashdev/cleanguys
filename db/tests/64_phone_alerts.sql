select test.suite('64 phone alerts');
-- 0070: a client's phones get an alert for each transactional client email; a crew company's phones for each portal notice.
-- The night rest (0188) is off here, so the test reads the same at any hour; 99_zzzzzzzzzzzz_quiet_and_on_time.sql tests it.
-- Titles never carry a name, address, job number or amount.
update app.settings set value = '8' where key = 'push_quiet_from';
create function pg_temp.sha(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
insert into public.cleanguys_fleets (id, slug, name, owner_email, status) values (test.id('fleet:pa'), 'pa-crew', 'Phone Crew', 'pa-crew@example.test', 'active');
insert into app.sub_session (token_sha256, fleet_id, expires_at) values (pg_temp.sha('pa-crew'), test.id('fleet:pa'), now() + interval '1 day');

select test.eq('a client phone registers', public.server('push_register', jsonb_build_object('kind', 'client', 'email', 'Pat@Example.test', 'token', repeat('c', 40), 'platform', 'ios', 'device', 'iPhone')) ->> 'ok', 'true');
select test.eq('and is kept by lower case email', (select email from app.push_device where token = repeat('c', 40)), 'pat@example.test');
select test.eq('a crew phone registers by its session', public.server('push_register', jsonb_build_object('kind', 'crew', 'session', pg_temp.sha('pa-crew'), 'token', repeat('d', 40), 'platform', 'android')) ->> 'ok', 'true');
select test.throws('a crew phone without a valid session is refused', $$select public.server('push_register', jsonb_build_object('kind', 'crew', 'session', 'nope', 'token', repeat('e', 40), 'platform', 'ios'))$$, 'ign');
select test.throws('a short token is refused', $$select public.server('push_register', jsonb_build_object('kind', 'client', 'email', 'a@example.test', 'token', 'short', 'platform', 'ios'))$$, 'could not be set up');
select test.throws('a client phone needs the email', $$select public.server('push_register', jsonb_build_object('kind', 'client', 'token', repeat('f', 40), 'platform', 'ios'))$$, 'Sign in');

select app.notify('client_request_received', 'pat@example.test', '{}', 'pa:1');
select test.eq('a client notice queues a phone alert titled with its label', (select payload ->> 'title' from app.push_outbox where token = repeat('c', 40)), 'We got your quote request');
select test.eq('the body is a fixed line', (select payload ->> 'body' from app.push_outbox where token = repeat('c', 40)), 'Open CleanGuys to see it.');
select app.notify('client_continue_request', 'pat@example.test', '{}', 'pa:2');
select app.notify('staff_quote_request_new', 'pat@example.test', '{}', 'pa:3');
select app.notify('account_security_notice', 'pat@example.test', '{}', 'pa:4');
select test.eq('continue, staff and account emails are not phone alerts', (select count(*) from app.push_outbox where token = repeat('c', 40)), 1::bigint);
select app.notify('client_request_received', 'pat@example.test', '{"request_url": "https://cleanguys.example.test/my-request/tok-1?utm=x"}', 'pa:4b');
select test.eq('the alert opens the request it is about (0227)', (select payload ->> 'url' from app.push_outbox where token = repeat('c', 40) order by id desc limit 1), '/my-request/tok-1');
delete from app.push_outbox where id = (select max(id) from app.push_outbox where token = repeat('c', 40));
select app.notify('client_request_received', 'someone-else@example.test', '{}', 'pa:5');
select test.eq('another client''s email does not reach this phone', (select count(*) from app.push_outbox), 1::bigint);

select app.sub_tell(test.id('fleet:pa'), 'subcontractor_payout_sent', 'Payout sent: $123.00 for job CG-1001', '/earnings');
select test.eq('a crew notice queues a phone alert with a fixed title', (select payload ->> 'title' from app.push_outbox where token = repeat('d', 40)), 'A payout was sent');
select test.ok('no amount or job number is in it', (select payload::text !~ '123|CG-1001' from app.push_outbox where token = repeat('d', 40)));
select app.sub_tell(test.id('fleet:pa'), 'subcontractor_quality_flag', 'Private words', '/x');
select test.eq('an unknown kind gets the plain title', (select payload ->> 'title' from app.push_outbox where token = repeat('d', 40) order by id desc limit 1), 'An update from CleanGuys');

select test.eq('the sender is handed the due alerts', jsonb_array_length(public.server('push_due', '{"limit": 10}') -> 'rows'), 3);
select test.eq('and not handed them again at once', jsonb_array_length(public.server('push_due', '{"limit": 10}') -> 'rows'), 0);
select public.server('push_result', jsonb_build_object('results', (select jsonb_agg(jsonb_build_object('id', id, 'outcome', 'sent')) from app.push_outbox where token = repeat('c', 40))));
select test.eq('sent is recorded', (select status from app.push_outbox where token = repeat('c', 40)), 'sent');
select test.ok('the phone remembers the send', (select last_sent_at is not null from app.push_device where token = repeat('c', 40)));
select public.server('push_result', jsonb_build_object('results', jsonb_build_array(jsonb_build_object('id', (select min(id) from app.push_outbox where token = repeat('d', 40)), 'outcome', 'gone'))));
select test.eq('a removed app forgets its phone', (select count(*) from app.push_device where token = repeat('d', 40)), 0::bigint);

select test.eq('the test alert reaches the client''s phone', public.server('push_test', jsonb_build_object('kind', 'client', 'email', 'pat@example.test')) ->> 'n', '1');
select test.eq('turning alerts off removes the phone', public.server('push_remove', jsonb_build_object('kind', 'client', 'email', 'pat@example.test', 'token', repeat('c', 40))) ->> 'n', '1');
select test.eq('and nothing more is queued for it', (select count(*) from app.push_device where email = 'pat@example.test'), 0::bigint);

-- 0143: an alert waits for its email's time, goes when the email is called back, opens the job, and has a title of its own
select public.server('push_register', jsonb_build_object('kind', 'client', 'email', 'wait@example.test', 'token', repeat('w', 40), 'platform', 'ios'));
insert into public.cleanguys_jobs (id, job_number, customer_email, service_type, service_address, status) values (test.id('job:pa'), 'CG-J-990143', 'wait@example.test', 'window_cleaning', '{}', 'scheduled');
delete from app.push_outbox where token = repeat('w', 40);
select app.notify('client_job_reminder', 'wait@example.test', '{}', 'client_job_reminder:' || test.id('job:pa') || ':x', now() + interval '2 days');
select test.ok('a reminder''s alert waits for its time', (select send_after > now() + interval '1 day' from app.push_outbox where token = repeat('w', 40)));
select test.eq('and opens the job', (select payload ->> 'url' from app.push_outbox where token = repeat('w', 40)), '/account/jobs/' || test.id('job:pa'));
update app.push_outbox set created_at = now() - interval '20 days' where token = repeat('w', 40);
select public.server('push_result', '{"results": []}');
select test.eq('a reminder queued three weeks ahead is still there', (select count(*) from app.push_outbox where token = repeat('w', 40)), 1::bigint);
update app.notification_outbox set status = 'suppressed' where dedupe_key = 'client_job_reminder:' || test.id('job:pa') || ':x';
select test.eq('a reminder called back takes its alert with it', (select count(*) from app.push_outbox where token = repeat('w', 40)), 0::bigint);
select app.notify('client_job_started', 'wait@example.test', '{}', 'client_job_started:' || test.id('job:none'));
select test.eq('a job that is not the client''s own opens the account', (select payload ->> 'url' from app.push_outbox where token = repeat('w', 40)), '/account');
select test.eq('every crew email has an alert title of its own', (select string_agg(code, ', ') from app.notification_catalogue where audience = 'crew' and app.push_title(code) = 'An update from CleanGuys'
  and code not in ('crew_company_approved', 'subcontractor_application_received', 'subcontractor_application_declined', 'subcontractor_referral_invite', 'subcontractor_quality_flag')), null);
select test.ok('no crew notice says /subcontractor twice', (select bool_and(pg_get_functiondef(p.oid) !~ 'app\.sub_tell\([^;]*''/subcontractor') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prokind = 'f'));
select app.notify('client_job_reminder', 'wait@example.test', '{}', 'client_job_reminder:' || test.id('job:pa') || ':y', now() + interval '2 days');
select public.server('push_register', jsonb_build_object('kind', 'client', 'email', 'next@example.test', 'token', repeat('w', 40), 'platform', 'ios'));
select test.eq('a phone that changes hands leaves the waiting alerts of the one before behind', (select count(*) from app.push_outbox where token = repeat('w', 40) and status = 'queued'), 0::bigint);
update app.settings set value = '22' where key = 'push_quiet_from';
