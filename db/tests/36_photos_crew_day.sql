-- 0100: a done job without its photos asks once and closes itself; today's jobs carry the address and the contact.
select test.suite('36 missing photos and the crew day');
\ir _jobs.psql
create temp table c as select pg_temp.company('photo') as id;
create temp table j as select pg_temp.booked('photo-client@example.test', 5) as id;
update public.cleanguys_jobs set fleet_id = (select id from c), scheduled_date = (now() at time zone 'America/Toronto')::date, scheduled_time_start = '14:00', status = 'scheduled',
  service_address = '{"line1":"12 Test Lane","city":"Ajax","postal":"L1S 1A1"}' where id = (select id from j);
create temp table h as select pg_temp.sv('sub_home', jsonb_build_object('session', pg_temp.sha('s-photo'))) -> 'today' -> 0 as t;
select test.eq('today carries the address', (select t ->> 'address' from h), '12 Test Lane, Ajax, L1S 1A1');
select test.eq('and the number to call, as on the job page', (select t ->> 'client_phone' from h), '+14165550142');
update public.cleanguys_jobs set status = 'completed', sub_done_at = now() - interval '2 hours' where id = (select id from j);
select pg_temp.sv('job_photo_watch');
select test.eq('nothing before the hours are up', (select count(*) from app.todo where job_id = (select id from j) and kind = 'photos_missing'), 0::bigint);
update public.cleanguys_jobs set sub_done_at = now() - interval '13 hours' where id = (select id from j);
select pg_temp.sv('job_photo_watch'); select pg_temp.sv('job_photo_watch');
select test.eq('one To-do for Dispatch', (select count(*) from app.todo where job_id = (select id from j) and kind = 'photos_missing' and role = 'dispatch' and done_at is null), 1::bigint);
select test.eq('one reminder to the crew, naming what is missing', (select string_agg(vars ->> 'missing', '|') from app.notification_outbox where template = 'subcontractor_photos_missing' and to_address = 'photo@example.test'), 'before and after');
create function pg_temp.photo(p_kind text) returns jsonb language sql as $$ select public.server('sub_photo_add', jsonb_build_object('session', pg_temp.sha('s-photo'), 'id', (select id from j), 'kind', p_kind, 'key', 'job-photos/' || (select id from j) || '/' || p_kind || '.jpg')) $$;
select pg_temp.photo('before');
select test.ok('one photo is not enough', exists (select 1 from app.todo where job_id = (select id from j) and kind = 'photos_missing' and done_at is null));
select test.throws('a done job takes only the photo it lacks', $$select pg_temp.photo('before')$$, 'while the job is open');
select pg_temp.photo('after');
select test.eq('both there, the To-do closes itself', (select closed_by from app.todo where job_id = (select id from j) and kind = 'photos_missing'), 'rule');
create temp table o as select pg_temp.booked('old-client@example.test', 5) as id;
update public.cleanguys_jobs set status = 'completed', sub_done_at = now() - interval '40 days', scheduled_date = current_date - 40 where id = (select id from o);
select pg_temp.sv('job_photo_watch');
select test.eq('an old job is left alone', (select count(*) from app.todo where job_id = (select id from o) and kind = 'photos_missing'), 0::bigint);
