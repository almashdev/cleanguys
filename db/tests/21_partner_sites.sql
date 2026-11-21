select test.suite('21 partner sites');
-- 0038: a subcontractor's own branded site: price floors, going live, hosts and certificates, requests owned by the
-- company, its quotes and bookings, client emails marked with the site, the platform fee on the payout
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:wa'), 'email', 'wa@example.test', 'name', 'Wren Admin', 'role', 'admin'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:wd'), 'email', 'wd@example.test', 'name', 'Wade Dispatch', 'role', 'dispatch'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:ws'), 'email', 'ws@example.test', 'name', 'Wes Sales', 'role', 'sales'));
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.sha(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
create function pg_temp.sv(p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.server(p_name, p || jsonb_build_object('session', pg_temp.sha('ws-acme'))) $$;
-- an active company with a session (its onboarding is covered by suite 20)
insert into public.cleanguys_fleets (id, slug, name, owner_email, phone, contact_name, legal_name, services, service_areas, status, platform_fee_pct)
values (test.id('fleet:acme'), 'acme-test', 'Acme Exterior', 'acme@example.test', '+14165550170', 'Ari Acme', 'Acme Exterior Inc.', '{gutter-cleaning,window-cleaning}', '{oakville,ajax}', 'active', 0);
insert into app.sub_document (fleet_id, kind, file_key, expires_on, status) values (test.id('fleet:acme'), 'insurance', 'sub-docs/x/i.pdf', current_date + 300, 'approved'), (test.id('fleet:acme'), 'wsib', 'sub-docs/x/w.pdf', current_date + 300, 'approved');
insert into app.sub_session (token_sha256, fleet_id, expires_at) values (pg_temp.sha('ws-acme'), test.id('fleet:acme'), now() + interval '1 day');
create temp table site_input as select '{"brand_name":"Acme Exterior","slug":"acme","color":"#1e40af","email":"hello@acme.example.test","phone":"4165550171","tagline":"Gutters done right","prices":[{"service":"gutter-cleaning","from":"180"}]}'::jsonb as p;

-- saving the site
select test.throws('the platform''s name cannot be used', $$select pg_temp.sv('wl_site_save', (select p from site_input) || '{"brand_name":"CleanGuys Oakville"}')$$, 'own company');
select test.throws('a reserved site name is refused', $$select pg_temp.sv('wl_site_save', (select p from site_input) || '{"slug":"admin"}')$$, 'reserved');
select test.eq('a service with no floor is not sold yet, and the company is told', pg_temp.sv('wl_site_save', (select p from site_input)) -> 'missing', '["Gutter Cleaning"]'::jsonb);
select test.eq('so nothing is priced', (select count(*) from app.sub_price where fleet_id = test.id('fleet:acme')), 0::bigint);
select test.eq('the Admin is asked to set the floors', (select count(*) from app.todo where kind = 'wl_floor' and role = 'admin' and done_at is null), 1::bigint);
select test.throws('Sales cannot set a floor', $$select pg_temp.d('ws', 'admin_do', 'service_save', '{"slug":"gutter-cleaning","wl_floor_cents":"15000"}')$$, 'administrators');
select pg_temp.d('wa', 'admin_do', 'service_save', '{"slug":"gutter-cleaning","wl_floor_cents":"15000"}');
select test.throws('a price below the floor is refused', $$select pg_temp.sv('wl_site_save', (select p from site_input) || '{"prices":[{"service":"gutter-cleaning","from":"120"}]}')$$, 'lowest price allowed is $150.00');
select test.throws('a service off the company''s profile cannot be priced', $$select pg_temp.sv('wl_site_save', (select p from site_input) || '{"prices":[{"service":"snow-removal","from":"500"}]}')$$, 'only price the services');
select test.lives('a valid site saves', $$select pg_temp.sv('wl_site_save', (select p from site_input))$$);

-- going live
select test.eq('the free address root is the platform''s own domain by default', app.setting_text('wl_root_domain'), 'cleanguys.ca');
update app.settings set value = '""' where key = 'wl_root_domain';
select test.throws('no address root: not live yet', $$select pg_temp.sv('wl_site_publish', '{"live":true}')$$, 'Free site addresses are not open');
update app.settings set value = '"partners.test"' where key = 'wl_root_domain';
select pg_temp.sv('wl_site_publish', '{"live":true}');
select test.eq('live, the company told', (select status from app.sub_site where fleet_id = test.id('fleet:acme')) || ':' || (select count(*) from app.notification_outbox where template = 'subcontractor_site_live'), 'live:1');
select test.eq('the host serves the site', public.server('wl_site_public', '{"host":"acme.partners.test"}') ->> 'brand_name', 'Acme Exterior');
select test.eq('the site sells its priced services only', jsonb_array_length(public.server('wl_site_public', '{"host":"acme.partners.test"}') -> 'services'), 1);
select test.eq('an unknown host is no site', public.server('wl_site_public', '{"host":"nobody.partners.test"}'), null::jsonb);
select test.eq('a certificate only for a live site', (public.server('wl_tls_allowed', '{"host":"acme.partners.test"}') ->> 'ok') || ':' || (public.server('wl_tls_allowed', '{"host":"evil.example.test"}') ->> 'ok'), 'true:false');
select test.eq('the host is on the proxy map', public.server('wl_hosts') ? 'acme.partners.test', true);

-- a request from the site is the company's own
create temp table leads_before as select count(*) as n from app.lead;
select test.throws('a service the site does not sell is refused', $$select public.server('wl_request', '{"host":"acme.partners.test","service":"window-cleaning","name":"Tess Client","email":"tess@example.test","address":"4 Oak Ave"}')$$, 'Choose a service');
select public.server('wl_request', '{"host":"acme.partners.test","service":"gutter-cleaning","name":"Tess Client","email":"tess@example.test","phone":"4165550172","address":"4 Oak Ave","city":"Oakville"}');
select test.eq('the request is the company''s, not a CleanGuys lead', (select count(*) from app.sub_lead where fleet_id = test.id('fleet:acme')) || ':' || ((select count(*) from app.lead) - (select n from leads_before)), '1:0');
select test.eq('the client''s receipt is marked with the site', (select site_id from app.notification_outbox where template = 'client_request_received' and to_address = 'tess@example.test'), test.id('fleet:acme'));
select test.eq('the company is told, CleanGuys Sales are not', (select count(*) from app.notification_outbox where template = 'subcontractor_new_lead') || ':' ||
  (select count(*) from app.notification_outbox where template = 'staff_quote_request_new' and vars ->> 'number' like 'R-%'), '1:0');

-- the company quotes it
create temp table lead1 as select id from app.sub_lead where email = 'tess@example.test';
select test.throws('a quote below the floor is refused', format($$select pg_temp.sv('wl_quote_send', '{"id":"%s","lines":[{"label":"Gutters","unit":"100"}]}')$$, (select id from lead1)), 'below the lowest allowed');
select pg_temp.sv('wl_quote_send', jsonb_build_object('id', (select id from lead1), 'lines', '[{"label":"Gutter cleaning, two storey","unit":"400"},{"label":"Downspout flush","quantity":"2","unit":"25"}]'::jsonb));
create temp table q1 as select * from public.cleanguys_quotes where customer_email = 'tess@example.test';
select test.eq('the quote is the site''s, sent, with no platform prefix', (select site_id::text || ':' || status || ':' || (number like 'Q-%') || ':' || total_cents from q1), test.id('fleet:acme')::text || ':sent:true:50850');
select test.eq('the quote email is marked with the site', (select site_id from app.notification_outbox where template = 'client_quote_ready' and to_address = 'tess@example.test'), test.id('fleet:acme'));
select test.eq('a quote link knows its site', public.server('wl_token_site', jsonb_build_object('kind', 'quote', 'token', (select view_token from q1))) ->> 'site', test.id('fleet:acme')::text);
select test.eq('a CleanGuys link has no site', public.server('wl_token_site', jsonb_build_object('kind', 'quote', 'token', gen_random_uuid())) ->> 'site', null);
select test.eq('accepting it signs the partner agreement in the company''s name',
  public.server('quote_accept_begin', jsonb_build_object('token', (select view_token from q1), 'date', ((now() at time zone 'America/Toronto')::date + 5)::text, 'terms', true)) #>> '{fields,company}', 'Acme Exterior');
select test.eq('the partner agreement names no brand', (select body !~* 'clean[^a-z]*guys' from app.agreement_version where kind = 'partner_service_agreement'), true);

-- booked: the job is the company's at once, no offer round, no Dispatch To-do
select app.quote_book((select id from q1));
create temp table j1 as select * from public.cleanguys_jobs where quote_id = (select id from q1);
select test.eq('the job is the company''s, scheduled for the client''s date', (select (site_id = fleet_id)::text || ':' || status || ':' || (job_number !~ '^CG-') || ':' || scheduled_date from j1),
  'true:scheduled:true:' || ((now() at time zone 'America/Toronto')::date + 5));
select test.eq('no Dispatch To-do for a partner job', (select count(*) from app.todo where job_id = (select id from j1)), 0::bigint);
select test.eq('the company and the client are told, in the site''s brand', (select count(*) from app.notification_outbox where template = 'subcontractor_site_booking') || ':' ||
  (select site_id::text from app.notification_outbox where template = 'client_booking_confirmed' and to_address = 'tess@example.test'), '1:' || test.id('fleet:acme'));
select test.eq('the lead is won', (select status from app.sub_lead where id = (select id from lead1)), 'won');
select test.throws('Dispatch cannot offer a partner job', format($$select pg_temp.d('wd', 'staff_do', 'job_offer', '{"id":"%s"}')$$, (select id from j1)), 'belongs to its company');

-- the job day: only "on the way" is texted to a partner client; the payout keeps the platform fee
update public.cleanguys_jobs set scheduled_date = (now() at time zone 'America/Toronto')::date where id = (select id from j1);
select pg_temp.sv('sub_job_status', jsonb_build_object('id', (select id from j1), 'status', 'en_route'));
select pg_temp.sv('sub_job_status', jsonb_build_object('id', (select id from j1), 'status', 'in_progress'));
insert into public.cleanguys_job_photos (job_id, fleet_id, photo_type, storage_key) values ((select id from j1), test.id('fleet:acme'), 'before', 'job-photos/b.jpg'), ((select id from j1), test.id('fleet:acme'), 'after', 'job-photos/a.jpg');
update public.cleanguys_jobs set sub_checklist = (select jsonb_object_agg(i::text, true) from generate_series(0, 5) i) where id = (select id from j1);
select pg_temp.sv('sub_job_status', jsonb_build_object('id', (select id from j1), 'status', 'completed'));
select test.eq('the payout is the price before tax less the 10 percent fee', (select payout_cents || ':' || kept_cents || ':' || rule from app.sub_payout where job_id = (select id from j1)), '40500:4500:platform_fee');
select test.eq('texts to a partner client: on the way only', (select string_agg(t.template, ',' order by t.template) from app.text_outbox t join app.notification_outbox o on o.id = t.outbox_id where o.to_address = 'tess@example.test'), 'client_job_en_route');

-- the sender renders each partner row with its brand and reply address
update app.notification_outbox set status = 'sent' where status = 'queued' and site_id is distinct from test.id('fleet:acme');
update app.notification_outbox set send_after = now() - interval '1 minute' where status = 'queued';
create temp table claim as select app.outbox_claim(200) as r;
select test.eq('the claim carries the site''s brand for its rows', (select r #>> array['sites', test.id('fleet:acme')::text, 'name'] from claim) || ':' || (select r #>> array['sites', test.id('fleet:acme')::text, 'email'] from claim) || ':' || (select r #>> array['sites', test.id('fleet:acme')::text, 'from'] from claim),
  'Acme Exterior:hello@acme.example.test:no-reply@acme.partners.test');

-- the Admin pauses a site; a site's own fee
select test.throws('a pause needs a reason', format($$select pg_temp.d('wa', 'admin_do', 'wl_site', '{"fleet_id":"%s","status":"paused"}')$$, test.id('fleet:acme')), 'Write the reason');
select pg_temp.d('wa', 'admin_do', 'wl_site', jsonb_build_object('fleet_id', test.id('fleet:acme'), 'status', 'paused', 'reason', 'Complaints under review', 'fee_pct', '12.5'));
select test.eq('paused: the host is no site and no certificate', coalesce(public.server('wl_site_public', '{"host":"acme.partners.test"}')::text, 'none') || ':' || (public.server('wl_tls_allowed', '{"host":"acme.partners.test"}') ->> 'ok'), 'none:false');
select test.eq('the site''s own fee', app.wl_fee_bps(test.id('fleet:acme')), 1250);
select test.throws('the company cannot put a paused site live', $$select pg_temp.sv('wl_site_publish', '{"live":true}')$$, 'paused by CleanGuys');
select test.lives('the Admin lists the sites', $$select pg_temp.d('wa', 'admin_read', 'wl_sites')$$);
select test.throws('Dispatch cannot', $$select pg_temp.d('wd', 'admin_read', 'wl_sites')$$, 'administrators');
