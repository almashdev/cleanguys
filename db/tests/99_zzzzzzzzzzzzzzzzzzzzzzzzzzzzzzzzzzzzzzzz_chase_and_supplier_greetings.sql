-- 0282 (platform REQ-150): a document to sign is chased, crew companies are greeted, and two days lie between marketing emails.
-- The kit's own tests cover the two texts; here is what CleanGuys adds: its To do, its server entry, who is greeted, its offer jobs.
select test.suite('chase and supplier greetings');
select test.mk_staff('sal282', 'sales') as sal \gset
create function pg_temp.door(p_name text, p jsonb) returns jsonb language sql as $$ select public.door((select id from app.staff where email like 'sal282%'), 'aal2', 'staff_do', p_name, p) $$;
-- ---------------------------------------------------------------- documents to sign
create temp table d as select (pg_temp.door('sign_doc_new', jsonb_build_object('title', 'Site waiver', 'file_key', 'sign/2027/01/' || gen_random_uuid() || '.pdf', 'file_sha256', repeat('a', 64), 'bytes', 1000, 'pages', 1,
  'signers', jsonb_build_array(jsonb_build_object('name', 'Wanda Waits', 'email', 'wanda282@example.ca', 'party_kind', 'other', 'party_id', '')))) ->> 'id')::uuid as id;
select pg_temp.door('sign_doc_save', jsonb_build_object('id', id, 'fields', jsonb_build_array(jsonb_build_object('id', 'a', 'kind', 'signature', 'who', 'signer', 'n', 0, 'page', 1, 'x', 0.1, 'y', 0.1, 'w', 0.3, 'h', 0.05)))) from d;
select pg_temp.door('sign_doc_send', jsonb_build_object('id', id, 'updated_at', public.door((select id from app.staff where email like 'sal282%'), 'aal2', 'staff_read', 'sign_doc', jsonb_build_object('id', id)) ->> 'updated_at',
  'sent_key', 'sign/2027/01/' || gen_random_uuid() || '.pdf', 'sent_sha256', repeat('b', 64))) is not null from d;
create function pg_temp.run() returns text language sql as $$ select coalesce(string_agg(m ->> 'code', ','), '') from jsonb_array_elements(public.server('sign_docs_chase', '{}')) m where m ->> 'to' = 'wanda282@example.ca' $$;
create function pg_temp.back(p_days int) returns void language sql as $$ update app.sign_doc_signer set told_at = now() - make_interval(days => p_days) where email = 'wanda282@example.ca' $$;
create function pg_temp.open_calls() returns text language sql as $$ select coalesce(string_agg(role || ' ' || url, ','), '') from app.todo where kind = 'sign_doc' and title like 'Call Wanda Waits%' and done_at is null $$;
select test.eq('nothing on the day it was sent', pg_temp.run(), '');
select pg_temp.back(2); select test.eq('two days later: a reminder, through the server''s entry', pg_temp.run(), 'document_reminder');
select pg_temp.back(3); select pg_temp.run(); select pg_temp.back(5); select test.eq('the third', pg_temp.run(), 'document_reminder');
select pg_temp.back(4); select test.eq('then no more emails', pg_temp.run(), '');
select test.eq('and the desk has its To do', pg_temp.open_calls(), 'sales /staff/documents/' || (select id from d));
update app.sign_doc set status = 'withdrawn', withdrawn_at = now() where id = (select id from d);
select test.eq('withdrawn: the To do closes', pg_temp.open_calls(), '');
set role service_role;
select test.throws('the server role calls it through its entry only', 'select app.sign_docs_chase()', 'permission denied');
reset role;

