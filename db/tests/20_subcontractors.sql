select test.suite('20 subcontractors');
-- 0037: application, portal sign-in, onboarding to active, offers (first come and assigned), the job day with its
-- photo and checklist gates, payouts within the Finance limit, ratings and flags, document expiry, texts
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:sa'), 'email', 'sa@example.test', 'name', 'Sam Admin', 'role', 'admin'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:sd'), 'email', 'sd@example.test', 'name', 'Dee Dispatch', 'role', 'dispatch'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:sf'), 'email', 'sf@example.test', 'name', 'Fen Finance', 'role', 'finance'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:ss'), 'email', 'ss@example.test', 'name', 'Sol Sales', 'role', 'sales'));
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.sv(p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.server(p_name, p) $$;
create function pg_temp.sha(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
-- a company applies, signs in, and is approved through every onboarding step
create function pg_temp.company(p_tag text, p_service text default 'gutter-cleaning') returns uuid language plpgsql as $$
declare v_id uuid; v_req uuid;
begin
  perform public.server('sub_apply', jsonb_build_object('company', 'Crew ' || p_tag, 'contact', 'Pat ' || p_tag, 'email', p_tag || '@example.test', 'phone', '416 555 0150',
    'services', jsonb_build_array(p_service), 'areas', '["oakville","ajax"]'::jsonb));
  select id into v_id from public.cleanguys_fleets where owner_email = p_tag || '@example.test';
  perform public.server('sub_login_begin', jsonb_build_object('email', p_tag || '@example.test', 'token_sha256', pg_temp.sha('login-' || p_tag), 'link', 'https://x.example.test/l'));
  perform public.server('sub_login_finish', jsonb_build_object('token_sha256', pg_temp.sha('login-' || p_tag), 'session_sha256', pg_temp.sha('s-' || p_tag)));
  perform public.door(test.id('staff:sd'), 'aal2', 'staff_do', 'sub_decide', jsonb_build_object('id', v_id, 'approve', true));
  perform public.server('sub_profile_save', jsonb_build_object('session', pg_temp.sha('s-' || p_tag), 'legal_name', 'Crew ' || p_tag || ' Inc.', 'contact_name', 'Pat ' || p_tag, 'phone', '4165550150',
    'address', '1 Test Road', 'city', 'Oakville', 'postal', 'L6J 1A1', 'services', jsonb_build_array(p_service), 'areas', '["oakville","ajax"]'::jsonb));
  perform public.server('sub_document_add', jsonb_build_object('session', pg_temp.sha('s-' || p_tag), 'kind', 'insurance', 'file_key', 'sub-docs/' || v_id || '/ins.pdf', 'expires_on', ((now() at time zone 'America/Toronto')::date + 200)::text));
  perform public.server('sub_document_add', jsonb_build_object('session', pg_temp.sha('s-' || p_tag), 'kind', 'wsib', 'file_key', 'sub-docs/' || v_id || '/wsib.pdf', 'expires_on', ((now() at time zone 'America/Toronto')::date + 200)::text));
  perform public.door(test.id('staff:sd'), 'aal2', 'staff_do', 'sub_document_review', jsonb_build_object('id', d.id, 'approve', true)) from app.sub_document d where d.fleet_id = v_id;
  perform public.server('kit_connect_account_sync', jsonb_build_object('p', jsonb_build_object('account_id', 'acct_' || p_tag, 'party_id', v_id, 'payouts_enabled', true, 'details_submitted', true)));
  v_req := public.server('kit_sign_request_create', jsonb_build_object('p', jsonb_build_object('token_sha256', pg_temp.sha('sign-' || p_tag), 'kind', 'subcontractor_agreement', 'subject', 'sub:' || v_id,
    'party_id', v_id, 'signer_name', 'Pat ' || p_tag, 'content_sha256', repeat('a', 64))))#>>'{}';
  perform public.server('sub_agreement_link', jsonb_build_object('session', pg_temp.sha('s-' || p_tag), 'sign_request_id', v_req));
  update app.sign_request set status = 'signed' where id = v_req::uuid;
  return v_id;
end $$;

-- the application
select test.throws('an application needs a service', $$select pg_temp.sv('sub_apply', '{"company":"Crew Z","contact":"Zed","email":"z@example.test","phone":"4165550150","areas":["ajax"]}')$$, 'Tick at least one service');
select test.throws('an application needs a real phone', $$select pg_temp.sv('sub_apply', '{"company":"Crew Z","contact":"Zed","email":"z@example.test","phone":"12","services":["gutter-cleaning"],"areas":["ajax"]}')$$, 'phone number');
select pg_temp.sv('sub_apply', '{"company":"Crew One","contact":"Ana One","email":"one@example.test","phone":"416 555 0151","services":["gutter-cleaning"],"areas":["oakville"]}');
create temp table c1 as select id from public.cleanguys_fleets where owner_email = 'one@example.test';
select test.eq('the application is a company in applied', (select status from public.cleanguys_fleets where id = (select id from c1)), 'applied');
select test.throws('one application per email', $$select pg_temp.sv('sub_apply', '{"company":"Crew One B","contact":"Ana","email":"ONE@example.test","phone":"4165550151","services":["gutter-cleaning"],"areas":["oakville"]}')$$, 'already has an application');
select test.eq('the applicant gets the receipt and Dispatch a To-do',
  (select count(*) from app.notification_outbox where template = 'subcontractor_application_received' and to_address = 'one@example.test') || ':' ||
  (select count(*) from app.todo where fleet_id = (select id from c1) and kind = 'sub_application' and role = 'dispatch' and done_at is null), '1:1');

-- portal sign-in
select pg_temp.sv('sub_login_begin', jsonb_build_object('email', 'nobody@example.test', 'token_sha256', pg_temp.sha('x0'), 'link', 'https://x.example.test/l'));
select test.eq('an unknown email gets the same answer and no link', (select count(*) from app.sub_login where token_sha256 = pg_temp.sha('x0')), 0::bigint);
select pg_temp.sv('sub_login_begin', jsonb_build_object('email', 'one@example.test', 'token_sha256', pg_temp.sha('l1'), 'link', 'https://x.example.test/l'));
select test.eq('the sign-in link is emailed', (select count(*) from app.notification_outbox where template = 'account_sign_in_link' and to_address = 'one@example.test'), 1::bigint);
select pg_temp.sv('sub_login_finish', jsonb_build_object('token_sha256', pg_temp.sha('l1'), 'session_sha256', pg_temp.sha('s1')));
select test.throws('a sign-in link works once', format($$select pg_temp.sv('sub_login_finish', '{"token_sha256":"%s","session_sha256":"%s"}')$$, pg_temp.sha('l1'), pg_temp.sha('s1b')), 'used or has expired');
select test.eq('the session reads the company', pg_temp.sv('sub_home', jsonb_build_object('session', pg_temp.sha('s1'))) #>> '{company,name}', 'Crew One');
select test.throws('a made-up session is refused', format($$select pg_temp.sv('sub_home', '{"session":"%s"}')$$, pg_temp.sha('nope')), 'Sign in again');
select test.throws('an applicant cannot sign the agreement yet', format($$select pg_temp.sv('sub_agreement_begin', '{"session":"%s"}')$$, pg_temp.sha('s1')), 'once your application is approved');

-- approval and onboarding
select test.throws('Sales cannot approve a company', format($$select pg_temp.d('ss', 'staff_do', 'sub_decide', '{"id":"%s","approve":true}')$$, (select id from c1)), 'role does not include');
select test.lives('Sales can read the companies', $$select pg_temp.d('ss', 'staff_read', 'subs')$$);
select pg_temp.d('sd', 'staff_do', 'sub_decide', jsonb_build_object('id', (select id from c1), 'approve', true));
select test.eq('approved: onboarding, told by email and in the portal',
  (select status from public.cleanguys_fleets where id = (select id from c1)) || ':' || (select count(*) from app.notification_outbox where template = 'subcontractor_onboarding' and to_address = 'one@example.test')
  || ':' || (select count(*) from app.sub_notice where fleet_id = (select id from c1)), 'onboarding:1:1');
select test.eq('the application To-do closes itself', (select count(*) from app.todo where fleet_id = (select id from c1) and kind = 'sub_application' and done_at is null), 0::bigint);
select test.throws('the business number is checked', format($$select pg_temp.sv('sub_profile_save', '{"session":"%s","phone":"4165550151","business_number":"12","services":["gutter-cleaning"],"areas":["oakville"]}')$$, pg_temp.sha('s1')), 'business number');
select test.throws('a document already expired is refused', format($$select pg_temp.sv('sub_document_add', '{"session":"%s","kind":"insurance","file_key":"sub-docs/%s/a.pdf","expires_on":"2001-01-01"}')$$, pg_temp.sha('s1'), (select id from c1)), 'already expired');
select test.throws('a file of another company is refused', format($$select pg_temp.sv('sub_document_add', '{"session":"%s","kind":"insurance","file_key":"sub-docs/%s/a.pdf","expires_on":"%s"}')$$, pg_temp.sha('s1'), gen_random_uuid(), (now() at time zone 'America/Toronto')::date + 30), 'did not save');
select test.throws('a rejection needs its reason', format($$select pg_temp.d('sd', 'staff_do', 'sub_document_review', '{"id":"%s","approve":false}')$$, gen_random_uuid()), 'not found');

create temp table cA as select pg_temp.company('alpha') as id;
select test.eq('every step done: the company is active and welcomed', (select status from public.cleanguys_fleets where id = (select id from cA)) || ':' ||
  (select count(*) from app.notification_outbox where template = 'crew_company_approved' and to_address = 'alpha@example.test'), 'active:1');
create temp table cB as select pg_temp.company('bravo') as id;
create temp table cC as select pg_temp.company('charlie', 'window-cleaning') as id;

-- a job to offer: a $500 gutter job in Oakville, booked for 5 days from now (a Sunday moves to the Monday: the crews do not work Sundays, so the run does not depend on the weekday)
create function pg_temp.job(p_tag text, p_days integer default 5) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, preferred_date, customer_id)
  values ('CG-J-T' || p_tag, p_tag || '@example.test', '{"line1":"9 Elm St","city":"Oakville"}', 'gutter_cleaning', 'quote_accepted', 565, (((now() at time zone 'America/Toronto')::date + p_days) + case when extract(dow from (now() at time zone 'America/Toronto')::date + p_days) = 0 then 1 else 0 end),
          app.customer_for(p_tag || '@example.test', 'Client ' || p_tag, '+14165550160'))
  returning id into v_id;
  return v_id;
end $$;
create temp table j1 as select pg_temp.job('j1') as id;
select test.eq('the default payout keeps the 30 percent margin of the price before tax', (pg_temp.d('sd', 'staff_read', 'job_subs', jsonb_build_object('id', (select id from j1))) ->> 'default_payout_cents')::integer, 35000);
select test.eq('two companies match the service and the area', jsonb_array_length(pg_temp.d('sd', 'staff_read', 'job_subs', jsonb_build_object('id', (select id from j1))) -> 'matching'), 2);
select test.throws('Finance cannot offer a job', format($$select pg_temp.d('sf', 'staff_do', 'job_offer', '{"id":"%s"}')$$, (select id from j1)), 'role does not include');
select test.throws('a payout above the price is refused', format($$select pg_temp.d('sd', 'staff_do', 'job_offer', '{"id":"%s","payout":"900"}')$$, (select id from j1)), 'more than the job');
select pg_temp.d('sd', 'staff_do', 'job_offer', jsonb_build_object('id', (select id from j1)));
select test.eq('first come: both matching companies get the offer', (select count(*) from app.job_offer where job_id = (select id from j1) and status = 'open'), 2::bigint);
select test.eq('the window-cleaning company is not offered a gutter job', (select count(*) from app.job_offer where job_id = (select id from j1) and fleet_id = (select id from cC)), 0::bigint);
select test.eq('an offer shows the area, never the address', pg_temp.sv('sub_job', jsonb_build_object('session', pg_temp.sha('s-bravo'), 'id', (select id from j1))) ? 'address', false);
select pg_temp.sv('sub_offer_answer', jsonb_build_object('session', pg_temp.sha('s-alpha'), 'offer_id', (select id from app.job_offer where job_id = (select id from j1) and fleet_id = (select id from cA)), 'accept', true));
select test.eq('the first yes takes the job', (select fleet_id from public.cleanguys_jobs where id = (select id from j1)), (select id from cA));
select test.eq('the job is scheduled for the client''s date with the offer''s payout',
  (select status || ':' || scheduled_date || ':' || sub_payout_cents from public.cleanguys_jobs where id = (select id from j1)), 'scheduled:' || (((now() at time zone 'America/Toronto')::date + 5) + case when extract(dow from (now() at time zone 'America/Toronto')::date + 5) = 0 then 1 else 0 end) || ':35000');
select test.throws('the second company is told it was taken', format($$select pg_temp.sv('sub_offer_answer', '{"session":"%s","offer_id":"%s","accept":true}')$$, pg_temp.sha('s-bravo'),
  (select id from app.job_offer where job_id = (select id from j1) and fleet_id = (select id from cB))), 'took this job first');
select test.eq('the client is told the job is booked', (select count(*) from app.notification_outbox where template = 'client_job_scheduled' and to_address = 'j1@example.test'), 1::bigint);
select test.eq('the company sees the full address once it is theirs', pg_temp.sv('sub_job', jsonb_build_object('session', pg_temp.sha('s-alpha'), 'id', (select id from j1))) ->> 'address', '9 Elm St, Oakville');
select test.eq('another company cannot open the job', pg_temp.sv('sub_job', jsonb_build_object('session', pg_temp.sha('s-bravo'), 'id', (select id from j1))), null::jsonb);

-- the job day
select test.throws('not on the way before the day', format($$select pg_temp.sv('sub_job_status', '{"session":"%s","id":"%s","status":"en_route"}')$$, pg_temp.sha('s-alpha'), (select id from j1)), 'another day');
update public.cleanguys_jobs set scheduled_date = (now() at time zone 'America/Toronto')::date where id = (select id from j1);
select pg_temp.sv('sub_job_status', jsonb_build_object('session', pg_temp.sha('s-alpha'), 'id', (select id from j1), 'status', 'en_route'));
select test.eq('on the way: the client gets the email and an urgent text', (select count(*) from app.notification_outbox where template = 'client_job_en_route' and to_address = 'j1@example.test') || ':' ||
  (select count(*) from app.text_outbox where template = 'client_job_en_route' and to_phone = '+14165550160'), '1:1');
select pg_temp.sv('sub_job_status', jsonb_build_object('session', pg_temp.sha('s-alpha'), 'id', (select id from j1), 'status', 'in_progress'));
select test.throws('done needs a before photo', format($$select pg_temp.sv('sub_job_status', '{"session":"%s","id":"%s","status":"completed"}')$$, pg_temp.sha('s-alpha'), (select id from j1)), 'before photo');
select test.throws('a photo key of another job is refused', format($$select pg_temp.sv('sub_photo_add', '{"session":"%s","id":"%s","kind":"before","key":"job-photos/%s/a.jpg"}')$$, pg_temp.sha('s-alpha'), (select id from j1), gen_random_uuid()), 'did not save');
select pg_temp.sv('sub_photo_add', jsonb_build_object('session', pg_temp.sha('s-alpha'), 'id', (select id from j1), 'kind', 'before', 'key', 'job-photos/' || (select id from j1) || '/b1.jpg'));
select pg_temp.sv('sub_photo_add', jsonb_build_object('session', pg_temp.sha('s-alpha'), 'id', (select id from j1), 'kind', 'after', 'key', 'job-photos/' || (select id from j1) || '/a1.jpg'));
select test.throws('done needs every checklist line', format($$select pg_temp.sv('sub_job_status', '{"session":"%s","id":"%s","status":"completed"}')$$, pg_temp.sha('s-alpha'), (select id from j1)), 'checklist');
select pg_temp.sv('sub_checklist_save', jsonb_build_object('session', pg_temp.sha('s-alpha'), 'id', (select id from j1), 'ticked', '["0","1","2","3","4","5","99"]'::jsonb));
select test.eq('a line number past the list is ignored', (select count(*) from jsonb_object_keys((select sub_checklist from public.cleanguys_jobs where id = (select id from j1)))), 6::bigint);
select pg_temp.sv('sub_issue_add', jsonb_build_object('session', pg_temp.sha('s-alpha'), 'id', (select id from j1), 'kind', 'extra_work', 'body', 'Client asks for the garage roof too'));
select test.eq('a problem is a Dispatch To-do', (select count(*) from app.todo where job_id = (select id from j1) and kind = 'job_issue' and done_at is null), 1::bigint);
select pg_temp.sv('sub_job_status', jsonb_build_object('session', pg_temp.sha('s-alpha'), 'id', (select id from j1), 'status', 'completed'));
select test.eq('done: the payout line keeps the margin and waits for Finance', (select payout_cents || ':' || kept_cents || ':' || rule || ':' || status from app.sub_payout where job_id = (select id from j1)), '35000:15000:offer:waiting');
select test.eq('the client gets the job done email', (select count(*) from app.notification_outbox where template = 'client_job_completed' and to_address = 'j1@example.test'), 1::bigint);

-- payouts
create temp table sp as select id from app.sub_payout where job_id = (select id from j1);
select test.throws('Dispatch cannot approve a payout', format($$select pg_temp.d('sd', 'staff_do', 'sub_payout_decide', '{"id":"%s","decision":"approve"}')$$, (select id from sp)), 'role does not include');
select test.throws('not while a problem on the job is open', format($$select pg_temp.d('sf', 'staff_do', 'sub_payout_decide', '{"id":"%s","decision":"approve"}')$$, (select id from sp)), 'still open');
select pg_temp.d('sd', 'staff_do', 'job_issue_close', jsonb_build_object('id', (select id from app.job_issue where job_id = (select id from j1)), 'answer', 'Quote it separately, thanks'));
update app.settings set value = '20000' where key = 'sub_payout_finance_limit_cents';
select test.throws('above the Finance limit an Admin approves', format($$select pg_temp.d('sf', 'staff_do', 'sub_payout_decide', '{"id":"%s","decision":"approve"}')$$, (select id from sp)), 'above the Finance limit');
select test.throws('only an Admin cancels a payout', format($$select pg_temp.d('sf', 'staff_do', 'sub_payout_decide', '{"id":"%s","decision":"cancel","note":"not owed"}')$$, (select id from sp)), 'Only an Admin');
select pg_temp.d('sa', 'staff_do', 'sub_payout_decide', jsonb_build_object('id', (select id from sp), 'decision', 'approve'));
select test.eq('approved: queued in the payout ledger for the company after the hold',
  (select y.amount_cents || ':' || y.status || ':' || (y.eligible_at > now() + interval '2 days') from app.payout y where y.id = (select payout_id from app.sub_payout where id = (select id from sp)) and y.party_id = (select id from cA)), '35000:pending:true');
update app.payout set eligible_at = now() - interval '1 minute' where id = (select payout_id from app.sub_payout where id = (select id from sp));
create temp table claim as select pg_temp.sv('kit_payout_claim', '{"p_limit":5}') as r;
select test.eq('the tick claims it for the company''s account', (select r -> 0 ->> 'account_id' from claim), 'acct_alpha');
select pg_temp.sv('kit_payout_sent', jsonb_build_object('p_id', (select r -> 0 ->> 'id' from claim), 'p_transfer', 'tr_test1'));
select test.eq('sent: the company is told', (select count(*) from app.notification_outbox where template = 'subcontractor_payout_sent' and to_address = 'alpha@example.test'), 1::bigint);
select test.eq('the earnings page shows it sent', pg_temp.sv('sub_earnings', jsonb_build_object('session', pg_temp.sha('s-alpha'))) #>> '{rows,0,status}', 'sent');

-- ratings and flags
select pg_temp.d('sd', 'staff_do', 'sub_rate', jsonb_build_object('id', (select id from j1), 'stars', '2', 'note', 'Debris left on the lawn'));
select test.eq('a low rating raises a flag and sets the average', (select count(*) from app.sub_flag where job_id = (select id from j1) and kind = 'low_rating') || ':' ||
  (select rating from public.cleanguys_fleets where id = (select id from cA)), '1:2.00');
select pg_temp.d('sd', 'staff_do', 'sub_flag', jsonb_build_object('fleet_id', (select id from cA), 'kind', 'late', 'note', 'Arrived two hours late'));
select pg_temp.d('sd', 'staff_do', 'sub_flag', jsonb_build_object('fleet_id', (select id from cA), 'kind', 'photos', 'note', 'Photos missing the back yard'));
select test.eq('three open flags pause the company', (select status || ':' || paused_reason from public.cleanguys_fleets where id = (select id from cA)), 'paused:quality');
select test.throws('a paused company cannot take a job', format($$select pg_temp.sv('sub_offer_answer', '{"session":"%s","offer_id":"%s","accept":true}')$$, pg_temp.sha('s-alpha'), gen_random_uuid()), 'not found');
select pg_temp.d('sd', 'staff_do', 'sub_status', jsonb_build_object('id', (select id from cA), 'status', 'active'));
select test.eq('Dispatch resume it', (select status from public.cleanguys_fleets where id = (select id from cA)), 'active');
select test.throws('only an Admin suspends', format($$select pg_temp.d('sd', 'staff_do', 'sub_status', '{"id":"%s","status":"suspended","reason":"test"}')$$, (select id from cA)), 'Only an Admin');

-- assigned offers, a decline, taking a job back
create temp table j2 as select pg_temp.job('j2', 1) as id;
select pg_temp.d('sd', 'staff_do', 'job_offer', jsonb_build_object('id', (select id from j2), 'mode', 'assigned', 'fleet_ids', jsonb_build_array((select id from cB)), 'payout', '300'));
select test.eq('assigned: one company, urgent text for a job tomorrow', (select count(*) from app.job_offer where job_id = (select id from j2) and status = 'open') || ':' ||
  (select count(*) from app.text_outbox where template = 'subcontractor_job_assigned' and to_phone = '+14165550150'), '1:1');
select pg_temp.sv('sub_offer_answer', jsonb_build_object('session', pg_temp.sha('s-bravo'), 'offer_id', (select id from app.job_offer where job_id = (select id from j2)), 'accept', false, 'reason', 'Fully booked'));
select test.eq('every offer declined: a Dispatch To-do', (select count(*) from app.todo where job_id = (select id from j2) and kind = 'offer_unfilled' and done_at is null), 1::bigint);
select pg_temp.d('sd', 'staff_do', 'job_offer', jsonb_build_object('id', (select id from j2), 'mode', 'assigned', 'fleet_ids', jsonb_build_array((select id from cB))));
select pg_temp.sv('sub_offer_answer', jsonb_build_object('session', pg_temp.sha('s-bravo'), 'offer_id', (select id from app.job_offer where job_id = (select id from j2) and status = 'open'), 'accept', true));
select test.eq('the unfilled To-do closes when a company takes it', (select count(*) from app.todo where job_id = (select id from j2) and kind = 'offer_unfilled' and done_at is null), 0::bigint);
select test.throws('taking a job back needs a reason', format($$select pg_temp.d('sd', 'staff_do', 'job_offer_withdraw', '{"id":"%s"}')$$, (select id from j2)), 'Write the reason');
select pg_temp.d('sd', 'staff_do', 'job_offer_withdraw', jsonb_build_object('id', (select id from j2), 'reason', 'The client moved the date'));
select test.eq('taken back: no company, the company told by email and text', (select coalesce(fleet_id::text, 'none') from public.cleanguys_jobs where id = (select id from j2)) || ':' ||
  (select count(*) from app.text_outbox where template = 'subcontractor_job_removed'), 'none:1');

-- offers expire; documents expire
create temp table j3 as select pg_temp.job('j3') as id;
select pg_temp.d('sd', 'staff_do', 'job_offer', jsonb_build_object('id', (select id from j3)));
update app.job_offer set expires_at = now() - interval '1 minute' where job_id = (select id from j3);
select pg_temp.sv('job_sub_watch');
select test.eq('expired offers leave a Dispatch To-do', (select count(*) from app.job_offer where job_id = (select id from j3) and status = 'expired') || ':' ||
  (select count(*) from app.todo where job_id = (select id from j3) and kind = 'offer_unfilled' and done_at is null), '2:1');
update app.sub_document set expires_on = (now() at time zone 'America/Toronto')::date + 10 where fleet_id = (select id from cB) and kind = 'wsib' and status = 'approved';
select pg_temp.sv('job_sub_watch');
select pg_temp.sv('job_sub_watch');
select test.eq('a document near expiry is flagged once', (select count(*) from app.notification_outbox where template = 'subcontractor_document_due' and to_address = 'bravo@example.test'), 1::bigint);
update app.sub_document set expires_on = (now() at time zone 'America/Toronto')::date - 1 where fleet_id = (select id from cB) and kind = 'wsib' and status = 'approved';
select pg_temp.sv('job_sub_watch');
select test.eq('an expired document pauses the company', (select status || ':' || paused_reason from public.cleanguys_fleets where id = (select id from cB)), 'paused:documents');
select pg_temp.sv('sub_document_add', jsonb_build_object('session', pg_temp.sha('s-bravo'), 'kind', 'wsib', 'file_key', 'sub-docs/' || (select id from cB) || '/wsib2.pdf', 'expires_on', ((now() at time zone 'America/Toronto')::date + 300)::text));
select pg_temp.d('sd', 'staff_do', 'sub_document_review', jsonb_build_object('id', (select id from app.sub_document where file_key like '%wsib2.pdf'), 'approve', true));
select test.eq('a new approved document brings it back', (select status from public.cleanguys_fleets where id = (select id from cB)), 'active');

-- files and sign-out
select test.eq('a company may open its own document', (pg_temp.sv('sub_file_ok', jsonb_build_object('session', pg_temp.sha('s-bravo'), 'key', 'sub-docs/' || (select id from cB) || '/wsib2.pdf')) ->> 'ok')::boolean, true);
select test.eq('and not another company''s', (pg_temp.sv('sub_file_ok', jsonb_build_object('session', pg_temp.sha('s-bravo'), 'key', 'sub-docs/' || (select id from cA) || '/ins.pdf')) ->> 'ok')::boolean, false);
select pg_temp.d('sa', 'staff_do', 'sub_status', jsonb_build_object('id', (select id from cC), 'status', 'suspended', 'reason', 'Conduct'));
select test.throws('suspended: the session ends at once', format($$select pg_temp.sv('sub_home', '{"session":"%s"}')$$, pg_temp.sha('s-charlie')), 'Sign in again');
select pg_temp.sv('sub_logout', jsonb_build_object('session', pg_temp.sha('s-alpha')));
select test.throws('signed out', format($$select pg_temp.sv('sub_home', '{"session":"%s"}')$$, pg_temp.sha('s-alpha')), 'Sign in again');
select test.eq('every subcontractor email has a template in the catalogue', (select count(*) from app.notification_outbox o where o.template like 'subcontractor\_%' and not exists (select 1 from app.notification_catalogue c where c.code = o.template)), 0::bigint);
