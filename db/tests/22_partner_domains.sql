select test.suite('22 partner domains');
-- 0040, 0111: every partner site is free at <name>.<root>; an own domain is proven by the company's own TXT record and served
-- while it is paid. The monthly own domain of 0040 (its subscription columns) keeps working beside Pro (db/tests/99_plans.sql).
create function pg_temp.sha(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
create function pg_temp.sv(p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.server(p_name, p || jsonb_build_object('session', pg_temp.sha('wd-bee'))) $$;
update app.settings set value = '"partners.test"' where key = 'wl_root_domain';
insert into public.cleanguys_fleets (id, slug, name, owner_email, phone, contact_name, legal_name, services, service_areas, status, platform_fee_pct)
values (test.id('fleet:bee'), 'bee-test', 'Bee Exterior', 'bee@example.test', '+14165550180', 'Bo Bee', 'Bee Exterior Inc.', '{gutter-cleaning}', '{oakville}', 'active', 0);
insert into app.sub_session (token_sha256, fleet_id, expires_at) values (pg_temp.sha('wd-bee'), test.id('fleet:bee'), now() + interval '1 day');
update app.service set wl_floor_cents = 15000 where slug = 'gutter-cleaning';
select pg_temp.sv('wl_site_save', '{"brand_name":"Bee Exterior","slug":"bee","color":"#1e40af","email":"hello@bee.example.test","prices":[{"service":"gutter-cleaning","from":"180"}]}');
select pg_temp.sv('wl_site_publish', '{"live":true}');

-- free at once: no sender setting, no own domain
select test.eq('the site is live on its free address', public.server('wl_site_public', '{"host":"bee.partners.test"}') ->> 'origin', 'https://bee.partners.test');
select test.eq('the free address gets a certificate', public.server('wl_tls_allowed', '{"host":"bee.partners.test"}') ->> 'ok', 'true');
select test.eq('the add-on price and grace are settings', (select jsonb_build_array(app.setting_int('wl_domain_price_cents'), app.setting_int('wl_domain_grace_days'))::text), '[1500, 7]');

-- the domain: written, proven, then paid
select test.throws('a domain with the platform''s name is refused', $$select pg_temp.sv('wl_domain_set', '{"domain":"cleanguys-bee.ca"}')$$, 'platform');
select test.throws('the free root is not an own domain', $$select pg_temp.sv('wl_domain_set', '{"domain":"x.partners.test"}')$$, 'free address already works');
select test.throws('a bad domain is refused', $$select pg_temp.sv('wl_domain_set', '{"domain":"not a domain"}')$$, 'does not look right');
select pg_temp.sv('wl_domain_set', '{"domain":"https://www.Bee-Exterior.example.test/"}');
select test.eq('the domain is saved in plain form', (select custom_domain from app.sub_site where fleet_id = test.id('fleet:bee')), 'bee-exterior.example.test');
select test.eq('an unpaid, unproven domain is no site and no certificate', coalesce(public.server('wl_site_public', '{"host":"bee-exterior.example.test"}')::text, 'none') || ':' || (public.server('wl_tls_allowed', '{"host":"bee-exterior.example.test"}') ->> 'ok'), 'none:false');
select test.eq('the check asks for a name of ours and a token of the company''s own', (select (c ->> 'target') || ':' || (c ->> 'token' ~ '^cleanguys-site-[0-9a-f]{32}$') from (select pg_temp.sv('wl_domain_context') c) x), 'sites.partners.test:true');
select test.throws('no token: not proven', $$select pg_temp.sv('wl_domain_verified', '{"domain":"bee-exterior.example.test"}')$$, 'TXT record');
select test.throws('a wrong token: not proven', $$select pg_temp.sv('wl_domain_verified', '{"domain":"bee-exterior.example.test","token":"cleanguys-site-00000000000000000000000000000000"}')$$, 'TXT record');
create function pg_temp.prove(p_domain text) returns jsonb language sql as $$ select pg_temp.sv('wl_domain_verified', jsonb_build_object('domain', p_domain, 'token', (select domain_token from app.sub_site where fleet_id = test.id('fleet:bee')))) $$;
select pg_temp.prove('bee-exterior.example.test');
select test.eq('proven but not paid: still not served', public.server('wl_tls_allowed', '{"host":"bee-exterior.example.test"}') ->> 'ok', 'false');

-- an event for another company's domain cannot touch this site; the first event is matched by the checkout's company id
select test.eq('an unknown subscription is ignored', public.server('wl_domain_event', '{"sub_id":"sub_zzz","status":"active"}') ->> 'ignored', 'true');
select public.server('wl_domain_event', jsonb_build_object('sub_id', 'sub_bee1', 'fleet_id', test.id('fleet:bee'), 'customer', 'cus_bee', 'status', 'active', 'period_end', (now() + interval '30 days')::text));
select test.eq('paid: the own domain serves and is the site''s address', (public.server('wl_tls_allowed', '{"host":"bee-exterior.example.test"}') ->> 'ok') || ':' || (public.server('wl_site_public', '{"host":"bee-exterior.example.test"}') ->> 'origin'), 'true:https://bee-exterior.example.test');
select test.eq('the free address keeps working beside it', public.server('wl_tls_allowed', '{"host":"bee.partners.test"}') ->> 'ok', 'true');
select test.eq('the company is told', (select count(*) from app.notification_outbox where template = 'subcontractor_domain_on'), 1::bigint);
select test.eq('both hosts are on the proxy map', (select jsonb_agg(h order by h)::text from jsonb_array_elements_text(public.server('wl_hosts')) h where h like 'bee%'), '["bee-exterior.example.test", "bee.partners.test"]');
select test.throws('Pro is refused while the old monthly domain is paid: it has all of Pro', $$select pg_temp.sv('wl_plan_begin')$$, 'already paid');
select test.eq('a second subscription event is not applied', public.server('wl_domain_event', jsonb_build_object('sub_id', 'sub_bee2', 'fleet_id', test.id('fleet:bee'), 'status', 'active')) ->> 'ignored', 'true');
select test.eq('another company cannot use the domain', (select count(*) from app.sub_site where custom_domain = 'bee-exterior.example.test'), 1::bigint);

-- a failed payment: on through the grace period
select public.server('wl_domain_event', '{"sub_id":"sub_bee1","status":"past_due"}');
select test.eq('past due: the domain stays on, the grace is set', (select domain_sub_status || ':' || (domain_grace_until > now() + interval '6 days') || ':' || (domain_grace_until < now() + interval '8 days') from app.sub_site where fleet_id = test.id('fleet:bee')), 'past_due:true:true');
select test.eq('the company is told of the failed payment once', (select count(*) from app.notification_outbox where template = 'subcontractor_domain_payment_failed'), 1::bigint);
select public.server('wl_domain_event', '{"sub_id":"sub_bee1","status":"past_due"}');
select test.eq('a repeat does not move the grace or tell again', (select count(*) from app.notification_outbox where template = 'subcontractor_domain_payment_failed'), 1::bigint);
select test.eq('the sweep leaves it alone inside the grace', public.server('job_wl_domains') ->> 'ended', '0');
update app.sub_site set domain_grace_until = now() + interval '1 day' where fleet_id = test.id('fleet:bee');
select public.server('job_wl_domains');
select test.eq('two days before the end: a reminder', (select count(*) from app.notification_outbox where template = 'subcontractor_domain_payment_failed'), 2::bigint);
select public.server('job_wl_domains');
select test.eq('the reminder goes once', (select count(*) from app.notification_outbox where template = 'subcontractor_domain_payment_failed'), 2::bigint);
select public.server('wl_domain_event', '{"sub_id":"sub_bee1","status":"active"}');
select test.eq('a paid invoice puts it right: active, no grace', (select domain_sub_status || ':' || coalesce(domain_grace_until::text, 'none') from app.sub_site where fleet_id = test.id('fleet:bee')), 'active:none');

-- past the grace: back to the free address, the provider subscription to cancel
select public.server('wl_domain_event', '{"sub_id":"sub_bee1","status":"past_due"}');
update app.sub_site set domain_grace_until = now() - interval '1 minute' where fleet_id = test.id('fleet:bee');
select test.eq('a lapsed grace is no certificate even before the sweep', public.server('wl_tls_allowed', '{"host":"bee-exterior.example.test"}') ->> 'ok', 'false');
create temp table swept as select public.server('job_wl_domains') as r;
select test.eq('the sweep ends it and lists the subscription to cancel', (select r::text from swept), '{"ended": 1, "cancel": ["sub_bee1"]}');
select test.eq('ended: the site is back on its free address', public.server('wl_site_public', '{"host":"bee.partners.test"}') ->> 'origin', 'https://bee.partners.test');
select test.eq('the company is told it is back on the free address', (select count(*) from app.notification_outbox where template = 'subcontractor_domain_ended'), 1::bigint);
select test.eq('a late event about the ended subscription changes nothing', public.server('wl_domain_event', '{"sub_id":"sub_bee1","status":"active"}') ->> 'ignored', 'true');
select test.eq('the Admin sees it', (select count(*) from app.activity where summary like 'Own domain ended for Bee Exterior%'), 1::bigint);

-- subscribing again, then cancelling: on to the end of the paid month
select test.lives('Pro can be bought now', $$select pg_temp.sv('wl_plan_begin')$$);
select public.server('wl_domain_event', jsonb_build_object('sub_id', 'sub_bee3', 'fleet_id', test.id('fleet:bee'), 'status', 'active', 'period_end', (now() + interval '20 days')::text));
select public.server('wl_domain_event', jsonb_build_object('sub_id', 'sub_bee3', 'status', 'active', 'cancel_at_period_end', true, 'period_end', (now() + interval '20 days')::text));
select test.eq('cancelled: still on until the month ends', (select domain_sub_status from app.sub_site where fleet_id = test.id('fleet:bee')) || ':' || (public.server('wl_tls_allowed', '{"host":"bee-exterior.example.test"}') ->> 'ok'), 'canceling:true');
select test.eq('the company is told when it ends', (select count(*) from app.notification_outbox where template = 'subcontractor_domain_ending'), 1::bigint);
update app.sub_site set domain_period_end = now() - interval '1 minute' where fleet_id = test.id('fleet:bee');
select test.eq('the month ran out: no certificate', public.server('wl_tls_allowed', '{"host":"bee-exterior.example.test"}') ->> 'ok', 'false');
create temp table swept2 as select public.server('job_wl_domains') as r;
select test.eq('the sweep ends it, nothing to cancel at the provider', (select r::text from swept2), '{"ended": 1, "cancel": []}');
select public.server('wl_domain_event', '{"sub_id":"sub_bee3","status":"canceled","deleted":true}');
select test.eq('the provider''s own end is no second notice', (select count(*) from app.notification_outbox where template = 'subcontractor_domain_ended'), 2::bigint);

-- changing the domain asks for a new proof
select pg_temp.sv('wl_domain_set', '{"domain":"bee-two.example.test"}');
select test.eq('a changed domain is not proven', (select domain_verified_at is null from app.sub_site where fleet_id = test.id('fleet:bee')), true);
select pg_temp.sv('wl_domain_set', '{"domain":""}');
select test.eq('clearing the domain', (select custom_domain is null from app.sub_site where fleet_id = test.id('fleet:bee')), true);

-- one company can never take another's domain, and never block it by writing it down (0111)
insert into public.cleanguys_fleets (id, slug, name, owner_email, phone, contact_name, legal_name, services, service_areas, status, platform_fee_pct)
values (test.id('fleet:wasp'), 'wasp-test', 'Wasp Exterior', 'wasp@example.test', '+14165550181', 'Wo Wasp', 'Wasp Exterior Inc.', '{gutter-cleaning}', '{oakville}', 'active', 0);
insert into app.sub_session (token_sha256, fleet_id, expires_at) values (pg_temp.sha('wd-wasp'), test.id('fleet:wasp'), now() + interval '1 day');
create function pg_temp.wasp(p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.server(p_name, p || jsonb_build_object('session', pg_temp.sha('wd-wasp'))) $$;
select pg_temp.wasp('wl_site_save', '{"brand_name":"Wasp Exterior","slug":"wasp","color":"#1e40af","email":"hello@wasp.example.test","prices":[{"service":"gutter-cleaning","from":"180"}]}');
select pg_temp.wasp('wl_domain_set', '{"domain":"shared.example.test"}');
select test.lives('a name another company only wrote down is free to write', $$select pg_temp.sv('wl_domain_set', '{"domain":"shared.example.test"}')$$);
select test.throws('another company''s token proves nothing', $$select pg_temp.wasp('wl_domain_verified', jsonb_build_object('domain', 'shared.example.test', 'token', (select domain_token from app.sub_site where fleet_id = test.id('fleet:bee'))))$$, 'TXT record');
select pg_temp.prove('shared.example.test');
select test.throws('once proven, a second company cannot prove it', $$select pg_temp.wasp('wl_domain_verified', jsonb_build_object('domain', 'shared.example.test', 'token', (select domain_token from app.sub_site where fleet_id = test.id('fleet:wasp'))))$$, 'used by another site');
select pg_temp.wasp('wl_domain_set', '{"domain":""}');
select test.throws('nor write it again', $$select pg_temp.wasp('wl_domain_set', '{"domain":"www.shared.example.test"}')$$, 'used by another site');
select test.eq('the two companies have tokens of their own', (select count(distinct domain_token) from app.sub_site where fleet_id in (test.id('fleet:bee'), test.id('fleet:wasp'))), 2::bigint);
select test.eq('checking again keeps the day it was proven', (select (pg_temp.prove('shared.example.test') ->> 'ok')), 'true');