-- ---------------------------------------------------------------- crew companies are greeted
update app.settings set value = '"1 Test Street, Toronto"' where key = 'mailing_address';
insert into app.text_stop_sync (singleton, synced_at) values (true, now()) on conflict (singleton) do update set synced_at = excluded.synced_at;
update app.greeting_settings set enabled = true where id;
insert into public.cleanguys_fleets (slug, name, owner_email, status, contact_name) values
  ('g282a', 'Crew A', 'crewa282@example.ca', 'active', 'Ada Crew'), ('g282p', 'Crew P', 'crewp282@example.ca', 'paused', 'Pia Crew'),
  ('g282n', 'Crew N', 'crewn282@example.ca', 'applied', 'Ned Crew'), ('g282u', 'Crew U', 'crewu282@example.ca', 'active', 'Uma Crew'),
  ('g282o', 'Crew O', 'crewo282@example.ca', 'active', 'Oli Crew');
insert into app.email_suppression (address, reason) values ('crewu282@example.ca', 'unsubscribe');
insert into public.cleanguys_customers (email, name) values ('client282@example.ca', 'Cal Client'), ('offer282@example.ca', 'Ora Offered');
insert into app.contact_consent (email, brand_id, channel, status, basis) select e, 'cleanguys', 'email', 'granted', 'express' from unnest(array['client282@example.ca', 'offer282@example.ca']) e;
insert into app.notification_outbox (to_address, category, template, vars, unsubscribe_url, status, sent_at) values
  ('offer282@example.ca', 'marketing', 'client_season_reminder', '{}', 'https://x.example.test/u', 'sent', '2031-06-30 16:00+00'),
  ('crewo282@example.ca', 'marketing', 'subcontractor_invite', '{}', 'https://x.example.test/u', 'sent', '2031-06-30 16:00+00');
-- Canada Day 2031, 11:00 in Toronto
select app.greeting_open('2031-07-01 15:00+00') like 'canada_day:%' as opened \gset
select test.ok('the run opens', :'opened'::boolean);
create temp table n as select x ->> 'email' as email, (x ->> 'partner')::boolean as partner, x -> 'offer' as offer from jsonb_array_elements(app.greeting_next(200, '2031-07-01 15:00+00')) x;
select test.eq('working crews are greeted, with no code; the client has the code', (select string_agg(email || ' ' || partner || ' ' || (offer = '{}'::jsonb), ', ' order by email) from n where email like '%282@example.ca'),
  'client282@example.ca false false, crewa282@example.ca true true, crewo282@example.ca true true, crewp282@example.ca true true');
select test.eq('a client with an offer yesterday is not greeted', (select reason from app.greeting_send where email = 'offer282@example.ca'), 'another offer went to them in the last two days');

-- ---------------------------------------------------------------- two days between offers
select test.ok('rested with nothing sent', app.marketing_rested('nobody282@example.ca'));
select app.notify('client_game_code_reminder', 'later282@example.ca', '{}', 'later282', now() + interval '20 days') is null as off \gset
insert into app.notification_outbox (to_address, category, template, vars, unsubscribe_url, send_after) values ('later282@example.ca', 'marketing', 'client_game_code_reminder', '{}', 'https://x.example.test/u', now() + interval '20 days');
select test.ok('an email queued for weeks ahead holds nothing back', app.marketing_rested('later282@example.ca'));
update app.settings set value = 'true' where key in ('marketing_on', 'season_on');
update app.settings set value = to_jsonb(extract(month from now() at time zone 'America/Toronto')::int::text) where key = 'season_window_cleaning';
insert into public.cleanguys_customers (email, name, birthday) values ('bday282@example.ca', 'Bo Birthday', to_char(now() at time zone 'America/Toronto', 'MM-DD'));
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('bday282@example.ca', 'cleanguys', 'email', 'granted', 'express');
insert into app.notification_outbox (to_address, category, template, vars, unsubscribe_url, status, sent_at) values ('bday282@example.ca', 'marketing', 'client_season_reminder', '{}', 'https://x.example.test/u', 'sent', now() - interval '1 day');
select app.job_birthdays();
select test.eq('a birthday code waits', (select count(*) from app.notification_outbox where to_address = 'bday282@example.ca' and template = 'client_birthday_code'), 0::bigint);
update app.notification_outbox set sent_at = now() - interval '3 days' where to_address = 'bday282@example.ca';
select app.job_birthdays();
select test.eq('and goes two days later', (select count(*) from app.notification_outbox where to_address = 'bday282@example.ca' and template = 'client_birthday_code'), 1::bigint);
-- a season reminder and book again
insert into public.cleanguys_customers (email, name) values ('again282@example.ca', 'Ava Again') returning id as aid \gset
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('again282@example.ca', 'cleanguys', 'email', 'granted', 'express');
insert into public.cleanguys_jobs (job_number, customer_id, customer_email, service_type, service_address, status, scheduled_date)
  values ('J-282', :'aid', 'again282@example.ca', 'window_cleaning', '{}', 'paid', (now() at time zone 'America/Toronto')::date - 200);
