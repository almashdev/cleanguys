-- 0162: a taken time offers the nearest free ones; Good to go before the crew starts; what is wrong near the start becomes one To do.
select test.suite('40 the start of a job');
\ir _jobs.psql
create temp table c as select pg_temp.company('start') as id, pg_temp.company('start-two') as other;
-- a working Wednesday, 6 to 12 days ahead
create temp table w as select (now() at time zone 'America/Toronto')::date + 6 + ((3 - extract(dow from (now() at time zone 'America/Toronto')::date + 6)::integer + 7) % 7) as day;
create temp table j as select pg_temp.booked('start-a@example.test', 8) as a, pg_temp.booked('start-b@example.test', 8) as b;
create function pg_temp.plan(p_job uuid, p_start text, p_end text, p_day date default null) returns jsonb language sql as $$
  select pg_temp.d('jd', 'staff_do', 'job_schedule', jsonb_build_object('id', p_job, 'fleet_id', (select id from c), 'date', coalesce(p_day, (select day from w)), 'start', p_start, 'end', p_end)) $$;
create function pg_temp.free(p_job uuid, p_start text, p_end text, p_day date default null) returns jsonb language sql as $$
  select pg_temp.d('jd', 'staff_read', 'job_free_times', jsonb_build_object('id', p_job, 'fleet_id', (select id from c), 'date', coalesce(p_day, (select day from w)), 'start', p_start, 'end', p_end)) $$;
update public.cleanguys_fleets set teams = 1 where id = (select id from c);

-- 1. the nearest free times
select pg_temp.plan((select a from j), '09:00', '11:00');
select test.throws('a taken time is refused as before', $$select pg_temp.plan((select b from j), '10:00', '12:00')$$, 'not available then: Busy with job');
create temp table f as select pg_temp.free((select b from j), '10:00', '12:00') as x;
select test.eq('the first offer is the same day, the nearest free start with travel time', (select x -> 0 -> 'set' ->> 'start' from f), '11:30');
select test.eq('it keeps the length of the job', (select x -> 0 -> 'set' ->> 'end' from f), '13:30');
select test.eq('the third is another day', (select (x -> 2 -> 'set' ->> 'date')::date <> (select day from w) from f), true);
select test.ok('another crew free at the asked time is offered', (select exists (select 1 from jsonb_array_elements(x) e where e -> 'set' ->> 'fleet_id' <> (select id::text from c) and e -> 'set' ->> 'start' = '10:00') from f));
select test.eq('every offered time is free', (select count(*) from f, jsonb_array_elements(x) e where app.crew_conflict((e -> 'set' ->> 'fleet_id')::uuid, (e -> 'set' ->> 'date')::date, (e -> 'set' ->> 'start')::time, (e -> 'set' ->> 'end')::time, (select b from j)) is not null), 0::bigint);
select test.eq('a free time offers nothing', pg_temp.free((select b from j), '14:00', '16:00'), '[]'::jsonb);
select test.throws('Sales cannot read it', $$select pg_temp.d('js', 'staff_read', 'job_free_times', '{}')$$, 'role');
select pg_temp.plan((select b from j), '11:30', '13:30');
select test.eq('taking the offer books it', (select status || ' ' || scheduled_time_start from public.cleanguys_jobs where id = (select b from j)), 'scheduled 11:30:00');

-- 2. the client moves the date
insert into app.crew_time_off (fleet_id, from_day, to_day, reason) select id, (select day from w) + 1, (select day from w) + 1, 'Private reason' from c;
create function pg_temp.ask(p_day date, p_more jsonb default '{}') returns jsonb language sql as $$
  select pg_temp.sv('job_change_ask', jsonb_build_object('email', 'start-a@example.test', 'job_id', (select a from j), 'kind', 'reschedule', 'date', p_day) || p_more) $$;
select test.throws('a day the crew is off is refused', $$select pg_temp.ask((select day + 1 from w))$$, 'crew is not available that day');
create temp table g as select pg_temp.sv('client_free_days', jsonb_build_object('email', 'start-a@example.test', 'id', (select a from j), 'date', (select day + 1 from w))) as x;
select test.eq('three free days and the asked day anyway', (select jsonb_array_length(x) from g), 4);
select test.eq('the last one asks for the day anyway', (select x -> 3 -> 'set' ->> 'anyway' from g), '1');
select test.ok('the client never reads why', (select x::text not like '%Private%' from g));
select test.eq('another person gets nothing', pg_temp.sv('client_free_days', jsonb_build_object('email', 'other@example.test', 'id', (select a from j), 'date', (select day + 1 from w))), '[]'::jsonb);
select pg_temp.ask((select day + 1 from w), '{"anyway":"1"}');
select test.eq('asked anyway, Dispatch gets it', (select count(*) from app.job_change where job_id = (select a from j) and status = 'waiting'), 1::bigint);

