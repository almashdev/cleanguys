select test.suite('17 job notices');
-- 0029: every step of a portal quote, job and invoice queues the client's own CleanGuys email, once
insert into public.cleanguys_customers (id, email, name) values ('00000000-0000-0000-0000-00000000c001', 'jo@example.test', 'Jo Park');
insert into public.cleanguys_fleets (id, slug, name, owner_email, status) values ('00000000-0000-0000-0000-00000000f001', 'test-crew-co', 'Test Crew Co', 'crew@example.test', 'pending');
insert into public.cleanguys_quotes (id, customer_email, customer_name, service_type) values ('00000000-0000-0000-0000-00000000a001', 'jo@example.test', 'Jo Park', 'gutter_cleaning');
select test.eq('a portal quote request gets the receipt', (select count(*) from app.notification_outbox where template = 'client_request_received' and to_address = 'jo@example.test'), 1::bigint);
update public.cleanguys_quotes set status = 'sent', quoted_amount_cad = 249, valid_until = '2026-12-31' where id = '00000000-0000-0000-0000-00000000a001';
select test.eq('a sent quote emails its price', (select vars ->> 'amount' from app.notification_outbox where template = 'client_quote_ready' and to_address = 'jo@example.test'), '$249.00');
insert into public.cleanguys_jobs (id, job_number, customer_id, customer_email, service_address, service_type, status)
  values ('00000000-0000-0000-0000-00000000b001', 'CG-J-9001', '00000000-0000-0000-0000-00000000c001', 'jo@example.test', '{"line1": "1 Test St"}', 'window_cleaning', 'requested');
update public.cleanguys_jobs set fleet_id = '00000000-0000-0000-0000-00000000f001', scheduled_date = current_date + 10, scheduled_time_start = '09:00', status = 'scheduled' where id = '00000000-0000-0000-0000-00000000b001';
select test.eq('a crew and a date book the job', (select count(*) from app.notification_outbox where template = 'client_job_scheduled' and to_address = 'jo@example.test'), 1::bigint);
select test.eq('the client is named in it', (select vars ->> 'first_name' from app.notification_outbox where template = 'client_job_scheduled' and to_address = 'jo@example.test'), 'Jo');
select test.ok('the reminder waits for the evening before', (select send_after > now() + interval '8 days' and send_after < now() + interval '10 days' from app.notification_outbox where template = 'client_job_reminder' and status = 'queued' and to_address = 'jo@example.test'));
update public.cleanguys_jobs set scheduled_date = current_date + 12 where id = '00000000-0000-0000-0000-00000000b001';
select test.eq('a moved date leaves one reminder waiting, for the new date', (select count(*) from app.notification_outbox where template = 'client_job_reminder' and status = 'queued' and to_address = 'jo@example.test'), 1::bigint);
select test.eq('and the old one is dropped', (select count(*) from app.notification_outbox where template = 'client_job_reminder' and status = 'suppressed' and to_address = 'jo@example.test'), 1::bigint);
update public.cleanguys_jobs set status = 'en_route' where id = '00000000-0000-0000-0000-00000000b001';
update public.cleanguys_jobs set status = 'in_progress' where id = '00000000-0000-0000-0000-00000000b001';
update public.cleanguys_jobs set status = 'completed' where id = '00000000-0000-0000-0000-00000000b001';
update public.cleanguys_jobs set status = 'completed', notes = 'again' where id = '00000000-0000-0000-0000-00000000b001';
select test.eq('on the way, started and done each email once',
  (select string_agg(template, ',' order by template) from app.notification_outbox where to_address = 'jo@example.test' and template in ('client_job_en_route', 'client_job_started', 'client_job_completed')),
  'client_job_completed,client_job_en_route,client_job_started');
insert into public.cleanguys_invoices (id, job_id, customer_email, amount_cad, due_date) values ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000b001', 'jo@example.test', 280.5, current_date + 14);
select test.eq('a new invoice is emailed with its job', (select vars ->> 'job_number' from app.notification_outbox where template = 'client_invoice_ready' and to_address = 'jo@example.test'), 'CG-J-9001');
update public.cleanguys_invoices set status = 'paid', paid_at = now() where id = '00000000-0000-0000-0000-00000000d001';
select test.eq('a paid invoice says thank you with the amount', (select vars ->> 'amount' from app.notification_outbox where template = 'client_invoice_paid' and to_address = 'jo@example.test'), '$280.50');
update public.cleanguys_fleets set status = 'active' where id = '00000000-0000-0000-0000-00000000f001';
select test.eq('an approved crew company is told', (select count(*) from app.notification_outbox where template = 'crew_company_approved' and to_address = 'crew@example.test'), 1::bigint);

