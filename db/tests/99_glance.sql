select test.suite('99 glance');
-- 0143 (REQ-120): the phone that shows a person's widget and card belongs to the signed-in person; the facts are numbers,
-- times and states; a card is given once; a change is looked at on the next minute.
create function pg_temp.sha(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
insert into public.cleanguys_fleets (id, slug, name, owner_email, status) values (test.id('fleet:gl'), 'gl-crew', 'Glance Crew', 'gl-crew@example.test', 'active');
insert into app.sub_session (token_sha256, fleet_id, expires_at) values (pg_temp.sha('gl-crew'), test.id('fleet:gl'), now() + interval '1 day');
insert into app.staff (id, email, name, role) values (test.id('staff:gl'), 'gl-staff@example.test', 'Glance Staff', 'dispatch');
insert into public.cleanguys_jobs (id, job_number, customer_email, fleet_id, status, service_address, service_type, scheduled_date, scheduled_time_start) values
  (test.id('job:gl1'), 'CG-J-990001', 'Glance@Example.test', test.id('fleet:gl'), 'scheduled', '{"street": "12 Example Street", "city": "Ajax"}', 'window_cleaning', pg_temp.today(), '09:30'),
  (test.id('job:gl2'), 'CG-J-990002', 'glance@example.test', test.id('fleet:gl'), 'scheduled', '{"street": "14 Example Street", "city": "Ajax"}', 'snow_removal', pg_temp.today() + 3, null);

select test.eq('late: the arrival time is over and nobody set off', (select string_agg(app.glance_late(jsonb_populate_record(j, x))::text, ' ' order by n) from public.cleanguys_jobs j,
  (values (1, jsonb_build_object('scheduled_date', (now() at time zone 'America/Toronto' - interval '3 hours')::date, 'scheduled_time_start', (now() at time zone 'America/Toronto' - interval '3 hours')::time)),
          (2, jsonb_build_object('scheduled_date', (now() at time zone 'America/Toronto' - interval '3 hours')::date, 'scheduled_time_start', (now() at time zone 'America/Toronto' - interval '3 hours')::time, 'status', 'en_route')),
          (3, jsonb_build_object('scheduled_date', (now() at time zone 'America/Toronto' + interval '3 hours')::date, 'scheduled_time_start', (now() at time zone 'America/Toronto' - interval '3 hours')::time, 'scheduled_time_end', (now() at time zone 'America/Toronto' + interval '3 hours')::time)),
          (4, jsonb_build_object('scheduled_date', pg_temp.today() - 1))) v(n, x) where j.id = test.id('job:gl2')), 'true false false false');

create temp table o as select public.server('glance_open', jsonb_build_object('kind', 'client', 'email', 'Glance@example.test', 'token', repeat('g', 40), 'platform', 'ios', 'app', '1.1.0', 'start', repeat('ab', 32))) v;
select test.eq('a client sees their own visits, the next first', (select string_agg(x ->> 'number', ',') from o, jsonb_array_elements(v -> 'facts' -> 'jobs') x), 'CG-J-990001,CG-J-990002');
select test.eq('with the time in Toronto', (select (v -> 'facts' -> 'jobs' -> 0 ->> 'at')::timestamptz from o), (pg_temp.today() + time '09:30') at time zone 'America/Toronto');
select test.ok('no address, name, email or amount is in the facts', (select (v -> 'facts')::text !~* 'example|ajax|street|cents|amount' from o));
select test.eq('the phone is kept as the client''s', (select who from app.glance_phone where token = repeat('g', 40)), 'client:glance@example.test');
select test.eq('who the body names does not count', public.server('glance_open', jsonb_build_object('kind', 'client', 'email', 'other@example.test', 'who', 'client:glance@example.test')) -> 'facts' -> 'jobs', '[]'::jsonb);
select test.throws('a crew phone needs its session', $$select public.server('glance_open', jsonb_build_object('kind', 'crew', 'session', 'nope'))$$, 'ign');
select test.throws('a staff member who is not active is nobody', $$select public.server('glance_open', jsonb_build_object('kind', 'staff', 'staff_id', test.id('staff:none')))$$, 'Sign in');
select test.eq('staff see the counts of the day', (public.server('glance_open', jsonb_build_object('kind', 'staff', 'staff_id', test.id('staff:gl'), 'token', repeat('s', 40), 'platform', 'ios', 'app', '1.1.0', 'start', repeat('ab', 32))) -> 'facts' ->> 'role'), 'dispatch');
select test.ok('with the late jobs and the quotes that wait for a client', (select (v ->> 'late')::integer >= 0 and (v ->> 'sent')::integer >= 0 from (select public.server('glance_facts', jsonb_build_object('who', 'staff:' || test.id('staff:gl'))) v) x));
select test.eq('a crew''s week counts its open jobs of seven days', public.server('glance_facts', jsonb_build_object('who', 'crew:' || test.id('fleet:gl'))) ->> 'week', '2');
select test.ok('and a staff phone is never given a card', (select start_token is null from app.glance_phone where token = repeat('s', 40)));

select test.eq('the tick is handed the client''s phone', jsonb_array_length(public.server('glance_due', '{"limit": 10}')), 1);
select test.eq('and not again at once', jsonb_array_length(public.server('glance_due', '{"limit": 10}')), 0);
select public.server('sub_job_status', jsonb_build_object('session', pg_temp.sha('gl-crew'), 'id', test.id('job:gl1'), 'status', 'en_route'));
select test.eq('the crew sets off: the client''s phone is looked at on the next minute', jsonb_array_length(public.server('glance_due', '{"limit": 10}')), 1);
select test.ok('with the time it set off', (public.server('glance_facts', '{"who": "client:glance@example.test"}') -> 'jobs' -> 0 ->> 'since') is not null);
select test.eq('the send is recorded', public.server('glance_result', jsonb_build_object('results', jsonb_build_array(jsonb_build_object('token', repeat('g', 40), 'event', 'start', 'key', 'visit:' || test.id('job:gl1'), 'hash', 'h', 'outcome', 'sent')))), '1'::jsonb);
select test.eq('the card is one the phone was given', public.server('glance_open', jsonb_build_object('kind', 'client', 'email', 'glance@example.test', 'token', repeat('g', 40), 'platform', 'ios', 'app', '1.1.0')) -> 'seen' ->> 0, 'visit:' || test.id('job:gl1'));
select public.server('glance_card', jsonb_build_object('kind', 'client', 'email', 'glance@example.test', 'token', repeat('g', 40), 'over', 'swiped'));
select test.eq('swiped away, it is over and stays on the list', (select ended || ':' || (select count(*) from app.glance_phone where key is not null) from app.glance_card where token = repeat('g', 40)), 'swiped:0');
select test.eq('another person cannot speak for this phone', public.server('glance_card', jsonb_build_object('kind', 'client', 'email', 'other@example.test', 'token', repeat('g', 40), 'over', 'done')) ->> 'ok', 'false');

select public.server('glance_open', jsonb_build_object('kind', 'crew', 'session', pg_temp.sha('gl-crew'), 'token', repeat('g', 40), 'platform', 'ios', 'app', '1.1.0', 'start', repeat('ab', 32)));
select test.eq('the crew signs in on the same phone: it is theirs, with no cards of the one before', (select who || ':' || (select count(*) from app.glance_card where token = repeat('g', 40)) from app.glance_phone where token = repeat('g', 40)), 'crew:' || test.id('fleet:gl') || ':0');
select public.server('glance_due', '{"limit": 10}');
select public.server('sub_clock', jsonb_build_object('session', pg_temp.sha('gl-crew'), 'id', test.id('job:gl1'), 'action', 'in', 'lat', '', 'lng', ''));
select test.eq('clocking in is looked at on the next minute', jsonb_array_length(public.server('glance_due', '{"limit": 10}')), 1);
select test.eq('the job timer starts at the clock-in', (public.server('glance_facts', jsonb_build_object('who', 'crew:' || test.id('fleet:gl'))) -> 'jobs' -> 0 ->> 'clocked'), 'true');
insert into app.job_offer (id, job_id, fleet_id, mode, payout_cents, expires_at) values (test.id('offer:gl'), test.id('job:gl2'), test.id('fleet:gl'), 'first_come', 12345, now() + interval '2 hours');
select test.eq('an offer reaches the crew''s phone', jsonb_array_length(public.server('glance_due', '{"limit": 10}')), 1);
select test.ok('with its end and never its money', (select v ->> 'expires_at' is not null and v::text !~ '12345' from (select public.server('glance_facts', jsonb_build_object('who', 'crew:' || test.id('fleet:gl'))) -> 'offers' -> 0 v) x));

select test.eq('a phone nobody is signed in on is forgotten', public.server('glance_forget', jsonb_build_object('token', repeat('g', 40))) ->> 'n', '1');
select test.eq('its row is gone', (select count(*) from app.glance_phone where token = repeat('g', 40)), 0::bigint);
select test.eq('with everything about it', (select count(*) from app.glance_card where token = repeat('g', 40)) + (select count(*) from app.glance_send where token = repeat('g', 40)), 0::bigint);

-- the tick asks with no session: whose access ended is shown nothing, and signing in again brings it back
update app.staff set suspended_at = now() where id = test.id('staff:gl');
select test.eq('a suspended staff member''s phone shows nothing', public.server('glance_facts', jsonb_build_object('who', 'staff:' || test.id('staff:gl'))), '{"kind": "none"}'::jsonb);
update app.staff set suspended_at = null, active = false where id = test.id('staff:gl');
select test.eq('nor one who left', public.server('glance_facts', jsonb_build_object('who', 'staff:' || test.id('staff:gl'))), '{"kind": "none"}'::jsonb);
update public.cleanguys_fleets set status = 'suspended' where id = test.id('fleet:gl');
select test.throws('and its app is told to sign in again, which empties the widget', $$select public.server('glance_open', jsonb_build_object('kind', 'crew', 'session', pg_temp.sha('gl-crew')))$$, 'Sign in again');
select test.eq('nor a suspended crew company''s', public.server('glance_facts', jsonb_build_object('who', 'crew:' || test.id('fleet:gl'))), '{"kind": "none"}'::jsonb);
update public.cleanguys_fleets set status = 'active' where id = test.id('fleet:gl');
select test.eq('back on, the crew sees its jobs', public.server('glance_facts', jsonb_build_object('who', 'crew:' || test.id('fleet:gl'))) ->> 'kind', 'crew');
select public.server('glance_open', jsonb_build_object('kind', 'client', 'email', 'glance@example.test', 'token', lpad(i::text, 40, 'x'), 'platform', 'ios', 'app', '1.1.0')) from generate_series(1, 14) i;
select test.eq('a person keeps ten phones at most', (select count(*) from app.glance_phone where who = 'client:glance@example.test'), 10::bigint);

-- a sign-in that ended: the phone is nobody's on the next minute, so its card goes, even when the app is never opened again
create function pg_temp.crew_phone() returns jsonb language sql as $$ select public.server('glance_open', jsonb_build_object('kind', 'crew', 'session', pg_temp.sha('gl-crew'), 'token', repeat('k', 40), 'platform', 'ios', 'app', '1.1.0', 'start', repeat('ab', 32))) $$;
create function pg_temp.due_who() returns text language sql as $$ select string_agg(x ->> 'who', ',') from jsonb_array_elements(public.server('glance_due', '{"limit": 50}')) x where x ->> 'token' = repeat('k', 40) $$;
select pg_temp.crew_phone();
select test.eq('signed in: the tick looks at the crew''s phone', pg_temp.due_who(), 'crew:' || test.id('fleet:gl'));
select public.server('glance_card', jsonb_build_object('kind', 'crew', 'session', pg_temp.sha('gl-crew'), 'token', repeat('k', 40), 'key', 'job:1', 'activity', 'a1', 'live', repeat('cd', 32)));
select public.server('sub_logout', jsonb_build_object('session', pg_temp.sha('gl-crew')));
select test.eq('signed out: it is looked at as nobody, to end its card', pg_temp.due_who(), 'over:crew');
select test.eq('and is shown nothing', public.server('glance_facts', '{"who": "over:crew"}'), '{"kind": "none"}'::jsonb);
select test.ok('no new card can start on it', (select start_token is null from app.glance_phone where token = repeat('k', 40)));
update app.sub_session set ended_at = null where token_sha256 = pg_temp.sha('gl-crew');
select pg_temp.crew_phone();
select test.eq('signed in again it is theirs', pg_temp.due_who(), 'crew:' || test.id('fleet:gl'));
update app.sub_session set expires_at = now() - interval '1 minute' where token_sha256 = pg_temp.sha('gl-crew');
update app.glance_phone set checked_at = null where token = repeat('k', 40);
select test.ok('a sign-in that ran out, with no card running, leaves nothing to look at', pg_temp.due_who() is null);
select test.eq('and the phone is nobody''s', (select who from app.glance_phone where token = repeat('k', 40)), 'over:crew');
select public.server('glance_open', jsonb_build_object('kind', 'client', 'email', 'gl-gone@example.test', 'token', repeat('q', 40), 'platform', 'ios', 'app', '1.1.0'));
select public.server('client_delete', jsonb_build_object('email', 'gl-gone@example.test'));
select test.eq('a deleted account takes its phone along', (select count(*) from app.glance_phone where who = 'client:gl-gone@example.test'), 0::bigint);
