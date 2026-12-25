select test.suite('99 fleet app');
-- 0077: the fleet portal in the native app. Sign-in code by email, session in app.sub_session, reads and writes of one company only.
create function pg_temp.sha(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
insert into public.cleanguys_fleets (id, slug, name, owner_email, status, plan) values
  (test.id('fleet:fa'), 'fa-crew', 'Fleet A', 'fa@example.test', 'active', 'free'),
  (test.id('fleet:fb'), 'fb-crew', 'Fleet B', 'fb@example.test', 'active', 'free'),
  (test.id('fleet:fs'), 'fs-crew', 'Fleet S', 'fs@example.test', 'suspended', 'free');
insert into public.cleanguys_jobs (id, job_number, customer_email, fleet_id, status, service_address, service_type, scheduled_date, quoted_amount_cad, fleet_payout_cad) values
  (test.id('job:a1'), 'FA-1', 'c@example.test', test.id('fleet:fa'), 'assigned', '{"line1":"1 Test Rd","city":"Ajax"}', 'window_cleaning', (now() at time zone 'America/Toronto')::date, 100, 80),
  (test.id('job:b1'), 'FB-1', 'c@example.test', test.id('fleet:fb'), 'assigned', '{"line1":"2 Test Rd","city":"Ajax"}', 'window_cleaning', (now() at time zone 'America/Toronto')::date, 100, 80),
  (test.id('job:a2'), 'FA-2', 'c@example.test', test.id('fleet:fa'), 'paid', '{"line1":"3 Test Rd","city":"Ajax"}', 'gutter_cleaning', (now() at time zone 'America/Toronto')::date, 100, 70);

-- sign-in code
select test.eq('a code request answers ok', public.server('fleet_app_begin', jsonb_build_object('email', 'FA@example.test', 'token_sha256', pg_temp.sha('code-a'), 'subject', 'Code', 'html', '<p>x</p>', 'text', 'x')) ->> 'ok', 'true');
select test.eq('a known company is sent the email', (select count(*)::int from app.notification_outbox where to_address = 'fa@example.test' and subject = 'Code'), 1);
select public.server('fleet_app_begin', jsonb_build_object('email', 'nobody@example.test', 'token_sha256', pg_temp.sha('code-x'), 'subject', 'Code', 'html', '<p>x</p>', 'text', 'x'));
select public.server('fleet_app_begin', jsonb_build_object('email', 'fs@example.test', 'token_sha256', pg_temp.sha('code-s'), 'subject', 'Code', 'html', '<p>x</p>', 'text', 'x'));
select test.eq('an unknown or suspended address gets no email and no code', (select count(*)::int from app.notification_outbox where subject = 'Code') + (select count(*)::int from app.sub_login where token_sha256 in (pg_temp.sha('code-x'), pg_temp.sha('code-s'))), 1);
select test.throws('a bad email is refused', $$select public.server('fleet_app_begin', jsonb_build_object('email', 'nope', 'token_sha256', repeat('a', 64)))$$, 'does not look right');
select test.throws('a bad code hash is refused', $$select public.server('fleet_app_begin', jsonb_build_object('email', 'fa@example.test', 'token_sha256', 'abc'))$$, 'did not work');
select test.throws('the code of a suspended company cannot start a session', $$select public.server('sub_login_finish', jsonb_build_object('token_sha256', pg_temp.sha('nothing'), 'session_sha256', pg_temp.sha('s-none')))$$, 'used or has expired');
select public.server('sub_login_finish', jsonb_build_object('token_sha256', pg_temp.sha('code-a'), 'session_sha256', pg_temp.sha('s-a')));
select test.throws('a code works once', $$select public.server('sub_login_finish', jsonb_build_object('token_sha256', pg_temp.sha('code-a'), 'session_sha256', pg_temp.sha('s-a2')))$$, 'used or has expired');
select public.server('fleet_app_begin', jsonb_build_object('email', 'fb@example.test', 'token_sha256', pg_temp.sha('code-b'), 'subject', 'Code', 'html', '<p>x</p>', 'text', 'x'));
select public.server('sub_login_finish', jsonb_build_object('token_sha256', pg_temp.sha('code-b'), 'session_sha256', pg_temp.sha('s-b')));
select test.eq('five codes an hour for one address, then the same quiet answer', (select count(*)::int from (select public.server('fleet_app_begin', jsonb_build_object('email', 'fa@example.test', 'token_sha256', pg_temp.sha('r' || g), 'subject', 'Code2', 'html', 'x', 'text', 'x')) from generate_series(1, 8) g) q), 8);
select test.eq('the limit stops the extra emails', (select count(*)::int from app.notification_outbox where subject = 'Code2'), 4);

-- every call needs a live session
select test.throws('no session is refused', $$select public.server('fleet_app', '{"op": "home"}')$$, 'Sign in again');
select test.throws('an unknown session is refused', $$select public.server('fleet_app', jsonb_build_object('op', 'home', 'session', pg_temp.sha('zzz')))$$, 'Sign in again');
select test.eq('a session reads its company', public.server('fleet_app', jsonb_build_object('op', 'home', 'session', pg_temp.sha('s-a'))) #>> '{fleet,name}', 'Fleet A');
select test.eq('home lists only its own jobs for today', jsonb_array_length(public.server('fleet_app', jsonb_build_object('op', 'home', 'session', pg_temp.sha('s-a'))) -> 'today'), 2);
select test.eq('the jobs list is its own', jsonb_array_length(public.server('fleet_app', jsonb_build_object('op', 'jobs', 'session', pg_temp.sha('s-b'))) -> 'jobs'), 1);
select test.eq('the status filter works', jsonb_array_length(public.server('fleet_app', jsonb_build_object('op', 'jobs', 'status', 'paid', 'session', pg_temp.sha('s-a'))) -> 'jobs'), 1);
select test.throws('a status filter must be plain', $$select public.server('fleet_app', jsonb_build_object('op', 'jobs', 'status', 'x'' or 1=1', 'session', pg_temp.sha('s-a')))$$, 'Choose a status');
select test.ok('another company job reads as nothing', public.server('fleet_app', jsonb_build_object('op', 'job', 'id', test.id('job:b1'), 'session', pg_temp.sha('s-a'))) is null);
select test.eq('its own job reads', public.server('fleet_app', jsonb_build_object('op', 'job', 'id', test.id('job:a1'), 'session', pg_temp.sha('s-a'))) ->> 'job_number', 'FA-1');
select test.eq('earnings count paid jobs only in the list of finished ones', jsonb_array_length(public.server('fleet_app', jsonb_build_object('op', 'earnings', 'session', pg_temp.sha('s-a'))) -> 'jobs'), 1);
select test.eq('home earnings this month', (public.server('fleet_app', jsonb_build_object('op', 'home', 'session', pg_temp.sha('s-a'))) #>> '{earnings,this_month}')::numeric, 70::numeric);

-- writes
select test.throws('another company job cannot be changed', $$select public.server('fleet_app', jsonb_build_object('op', 'status', 'id', test.id('job:b1'), 'status', 'en_route', 'session', pg_temp.sha('s-a')))$$, 'not assigned to your crew');
select test.throws('another company job cannot get a message', $$select public.server('fleet_app', jsonb_build_object('op', 'message', 'id', test.id('job:b1'), 'message', 'hi', 'session', pg_temp.sha('s-a')))$$, 'not assigned to your crew');
select test.throws('a step cannot be skipped', $$select public.server('fleet_app', jsonb_build_object('op', 'status', 'id', test.id('job:a1'), 'status', 'completed', 'session', pg_temp.sha('s-a')))$$, 'cannot be marked');
select test.eq('assigned goes en route', public.server('fleet_app', jsonb_build_object('op', 'status', 'id', test.id('job:a1'), 'status', 'en_route', 'session', pg_temp.sha('s-a'))) ->> 'status', 'en_route');
select test.throws('started needs a before photo', $$select public.server('fleet_app', jsonb_build_object('op', 'status', 'id', test.id('job:a1'), 'status', 'in_progress', 'session', pg_temp.sha('s-a')))$$, 'before photo');
select test.throws('a photo key must be the server''s own', $$select public.server('fleet_app', jsonb_build_object('op', 'photo', 'id', test.id('job:a1'), 'kind', 'before', 'key', 'job-photos/before/../x.jpg', 'session', pg_temp.sha('s-a')))$$, 'did not save');
select test.throws('a photo kind must be before or after', $$select public.server('fleet_app', jsonb_build_object('op', 'photo', 'id', test.id('job:a1'), 'kind', 'in_progress', 'key', 'job-photos/in_progress/2026/12/' || gen_random_uuid() || '.jpg', 'session', pg_temp.sha('s-a')))$$, 'before or after');
select test.throws('a before key cannot be filed as after', $$select public.server('fleet_app', jsonb_build_object('op', 'photo', 'id', test.id('job:a1'), 'kind', 'after', 'key', 'job-photos/before/2026/12/' || gen_random_uuid() || '.jpg', 'session', pg_temp.sha('s-a')))$$, 'did not save');
select public.server('fleet_app', jsonb_build_object('op', 'photo', 'id', test.id('job:a1'), 'kind', 'before', 'key', 'job-photos/before/2026/12/' || gen_random_uuid() || '.jpg', 'session', pg_temp.sha('s-a')));
select test.eq('started opens a time entry', public.server('fleet_app', jsonb_build_object('op', 'status', 'id', test.id('job:a1'), 'status', 'in_progress', 'lat', '43.85', 'lng', '-79.03', 'session', pg_temp.sha('s-a'))) #>> '{time_entry,clock_out}', null);
select test.throws('completed needs an after photo', $$select public.server('fleet_app', jsonb_build_object('op', 'status', 'id', test.id('job:a1'), 'status', 'completed', 'session', pg_temp.sha('s-a')))$$, 'after photo');
select public.server('fleet_app', jsonb_build_object('op', 'photo', 'id', test.id('job:a1'), 'kind', 'after', 'key', 'job-photos/after/2026/12/' || gen_random_uuid() || '.png', 'session', pg_temp.sha('s-a')));
select test.ok('completed closes the time entry', (public.server('fleet_app', jsonb_build_object('op', 'status', 'id', test.id('job:a1'), 'status', 'completed', 'session', pg_temp.sha('s-a'))) #>> '{time_entry,clock_out}') is not null);
select test.eq('the history has three steps', (select count(*)::int from app.status_history where subject_id = test.id('job:a1')), 3);
select test.throws('a finished job cannot move again', $$select public.server('fleet_app', jsonb_build_object('op', 'status', 'id', test.id('job:a1'), 'status', 'completed', 'session', pg_temp.sha('s-a')))$$, 'cannot be marked');
select test.eq('a message is saved as the fleet''s', public.server('fleet_app', jsonb_build_object('op', 'message', 'id', test.id('job:a1'), 'message', '  Hello  ', 'session', pg_temp.sha('s-a'))) ->> 'message', 'Hello');
select test.throws('an empty message is refused', $$select public.server('fleet_app', jsonb_build_object('op', 'message', 'id', test.id('job:a1'), 'message', '   ', 'session', pg_temp.sha('s-a')))$$, 'Write the message');
select test.throws('an unknown op is refused', $$select public.server('fleet_app', jsonb_build_object('op', 'drop', 'session', pg_temp.sha('s-a')))$$, 'not assigned');
select public.server('fleet_app', jsonb_build_object('op', 'account_save', 'name', 'Fleet A2', 'phone', '416', 'services', '["window_cleaning"]'::jsonb, 'service_areas', '["Ajax"]'::jsonb, 'session', pg_temp.sha('s-a')));
select test.eq('the account saves', public.server('fleet_app', jsonb_build_object('op', 'account', 'session', pg_temp.sha('s-a'))) ->> 'name', 'Fleet A2');
select test.eq('a number the rule does not know stays as typed', (select phone from public.cleanguys_fleets where id = test.id('fleet:fa')), '416');
select public.server('fleet_app', jsonb_build_object('op', 'account_save', 'name', 'Fleet A2', 'phone', U&'(416)\00A0555\20110144', 'services', '["window_cleaning"]'::jsonb, 'service_areas', '["Ajax"]'::jsonb, 'session', pg_temp.sha('s-a')));
select test.eq('a phone number is stored in one shape', (select phone from public.cleanguys_fleets where id = test.id('fleet:fa')), '+14165550144');
select test.eq('and does not touch another company', (select name from public.cleanguys_fleets where id = test.id('fleet:fb')), 'Fleet B');
select test.throws('an empty name is refused', $$select public.server('fleet_app', jsonb_build_object('op', 'account_save', 'name', ' ', 'session', pg_temp.sha('s-a')))$$, 'business name');
select test.throws('a logo key must be the server''s own', $$select public.server('fleet_app', jsonb_build_object('op', 'account_save', 'name', 'X', 'logo_key', 'other/x.jpg', 'session', pg_temp.sha('s-a')))$$, 'logo did not save');

-- end of access
select public.server('sub_logout', jsonb_build_object('session', pg_temp.sha('s-a')));
select test.throws('signing out ends the session', $$select public.server('fleet_app', jsonb_build_object('op', 'home', 'session', pg_temp.sha('s-a')))$$, 'Sign in again');
update public.cleanguys_fleets set status = 'declined' where id = test.id('fleet:fb');
select test.throws('a declined company is refused', $$select public.server('fleet_app', jsonb_build_object('op', 'home', 'session', pg_temp.sha('s-b')))$$, 'cannot sign in');
select test.ok('the new tables stay closed to the browser roles', not has_function_privilege('anon', 'app.fleet_app(jsonb)', 'execute') and not has_function_privilege('authenticated', 'app.fleet_app_begin(jsonb)', 'execute'));
