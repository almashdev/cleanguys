-- 0241: the evening and the weekly digest, by role; each person can mute each one.
set timezone to 'America/Toronto';
select test.suite('staff digests');
\ir _jobs.psql
delete from app.email_suppression where address in ('ja@example.test', 'jd@example.test', 'jf@example.test', 'js@example.test');   -- an earlier suite let one bounce
delete from app.admin_email_sent where staff_id is not null;   -- an Admin gets at most three emails in an hour
select pg_temp.booked('sd1@example.test', 9);
insert into app.todo (title, source, kind, role) values ('Ring them', 'sd:1', 'lead_followup', 'sales'), ('Look at it', 'sd:2', 'lead_followup', 'dispatch'), ('Pay it', 'sd:3', 'lead_followup', 'finance');
create temp table t as select date_trunc('week', now() at time zone 'America/Toronto') + interval '18 days' as fri;   -- a Friday ahead
create function pg_temp.at(p_hour numeric, p_days integer default 0) returns timestamptz language sql as $$ select (fri + make_interval(days => p_days, mins => (p_hour * 60)::integer)) at time zone 'America/Toronto' from t $$;
create function pg_temp.got(p_code text, p_who text) returns bigint language sql as $$ select count(*) from app.notification_outbox where template = p_code and to_address = p_who || '@example.test' $$;
create function pg_temp.says(p_code text, p_who text) returns text language sql as $$ select string_agg(x ->> 'label', ',') from app.notification_outbox o, jsonb_array_elements(o.vars -> 'did' || (o.vars -> 'waits')) x where template = p_code and to_address = p_who || '@example.test' $$;
select test.eq('before the hour: nothing', app.job_staff_digest_evening(pg_temp.at(17.9)) ->> 'n', '0');
select pg_temp.d('js', 'staff_do', 'notice_pref_set', '{"code":"staff_digest_evening","email":false}');
select test.ok('at the hour', (app.job_staff_digest_evening(pg_temp.at(18.1)) ->> 'n')::integer >= 3);
select test.eq('who muted it gets none, the others one each', pg_temp.got('staff_digest_evening', 'js') || ',' || pg_temp.got('staff_digest_evening', 'jd') || ',' || pg_temp.got('staff_digest_evening', 'jf') || ',' || pg_temp.got('staff_digest_evening', 'ja'), '0,1,1,1');
select test.eq('an Admin''s own digest is not held for the daily email', (select status from app.notification_outbox where template = 'staff_digest_evening' and to_address = 'ja@example.test'), 'queued');
select test.eq('a second run that evening sends nothing', app.job_staff_digest_evening(pg_temp.at(19)) ->> 'n', '0');
select test.ok('Dispatch reads about jobs, not about money', pg_temp.says('staff_digest_evening', 'jd') ~ 'To-dos' and pg_temp.says('staff_digest_evening', 'jd') !~ 'Money|Invoices|Quotes|Refunds');
select test.ok('Finance does not read about leads or quotes', pg_temp.says('staff_digest_evening', 'jf') !~ 'eads|Quotes|Jobs');
select test.eq('the week: not on another day', app.job_staff_digest_week(pg_temp.at(16.5, -1)) ->> 'n', '0');
select test.ok('the week: on Friday afternoon', (app.job_staff_digest_week(pg_temp.at(16.5)) ->> 'n')::integer >= 4);
select test.eq('the mute of one digest leaves the other', pg_temp.got('staff_digest_week', 'js'), 1::bigint);
select test.ok('beside the week before', (select vars -> 'did' -> 0 ->> 'value' from app.notification_outbox where template = 'staff_digest_week' and to_address = 'js@example.test') like '%, the week before %');
select test.eq('once', app.job_staff_digest_week(pg_temp.at(17)) ->> 'n', '0');
-- the morning digest obeys the same switch
select pg_temp.d('jf', 'staff_do', 'notice_pref_set', '{"code":"staff_digest_morning","email":false}');
delete from app.notification_outbox where template = 'staff_digest_morning';
update app.settings set value = '0' where key = 'digest_hour';
select app.job_staff_digest();
select test.eq('a muted morning digest does not come', pg_temp.got('staff_digest_morning', 'jf') || ',' || pg_temp.got('staff_digest_morning', 'jd'), '0,1');
-- off for everybody, and not for somebody who is out
update app.settings set value = 'false' where key in ('digest_evening_on', 'digest_week_on');
select test.eq('switched off in Settings', (app.job_staff_digest_evening(pg_temp.at(18.1, 1)) ->> 'n') || (app.job_staff_digest_week(pg_temp.at(16.5, 7)) ->> 'n'), '00');
update app.settings set value = 'true' where key in ('digest_evening_on', 'digest_week_on');
update app.staff set suspended_at = now() where id = test.id('staff:jd');
select app.job_staff_digest_evening(pg_temp.at(18.1, 1));
select test.eq('a suspended person gets none', pg_temp.got('staff_digest_evening', 'jd'), 1::bigint);
update app.staff set suspended_at = null where id = test.id('staff:jd');
