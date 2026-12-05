select test.suite('32 parity desks');
-- 0064: Unanswered, Messages, Live, KPIs, Search, Incidents (REQ-068)
\ir _jobs.psql
create temp table pj as select pg_temp.booked('desk.a@example.test', 21) as a;
insert into app.lead (name, email, phone, status, source, created_at) values ('Waiting Wendy', 'wendy@example.test', '+1 555 0142', 'new', 'contact', now() - interval '3 hours');
insert into app.phone_thread (phone, last_at, unread) values ('+15550142', now(), 1);
insert into app.phone_message (id, thread_id, direction, at, body, kind)
  select 'm-desk-1', id, 'in', now() - interval '10 minutes', 'Can you come Friday?', 'reply' from app.phone_thread where phone = '+15550142';

select test.eq('unanswered lists the lead and the text, oldest first', (select string_agg(r ->> 'kind', ',' order by ord) from jsonb_array_elements(pg_temp.d('js', 'staff_read', 'unanswered') -> 'rows') with ordinality t(r, ord) where r ->> 'who' in ('Waiting Wendy', '+15550142')), 'lead,text');
select test.ok('a lead past the follow-up time is late', (select (r ->> 'late')::boolean from jsonb_array_elements(pg_temp.d('js', 'staff_read', 'unanswered') -> 'rows') r where r ->> 'who' = 'Waiting Wendy'));
insert into app.phone_message (id, thread_id, direction, at, body, kind) select 'm-desk-2', id, 'out', now(), 'Yes, Friday works.', 'reply' from app.phone_thread where phone = '+15550142';
select test.eq('an answered text leaves the list', (select count(*) from jsonb_array_elements(pg_temp.d('js', 'staff_read', 'unanswered') -> 'rows') r where r ->> 'kind' = 'reply'), 0::bigint);
select test.eq('messages shows the thread with its last line', (select m -> 'last' ->> 'body' from jsonb_array_elements(pg_temp.d('js', 'staff_read', 'messages')) m where m ->> 'phone' = '+15550142'), 'Yes, Friday works.');
select test.eq('an open thread brings its messages', jsonb_array_length(pg_temp.d('js', 'staff_read', 'messages', jsonb_build_object('id', (select id from app.phone_thread where phone = '+15550142'))) -> 0 -> 'messages'), 2);
select test.eq('live counts the waiting lead', (pg_temp.d('jd', 'staff_read', 'live_now') ->> 'leads_waiting')::integer >= 1, true);
select test.eq('kpis counts the month''s jobs for sales', (pg_temp.d('js', 'staff_read', 'kpis', '{"days":"7"}') ->> 'days')::integer, 7);
select test.throws('dispatch has no KPIs', $$select pg_temp.d('jd', 'staff_read', 'kpis')$$, 'role');
select test.eq('search finds a job by its client''s email', (select count(*) from jsonb_array_elements(pg_temp.d('js', 'staff_read', 'search', '{"q":"desk.a@example"}')) r where r ->> 'kind' = 'Job'), 1::bigint);
select test.eq('search finds the lead by name', (select count(*) from jsonb_array_elements(pg_temp.d('js', 'staff_read', 'search', '{"q":"waiting wendy"}')) r where r ->> 'kind' = 'Lead'), 1::bigint);
select test.eq('search ignores one letter', pg_temp.d('js', 'staff_read', 'search', '{"q":"a"}'), '[]'::jsonb);

insert into app.job_issue (job_id, fleet_id, kind, body) values ((select a from pj), (select c1 from (select pg_temp.company('desk1') c1) x), 'access', 'The gate was locked on arrival.');
select test.eq('incidents lists the open problem with its job number', pg_temp.d('jd', 'staff_read', 'incidents') #>> '{0,status}', 'open');
select test.throws('sales cannot read incidents', $$select pg_temp.d('js', 'staff_read', 'incidents')$$, 'role');
select test.eq('the cancellation policy reads the live settings', public.server('cancel_policy') ->> 'free_hours', '48');
