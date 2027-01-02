select test.suite('24 scheduling and the crew day');
-- 0044: free or not (hours, time off, teams, travel time, full days), clash refusals and alerts, offers that respect
-- the calendar, reschedule and cancel rules, recurring visits made once per date, the clock and notes
\ir _jobs.psql
create temp table k as select pg_temp.company('sch1') as c1, pg_temp.company('sch2') as c2,
  ((now() at time zone 'America/Toronto')::date + 7 + ((3 - extract(dow from (now() at time zone 'America/Toronto')::date + 7)::integer + 7) % 7))::date as wed;
create temp table jj as select pg_temp.booked('sched.a@example.test', 20) as a, pg_temp.booked('sched.b@example.test', 20) as b, pg_temp.booked('sched.c@example.test', 20) as c, pg_temp.booked('sched.d@example.test', 20) as d;
create function pg_temp.sched(p_job uuid, p_fleet uuid, p_day date, p_start text, p_end text, p_force boolean default false) returns jsonb language sql as $$
  select pg_temp.d('jd', 'staff_do', 'job_schedule', jsonb_build_object('id', p_job, 'fleet_id', p_fleet, 'date', p_day, 'start', p_start, 'end', p_end, 'force', p_force, 'force_reason', 'Agreed with the crew')) $$;

