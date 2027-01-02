select test.suite('12 notifications');
select test.eq('the catalogue holds every email (11 of R1, 2 prize game, 9 job notices, 25 of R2, 25 of subcontractors, 4 of partner sites, 4 of own domains, 5 of Pro plans, 5 of scheduling, 2 of tips, 1 of the books, 14 of the release 48 port, 1 Admin daily summary, 1 review request, 1 company document, 1 data check client reminder, 1 chat answer, 1 birthday code, 1 missing photos, 2 for referral partners, 6 of gift cards, friends and seasons, 1 staff email to a lead, 3 near the start of a job, 1 holiday greeting, 5 of documents to sign, 1 next step of a company, 14 of emails and leads, 2 about e-Transfers, 1 problem during a job, 1 cancelled invoice, 2 about a saved card, 1 company statement, 2 about expenses, and no password reset)', (select count(*) from app.notification_catalogue), 157::bigint);
select test.ok('a queued message waits in the outbox with its template', (select app.notify('account_sign_in_link', 'Kim@Example.test', '{"link":"https://cleanguys.ca/continue?t=abc"}')) is not null);
select test.ok('the same message inside the repeat window is not queued twice', (select app.notify('account_sign_in_link', 'kim@example.test', '{"link":"https://cleanguys.ca/continue?t=abc"}')) is null);
select test.ok('one message per moment by its key', (select app.notify('client_request_received', 'kim@example.test', '{}', 'k:1')) is not null and (select app.notify('client_request_received', 'kim@example.test', '{}', 'k:1')) is null);
select app.suppress('bounced@example.test', 'bounce');
select test.ok('a suppressed address gets nothing', (select app.notify('account_sign_in_link', 'bounced@example.test', '{}')) is null);
select test.ok('a bad address gets nothing', (select app.notify('account_sign_in_link', 'nope', '{}')) is null);
select test.throws('an unknown code is an error', $$select app.notify('renter_welcome', 'a@example.test')$$, 'Unknown notification');
-- marketing waits for the mailing address and always carries an unsubscribe link
insert into app.notification_catalogue (code, audience, category, label, trigger) values ('client_test_offer', 'client', 'marketing', 'Test offer', 'Test only.');
select test.ok('marketing waits while there is no mailing address', (select app.notify('client_test_offer', 'mk@example.test')) is null);
update app.settings set value = '"1 Test Street, Toronto, ON"' where key = 'mailing_address';
select test.ok('the mailing address alone starts no offer email', (select app.notify('client_test_offer', 'mk@example.test')) is null);
update app.settings set value = 'true' where key = 'marketing_on';
select test.ok('marketing is queued once an Admin switches it on', (select app.notify('client_test_offer', 'mk@example.test')) is not null);
select test.ok('it carries a one-click unsubscribe link', (select unsubscribe_url ~ '/api/unsubscribe\?t=[0-9a-f-]{36}$' from app.notification_outbox where template = 'client_test_offer'));
select test.eq('unsubscribe works by token', public.server('unsubscribe', jsonb_build_object('token', (select token from app.unsubscribe_token where address = 'mk@example.test'))) ->> 'ok', 'true');
select test.eq('the address is suppressed', (select reason from app.email_suppression where address = 'mk@example.test'), 'unsubscribe');
select test.eq('consent is withdrawn for CleanGuys only', (select brand_id || ':' || status from app.contact_consent where email = 'mk@example.test' order by at desc limit 1), 'cleanguys:withdrawn');
select test.eq('waiting marketing mail is dropped', (select status from app.notification_outbox where template = 'client_test_offer'), 'suppressed');
select test.ok('an unsubscribed person still gets transactional mail', (select app.notify('client_request_received', 'mk@example.test', '{}', 'k:unsub')) is not null);
select test.ok('and gets no more marketing', (select app.notify('client_test_offer', 'mk@example.test', '{"n":2}')) is null);
select test.eq('account emails carry the account category', (select category from app.notification_outbox where template = 'account_sign_in_link' limit 1), 'account');
select test.lives('a marketing row may be sent by Amazon SES (kit 0.3.0: every email goes through SES, no Resend)', $$update app.notification_outbox set provider = 'ses', status = 'sent' where template = 'client_test_offer'$$);
select test.eq('a wrong token does nothing', public.server('unsubscribe', '{"token":"not-a-token"}') ->> 'ok', 'false');
-- the tick: claim, then write back
select app.notify('client_test_offer', 'mk2@example.test');
update app.settings set value = 'false' where key = 'marketing_on';
select test.ok('switched off again: a waiting offer email is not taken', not (public.server('outbox_claim', '{"limit": 200}') -> 'rows')::text like '%mk2@example.test%');
update app.notification_outbox set send_after = now() where status = 'queued';
delete from app.notification_outbox where to_address = 'mk2@example.test';
create temp table cl as select public.server('outbox_claim', '{"limit": 200}') as j;
select test.ok('due rows are claimed with their template and settings', (select jsonb_array_length(j -> 'rows') >= 2 and j -> 'settings' ? 'from_address' and j -> 'settings' ? 'transactional_fallback' from cl));
select test.ok('the tick is handed the bounced and the unsubscribed lists apart', (select j ? 'suppressed' and j -> 'unsubscribed' @> '["mk@example.test"]'::jsonb and not j -> 'suppressed' @> '["mk@example.test"]'::jsonb from cl));
select test.eq('claimed rows are held so a second run does not send them again', jsonb_array_length(public.server('outbox_claim', '{"limit": 200}') -> 'rows'), 0);
select public.server('outbox_result', jsonb_build_object('outcomes', jsonb_build_array(
  jsonb_build_object('id', (select j -> 'rows' -> 0 ->> 'id' from cl), 'status', 'sent', 'provider', 'ses', 'message_id', 'm-1'),
  jsonb_build_object('id', (select j -> 'rows' -> 1 ->> 'id' from cl), 'status', 'retry', 'retry_at', (extract(epoch from now() + interval '5 minutes') * 1000)::bigint, 'error', 'throttle'))));
