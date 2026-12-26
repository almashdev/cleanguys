-- REQ-112 the Live map (0133): visits come in through public.server, Admin and Sales read the map through the door, the hub through
-- live_map_data; leads and jobs stand at their town; nothing personal is in the answer; old visits go with the daily purge. The small
-- read (0160) says who is here now, to the same people.
select test.suite('live map');
insert into app.staff (id, email, name, role, active) values
  ('00000000-0000-4000-8000-000001130001', 'lm-sales@example.test', 'Lou Sales', 'sales', true),
  ('00000000-0000-4000-8000-000001130002', 'lm-dispatch@example.test', 'Di Dispatch', 'dispatch', true);
create function pg_temp.map(p_staff text, p_aal text default 'aal2') returns jsonb language sql as $$ select public.door(('00000000-0000-4000-8000-00000113000' || p_staff)::uuid, p_aal, 'staff_read', 'live_map', '{}') $$;
create function pg_temp.map_now(p_staff text, p_aal text default 'aal2') returns jsonb language sql as $$ select public.door(('00000000-0000-4000-8000-00000113000' || p_staff)::uuid, p_aal, 'staff_read', 'live_map', '{"part":"now"}') $$;
create function pg_temp.pin(p_id text) returns jsonb language sql as $$ select x from jsonb_array_elements(pg_temp.map('1') -> 'pins') x where x ->> 'id' = p_id $$;
create temp table lm_topic as select coalesce((select version from app.live_topic where topic = 'visitors'), 0) as v;

-- a visitor in Montréal asks for a quote in Markham: the visit is found by its own id, not the browser's
select public.server('track_ingest', '{"sid":"10100000-0000-4000-8000-000000000001","vid":"10100000-0000-4000-8000-0000000000a1","consent":"essential","landing":"/","events":[{"k":"page_view","path":"/quote"}]}');
select test.eq('a visit is kept', public.server('visit_seen', '{"event":"page","session":"10100000-0000-4000-8000-000000000001","visitor":"lm-day-key-0001","path":"/quote?x=1","source":"google","device":"phone","country":"CA","region":"QC","city":"Montréal","lat":"45.5088","lng":"-73.5878"}'), 'true'::jsonb);
select test.eq('its place is rounded and its page has no query', (select path || ' ' || lat || ' ' || lng || ' ' || city from app.visit_live where visitor = 'lm-day-key-0001'), '/quote 45.51 -73.59 Montréal');
select test.ok('the visitors screens are told', (select version from app.live_topic where topic = 'visitors') > (select v from lm_topic));
select test.eq('a visit with no place counts', public.server('visit_seen', '{"event":"page","session":"10100000-0000-4000-8000-000000000002","visitor":"lm-day-key-0002","path":"/"}'), 'true'::jsonb);
select test.ok('it is one of the unplaced', (pg_temp.map('1') ->> 'unplaced')::integer >= 1);
select public.server('submit_quote_request', '{"service":"gutter-cleaning","name":"Mona Mapp","email":"lm-lead@example.test","phone":"+15550113010","city":"Markham","address":"1 Test Street","visitor":"10100000-0000-4000-8000-0000000000a1"}');
create temp table lm as select 'lead:' || id as lead from app.lead where email = 'lm-lead@example.test';
select test.eq('the lead stands at its town, live, on the page it is on', (select concat_ws('|', x ->> 'city', x ->> 'title', x ->> 'live', x ->> 'path') from (select pg_temp.pin(lead) x from lm) q), 'Markham|Gutter Cleaning in Markham|true|/quote');
select test.ok('at the middle of the town, not the address', (select abs((x ->> 'lat')::numeric - 43.88) < 0.1 from (select pg_temp.pin(lead) x from lm) q));
select test.eq('its visit is not drawn a second time', (select count(*) from jsonb_array_elements(pg_temp.map('1') -> 'pins') x where x ->> 'id' = 'visit:' || (select id from app.visit_live where visitor = 'lm-day-key-0001')), 0::bigint);
select test.ok('no name, email, phone or address is in the map', pg_temp.map('1')::text !~* 'mona|example\.test|5550113010|test street|lm-day-key');
insert into public.cleanguys_jobs (id, job_number, customer_email, service_type, service_address, status) values
  ('10100000-0000-4000-8000-0000000000b1', 'LM-1', 'lm-job@example.test', 'window_cleaning', '{"line1":"2 Test Street","city":"Oakville"}', 'scheduled'),
  ('10100000-0000-4000-8000-0000000000b2', 'LM-2', 'lm-job@example.test', 'window_cleaning', '{"line1":"2 Test Street","city":"Oakville"}', 'cancelled');
