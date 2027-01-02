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

-- 0065: the check-ins desk (job photos)
select pg_temp.d('jd', 'staff_do', 'job_schedule', jsonb_build_object('id', (select a from pj), 'fleet_id', (select pg_temp.company('desk2')), 'date', (now() at time zone 'America/Toronto')::date, 'force', true, 'force_reason', 'Agreed with the crew'));
update public.cleanguys_jobs set status = 'completed' where id = (select a from pj);
select test.eq('a finished job with no photos is listed with both photos missing', (select array_to_string(array(select jsonb_array_elements_text(r -> 'missing')), ',') from jsonb_array_elements(pg_temp.d('jd', 'staff_read', 'photo_checks')) r where r ->> 'job_id' = (select a from pj)::text), 'before,after');
insert into public.cleanguys_job_photos (job_id, photo_type, storage_key) values ((select a from pj), 'before', 'k/b1'), ((select a from pj), 'after', 'k/a1');
select test.eq('with a before and an after photo nothing is missing', (select jsonb_array_length(r -> 'missing') from jsonb_array_elements(pg_temp.d('jd', 'staff_read', 'photo_checks')) r where r ->> 'job_id' = (select a from pj)::text), 0);
select test.throws('sales cannot read the check-ins', $$select pg_temp.d('js', 'staff_read', 'photo_checks')$$, 'role');

-- 0066: the review request, the review page and the Reviews desk
update public.cleanguys_jobs set sub_done_at = now() - interval '30 hours' where id = (select a from pj);
select test.eq('a done job past the ask time gets one review request', (pg_temp.sv('job_reviews') ->> 'asked')::integer >= 1, true);
select test.eq('the request email is queued once for the client', (select count(*) from app.notification_outbox where template = 'client_review_request' and to_address = 'desk.a@example.test'), 1::bigint);
select pg_temp.sv('job_reviews');
select test.eq('asking again sends nothing more', (select count(*) from app.notification_outbox where template = 'client_review_request' and to_address = 'desk.a@example.test'), 1::bigint);
create temp table rv as select token::text as token from app.job_review_ask where job_id = (select a from pj);
select test.eq('the review page names the job', pg_temp.sv('review_view', jsonb_build_object('token', (select token from rv))) ->> 'job_number', (select job_number from public.cleanguys_jobs where id = (select a from pj)));
select test.eq('an unknown link is missing', (pg_temp.sv('review_view', '{"token":"00000000-0000-0000-0000-000000000000"}') ->> 'missing')::boolean, true);
select test.throws('stars must be 1 to 5', format($$select pg_temp.sv('review_save', '{"token":"%s","stars":"9"}')$$, (select token from rv)), '1 to 5');
select pg_temp.sv('review_save', jsonb_build_object('token', (select token from rv), 'stars', '2', 'note', 'Missed a window'));
select test.eq('the review is saved once and shown on the desk', (select count(*) from jsonb_array_elements(pg_temp.d('js', 'staff_read', 'reviews') -> 'rows') r where r ->> 'note' = 'Missed a window'), 1::bigint);
select test.eq('a low rating raises the quality flag', (select count(*) from app.sub_flag where job_id = (select a from pj) and kind = 'low_rating'), 1::bigint);
select test.throws('finance has no Reviews desk', $$select pg_temp.d('jf', 'staff_read', 'reviews')$$, 'role');