-- 3. Good to go or Not yet
create function pg_temp.missing(p_job uuid, p_crew boolean default false) returns text language sql as $$ select app.job_not_ready(x, p_crew) from public.cleanguys_jobs x where id = p_job $$;
select test.eq('signed, paid, crew and day set, insured: good to go', pg_temp.missing((select a from j)), null::text);
create temp table q as select quote_id as id from public.cleanguys_jobs where id = (select a from j);
update public.cleanguys_quotes set signed_at = null, deposit_paid_at = null where id = (select id from q);
select test.eq('unsigned and unpaid', pg_temp.missing((select a from j)), 'Agreement signed, Deposit paid');
select test.eq('the crew reads that the booking is not confirmed, nothing about money', pg_temp.missing((select a from j), true), 'Booking confirmed');
create temp table r as select pg_temp.sv('sub_job', jsonb_build_object('session', pg_temp.sha('s-start'), 'id', (select a from j))) -> 'ready' as x;
select test.ok('no money on the crew list', (select x::text !~* 'deposit|\$|quote' from r));
update public.cleanguys_jobs set scheduled_date = (now() at time zone 'America/Toronto')::date where id = (select a from j);
create function pg_temp.go(p_to text) returns jsonb language sql as $$ select pg_temp.sv('sub_job_status', jsonb_build_object('session', pg_temp.sha('s-start'), 'id', (select a from j), 'status', p_to)) $$;
select pg_temp.go('en_route');
select test.throws('the crew cannot start it', $$select pg_temp.go('in_progress')$$, 'not confirmed this booking');
update public.cleanguys_quotes set booked_by = test.id('staff:js'), book_reason = 'Agreed on the phone' where id = (select id from q);
select test.eq('booked by staff: the deposit no longer holds it', pg_temp.missing((select a from j)), null::text);
update app.sub_document set expires_on = (now() at time zone 'America/Toronto')::date - 1 where fleet_id = (select id from c) and kind = 'wsib';
select test.eq('WSIB that has ended is on both lists', pg_temp.missing((select a from j)) || ' / ' || pg_temp.missing((select a from j), true), 'Insurance and WSIB valid / Insurance and WSIB valid');
select test.eq('Check-ins shows it to Dispatch', (select l ->> 'done' from jsonb_array_elements(pg_temp.d('jd', 'staff_read', 'start_checks')) x, jsonb_array_elements(x -> 'lines') l where x ->> 'job_id' = (select a::text from j) and l ->> 'key' = 'cover'), 'false');
select test.throws('Sales cannot read the start list', $$select pg_temp.d('js', 'staff_read', 'start_checks')$$, 'role');
update app.sub_document set expires_on = current_date + 100 where fleet_id = (select id from c) and kind = 'wsib';
select pg_temp.go('in_progress');
select test.eq('and then it starts', (select status from public.cleanguys_jobs where id = (select a from j)), 'in_progress');
select test.ok('a started job has no list', (pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', (select a from j))) ->> 'ready') is null);

-- 4. the watch: job b, on the Wednesday from 11:30 to 13:30
create function pg_temp.at(p_time text, p_days integer default 0) returns timestamptz language sql as $$ select ((select day from w) + p_days + p_time::time) at time zone 'America/Toronto' $$;
create function pg_temp.todos(p_like text) returns bigint language sql as $$ select count(*) from app.todo where job_id = (select b from j) and source like 'watch:job_start:' || p_like || '%' and done_at is null $$;
create function pg_temp.mails(p_to text) returns bigint language sql as $$ select count(*) from app.notification_outbox where template = 'staff_job_not_ready' and to_address = p_to and vars ->> 'url' = '/staff/jobs/' || (select b from j) $$;
create function pg_temp.alerts(p_code text) returns bigint language sql as $$ select count(*) from app.alert where staff_id = test.id('staff:jd') and code = p_code and url = '/staff/jobs/' || (select b from j) $$;
update public.cleanguys_quotes set signed_at = null where job_id = (select b from j);
select app.job_start_watch(pg_temp.at('09:00', -2));
select test.eq('two days before: nothing', pg_temp.todos('ready'), 0::bigint);
select app.job_start_watch(pg_temp.at('12:00', -1));
select test.eq('within a day: one To do for Dispatch', pg_temp.todos('ready'), 1::bigint);
select test.eq('it says what is missing', (select detail from app.todo where job_id = (select b from j) and source like 'watch:%' and done_at is null), 'Still needed: Agreement signed.');
select test.eq('one alert', pg_temp.alerts('staff_job_not_ready'), 1::bigint);
select test.eq('one email to Dispatch, none to Sales', pg_temp.mails('jd@example.test') || ' ' || pg_temp.mails('js@example.test'), '1 0');
select app.job_start_watch(pg_temp.at('18:00', -1));
select test.eq('no more until 2 hours before', pg_temp.alerts('staff_job_not_ready'), 1::bigint);
select app.job_start_watch(pg_temp.at('10:00')); select app.job_start_watch(pg_temp.at('10:05')); select app.job_start_watch(pg_temp.at('10:10'));
select test.eq('then every 10 minutes', pg_temp.alerts('staff_job_not_ready'), 3::bigint);
select test.eq('still one To do and one email', pg_temp.todos('ready') || ' ' || pg_temp.mails('jd@example.test'), '1 1');
update public.cleanguys_quotes set signed_at = now() where job_id = (select b from j);
select app.job_start_watch(pg_temp.at('10:11'));
select test.eq('signed: the To do closes by itself', pg_temp.todos('ready'), 0::bigint);

select app.job_start_watch(pg_temp.at('13:45'));
select test.eq('not late before 20 minutes', pg_temp.todos('late'), 0::bigint);
select app.job_start_watch(pg_temp.at('13:51'));
select test.eq('late: a To do', pg_temp.todos('late'), 1::bigint);
select app.job_start_watch(pg_temp.at('21:00'));
select test.eq('the crew never came: the To do stays', pg_temp.todos('late'), 1::bigint);
update app.todo set done_at = now() where job_id = (select b from j) and source like 'watch:job_start:late%';
select app.job_start_watch(pg_temp.at('21:05'));
select app.job_start_watch(pg_temp.at('14:05'));
select test.eq('closed by a person: nothing more', pg_temp.todos('late') || ' ' || pg_temp.alerts('staff_job_late'), '0 2');

create temp table cc as select app.chat_open('{"vid": "00000000-0000-4000-8000-00000000c162", "page": "/"}') ->> 'token' as tok;
update app.chat_conversation set email = 'Start-B@example.test' where token = (select tok from cc);
create function pg_temp.chat(p_body text, p_at text) returns void language sql as $$ insert into app.chat_message (conversation_id, at, sender, body) select id, pg_temp.at(p_at), 'visitor', p_body from app.chat_conversation where token = (select tok from cc) $$;
select pg_temp.chat('Thank you, see you Wednesday', '11:00');
select app.job_start_watch(pg_temp.at('11:05'));
select test.eq('an ordinary message is not a To do', pg_temp.todos('here'), 0::bigint);
select pg_temp.chat('I''m outside, nobody is here', '11:40');
select app.job_start_watch(pg_temp.at('11:41'));
select test.eq('the client is at the door: a To do', pg_temp.todos('here'), 1::bigint);
select test.eq('with the words', (select body from app.alert where staff_id = test.id('staff:jd') and code = 'staff_job_here' and url = '/staff/jobs/' || (select b from j)), 'In the website chat, somebody with the client''s email or phone (not checked) says: I''m outside, nobody is here');
select app.job_start_watch(pg_temp.at('20:00')); select app.job_start_watch(pg_temp.at('09:00', 3));
select test.eq('nobody answered: it stays, also days later', pg_temp.todos('here'), 1::bigint);
update public.cleanguys_jobs set status = 'in_progress' where id = (select b from j);
select app.job_start_watch(pg_temp.at('11:50'));
select test.eq('the crew started: it closes by itself', pg_temp.todos('here'), 0::bigint);
update public.cleanguys_jobs set status = 'en_route' where id = (select b from j);
delete from app.chat_message where sender = 'visitor' and conversation_id = (select id from app.chat_conversation where token = (select tok from cc));
select app.job_start_watch(pg_temp.at('09:00', 3));
select test.eq('a job of days ago opens nothing new', (select count(*) from app.todo where job_id = (select b from j) and source like 'watch:%' and done_at is null), 0::bigint);
insert into app.job_note (job_id, fleet_id, body, created_at) select (select b from j), id, 'We are here', pg_temp.at('11:30') from c;
select app.job_start_watch(pg_temp.at('11:52'));
select test.eq('a crew that arrives is good news', pg_temp.todos('here'), 0::bigint);
insert into app.job_note (job_id, fleet_id, body, created_at) select (select b from j), id, 'Nobody is answering at the door', pg_temp.at('11:55') from c;
select app.job_start_watch(pg_temp.at('11:56'));
select test.eq('a crew that finds nobody is a To do', pg_temp.todos('here'), 1::bigint);
delete from app.job_note where job_id = (select b from j);
select app.job_start_watch(pg_temp.at('11:57'));
insert into public.cleanguys_messages (job_id, sender_type, sender_email, message, created_at) values ((select b from j), 'fleet', 'crew@example.test', 'No one is here, it is locked', pg_temp.at('11:58'));
select app.job_start_watch(pg_temp.at('11:59'));
select test.eq('a job message of the crew counts too', pg_temp.todos('here'), 1::bigint);
select test.eq('the tick may call it', jsonb_typeof(pg_temp.sv('job_start_watch')), 'object');
delete from app.chat_conversation where token = (select tok from cc);
