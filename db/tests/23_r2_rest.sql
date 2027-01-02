select test.suite('23 r2 rest');
-- 0042: jobs search, the second contact, the client's text choice, the calendar invite, the payments export read
\ir _jobs.psql
create temp table j23 as select pg_temp.booked('rina.search@example.test', 12) as id;
select test.eq('search finds a job by its number, the exact number first', (pg_temp.d('jd', 'staff_read', 'jobs', jsonb_build_object('q', (select lower(job_number) from public.cleanguys_jobs where id = (select id from j23)))) -> 0 ->> 'id')::uuid, (select id from j23));
select test.eq('search finds a job by the client''s email in any filter', (pg_temp.d('jd', 'staff_read', 'jobs', '{"q":"RINA.SEARCH","filter":"cancelled"}') -> 0 ->> 'id')::uuid, (select id from j23));
select test.eq('search finds a job by the last digits of the phone', jsonb_array_length(pg_temp.d('jf', 'staff_read', 'jobs', '{"q":"555-0142"}')) > 0, true);
select test.eq('a search with no match is empty', jsonb_array_length(pg_temp.d('jd', 'staff_read', 'jobs', '{"q":"no such job zzz"}')), 0);

select test.throws('the second contact needs a real phone', format($$select pg_temp.sv('client_contact_save', '{"email":"rina.search@example.test","job_id":"%s","name":"Neighbour Ned","phone":"12"}')$$, (select id from j23)), 'phone number');
select test.throws('the second contact needs both name and phone', format($$select pg_temp.sv('client_contact_save', '{"email":"rina.search@example.test","job_id":"%s","name":"Neighbour Ned"}')$$, (select id from j23)), 'name and phone');
select test.throws('another client cannot set it', format($$select pg_temp.sv('client_contact_save', '{"email":"other@example.test","job_id":"%s","name":"X Y","phone":"4165550111"}')$$, (select id from j23)), 'not found in your account');
select pg_temp.sv('client_contact_save', jsonb_build_object('email', 'rina.search@example.test', 'job_id', (select id from j23), 'name', 'Neighbour Ned', 'phone', '416 555 0111'));
select test.eq('Dispatch see the second contact', pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', (select id from j23))) -> 'alt_contact', '{"name":"Neighbour Ned","phone":"+14165550111"}'::jsonb);
select test.eq('the client sees it on the job', pg_temp.sv('client_job', jsonb_build_object('email', 'rina.search@example.test', 'id', (select id from j23))) #>> '{alt_contact,name}', 'Neighbour Ned');

-- the calendar invite: only once a date is set, and only with the job's own token
select test.eq('no invite before the date is set', pg_temp.sv('client_job', jsonb_build_object('email', 'rina.search@example.test', 'id', (select id from j23))) ->> 'ics_token', null);
select pg_temp.d('jd', 'staff_do', 'job_schedule', jsonb_build_object('id', (select id from j23), 'date', (((now() at time zone 'America/Toronto')::date + 12) + case when extract(dow from (now() at time zone 'America/Toronto')::date + 12) = 0 then 1 else 0 end)::text, 'fleet_id', pg_temp.company('r2a'), 'start', '09:00', 'end', '11:00'));
select test.eq('the invite reads the day and window', (select pg_temp.sv('job_ics', jsonb_build_object('token', ics_token)) ->> 'start' from public.cleanguys_jobs where id = (select id from j23)), (select scheduled_date || 'T09:00' from public.cleanguys_jobs where id = (select id from j23)));
select test.eq('a wrong token reads nothing', pg_temp.sv('job_ics', jsonb_build_object('token', gen_random_uuid())), null);
select test.ok('the booked email links the invite', exists (select 1 from app.notification_outbox where template = 'client_job_scheduled' and to_address = 'rina.search@example.test' and vars ->> 'ics_url' like '%/api/job-ics/%'));

-- texts: on by default; a client who turns them off gets the email only
select test.eq('urgent texts are on by default', (pg_temp.sv('client_account', '{"email":"rina.search@example.test"}') #>> '{customer,texts_on}'), 'true');
select pg_temp.sv('client_profile_save', '{"email":"rina.search@example.test","name":"Rina Search","phone":"4165550142","texts_on":false}');
select app.notify('client_job_en_route', 'rina.search@example.test', '{"job_number":"T-1"}', 'r2rest-text-off');
select test.eq('no text once the client turned texts off', (select count(*) from app.text_outbox t join app.notification_outbox o on o.id = t.outbox_id where o.dedupe_key = 'r2rest-text-off'), 0::bigint);
select test.ok('the email still goes', exists (select 1 from app.notification_outbox where dedupe_key = 'r2rest-text-off'));
select test.eq('the export reads more than the page', jsonb_typeof(pg_temp.d('jf', 'staff_read', 'payments', '{"limit":5000}') -> 'payments'), 'array');
