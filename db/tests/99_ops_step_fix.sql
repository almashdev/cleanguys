select test.suite('99 put a job step right');
-- 0272: backdate, undo and set a step, with a reason, telling nobody unless asked; approved and moved money stops an undo.
\ir _jobs.psql
create temp table k as select pg_temp.company('stepa') as c1;
update public.cleanguys_fleets set teams = 9 where id = (select c1 from k);
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
create function pg_temp.job(p_mail text) returns uuid language plpgsql as $$
declare v uuid := pg_temp.booked(p_mail, 8);
begin
  perform pg_temp.d('jd', 'staff_do', 'job_schedule', jsonb_build_object('id', v, 'fleet_id', (select c1 from k), 'date', pg_temp.today(), 'force', true, 'force_reason', 'Test on any weekday'));
  -- the job was made three days ago, so a step can be backdated
  update public.cleanguys_jobs set created_at = now() - interval '3 days' where id = v;
  return v;
end $$;
create temp table jj as select pg_temp.job('step.a@example.test') as a, pg_temp.job('step.b@example.test') as b;
create function pg_temp.fix(p_who text, p_job uuid, p_to text, p_more jsonb default '{}') returns jsonb language sql as $$
  select pg_temp.d(p_who, 'staff_do', 'job_step_fix', jsonb_build_object('id', p_job, 'to', p_to, 'reason', 'The crew forgot to press it') || p_more) $$;