-- 0279: no street address, no "you are booked": one To do, and both emails once the address is saved
insert into public.cleanguys_jobs (id, job_number, customer_email, service_address, service_type, status)
  values ('00000000-0000-0000-0000-00000000b0a1', 'CG-J-90A1', 'noaddress@example.test', '{"city": "Oakville"}', 'window_cleaning', 'requested');
create function pg_temp.na() returns text language sql as $$ select (select count(*) from app.notification_outbox where to_address = 'noaddress@example.test' and template = 'client_job_scheduled') || ' ' ||
  (select count(*) from app.notification_outbox where to_address = 'noaddress@example.test' and template = 'client_job_reminder' and status = 'queued') || ' ' || (select count(*) from app.todo where job_id = '00000000-0000-0000-0000-00000000b0a1' and kind = 'job_address' and done_at is null) $$;
update public.cleanguys_jobs set fleet_id = '00000000-0000-0000-0000-00000000f001', scheduled_date = current_date + 10, status = 'scheduled' where id = '00000000-0000-0000-0000-00000000b0a1';
update public.cleanguys_jobs set scheduled_date = current_date + 11 where id = '00000000-0000-0000-0000-00000000b0a1';
select test.eq('a job with no street address is not confirmed, and one To do asks for it', pg_temp.na(), '0 0 1');
select app.job_today_reminders(((current_date + 11)::timestamp + interval '7 hours 30 minutes') at time zone 'America/Toronto');
select test.eq('nor is the client told on the morning', (select count(*) from app.notification_outbox where to_address = 'noaddress@example.test' and template = 'client_job_today'), 0::bigint);
select test.throws('an address has a number', $$select app.job_address_add('{"job_id": "00000000-0000-0000-0000-00000000b0a1", "line1": "Main Street"}')$$, 'street address with its number');
select app.job_address_add('{"job_id": "00000000-0000-0000-0000-00000000b0a1", "line1": "12 Test Street", "postal": "l6h 0a1"}');
select test.eq('the address is saved: both emails go and the To do closes', pg_temp.na(), '1 1 0');
select test.eq('the email names the place', (select vars ->> 'address' from app.notification_outbox where to_address = 'noaddress@example.test' and template = 'client_job_scheduled'), '12 Test Street, Oakville');
select test.throws('an address that is there is not written over', $$select app.job_address_add('{"job_id": "00000000-0000-0000-0000-00000000b0a1", "line1": "9 Other Street"}')$$, 'has its address already');
-- the address is taken off and written again: the place changed, so the calendar invite follows (0256), and one reminder stays
update public.cleanguys_jobs set service_address = '{"city": "Oakville"}' where id = '00000000-0000-0000-0000-00000000b0a1';
select test.eq('with no address it waits again, and the reminder is off', pg_temp.na(), '1 0 1');
update public.cleanguys_jobs set service_address = '{"city": "Oakville", "line1": "14 Test Street"}' where id = '00000000-0000-0000-0000-00000000b0a1';
select test.eq('a new place is told once', pg_temp.na(), '2 1 0');
-- staff chose not to tell the client, or the day is over: the address tells nobody
insert into public.cleanguys_jobs (id, job_number, customer_email, service_address, service_type, status, fleet_id, scheduled_date, day_emailed) values
  ('00000000-0000-0000-0000-00000000b0a2', 'CG-J-90A2', 'untold@example.test', '{"city": "Oakville"}', 'window_cleaning', 'scheduled', '00000000-0000-0000-0000-00000000f001', current_date + 10, false),
  ('00000000-0000-0000-0000-00000000b0a3', 'CG-J-90A3', 'over@example.test', '{"city": "Oakville"}', 'window_cleaning', 'scheduled', '00000000-0000-0000-0000-00000000f001', current_date - 3, true);
select app.job_address_add(jsonb_build_object('job_id', i, 'line1', '12 Test Street')) from unnest(array['00000000-0000-0000-0000-00000000b0a2', '00000000-0000-0000-0000-00000000b0a3']) i;
select test.eq('an untold change and a day that is over stay untold', (select count(*) from app.notification_outbox where to_address in ('untold@example.test', 'over@example.test') and template like 'client_job_%'), 0::bigint);
update public.cleanguys_jobs set service_address = '{"city": "Oakville"}' where id = '00000000-0000-0000-0000-00000000b0a2';
select test.throws('Email it now asks for the address', $$select app.job_tell('{"job_id": "00000000-0000-0000-0000-00000000b0a2"}')$$, 'street address on the job first');
