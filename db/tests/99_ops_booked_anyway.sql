select test.suite('99 booked anyway and the word available');
-- 0270, 0271: booked work only blocks a crew, with the name of what is in the way and a buffer; a cancelled job lets go; booking over
-- a clash needs a reason that stays on the job and in the audit log, on every path that books a crew.
\ir _jobs.psql
create temp table k as select pg_temp.company('opsa') as c1, pg_temp.company('opsb') as c2,
  ((now() at time zone 'America/Toronto')::date + 7 + ((3 - extract(dow from (now() at time zone 'America/Toronto')::date + 7)::integer + 7) % 7))::date as wed;
create temp table jj as select pg_temp.booked('ops.a@example.test', 20) as a, pg_temp.booked('ops.b@example.test', 20) as b, pg_temp.booked('ops.c@example.test', 20) as c;
create function pg_temp.sched(p_who text, p_job uuid, p_start text, p_end text, p_more jsonb default '{}') returns jsonb language sql as $$
  select pg_temp.d(p_who, 'staff_do', 'job_schedule', jsonb_build_object('id', p_job, 'fleet_id', (select c1 from k), 'date', (select wed from k), 'start', p_start, 'end', p_end) || p_more) $$;
update public.cleanguys_fleets set teams = 1 where id = (select c1 from k);
-- an offer and a wished date are not booked work
select pg_temp.d('jd', 'staff_do', 'job_offer', jsonb_build_object('id', (select b from jj), 'mode', 'assigned', 'fleet_ids', jsonb_build_array((select c1 from k))));
select test.eq('an open offer does not block the crew', app.crew_conflict((select c1 from k), (select wed from k), '09:00', '11:00'), null);
select pg_temp.sched('jd', (select a from jj), '09:00', '11:00');
select test.throws('the refusal names the job in the way', $$select pg_temp.sched('jd', (select b from jj), '10:00', '12:00')$$, (select 'not available then: Busy with job ' || job_number from public.cleanguys_jobs where id = (select a from jj)));
select test.throws('Book anyway alone is not enough', $$select pg_temp.sched('jd', (select b from jj), '10:00', '12:00', '{"force":true}')$$, 'Write why you book it anyway');
select test.throws('a reason of a few letters is not one', $$select pg_temp.sched('jd', (select b from jj), '10:00', '12:00', '{"force":true,"force_reason":"  ok "}')$$, 'Write why');
select test.throws('Sales cannot book over it', $$select pg_temp.sched('js', (select b from jj), '10:00', '12:00', '{"force":true,"force_reason":"Agreed with the crew"}')$$, 'role');
select test.throws('Finance cannot book over it', $$select pg_temp.sched('jf', (select b from jj), '10:00', '12:00', '{"force":true,"force_reason":"Agreed with the crew"}')$$, 'role');
select pg_temp.sched('jd', (select b from jj), '10:00', '12:00', '{"force":true,"force_reason":"A second van comes"}');
select test.eq('the job shows the reason and who', pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', (select b from jj))) -> 'booked_anyway', '{"reason":"A second van comes","by":"Jai Dispatch"}'::jsonb);
select test.eq('the audit log has what was in the way', (select detail ->> 'reason' || '|' || ((detail ->> 'in_the_way') like 'Busy with job%') from app.audit_log where action = 'job.booked_anyway' and subject = (select b from jj)::text), 'A second van comes|true');
select pg_temp.sched('jd', (select b from jj), '14:00', '16:00');
select test.eq('a clean time clears it', pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', (select b from jj))) -> 'booked_anyway', 'null'::jsonb);
-- the buffer is a setting
select test.ok('15 minutes after a job is inside the buffer', app.crew_conflict((select c1 from k), (select wed from k), '11:15', '12:00') like 'Busy with job%travel%');
update app.settings set value = '0' where key = 'sched_travel_minutes';
select test.eq('with no buffer the next minute is open', app.crew_conflict((select c1 from k), (select wed from k), '11:00', '12:00'), null);
update app.settings set value = '30' where key = 'sched_travel_minutes';
-- a day without hours: the day is full, and says with what
update app.settings set value = '1' where key = 'sched_jobs_per_team_day';
select test.ok('a full day names its jobs', app.crew_conflict((select c1 from k), (select wed from k), null, null) ~ 'Full on .* with CG-J-\d+, CG-J-\d+$');
update app.settings set value = '4' where key = 'sched_jobs_per_team_day';
-- the older Admin page, and a date the client asked for
update public.cleanguys_jobs set scheduled_date = (select wed from k), scheduled_time_start = '09:00', scheduled_time_end = '11:00' where id = (select c from jj);
select test.throws('the older Admin page books no crew over a clash', $$select pg_temp.d('ja', 'admin_do', 'desk_job_save', jsonb_build_object('id', (select c from jj), 'status', 'assigned', 'fleet_id', (select c1 from k)))$$, 'book it in the staff portal');
insert into app.job_change (job_id, kind, new_date, status) select b, 'reschedule', (select wed from k) + 1, 'waiting' from jj;
insert into app.crew_time_off (fleet_id, from_day, to_day, reason) select c1, wed + 1, wed + 1, 'Training' from k;
create function pg_temp.decide(p_more jsonb default '{}') returns jsonb language sql as $$ select pg_temp.d('jd', 'staff_do', 'job_change_decide', jsonb_build_object('id', (select id from app.job_change where job_id = (select b from jj) and status = 'waiting'), 'approve', true) || p_more) $$;
select test.throws('a new client date over time off is refused', $$select pg_temp.decide()$$, 'not available that day: Time off: Training');
select pg_temp.decide('{"force":true,"force_reason":"The owner drives himself"}');
select test.eq('and moves with a reason', (select scheduled_date || ' ' || clash_reason from public.cleanguys_jobs where id = (select b from jj)), (select (wed + 1) || ' The owner drives himself' from k));
-- release on cancel
select pg_temp.d('jd', 'staff_do', 'job_cancel', jsonb_build_object('id', (select a from jj), 'reason', 'Client moved away'));
select test.eq('a cancelled job lets go of the crew at once', app.crew_conflict((select c1 from k), (select wed from k), '09:00', '11:00'), null);
-- the word
select test.eq('no notice or setting calls a day or a crew free', (select count(*) from app.settings where hint ~* '(company|crew|day|time) is free|when free\M') + (select count(*) from app.notification_catalogue where trigger ~* 'not free'), 0::bigint);
