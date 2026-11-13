select test.suite('10 quote requests');
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:sam'), 'email', 'sam@example.test', 'name', 'Sam Sales', 'role', 'sales'));
create temp table r as select public.server('submit_quote_request',
  '{"service":"gutter-cleaning","email":"Dana@Example.test","phone":"+15550100111","name":"Dana Fox","city":"oakville","postal":"L6H 1A1","address":"12 Test Lane","property_type":"house","message":"Two storeys","visitor":"11111111-1111-4111-8111-111111111111","path":"/services/gutter-cleaning/oakville"}') as j;
select test.eq('an in-area request is told so', (select j ->> 'in_service_area' from r), 'true');
select test.ok('the request gets a number', (select j ->> 'number' from r) ~ '^CG-Q-\d+$');
select test.eq('it is saved as a quote request in status requested', (select status from app.quote_request where number = (select j ->> 'number' from r)), 'requested');
select test.eq('the email is stored in lower case', (select email from app.lead where id = (select (j ->> 'lead_id')::uuid from r)), 'dana@example.test');
select test.eq('the area is matched without regard to case', (select area_slug from app.quote_request where number = (select j ->> 'number' from r)), 'oakville');
select test.eq('a follow-up To-do opens for Sales', (select role || ':' || kind from app.todo where quote_request_id = (select id from app.quote_request where number = (select j ->> 'number' from r))), 'sales:quote_followup');
select test.ok('the To-do is due within the hour', (select due_at <= now() + interval '61 minutes' from app.todo where lead_id = (select (j ->> 'lead_id')::uuid from r)));
select test.eq('the client gets the request received email in the outbox', (select count(*) from app.notification_outbox where template = 'client_request_received' and to_address = 'dana@example.test'), 1::bigint);
select test.eq('Sales get the new request email', (select count(*) from app.notification_outbox where template = 'staff_quote_request_new' and to_address = 'sam@example.test'), 1::bigint);
select test.eq('Sales get a bell alert', (select count(*) from app.alert where staff_id = test.id('staff:sam') and code = 'staff_quote_request_new'), 1::bigint);
select test.eq('consent is recorded for CleanGuys as implied', (select brand_id || ':' || basis from app.contact_consent where email = 'dana@example.test' order by at desc limit 1), 'cleanguys:implied');
select test.ok('the activity line has no contact details', (select summary !~ '@|555' from app.activity order by id desc limit 1));

-- outside the service area: told so, still saved as a lead
create temp table o as select public.server('submit_quote_request', '{"service":"snow-removal","email":"far@example.test","city":"Ottawa"}') as j;
select test.eq('an address outside the area is flagged', (select j ->> 'in_service_area' from o), 'false');
select test.eq('and is still saved as a lead', (select count(*) from app.lead where email = 'far@example.test' and in_service_area = false), 1::bigint);
select test.eq('a Toronto postal code counts as in the area', public.server('submit_quote_request', '{"service":"snow-removal","phone":"+15550100112","postal":"m4c 1a1"}') ->> 'in_service_area', 'true');
select test.eq('a known place name inside a municipality is matched', public.server('submit_quote_request', '{"service":"snow-removal","phone":"+15550100113","city":"Woodbridge"}') ->> 'area', 'Vaughan');
select test.ok('no city and no postal code: the area is unknown, not refused', public.server('submit_quote_request', '{"service":"snow-removal","phone":"+15550100114"}') -> 'in_service_area' = 'null'::jsonb);

-- refusals in plain words
select test.throws('a request needs a way to reach the person', $$select public.server('submit_quote_request', '{"service":"gutter-cleaning","name":"No Contact"}')$$, 'email address or a phone number');
select test.throws('a request needs a known service', $$select public.server('submit_quote_request', '{"service":"boat-storage","email":"x@example.test"}')$$, 'Choose a service');
select test.throws('a bad email is refused', $$select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"not-an-email"}')$$, 'does not look right');
select test.throws('a past preferred date is refused', $$select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"x@example.test","preferred_date":"2020-01-01"}')$$, 'from today on');
-- pressing send twice: one lead, two requests are still one person
select public.server('submit_quote_request', '{"service":"window-cleaning","email":"dana@example.test","city":"Oakville"}');
select test.eq('the same person the same day is one lead', (select count(*) from app.lead where email = 'dana@example.test'), 1::bigint);
-- photo keys: only keys the server made are kept
create temp table ph as select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"photo@example.test","photo_keys":["quote-photos/2026/ab12.jpg","../../etc/passwd","https://evil.example.test/x.jpg"]}') as j;
select test.eq('photo keys not made by the server are dropped', (select photo_keys from app.quote_request where number = (select j ->> 'number' from ph)), array['quote-photos/2026/ab12.jpg']);
-- the client's own page by private link
select test.eq('my request shows the status by token', public.server('my_request', jsonb_build_object('token', (select j ->> 'token' from r))) ->> 'status', 'requested');
select test.ok('my request shows no contact details', not (public.server('my_request', jsonb_build_object('token', (select j ->> 'token' from r))) ?| array['email', 'phone', 'address']));
select test.ok('a wrong token shows nothing', public.server('my_request', '{"token":"00000000-0000-0000-0000-000000000000"}') is null or public.server('my_request', '{"token":"00000000-0000-0000-0000-000000000000"}') = 'null'::jsonb);
-- status flow
select test.throws('a quote request cannot jump from requested to accepted',
  format($$select app.quote_request_status('{"id":"%s","status":"accepted"}')$$, (select id from app.quote_request where number = (select j ->> 'number' from r))), 'cannot go from requested to accepted');
select test.lives('requested to quoted is allowed', format($$select app.quote_request_status('{"id":"%s","status":"quoted"}')$$, (select id from app.quote_request where number = (select j ->> 'number' from r))));
select test.ok('the follow-up To-do closed itself', (select done_at is not null and closed_by = 'rule' from app.todo where quote_request_id = (select id from app.quote_request where number = (select j ->> 'number' from r))));
select test.eq('the job flow is the one in the plan', (select string_agg(from_status || '>' || to_status, ',' order by from_status, to_status) from app.status_flow where kind = 'job'),
  'done>invoiced,in_progress>cancelled,in_progress>done,invoiced>paid,scheduled>cancelled,scheduled>in_progress');