update app.settings set value = '200' where key = 'book_again_days';
insert into app.notification_outbox (to_address, category, template, vars, unsubscribe_url, status, sent_at) values ('again282@example.ca', 'marketing', 'holiday_greeting', '{}', 'https://x.example.test/u', 'sent', now() - interval '1 day');
select app.job_season(); select app.job_book_again();
create function pg_temp.offers() returns text language sql as $$ select coalesce(string_agg(template, ',' order by template), '') from app.notification_outbox where to_address = 'again282@example.ca' and template in ('client_season_reminder', 'client_book_again') $$;
select test.eq('season and book again wait after a greeting', pg_temp.offers(), '');
update app.notification_outbox set sent_at = now() - interval '3 days' where to_address = 'again282@example.ca';
select app.job_season(); select app.job_book_again();
select test.eq('then one goes, and the other waits for its turn', pg_temp.offers(), 'client_season_reminder');
-- the prize code reminder waits as it is about to go
insert into app.game_play (token, visitor, game, prize_key) values ('tok282tok282tok282tok282', gen_random_uuid(), 'wheel', (select key from app.game_prize where not replay limit 1)) returning id as play \gset
insert into app.game_claim (play_id, code, first_name, email, visitor, prize_key, expires_at) values (:'play', 'CG282AAA', 'Gia', 'game282@example.ca', gen_random_uuid(), (select key from app.game_prize where not replay limit 1), now() + interval '3 days') returning id as claim \gset
insert into app.notification_outbox (to_address, category, template, vars, unsubscribe_url, dedupe_key, send_after) values ('game282@example.ca', 'marketing', 'client_game_code_reminder', '{}', 'https://x.example.test/u', 'client_game_code_reminder:' || :'claim', now() - interval '10 years');
insert into app.notification_outbox (to_address, category, template, vars, unsubscribe_url, status, sent_at) values ('game282@example.ca', 'marketing', 'client_season_reminder', '{}', 'https://x.example.test/u', 'sent', now() - interval '1 day');
select app.outbox_claim(200) is not null;
select test.ok('held until two days after the last offer', (select send_after between now() + interval '23 hours' and now() + interval '25 hours' and status = 'queued' from app.notification_outbox where dedupe_key = 'client_game_code_reminder:' || :'claim'));
update app.game_claim set expires_at = now() + interval '20 hours' where id = :'claim';
update app.notification_outbox set send_after = now() - interval '10 years' where dedupe_key = 'client_game_code_reminder:' || :'claim';
select app.outbox_claim(200) -> 'rows' @> '[{"template": "client_game_code_reminder"}]' as gone \gset
select test.ok('unless the code would end first: then it goes', :'gone'::boolean);

-- ---------------------------------------------------------------- a crew that deletes its account leaves the greetings
insert into app.sub_session (token_sha256, fleet_id, expires_at) select encode(sha256('del282'), 'hex'), id, now() + interval '1 day' from public.cleanguys_fleets where slug = 'g282a';
select public.server('sub_delete', jsonb_build_object('session', encode(sha256('del282'), 'hex'), 'confirm', 'delete')) is not null;
select test.eq('its greeting row is gone', (select count(*) from app.greeting_send where email = 'crewa282@example.ca'), 0::bigint);
