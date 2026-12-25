select test.suite('99 plans: Free and Pro for partner sites');
-- 0131 (REQ-115): what each plan shows, one month charged once, an old site keeps what it had, the money is income in the books
create function pg_temp.sha(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
create function pg_temp.sv(p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.server(p_name, p || jsonb_build_object('session', pg_temp.sha('pl-ant'))) $$;
create function pg_temp.pub(p_host text default 'ant.partners.test') returns jsonb language sql as $$ select public.server('wl_site_public', jsonb_build_object('host', p_host)) $$;
update app.settings set value = '"partners.test"' where key = 'wl_root_domain';
update app.service set wl_floor_cents = 10000 where active;
create temp table six as select array_agg(slug order by sort, slug) s from (select slug, sort from app.service where active order by sort, slug limit 6) x;
insert into public.cleanguys_fleets (id, slug, name, owner_email, phone, contact_name, legal_name, services, service_areas, status, platform_fee_pct)
select test.id('fleet:ant'), 'ant-test', 'Ant Exterior', 'ant@example.test', '+14165550190', 'An Ant', 'Ant Exterior Inc.', s, '{oakville}', 'active', 0 from six;
insert into app.sub_session (token_sha256, fleet_id, expires_at) values (pg_temp.sha('pl-ant'), test.id('fleet:ant'), now() + interval '1 day');
create function pg_temp.save(p_n integer) returns jsonb language sql as $$
  select pg_temp.sv('wl_site_save', jsonb_build_object('brand_name', 'Ant Exterior', 'slug', 'ant', 'color', '#1e40af', 'email', 'hello@ant.example.test', 'logo_key', 'site-logos/' || test.id('fleet:ant') || '/a.png',
    'prices', (select jsonb_agg(jsonb_build_object('service', x, 'from', '200')) from unnest((select s from six)[1:p_n]) x))) $$;
insert into app.staff (id, email, name, role, active) values (test.id('staff:plan-admin'), 'plan-admin@example.test', 'Pia Admin', 'admin', true) on conflict do nothing;

-- ---------------------------------------------------------------- free
select test.throws('no plan before there is a site', $$select pg_temp.sv('wl_plan_begin')$$, 'Save your site first');
select test.throws('the free plan refuses a sixth service', $$select pg_temp.save(6)$$, 'free plan has 5 services');
select pg_temp.save(5);
select pg_temp.sv('wl_site_publish', '{"live":true}');
select test.eq('free: five services and the Powered by line', (pg_temp.pub() ->> 'badge') || ':' || jsonb_array_length(pg_temp.pub() -> 'services'), 'true:5');
update app.settings set value = '3' where key = 'wl_free_services';
select test.eq('the number is a setting: the first three stay up', (select string_agg(x ->> 'slug', ',') from jsonb_array_elements(pg_temp.pub() -> 'services') x), (select array_to_string(s[1:3], ',') from six));
select test.throws('a hidden service takes no request', format($$select public.server('wl_request', '{"host":"ant.partners.test","service":"%s","name":"Kim Test","email":"kim@example.test","address":"1 Test St"}')$$, (select s[5] from six)), 'Choose a service');
select test.lives('a company over the number may still save what it has', $$select pg_temp.save(5)$$);
select test.throws('but not add', $$select pg_temp.save(6)$$, 'free plan has 3 services');
update app.settings set value = '5' where key = 'wl_free_services';
select test.eq('the screens read the price, the limit and the plan', (select (v #>> '{plan,plans,1,price_cents}') || ':' || (v ->> 'service_limit') || ':' || (v #>> '{plan,current}') || ':' || (v ->> 'before_plans') from (select pg_temp.sv('wl_site_get') v) x), '1500:5:free:false');

-- a proven domain is served on Pro only
select pg_temp.sv('wl_domain_set', '{"domain":"ant.example.test"}');
select pg_temp.sv('wl_domain_verified', jsonb_build_object('domain', 'ant.example.test', 'token', (select domain_token from app.sub_site where fleet_id = test.id('fleet:ant'))));
select test.eq('proven on the free plan: no certificate', public.server('wl_tls_allowed', '{"host":"ant.example.test"}') ->> 'ok', 'false');

-- ---------------------------------------------------------------- buying it
update app.settings set value = 'false' where key = 'wl_pro_on';
create function pg_temp.start(p_token text) returns jsonb language sql as $$
  select public.server('kit_plan_start', jsonb_build_object('p', (b -> 'party') || jsonb_build_object('subject', b ->> 'subject', 'plan', 'pro', 'party_id', b #>> '{party,id}', 'token_sha256', pg_temp.sha(p_token)))) from (select pg_temp.sv('wl_plan_begin') b) x $$;
create function pg_temp.pay(p_ref text, p_intent text, p_cents bigint default 1500) returns uuid language sql as $$
  select (public.server('kit_payment_record', jsonb_build_object('p', jsonb_build_object('reference', p_ref, 'party_id', test.id('fleet:ant'), 'kind', 'charge',
    'intent', jsonb_build_object('id', p_intent, 'status', 'succeeded', 'amount', p_cents, 'amount_received', p_cents, 'currency', 'cad', 'charge_id', 'ch_' || p_intent, 'customer_id', 'cus_ant', 'method_id', 'pm_ant', 'card', '{"brand":"visa","last4":"4242"}'::jsonb)))) #>> '{}')::uuid $$;
select test.throws('off sale: nobody can start it', $$select pg_temp.start('t0')$$, 'not on sale');
update app.settings set value = 'true' where key = 'wl_pro_on';
create temp table st as select pg_temp.start('t1') r;
select test.eq('the pay link is for one month at the price', (select (r ->> 'amount_cents') || ':' || (r ->> 'paid') || ':' || (r ->> 'reference' like 'PLAN-%') from st), '1500:false:true');
select test.eq('the pay page knows it is a plan', (select (v ->> 'what') || ':' || (v ->> 'back') from (select public.server('pay_view', jsonb_build_object('token_sha256', pg_temp.sha('t1'))) v) x), 'plan:/subcontractor/site');
select test.eq('nothing is on before the money', pg_temp.pub() ->> 'badge', 'true');
select pg_temp.pay((select r ->> 'reference' from st), 'pi_ant1');
select test.eq('paid: Pro is on', (select (public.server('kit_plan_settle', jsonb_build_object('p_number', r ->> 'reference')) ->> 'paid') from st), 'true');
select test.eq('and settling twice is one month', (select (public.server('kit_plan_settle', jsonb_build_object('p_number', r ->> 'reference')) ->> 'repeat') from st), 'true');
select test.eq('Pro: the own domain serves, no line, every service', (public.server('wl_tls_allowed', '{"host":"ant.example.test"}') ->> 'ok') || ':' || (pg_temp.pub('ant.example.test') ->> 'badge') || ':' || (pg_temp.pub() ->> 'origin'), 'true:false:https://ant.example.test');
select test.lives('Pro takes a sixth service', $$select pg_temp.save(6)$$);
select test.eq('six are shown', jsonb_array_length(pg_temp.pub() -> 'services'), 6);
select test.eq('the receipt goes to the company, once', (select count(*) from app.notification_outbox where template = 'subcontractor_plan_on' and to_address = 'ant@example.test' and vars ->> 'number' = (select r ->> 'reference' from st)), 1::bigint);
select test.throws('no second Pro', $$select pg_temp.start('t2')$$, 'already');
select test.eq('the installed phone app reads the same status as before', pg_temp.sv('wl_site_get') #>> '{site,domain,status}', 'active');
select test.eq('the partner''s emails carry its logo on Pro', (select app.wl_has(s, 'own_email_logo') from app.sub_site s where fleet_id = test.id('fleet:ant')), true);
select app.ledger_sweep('{}');
select test.eq('the books: income of the partner-site plans', (select sum(l.credit_cents)::bigint from app.journal j join app.journal_line l on l.journal_id = j.id where j.source_key in (select 'pay:' || y.id from app.payment y, st where y.reference = r ->> 'reference') and l.account_code = '4040'), 1500::bigint);

-- ---------------------------------------------------------------- the months after
update app.plan_subscription set period_end = now() - interval '1 minute' where subject = test.id('fleet:ant');
create temp table due as select public.server('kit_plan_renew_claim', '{"p_limit":5}') -> 0 r;
select test.eq('one renewal is claimed from the card on file', (select (r ->> 'method_id') || ':' || (r ->> 'amount_cents') from due), 'pm_ant:1500');
select test.eq('a second tick gets nothing', public.server('kit_plan_renew_claim', '{"p_limit":5}')::text, '[]');
select public.server('kit_plan_renew_result', jsonb_build_object('p', jsonb_build_object('charge_id', r ->> 'charge_id', 'attempt', 1, 'reason', 'card_declined', 'error', 'The card was declined.'))) from due;
select test.eq('refused: Pro stays on inside the grace and the company is told', (public.server('wl_tls_allowed', '{"host":"ant.example.test"}') ->> 'ok') || ':' || (select count(*) from app.notification_outbox where template = 'subcontractor_plan_payment_failed' and to_address = 'ant@example.test') || ':' || (pg_temp.sv('wl_site_get') #>> '{site,domain,status}'), 'true:1:past_due');
create temp table again as select pg_temp.start('t3') r;
select test.eq('paying the overdue month by a link is the same month', (select (a.r ->> 'reference') = (d.r ->> 'reference') from again a, due d), true);
select pg_temp.pay((select r ->> 'reference' from again), 'pi_ant2');
select public.server('kit_plan_settle', jsonb_build_object('p_number', r ->> 'reference')) from again;
select test.eq('paid: active, with a receipt', (select status from app.plan_subscription where subject = test.id('fleet:ant') and status <> 'ended') || ':' || (select count(*) from app.notification_outbox where template = 'subcontractor_plan_receipt' and to_address = 'ant@example.test'), 'active:1');
select pg_temp.pay((select r ->> 'reference' from again), 'pi_ant3');
select public.server('kit_plan_sweep');
select test.eq('the same month paid twice: one To do to refund it', (select count(*) from app.todo where kind = 'plan_payment' and role = 'finance' and title like 'Refund $15.00%'), 1::bigint);

-- ---------------------------------------------------------------- stopping
select pg_temp.sv('wl_plan_change', '{"do":"cancel"}');
select test.eq('stopped: on to the end of the paid month', (pg_temp.sv('wl_site_get') #>> '{site,domain,status}') || ':' || (public.server('wl_tls_allowed', '{"host":"ant.example.test"}') ->> 'ok'), 'canceling:true');
select pg_temp.sv('wl_plan_change', '{"do":"resume"}');
select test.eq('kept again', pg_temp.sv('wl_site_get') #>> '{site,domain,status}', 'active');
select pg_temp.sv('wl_plan_change', '{"do":"cancel"}');
update app.plan_subscription set period_end = now() - interval '1 minute' where subject = test.id('fleet:ant') and status = 'active';
select test.eq('the month is over: off before the tick', public.server('wl_tls_allowed', '{"host":"ant.example.test"}') ->> 'ok', 'false');
select public.server('kit_plan_sweep');
select test.eq('ended: the first five services, the line, the free address, the prices kept', (pg_temp.pub() ->> 'origin') || ':' || (pg_temp.pub() ->> 'badge') || ':' || jsonb_array_length(pg_temp.pub() -> 'services') || ':' || (select count(*) from app.sub_price where fleet_id = test.id('fleet:ant')), 'https://ant.partners.test:true:5:6');
select test.eq('the company is told', (select count(*) from app.notification_outbox where template = 'subcontractor_plan_ended' and to_address = 'ant@example.test'), 1::bigint);
select test.eq('the domain stays proven for next time', (select domain_verified_at is not null from app.sub_site where fleet_id = test.id('fleet:ant')), true);

-- ---------------------------------------------------------------- Admin includes it
create function pg_temp.adm(p jsonb) returns jsonb language sql as $$ select app.wl_plan_admin(test.id('staff:plan-admin'), p || jsonb_build_object('fleet_id', test.id('fleet:ant'))) $$;
select test.throws('only an Admin', $$select app.wl_plan_admin(gen_random_uuid(), jsonb_build_object('fleet_id', test.id('fleet:ant'), 'do', 'grant'))$$, 'administrators');
select test.throws('a past end date is refused', $$select pg_temp.adm('{"do":"grant","until":"2020-01-01"}')$$, 'end date');
select pg_temp.adm('{"do":"grant","note":"A test"}');
select test.eq('included: the domain serves and nothing is charged', (public.server('wl_tls_allowed', '{"host":"ant.example.test"}') ->> 'ok') || ':' || public.server('kit_plan_renew_claim')::text, 'true:[]');
select test.throws('an included plan has nothing to stop', $$select pg_temp.sv('wl_plan_change', '{"do":"cancel"}')$$, 'nothing to stop');
select test.eq('the Admin list shows it', (select x #>> '{plan,source}' from jsonb_array_elements(app.wl_sites_list('{}') -> 'rows') x where x ->> 'fleet_id' = test.id('fleet:ant')::text), 'granted');
select pg_temp.adm('{"do":"end"}');
select test.eq('taken back', public.server('wl_tls_allowed', '{"host":"ant.example.test"}') ->> 'ok', 'false');
select test.eq('both are in the audit log', (select count(*) from app.audit_log where action in ('plan.grant', 'plan.grant_end') and actor = test.id('staff:plan-admin')::text), 2::bigint);

-- ---------------------------------------------------------------- a suspended company is not charged again
create temp table more as select pg_temp.start('t4') r;
select pg_temp.pay((select r ->> 'reference' from more), 'pi_ant4');
select public.server('kit_plan_settle', jsonb_build_object('p_number', r ->> 'reference')) from more;
update public.cleanguys_fleets set status = 'suspended' where id = test.id('fleet:ant');
update app.plan_subscription set period_end = now() - interval '1 minute' where subject = test.id('fleet:ant') and status = 'active';
select test.eq('no renewal for a suspended company', public.server('kit_plan_renew_claim')::text, '[]');
update public.cleanguys_fleets set status = 'active' where id = test.id('fleet:ant');
select public.server('kit_plan_sweep');

-- ---------------------------------------------------------------- a site from before the plans
update app.sub_site set before_plans = true where fleet_id = test.id('fleet:ant');
select test.eq('an older site keeps every service and no line on the free plan', (pg_temp.pub() ->> 'badge') || ':' || jsonb_array_length(pg_temp.pub() -> 'services') || ':' || coalesce(pg_temp.sv('wl_site_get') ->> 'service_limit', 'all'), 'false:6:all');
select test.eq('its own domain still needs Pro', public.server('wl_tls_allowed', '{"host":"ant.example.test"}') ->> 'ok', 'false');
select test.eq('new companies sign the agreement that says it', (select version::text || ':' || (body like '%powered by CleanGuys%') || ':' || (body not like '%shows only the Subcontractor''s name%') from app.agreement_version where kind = 'subcontractor_agreement' order by version desc limit 1), '3:true:true');