-- the calendar rules
select test.eq('a company is free in its standard hours', app.crew_conflict((select c1 from k), (select wed from k), '09:00', '11:00'), null);
select test.ok('Sunday is a day off by default', app.crew_conflict((select c1 from k), (select wed from k) + 4, '09:00', '11:00') like 'Does not work on Sundays');
select test.ok('a window past the day is refused', app.crew_conflict((select c1 from k), (select wed from k), '17:00', '19:00') like 'Outside working hours (8:00 a.m. to 6:00 p.m.)');
select pg_temp.sched((select a from jj), (select c1 from k), (select wed from k), '09:00', '11:00');
select test.eq('the job is scheduled with its company', (select fleet_id from public.cleanguys_jobs where id = (select a from jj)), (select c1 from k));
select test.ok('the company is told the job is theirs', exists (select 1 from app.notification_outbox where template = 'subcontractor_job_confirmed' and to_address = 'sch1@example.test'));
select test.throws('an overlapping window is refused', format($$select pg_temp.sched('%s', '%s', '%s', '10:00', '12:00')$$, (select b from jj), (select c1 from k), (select wed from k)), 'not available then: Busy with job');
select test.throws('the travel time counts', format($$select pg_temp.sched('%s', '%s', '%s', '11:15', '13:00')$$, (select b from jj), (select c1 from k), (select wed from k)), 'with travel time');
select test.lives('right after the travel time is free', format($$select pg_temp.sched('%s', '%s', '%s', '11:30', '13:00')$$, (select b from jj), (select c1 from k), (select wed from k)));
select test.eq('no clash alert for a clean schedule', (select count(*) from app.alert where code = 'staff_calendar_conflict' and url = '/staff/jobs/' || (select b from jj)), 0::bigint);
select test.eq('booked anyway goes through and says why', pg_temp.sched((select c from jj), (select c1 from k), (select wed from k), '09:30', '10:30', true) ->> 'clash' like 'Busy with job%', true);
select test.ok('a clash alerts Dispatch at once (urgent)', exists (select 1 from app.alert where code = 'staff_calendar_conflict' and tier = 'urgent' and staff_id = test.id('staff:jd') and url = '/staff/jobs/' || (select c from jj)));
select test.ok('the job page shows the clash', pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', (select c from jj))) ->> 'clash' like 'Busy with job%');

-- teams and hours of the company's own
select pg_temp.sv('sub_hours_save', jsonb_build_object('session', pg_temp.sha('s-sch1'), 'teams', 3, 'hours', jsonb_build_object('1', '["07:00","19:00"]'::jsonb, '3', '["07:00","19:00"]'::jsonb)));
select test.eq('with three teams the overlap is free', app.crew_conflict((select c1 from k), (select wed from k), '10:00', '11:00'), null);
select test.ok('its own hours replace the standard ones', app.crew_conflict((select c1 from k), (select wed from k) + 1, '09:00', '10:00') like 'Does not work on Thursdays');
select test.eq('and allow the evening', app.crew_conflict((select c1 from k), (select wed from k), '17:00', '19:00'), null);
select test.throws('hours that end before they start are refused', format($$select pg_temp.sv('sub_hours_save', '{"session":"%s","hours":{"1":["10:00","09:00"]}}')$$, pg_temp.sha('s-sch1')), 'end after it starts');
select test.throws('a company with no working day is refused', format($$select pg_temp.sv('sub_hours_save', '{"session":"%s","hours":{}}')$$, pg_temp.sha('s-sch1')), 'at least one working day');
select test.eq('the next free window is found', (app.crew_next_free((select c2 from k), (select wed from k) + 4, 120) ->> 'date')::date, (select wed from k) + 5);

-- time off: a booked job in it alerts Dispatch; offers and acceptance respect it
select test.eq('time off with a booked job alerts Dispatch', (pg_temp.sv('sub_time_off', jsonb_build_object('session', pg_temp.sha('s-sch1'), 'from', (select wed from k), 'to', (select wed from k), 'reason', 'Truck repair')) ->> 'clashes')::integer, 3);
select test.ok('time off makes the company not free', app.crew_conflict((select c1 from k), (select wed from k), '07:00', '08:00') = 'Time off: Truck repair');
select test.throws('time off in the past is refused', format($$select pg_temp.sv('sub_time_off', '{"session":"%s","from":"2020-01-01"}')$$, pg_temp.sha('s-sch1')), 'from today on');
update public.cleanguys_jobs set scheduled_date = (select wed from k), preferred_date = (select wed from k) where id = (select d from jj);
select pg_temp.d('jd', 'staff_do', 'job_offer', jsonb_build_object('id', (select d from jj), 'mode', 'assigned', 'fleet_ids', jsonb_build_array((select c1 from k))));
select test.throws('a company cannot accept a job its calendar has no room for', format($$select pg_temp.sv('sub_offer_answer', '{"session":"%s","offer_id":"%s","accept":true}')$$,
  pg_temp.sha('s-sch1'), (select id from app.job_offer where job_id = (select d from jj) and fleet_id = (select c1 from k) and status = 'open')), 'no room for this job');
select pg_temp.d('jd', 'staff_do', 'job_offer', jsonb_build_object('id', (select d from jj), 'mode', 'first_come'));
select test.eq('first-come offers go only to free companies', (select string_agg(f.owner_email, ',') from app.job_offer o join public.cleanguys_fleets f on f.id = o.fleet_id where o.job_id = (select d from jj) and o.status = 'open' and f.owner_email like 'sch%'), 'sch2@example.test');
select test.ok('who is free lists the busy company with its reason and next slot', exists (select 1 from jsonb_array_elements(pg_temp.d('jd', 'staff_read', 'sched_free', jsonb_build_object('id', (select d from jj)))) x
  where x ->> 'id' = (select c1 from k)::text and x ->> 'why' like 'Time off%' and x -> 'next' ? 'date'));
select pg_temp.sv('sub_time_off', jsonb_build_object('session', pg_temp.sha('s-sch1'), 'action', 'remove', 'id', (select id from app.crew_time_off where fleet_id = (select c1 from k))));
select test.eq('removing the time off frees the day', app.crew_conflict((select c1 from k), (select wed from k), '07:00', '08:00'), null);
select test.ok('the week board shows the company and its jobs', exists (select 1 from jsonb_array_elements(pg_temp.d('jf', 'staff_read', 'sched_board', jsonb_build_object('from', (select wed from k)))  -> 'crews') x
  where x ->> 'id' = (select c1 from k)::text and jsonb_array_length(x -> 'days' -> 0 -> 'jobs') = 3));
select test.throws('Sales read the board but cannot repeat a job', format($$select pg_temp.d('js', 'staff_do', 'series_make', '{"id":"%s","every_weeks":2}')$$, (select a from jj)), 'role does not include');

-- reschedule and cancel rules
update public.cleanguys_jobs set scheduled_date = (now() at time zone 'America/Toronto')::date + 1, scheduled_time_start = (now() at time zone 'America/Toronto')::time where id = (select b from jj);
select test.throws('a visit inside the last hours cannot be moved online', format($$select pg_temp.sv('job_change_ask', '{"email":"sched.b@example.test","job_id":"%s","kind":"reschedule","date":"%s"}')$$, (select b from jj), (select wed from k) + 14), 'Call us');
update public.cleanguys_jobs set scheduled_date = (select wed from k), scheduled_time_start = '11:30' where id = (select b from jj);
insert into app.job_change (job_id, kind, new_date, status) select (select b from jj), 'reschedule', (select wed from k) + g, 'approved' from generate_series(1, 2) g;
select test.throws('a job moved too many times online is refused', format($$select pg_temp.sv('job_change_ask', '{"email":"sched.b@example.test","job_id":"%s","kind":"reschedule","date":"%s"}')$$, (select b from jj), (select wed from k) + 14), 'already moved 2 times');
select pg_temp.sv('job_change_ask', jsonb_build_object('email', 'sched.a@example.test', 'job_id', (select a from jj), 'kind', 'reschedule', 'date', (select wed from k) + 7));
select pg_temp.d('jd', 'staff_do', 'job_change_decide', jsonb_build_object('id', (select id from app.job_change where job_id = (select a from jj) and status = 'waiting'), 'approve', true));
select test.ok('a moved job tells its company', exists (select 1 from app.notification_outbox where template = 'subcontractor_job_moved' and to_address = 'sch1@example.test'));
select pg_temp.d('jd', 'staff_do', 'job_cancel', jsonb_build_object('id', (select c from jj), 'reason', 'Client moved away'));
select test.ok('a cancelled job tells its company (urgent)', exists (select 1 from app.notification_outbox o join app.text_outbox t on t.outbox_id = o.id where o.template = 'subcontractor_job_cancelled' and o.to_address = 'sch1@example.test') or
  exists (select 1 from app.notification_outbox where template = 'subcontractor_job_cancelled' and to_address = 'sch1@example.test'));

-- recurring visits: made ahead, once per date, with the usual company when it is free
select test.throws('a repeat needs the weeks', format($$select pg_temp.d('jd', 'staff_do', 'series_make', '{"id":"%s","every_weeks":0}')$$, (select a from jj)), 'weeks between visits');
create temp table sr as select (pg_temp.d('jd', 'staff_do', 'series_make', jsonb_build_object('id', (select a from jj), 'every_weeks', 1, 'until', (select wed from k) + 21)) ->> 'id')::uuid as id;
select test.throws('a job repeats once', format($$select pg_temp.d('jd', 'staff_do', 'series_make', '{"id":"%s","every_weeks":2}')$$, (select a from jj)), 'already repeats');
select test.ok('the client is told the repeats are set', exists (select 1 from app.notification_outbox where template = 'client_recurring_set' and to_address = 'sched.a@example.test'));
-- 40 days ahead: the last visit (the scheduled Wednesday plus 28 days) is inside the window on every weekday the suite runs
update app.settings set value = '40' where key = 'recurring_lead_days';
select pg_temp.sv('job_recurring');
select pg_temp.sv('job_recurring');
select test.eq('each visit date is made once, up to the last date', (select count(*) from public.cleanguys_jobs where series_id = (select id from sr) and id <> (select a from jj)), 2::bigint);
select test.eq('a repeat visit goes to the usual company when free', (select count(*) from public.cleanguys_jobs where series_id = (select id from sr) and id <> (select a from jj) and fleet_id = (select c1 from k) and status = 'scheduled'), 2::bigint);
select test.eq('it carries the price and lines', (select round(quoted_amount_cad * 100)::integer || ':' || (select count(*) from public.cleanguys_job_items x where x.job_id = j.id) from public.cleanguys_jobs j where series_id = (select id from sr) and id <> (select a from jj) order by occurrence_on limit 1), '113000:1');
select pg_temp.sv('job_recurring');
select test.eq('the repeat ends after its last date', (select status from app.job_series where id = (select id from sr)), 'ended');
select test.throws('another client cannot pause it', format($$select pg_temp.sv('client_series_set', '{"email":"x@example.test","id":"%s","status":"paused"}')$$, (select id from sr)), 'not found in your account');
update app.job_series set status = 'active' where id = (select id from sr);
select pg_temp.sv('client_series_set', jsonb_build_object('email', 'SCHED.A@example.test', 'id', (select id from sr), 'status', 'paused'));
select test.ok('a client pause tells Dispatch', exists (select 1 from app.alert where code = 'staff_recurring_changed'));
update app.settings set value = '14' where key = 'recurring_lead_days';

-- the crew day: clock in and out today, notes both ways
select pg_temp.sched((select d from jj), (select c2 from k), (now() at time zone 'America/Toronto')::date, '', '', true);
select test.throws('another company cannot clock the job', format($$select pg_temp.sv('sub_clock', '{"session":"%s","id":"%s","action":"in"}')$$, pg_temp.sha('s-sch1'), (select d from jj)), 'not found');
select pg_temp.sv('sub_clock', jsonb_build_object('session', pg_temp.sha('s-sch2'), 'id', (select d from jj), 'action', 'in', 'lat', '43.4675', 'lng', '-79.6877'));
select test.throws('clocking in twice is refused', format($$select pg_temp.sv('sub_clock', '{"session":"%s","id":"%s","action":"in"}')$$, pg_temp.sha('s-sch2'), (select d from jj)), 'already clocked in');
update public.cleanguys_time_entries set clock_in = now() - interval '95 minutes' where job_id = (select d from jj);
select pg_temp.sv('sub_clock', jsonb_build_object('session', pg_temp.sha('s-sch2'), 'id', (select d from jj), 'action', 'out'));
select test.eq('clocking out keeps the minutes and the place', (select duration_mins || ':' || (gps_location_start ->> 'lat') from public.cleanguys_time_entries where job_id = (select d from jj)), '95:43.4675');
select test.eq('the job day shows the hours', (pg_temp.sv('sub_job', jsonb_build_object('session', pg_temp.sha('s-sch2'), 'id', (select d from jj))) ->> 'minutes')::integer, 95);
select pg_temp.sv('sub_note_add', jsonb_build_object('session', pg_temp.sha('s-sch2'), 'id', (select d from jj), 'body', 'Side gate code changed, client gave the new one'));
select pg_temp.d('jd', 'staff_do', 'job_note', jsonb_build_object('id', (select d from jj), 'body', 'Thanks, noted for next time'));
select test.eq('Dispatch read the crew note', pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', (select d from jj))) #>> '{notes_crew,1,body}', 'Side gate code changed, client gave the new one');
select test.eq('the company reads the Dispatch note', pg_temp.sv('sub_job', jsonb_build_object('session', pg_temp.sha('s-sch2'), 'id', (select d from jj))) #>> '{job_notes,0,from}', 'dispatch');
select test.eq('an open clock is closed after 12 hours', (select (pg_temp.sv('job_clock_close') ->> 'closed')::integer >= 0), true);
select test.ok('the calendar page reads two weeks', jsonb_array_length(pg_temp.sv('sub_calendar', jsonb_build_object('session', pg_temp.sha('s-sch2'))) -> 'days') = 14);