select test.eq('a sent row is marked with its provider', (select status || ':' || provider from app.notification_outbox where id = (select (j -> 'rows' -> 0 ->> 'id')::uuid from cl)), 'sent:ses');
select test.eq('a retry stays queued with one attempt', (select status || ':' || attempts from app.notification_outbox where id = (select (j -> 'rows' -> 1 ->> 'id')::uuid from cl)), 'queued:1');
select test.eq('the day count feeds the cap', public.server('outbox_claim', '{}') ->> 'ses_used_today', '1');
-- three failures in a row tell the Admins once
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:adm2'), 'email', 'adm2@example.test', 'name', 'Adm Two', 'role', 'admin'));
select public.server('job_log', '{"runs":[{"name":"outbox","ok":false,"ms":5,"error":"TypeError"}]}');
select public.server('job_log', '{"runs":[{"name":"outbox","ok":false,"ms":5,"error":"TypeError"}]}');
select test.eq('two failures: nobody is told yet', (select count(*) from app.notification_outbox where template = 'staff_job_failed'), 0::bigint);
select public.server('job_log', '{"runs":[{"name":"outbox","ok":false,"ms":5,"error":"TypeError"}]}');
select test.ok('three failures in a row: the Admins are told', (select count(*) >= 1 from app.notification_outbox where template = 'staff_job_failed' and to_address = 'adm2@example.test'));
-- site check: alert after two failures, recovered after
select public.server('site_check_record', '{"ok":true}');
select public.server('site_check_record', '{"ok":false,"detail":"db"}');
select test.eq('one failed check: no alert', (select count(*) from app.notification_outbox where template = 'staff_site_alert'), 0::bigint);
select public.server('site_check_record', '{"ok":false,"detail":"db"}');
select test.ok('two failed checks: alert', (select count(*) >= 1 from app.notification_outbox where template = 'staff_site_alert'));
select public.server('site_check_record', '{"ok":true}');
select test.ok('the next pass says the site is back', (select count(*) >= 1 from app.notification_outbox where template = 'staff_site_recovered'));