select test.eq('a job is on the map and opens', (select concat_ws('|', x ->> 'title', x ->> 'href') from (select pg_temp.pin('order:10100000-0000-4000-8000-0000000000b1') x) q), 'Window Cleaning in Oakville|/staff/jobs/10100000-0000-4000-8000-0000000000b1');
select test.ok('a cancelled job is not', pg_temp.pin('order:10100000-0000-4000-8000-0000000000b2') is null);
-- 0160 the small read: the people on the site now, with the pin's own id, and a mark that moves when something new came in
select test.eq('who is here now is the pin of the whole map', (select concat_ws('|', x ->> 'id', x ->> 'kind', x ->> 'path', x ->> 'city') from jsonb_array_elements(pg_temp.map_now('1') -> 'now') x where x ->> 'id' = (select lead from lm)), (select lead from lm) || '|lead|/quote|Montréal');
select test.eq('it counts the same people', pg_temp.map_now('1') ->> 'live_now', pg_temp.map('1') ->> 'live_now');
select test.ok('it carries no pins and no personal data', not pg_temp.map_now('1') ? 'pins' and pg_temp.map_now('1')::text !~* 'mona|example\.test|5550113010|test street|lm-day-key');
create temp table lm_mark as select pg_temp.map_now('1') ->> 'mark' as v;
select test.ok('the mark knows the lead and the job', (select v ~ 'lead' and v ~ 'order' from lm_mark));
update app.lead set status = 'spam' where email = 'lm-lead@example.test';
select test.ok('spam is not on the map', (select pg_temp.pin(lead) is null from lm));
select test.ok('and the mark moves', pg_temp.map_now('1') ->> 'mark' is distinct from (select v from lm_mark));
select test.throws('Dispatch has no small read either', $$select pg_temp.map_now('2')$$, 'role');
select test.throws('the small read needs the second step', $$select pg_temp.map_now('1', 'aal1')$$, 'second step');

select test.throws('Dispatch has no map', $$select pg_temp.map('2')$$, 'role');
select test.throws('the map needs the second step', $$select pg_temp.map('1', 'aal1')$$, 'second step');
select test.eq('the hub reads the same map', jsonb_typeof(public.server('live_map_data', '{}') -> 'pins'), 'array');
select test.eq('no browser role and no server role can call it past the entries', (select count(*) from pg_proc p, unnest(array['anon', 'authenticated', 'service_role']) r where p.pronamespace = 'app'::regnamespace and p.proname in ('visit_seen', 'live_map', 'live_map_now', 'live_map_data', 'live_map_pins', 'visit_live_purge') and has_function_privilege(r, p.oid, 'execute')), 0::bigint);
select test.eq('a closed page leaves the map', public.server('visit_seen', '{"event":"end","session":"10100000-0000-4000-8000-000000000001","visitor":"lm-day-key-0001"}'), 'true'::jsonb);
update app.visit_live set last_seen = now() - interval '9 days' where visitor = 'lm-day-key-0002';
select public.server('job_visitor_purge');
select test.ok('the daily purge takes visits older than 8 days', not exists (select 1 from app.visit_live where visitor = 'lm-day-key-0002'));
select test.ok('the newest privacy policy says it', (select body_md like '%The area a visit comes from%' from app.legal_text where slug = 'privacy' order by version desc limit 1));

delete from app.visit_live where visitor like 'lm-day-key-%';
delete from public.cleanguys_jobs where customer_email = 'lm-job@example.test';
delete from app.lead where email = 'lm-lead@example.test';
delete from app.visitor_session where vid = '10100000-0000-4000-8000-0000000000a1';
update app.staff set active = false where email like 'lm-%';