create function pg_temp.at(p interval) returns text language sql as $$ select to_char((now() - p) at time zone 'America/Toronto', 'YYYY-MM-DD"T"HH24:MI') $$;
create temp table n as select count(*) as n from app.notification_outbox where template ~ '^(client|subcontractor)_';
-- who, and what is asked
select test.throws('Sales cannot', $$select pg_temp.fix('js', (select a from jj), 'en_route')$$, 'role');
select test.throws('Finance cannot', $$select pg_temp.fix('jf', (select a from jj), 'en_route')$$, 'role');
select test.throws('a reason is needed', $$select pg_temp.fix('jd', (select a from jj), 'en_route', '{"reason":" x "}')$$, 'Write why');
select test.throws('a step is needed', $$select pg_temp.fix('jd', (select a from jj), 'paid')$$, 'Choose the step');
select test.throws('a time to come is refused', $$select pg_temp.fix('jd', (select a from jj), 'en_route', jsonb_build_object('at', pg_temp.at('-3 hours')))$$, 'still to come');
select test.throws('not before the job was made', $$select pg_temp.fix('ja', (select a from jj), 'en_route', jsonb_build_object('at', pg_temp.at('9 days')))$$, 'before this job was made');
select test.throws('a time that is not one', $$select pg_temp.fix('jd', (select a from jj), 'en_route', '{"at":"noon"}')$$, 'day and the time');
update app.settings set value = '1' where key = 'step_backdate_days';
select test.throws('Dispatch have a limit', $$select pg_temp.fix('jd', (select a from jj), 'en_route', jsonb_build_object('at', pg_temp.at('60 hours')))$$, 'up to 1 days back');
update app.settings set value = '30' where key = 'step_backdate_days';
-- backdated, in order, and nobody is told
select pg_temp.fix('jd', (select a from jj), 'en_route', jsonb_build_object('at', pg_temp.at('30 hours')));
select test.throws('the next step is not before this one', $$select pg_temp.fix('jd', (select a from jj), 'in_progress', jsonb_build_object('at', pg_temp.at('31 hours')))$$, 'before the step in front of it');
select test.eq('nobody is told by default', pg_temp.fix('jd', (select a from jj), 'completed', jsonb_build_object('at', pg_temp.at('26 hours'))) ->> 'told', 'nobody');
select test.eq('no email or text to anyone outside', (select count(*) from app.notification_outbox where template ~ '^(client|subcontractor)_'), (select n from n));
select test.eq('the job is done at the time it happened', (select status || ' ' || to_char(sub_done_at at time zone 'America/Toronto', 'YYYY-MM-DD"T"HH24:MI') from public.cleanguys_jobs where id = (select a from jj)), 'completed ' || pg_temp.at('26 hours'));
select test.eq('the page lists the steps with who and why', (select jsonb_agg(s ->> 'step' || ':' || (s ->> 'by')) from jsonb_array_elements(pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', (select a from jj))) -> 'steps') s), '["en_route:Jai Dispatch","completed:Jai Dispatch"]'::jsonb);
select test.ok('the log keeps it', exists (select 1 from app.audit_log where action = 'job.step_set' and subject = (select a from jj)::text and detail ->> 'reason' = 'The crew forgot to press it' and detail ->> 'told_client' = 'false'));
select test.eq('only the time', pg_temp.fix('jd', (select a from jj), 'time:completed', jsonb_build_object('at', pg_temp.at('25 hours'))) ->> 'fix', 'time');
select test.throws('a time without a time', $$select pg_temp.fix('jd', (select a from jj), 'time:completed')$$, 'day and the time');
select test.throws('the older Admin page does not move a crew step', $$select pg_temp.d('ja', 'admin_do', 'desk_job_save', jsonb_build_object('id', (select a from jj), 'status', 'in_progress', 'fleet_id', (select c1 from k)))$$, 'Put a step right');
-- undo: a payout nobody decided goes, an approved one stops it
insert into app.sub_payout (job_id, fleet_id, rule, gross_cents, payout_cents, kept_cents, status) select a, (select c1 from k), 'margin', 100000, 60000, 40000, 'waiting' from jj on conflict (job_id) do update set status = 'waiting';
select test.eq('taken back to started', pg_temp.fix('jd', (select a from jj), 'in_progress') ->> 'fix', 'undo');
select test.eq('the undecided payout is gone and the job is open', (select (select count(*) from app.sub_payout where job_id = j.id) || ' ' || status || ' ' || coalesce(sub_done_at::text, 'open') from public.cleanguys_jobs j where id = (select a from jj)), '0 in_progress open');
select pg_temp.fix('jd', (select a from jj), 'completed');
insert into app.sub_payout (job_id, fleet_id, rule, gross_cents, payout_cents, kept_cents, status, decided_at) select a, (select c1 from k), 'margin', 100000, 60000, 40000, 'approved', now() from jj on conflict (job_id) do update set status = 'approved', decided_at = now();
create temp table m as select (select count(*) from app.journal) as j, (select count(*) from app.payment) as p;
select test.throws('an approved payout stops the undo, for an Admin too', $$select pg_temp.fix('ja', (select a from jj), 'scheduled')$$, 'Money that moved is not undone');
select test.eq('the payout stands', (select status from app.sub_payout where job_id = (select a from jj)), 'approved');
update public.cleanguys_jobs set status = 'paid' where id = (select a from jj);
select test.throws('a paid job keeps its steps', $$select pg_temp.fix('ja', (select a from jj), 'scheduled')$$, 'This job is paid');
select test.eq('no money line was written or removed', (select (select count(*) from app.journal) - j || '|' || (select count(*) from app.payment) - p from m), '0|0');
-- told when asked
select test.eq('crew and client when it is fresh news', pg_temp.fix('jd', (select b from jj), 'en_route', '{"tell":true}') ->> 'told', 'both');
select test.ok('the crew has the email', exists (select 1 from app.notification_outbox where template = 'subcontractor_step_changed' and to_address = 'stepa@example.test'));
select test.eq('a step taken back is told to the crew only', pg_temp.fix('jd', (select b from jj), 'scheduled', '{"tell":true}') ->> 'told', 'crew');
-- still open in the evening: one To do, once, closed when it moves on
select pg_temp.fix('jd', (select b from jj), 'in_progress');
select app.job_unfinished_watch((pg_temp.today() + time '19:00') at time zone 'America/Toronto');
select test.eq('not before the hour', (select count(*) from app.todo where job_id = (select b from jj) and title like '%not marked done' and done_at is null), 0::bigint);
select app.job_unfinished_watch((pg_temp.today() + time '20:30') at time zone 'America/Toronto');
select app.job_unfinished_watch((pg_temp.today() + time '20:45') at time zone 'America/Toronto');
select test.eq('one To do', (select count(*) from app.todo where job_id = (select b from jj) and title like '%not marked done'), 1::bigint);
select pg_temp.fix('jd', (select b from jj), 'completed');
select app.job_unfinished_watch((pg_temp.today() + time '21:00') at time zone 'America/Toronto');
select test.eq('closed when the step is right', (select count(*) from app.todo where job_id = (select b from jj) and title like '%not marked done' and done_at is null), 0::bigint);
-- a held payout of a job that is open again waits
select pg_temp.job('step.c@example.test') as c \gset
select pg_temp.fix('jd', :'c', 'completed');
insert into app.sub_payout (job_id, fleet_id, rule, gross_cents, payout_cents, kept_cents, status) select :'c', (select c1 from k), 'margin', 100000, 60000, 40000, 'held' on conflict (job_id) do update set status = 'held';
select pg_temp.fix('jd', :'c', 'in_progress');
select test.throws('a held payout of a job that is open again is not approved', format($$select pg_temp.d('ja', 'staff_do', 'sub_payout_decide', '{"id":"%s","decision":"approve"}')$$, (select id from app.sub_payout where job_id = :'c')), 'open again');
