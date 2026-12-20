-- REQ-029 (0088): staff email a client with a job coming what to fix, once a day; a client with nothing open is refused.
select test.suite('data check client reminder');
select test.ok('the client reminder is wired in the door', position('data_check_remind_client' in pg_get_functiondef('app.door(uuid, text, text, text, jsonb)'::regprocedure)) > 0);
insert into public.cleanguys_customers (id, email, name, phone) values ('00000000-0000-4000-8000-00000000dc01', 'dc-client@example.test', 'Cora Client', '123');
select test.throws('no job coming: refused', $$select app.data_check_remind_client('{"subject":"client","subject_id":"00000000-0000-4000-8000-00000000dc01"}')$$, 'no job coming');
insert into public.cleanguys_jobs (id, job_number, customer_id, customer_email, service_address, service_type, status)
  values ('00000000-0000-4000-8000-00000000dc02', 'CG-J-9DC1', '00000000-0000-4000-8000-00000000dc01', 'dc-client@example.test', '{"line1": "1 Test St"}', 'window_cleaning', 'requested');
select test.ok('a client phone that is not valid is an open issue', app.data_issues_of('client', '00000000-0000-4000-8000-00000000dc01') @> '[{"key":"client_phone"}]');
select test.eq('the reminder sends', (app.data_check_remind_client('{"subject":"client","subject_id":"00000000-0000-4000-8000-00000000dc01"}') ->> 'n')::int, 1);
select test.throws('once a day', $$select app.data_check_remind_client('{"subject":"client","subject_id":"00000000-0000-4000-8000-00000000dc01"}')$$, 'went out today');
select test.eq('one email to the client', (select count(*)::int from app.notification_outbox where template = 'client_fix_details' and to_address = 'dc-client@example.test'), 1);
update public.cleanguys_customers set phone = '+14165550150' where id = '00000000-0000-4000-8000-00000000dc01';
delete from app.notification_outbox where template = 'client_fix_details';
select test.throws('nothing open: refused', $$select app.data_check_remind_client('{"subject":"client","subject_id":"00000000-0000-4000-8000-00000000dc01"}')$$, 'Nothing is open');
select test.eq('only the door reaches it', has_function_privilege('anon', 'app.data_check_remind_client(jsonb)', 'execute') or has_function_privilege('service_role', 'app.data_check_remind_client(jsonb)', 'execute'), false);
delete from public.cleanguys_jobs where id = '00000000-0000-4000-8000-00000000dc02';
delete from public.cleanguys_customers where id = '00000000-0000-4000-8000-00000000dc01';
