-- 0128: a job whose service minds the weather is flagged from the forecast, Dispatch hear the day before, and nothing moves by itself.
select test.suite('37 weather for outdoor jobs');
\ir _jobs.psql
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
-- everything booked by the suites before this one stands aside
update public.cleanguys_jobs set status = 'completed' where status in ('scheduled', 'assigned');
select test.ok('no job to watch, nothing to read', pg_temp.sv('weather_begin') is null or pg_temp.sv('weather_begin') = 'null'::jsonb);
create temp table c as select pg_temp.company('wx') as id;
delete from app.crew_hours where fleet_id = (select id from c);
insert into app.crew_hours (fleet_id, weekday, starts, ends) select (select id from c), d, '08:00', '18:00' from generate_series(0, 6) d;
create temp table j as select pg_temp.booked('wx-client@example.test', 5) as id;
update public.cleanguys_jobs set fleet_id = (select id from c), scheduled_date = pg_temp.today() + 1, scheduled_time_start = '09:00', scheduled_time_end = '11:00', status = 'scheduled', service_address = '{"line1":"12 Test Lane","city":"Ajax"}' where id = (select id from j);
select test.ok('the box to read holds Ajax', (select (b ->> 'west')::numeric < -79.036 and (b ->> 'east')::numeric > -79.036 and (b ->> 'south')::numeric < 43.858 and (b ->> 'north')::numeric > 43.858 from (select pg_temp.sv('weather_begin') b) x));
create function pg_temp.day(p integer, p_wet integer, p_wind integer, p_low integer) returns jsonb language sql as $$ select jsonb_build_object('day', pg_temp.today() + p, 'wet_pct', p_wet, 'wind_kmh', p_wind, 'low_c', p_low, 'high_c', p_low + 8, 'text', 'Test forecast.') $$;
create function pg_temp.save(variadic p jsonb[]) returns jsonb language sql as $$ select pg_temp.sv('weather_save', jsonb_build_object('stations', jsonb_build_array(jsonb_build_object('name', 'Ajax', 'lat', 43.86, 'lng', -79.04, 'days', to_jsonb(p)),
  jsonb_build_object('name', 'Far away', 'lat', 46.5, 'lng', -81.0, 'days', jsonb_build_array(pg_temp.day(1, 100, 99, -20)))))) $$;
create function pg_temp.board() returns text language sql as $$ select x ->> 'weather' from jsonb_path_query(pg_temp.d('jd', 'staff_read', 'sched_board'), '$.crews[*].days[*].jobs[*]') x where x ->> 'id' = (select id::text from j) $$;
select test.ok('without a forecast there is no flag', pg_temp.board() is null);
select pg_temp.save(pg_temp.day(1, 90, 20, 5), pg_temp.day(2, 0, 10, 5));
select test.ok('gutters do not mind rain, and a far city says nothing', pg_temp.board() is null);
select pg_temp.save(pg_temp.day(1, 10, 55, 5), pg_temp.day(2, 0, 45, 5), pg_temp.day(3, 0, 15, 5));
select test.eq('they mind wind: flagged on the schedule', pg_temp.board(), 'wind up to 55 km/h');
select test.eq('the job offers the next fine day the crew is free', pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', (select id from j))) #>> '{weather,next}', (pg_temp.today() + 3)::text);
select test.eq('the crew see it on their job', pg_temp.sv('sub_job', jsonb_build_object('session', pg_temp.sha('s-wx'), 'id', (select id from j))) #>> '{weather,why}', 'wind up to 55 km/h');
select pg_temp.save(pg_temp.day(1, 10, 60, 5));
select test.eq('one To-do for Dispatch, however often the forecast is read', (select count(*) from app.todo where job_id = (select id from j) and kind = 'job_weather' and role = 'dispatch' and done_at is null), 1::bigint);
select test.eq('and the job did not move', (select scheduled_date from public.cleanguys_jobs where id = (select id from j)), pg_temp.today() + 1);
select pg_temp.save(pg_temp.day(1, 10, 12, 5));
select test.eq('fine again, the To-do closes itself', (select closed_by from app.todo where job_id = (select id from j) and kind = 'job_weather'), 'rule');
delete from app.todo where job_id = (select id from j) and kind = 'job_weather';
select pg_temp.save(pg_temp.day(1, 10, 60, 5), pg_temp.day(3, 0, 15, 5));
select pg_temp.d('jd', 'staff_do', 'job_schedule', jsonb_build_object('id', (select id from j), 'fleet_id', (select id from c), 'date', pg_temp.today() + 3, 'start', '09:00', 'end', '11:00'));
select test.eq('saving the new day closes it too', (select count(*) from app.todo where job_id = (select id from j) and kind = 'job_weather' and done_at is null), 0::bigint);
select test.ok('and the flag is gone', pg_temp.board() is null);
select test.eq('sealing minds rain and cold together', (select array_to_string(app.weather_reasons('driveway-sealing', w), ', ') from (select ('x', pg_temp.today(), 0, 0, 100, 5, 4, 12, '', now())::app.weather_day w) x), 'rain or snow expected, down to 4 degrees');
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"weather_gutter_cleaning_wind_kmh","value":""}');
select test.ok('an empty limit is no limit', not app.weather_minds('gutter-cleaning'));
update app.settings set value = '40' where key = 'weather_gutter_cleaning_wind_kmh';
update public.cleanguys_jobs set scheduled_date = pg_temp.today() + 1 where id = (select id from j);
update app.weather_day set seen_at = now() - interval '2 days';
select test.ok('an old forecast flags nothing', pg_temp.board() is null);
