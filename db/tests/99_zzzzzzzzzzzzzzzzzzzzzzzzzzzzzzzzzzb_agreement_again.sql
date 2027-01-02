-- A new version of the subcontractor agreement (0262): companies that signed an older one are asked, reminded, and what happens after the date.
select test.suite('99 agreement again');
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:ag' || k), 'email', 'ag' || k || '@example.test', 'name', n, 'role', r)) is not null
  from (values ('a', 'Gia Admin', 'admin'), ('d', 'Gus Dispatch', 'dispatch')) x(k, n, r);
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:ag' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.sha(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
create function pg_temp.at(p_day integer, p_hour text default '14:00') returns timestamptz language sql as $$ select (pg_temp.today() + p_day + p_hour::time) at time zone 'America/Toronto' $$;
create function pg_temp.set(p_key text, p_value jsonb) returns jsonb language sql as $$ select pg_temp.d('a', 'admin_do', 'setting_set', jsonb_build_object('key', p_key, 'value', p_value)) $$;
create function pg_temp.ask(p_days integer) returns jsonb language sql as $$ select pg_temp.d('a', 'admin_do', 'agreement_again', jsonb_build_object('what', 'The payout part is clearer.', 'due_on', pg_temp.today() + p_days)) $$;
create function pg_temp.mails(p text) returns bigint language sql as $$ select count(*) from app.notification_outbox where template = 'subcontractor_sign_again' and to_address = p || '@example.test' $$;
create function pg_temp.state(p text) returns text language sql as $$ select concat_ws('|', status, paused_reason) from public.cleanguys_fleets where owner_email = p || '@example.test' $$;
create function pg_temp.start(p text, p_try text) returns uuid language plpgsql as $$
declare v_id uuid := (select id from public.cleanguys_fleets where owner_email = p || '@example.test'); v_req uuid;
begin
  perform public.server('sub_agreement_begin', jsonb_build_object('session', pg_temp.sha(p)));
  v_req := (public.server('kit_sign_request_create', jsonb_build_object('p', jsonb_build_object('token_sha256', pg_temp.sha(p || p_try), 'kind', 'subcontractor_agreement', 'subject', 'sub:' || v_id, 'party_id', v_id, 'signer_name', 'Jo Again', 'content_sha256', repeat('a', 64)))) #>> '{}')::uuid;
  perform public.server('sub_agreement_link', jsonb_build_object('session', pg_temp.sha(p), 'sign_request_id', v_req));
  return v_req;
end $$;
create function pg_temp.sign(p text, p_try text) returns void language plpgsql as $$
declare v uuid := pg_temp.start(p, p_try);
begin update app.sign_request set status = 'signed' where id = v; end $$;
create function pg_temp.crew(p text) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.cleanguys_fleets (slug, name, owner_email, contact_name, status, services, service_areas, applied_at, legal_name, phone, address, city)
  values (p, 'Crew ' || p, p || '@example.test', 'Jo Again', 'onboarding', '{gutter-cleaning}', '{milton}', now(), 'Crew ' || p || ' Inc.', '+14165550150', '1 Test Road', 'Milton') returning id into v;
  insert into app.sub_document (fleet_id, kind, file_key, expires_on, status) select v, k, 'sub-docs/' || v || '/' || k || '.pdf', pg_temp.today() + 200, 'approved' from unnest(array['insurance', 'wsib']) k;
  insert into app.connect_account (account_id, party_id, payouts_enabled, details_submitted) values ('acct_' || p, v, true, true);
  insert into app.sub_session (token_sha256, fleet_id, expires_at) values (pg_temp.sha(p), v, now() + interval '90 days');
  perform pg_temp.sign(p, 'first');
  return v;
end $$;
-- earlier suites leave companies behind: they are not part of this story
update public.cleanguys_fleets set status = 'suspended' where status in ('onboarding', 'active', 'paused') and not is_cleanguys;
select pg_temp.crew('again1') as c1, pg_temp.crew('again2') as c2 \gset
select test.eq('both signed and are active', pg_temp.state('again1') || ' ' || pg_temp.state('again2'), 'active active');
select max(version) as v0 from app.agreement_version where kind = 'subcontractor_agreement' \gset
select test.throws('signed once is enough while nothing is asked', $$select pg_temp.start('again1', 'x')$$, 'already signed');

-- publishing alone asks nobody
select pg_temp.d('a', 'admin_do', 'agreement_draft_save', jsonb_build_object('kind', 'subcontractor_agreement', 'title', 'CleanGuys Subcontractor Agreement', 'body', 'Made between CleanGuys and {{company}}, by {{signer}}. Paid {{hold_days}} days after approval.')) is not null;
select pg_temp.d('a', 'admin_do', 'agreement_publish', jsonb_build_object('kind', 'subcontractor_agreement', 'read', true, 'seen', pg_temp.d('a', 'admin_read', 'agreements') #>> '{one,draft,seen}')) is not null;
select test.throws('a new version alone does not reopen it', $$select pg_temp.start('again1', 'x')$$, 'already signed');
select test.throws('off until an Admin turns it on', 'select pg_temp.ask(20)', 'Turn on');
select pg_temp.set('sub_resign_on', 'true') is not null;
select test.throws('Dispatch ask nobody', $$select pg_temp.d('d', 'admin_do', 'agreement_again', '{}')$$, 'administrators');
select test.throws('a date too soon', 'select pg_temp.ask(3)', 'so every company has time');
select test.throws('what changed is needed', format('select pg_temp.d(''a'', ''admin_do'', ''agreement_again'', %L)', jsonb_build_object('due_on', pg_temp.today() + 20)), 'Say what changed');
select test.eq('asked: both', pg_temp.ask(20) ->> 'asked', '2');
select test.throws('asked once for each version', 'select pg_temp.ask(20)', 'asked to sign this version already');
select test.eq('one email each, with the date', pg_temp.mails('again1') || ' ' || pg_temp.mails('again2') || ' ' || (select vars ->> 'due' from app.notification_outbox where template = 'subcontractor_sign_again' and to_address = 'again1@example.test'), '1 1 ' || to_char(pg_temp.today() + 20, 'FMMonth FMDD, YYYY'));
select test.eq('its first page says so', public.server('sub_home', jsonb_build_object('session', pg_temp.sha('again1'))) #>> '{sign_again,what}', 'The payout part is clearer.');
select test.eq('they work on as before', pg_temp.state('again1') || (select (agreement_signed_at is not null)::text from public.cleanguys_fleets where id = :'c1'), 'activetrue');

-- opening the new one is not signing it
select pg_temp.start('again2', 'opened') is not null;
select test.eq('opened, still on the old version', app.sub_signed_version(:'c2'), :'v0'::integer);
-- one signs
select pg_temp.sign('again1', 'second') is not null;
select test.eq('signed: the new version, and the first copy is still there', app.sub_signed_version(:'c1') || ' ' || (select count(*) from app.sign_request where subject = 'sub:' || :'c1' and status = 'signed'), (:'v0'::integer + 1) || ' 2');
select test.throws('and it is closed again', $$select pg_temp.start('again1', 'third')$$, 'already signed');

-- the reminders: 7 and 2 days before, in the daytime, once each, only who has not signed
select app.sub_resign_tick(pg_temp.at(10)) is not null;
select test.eq('10 days before: nothing', pg_temp.mails('again2'), 1::bigint);
select app.sub_resign_tick(pg_temp.at(13, '06:00')) is not null;
select test.eq('not at six in the morning', pg_temp.mails('again2'), 1::bigint);
select app.sub_resign_tick(pg_temp.at(13)) is not null; select app.sub_resign_tick(pg_temp.at(14)) is not null;
select test.eq('7 days before: one', pg_temp.mails('again2'), 2::bigint);
select app.sub_resign_tick(pg_temp.at(18)) is not null; select app.sub_resign_tick(pg_temp.at(20)) is not null;
select test.eq('2 days before: one more, and none on the day', pg_temp.mails('again2') || ' ' || pg_temp.mails('again1'), '3 1');

-- after the date: a To-do for Dispatch, and nothing else unless an Admin chose it
select app.sub_resign_tick(pg_temp.at(21)) is not null; select app.sub_resign_tick(pg_temp.at(22)) is not null;
select test.eq('one To-do, offers go on', (select string_agg(role || ': ' || title, ';') from app.todo where kind = 'sub_resign' and done_at is null) || ' ' || pg_temp.state('again2'), 'dispatch: Call Crew again2: the new agreement is not signed active');
select pg_temp.set('sub_resign_pause', 'true') is not null;
select app.sub_resign_tick(pg_temp.at(23)) is not null;
select test.eq('with the other choice the offers stop', pg_temp.state('again2'), 'paused|The new agreement is not signed yet');
select test.eq('the company reads why', (select vars ->> 'reason' from app.notification_outbox where template = 'subcontractor_paused' and to_address = 'again2@example.test'), 'The new agreement is not signed yet. Sign it in the portal and offers come back at once');
select pg_temp.d('d', 'staff_do', 'sub_status', jsonb_build_object('id', :'c2', 'status', 'active')) is not null;
select app.sub_resign_tick(pg_temp.at(24)) is not null;
select test.eq('Dispatch put the offers back on: they stay on', pg_temp.state('again2'), 'active');
update public.cleanguys_fleets set status = 'paused', paused_reason = app.sub_resign_reason() where id = :'c2';
select pg_temp.sign('again2', 'late') is not null;
select test.eq('signed late: offers are back, the To-do is done', pg_temp.state('again2') || (select count(*) from app.todo where kind = 'sub_resign' and done_at is null), 'active0');
select test.eq('the list says who signed what', (select string_agg((c ->> 'name') || ' ' || ((c ->> 'version')::integer - :'v0'::integer), ', ' order by c ->> 'name') from jsonb_array_elements(pg_temp.d('a', 'admin_read', 'agreements') #> '{again,companies}') c), 'Crew again1 1, Crew again2 1');

-- an expired paper still holds a company back after it signed
update public.cleanguys_fleets set status = 'paused', paused_reason = app.sub_resign_reason() where id = :'c2';
update app.sub_document set status = 'rejected' where fleet_id = :'c2' and kind = 'wsib';
select app.sub_refresh(:'c2') is not null;
select test.eq('papers come first', pg_temp.state('again2'), 'paused|documents');
-- called off
select pg_temp.d('a', 'admin_do', 'agreement_again_cancel', jsonb_build_object('id', (select id from app.sub_resign where cancelled_at is null))) is not null;
select test.throws('called off once', format('select pg_temp.d(''a'', ''admin_do'', ''agreement_again_cancel'', %L)', jsonb_build_object('id', (select id from app.sub_resign limit 1))), 'closed already');
select test.throws('everyone signed the version: nobody to ask', 'select pg_temp.ask(20)', 'Every company signed');
select pg_temp.set('sub_resign_on', 'false') is not null; select pg_temp.set('sub_resign_pause', 'false') is not null;
