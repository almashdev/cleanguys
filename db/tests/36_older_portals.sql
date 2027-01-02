select test.suite('36 older portals');
-- 0121: /admin and /fleet through the door. Who may call, one page's data each, the rules of every write, the payout of a finished job.
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.f(p_email text, p_op text, p jsonb default '{}') returns jsonb language sql as $$ select public.server('fleet_web', p || jsonb_build_object('op', p_op, 'crew_email', p_email)) $$;
insert into app.staff (id, email, name, role) values (test.id('staff:opa'), 'opa@example.test', 'Op Admin', 'admin'), (test.id('staff:opd'), 'opd@example.test', 'Op Dispatch', 'dispatch');
insert into public.cleanguys_fleets (id, slug, name, owner_email, status, plan, services, service_areas) values
  (test.id('fleet:op1'), 'op1-crew', 'Old Crew One', 'op1@example.test', 'active', 'free', '{window-cleaning}', '{oakville}'),
  (test.id('fleet:op2'), 'op2-crew', 'Old Crew Two', 'op2@example.test', 'active', 'free', '{}', '{}'),
  (test.id('fleet:ops'), 'ops-crew', 'Old Crew Stopped', 'ops@example.test', 'suspended', 'free', '{}', '{}'),
  (test.id('fleet:opw'), 'opw-crew', 'Old Crew Waiting', 'opw@example.test', 'applied', 'free', '{gutter-cleaning}', '{oakville}');
insert into public.cleanguys_customers (id, name, email) values (test.id('cust:op'), 'Olive Person', 'olive@example.test');
insert into public.cleanguys_jobs (id, job_number, customer_id, customer_email, fleet_id, status, service_address, service_type, scheduled_date, quoted_amount_cad, final_amount_cad) values
  (test.id('job:op1'), 'OP-1', test.id('cust:op'), 'olive@example.test', test.id('fleet:op1'), 'scheduled', '{"line1":"1 Old Rd","city":"Oakville"}', 'window_cleaning', (now() at time zone 'America/Toronto')::date, 200, 200),
  (test.id('job:op2'), 'OP-2', test.id('cust:op'), 'olive@example.test', null, 'requested', '{"line1":"2 Old Rd","city":"Oakville"}', 'window_cleaning', null, 300, null),
  (test.id('job:op3'), 'OP-3', test.id('cust:op'), 'olive@example.test', test.id('fleet:op2'), 'paid', '{"line1":"3 Old Rd","city":"Oakville"}', 'window_cleaning', (now() at time zone 'America/Toronto')::date, 300, 300),
  (test.id('job:op4'), 'OP-4', test.id('cust:op'), 'olive@example.test', test.id('fleet:op1'), 'assigned', '{"line1":"4 Old Rd","city":"Oakville"}', 'window_cleaning', null, 300, null);
update public.cleanguys_jobs set sub_accepted_at = now() where id = test.id('job:op4');
-- the dashboard lists the ten oldest that wait: in the whole run other suites leave requests too
update public.cleanguys_jobs set created_at = '2020-01-01' where id = test.id('job:op2');
insert into public.cleanguys_invoices (id, job_id, customer_email, amount_cad, status, number, due_date) values
  (test.id('inv:op1'), test.id('job:op1'), 'olive@example.test', 226, 'sent', 'INV-OP-1', (now() at time zone 'America/Toronto')::date - 3),
  (test.id('inv:op2'), test.id('job:op3'), 'olive@example.test', 339, 'paid', 'INV-OP-2', null);

-- who may
select test.throws('Dispatch cannot read an Admin page', $$select pg_temp.d('opd', 'admin_read', 'desk', '{"view":"dashboard"}')$$);
select test.throws('Dispatch cannot save an Admin job', $$select pg_temp.d('opd', 'admin_do', 'desk_job_save', jsonb_build_object('id', test.id('job:op2'), 'status', 'quoted'))$$);
select test.eq('nobody reaches the functions but through the entries', (select count(*)::int from pg_proc p cross join (values ('anon'), ('authenticated'), ('service_role')) r(n) where p.pronamespace = 'app'::regnamespace
  and p.proname in ('desk_job_row', 'desk_receipts', 'desk_read', 'desk_job_save', 'desk_job_message', 'desk_invoice_void', 'desk_fleet_fee', 'sub_job_finish', 'fleet_caller', 'fleet_web', 'fleet_slugs') and has_function_privilege(r.n, p.oid, 'execute')), 0);

-- reads
select test.ok('the dashboard lists the request that waits', pg_temp.d('opa', 'admin_read', 'desk', '{"view":"dashboard"}') -> 'attention' @> '[{"job_number":"OP-2","customer_name":"Olive Person"}]');
select test.eq('the job list finds by client name', jsonb_array_length(pg_temp.d('opa', 'admin_read', 'desk', '{"view":"jobs","q":"olive person"}')), 4);
select test.eq('the job list filters by status', pg_temp.d('opa', 'admin_read', 'desk', '{"view":"jobs","q":"olive@","status":"paid"}') #>> '{0,job_number}', 'OP-3');
select test.eq('one job carries its open invoice', pg_temp.d('opa', 'admin_read', 'desk', jsonb_build_object('view', 'job', 'id', test.id('job:op1'))) ->> 'open_invoice', 'INV-OP-1');
select test.ok('one job never shows its private link tokens', not (pg_temp.d('opa', 'admin_read', 'desk', jsonb_build_object('view', 'job', 'id', test.id('job:op1'))) -> 'job') ?| array['tip_token', 'ics_token']);
select test.ok('a job that is not there, or a bad id, reads as nothing', pg_temp.d('opa', 'admin_read', 'desk', jsonb_build_object('view', 'job', 'id', gen_random_uuid())) is null and pg_temp.d('opa', 'admin_read', 'desk', '{"view":"job","id":"new"}') is null);
select test.eq('clients count their jobs', (pg_temp.d('opa', 'admin_read', 'desk', '{"view":"customers","q":"olive"}') #>> '{0,jobs}')::int, 4);
select test.ok('an invoice past its date is marked', pg_temp.d('opa', 'admin_read', 'desk', '{"view":"invoices","status":"sent"}') @> '[{"number":"INV-OP-1","past_due":true}]');
select test.ok('the old paid invoice counts as received', (pg_temp.d('opa', 'admin_read', 'desk', '{"view":"financials"}') ->> 'totalRevenue')::numeric >= 339);
select test.ok('services are the ones on the website', pg_temp.d('opa', 'admin_read', 'desk', '{"view":"services"}') @> '[{"id":"window-cleaning"}]');
select test.ok('crews list every company', pg_temp.d('opa', 'admin_read', 'desk', '{"view":"fleets"}') @> '[{"name":"Old Crew Waiting","status":"applied"}]');
select test.throws('an unknown page is refused', $$select pg_temp.d('opa', 'admin_read', 'desk', '{"view":"secrets"}')$$, 'not available');

-- Admin writes
create function pg_temp.save(p_job text, p_status text, p_fleet text default null, p_notes text default '') returns jsonb language sql as $$
  select pg_temp.d('opa', 'admin_do', 'desk_job_save', jsonb_build_object('id', test.id(p_job), 'status', p_status, 'fleet_id', coalesce(test.id(p_fleet)::text, ''), 'internal_notes', p_notes)) $$;
select test.throws('a job is not marked paid by hand', $$select pg_temp.save('job:op2', 'paid')$$, 'its payment');
select test.throws('a job is not cancelled by a status', $$select pg_temp.save('job:op2', 'cancelled')$$, 'staff portal');
select test.throws('an unknown status is refused', $$select pg_temp.save('job:op2', 'gone')$$, 'Choose a status');
select test.throws('a paid job stays paid', $$select pg_temp.save('job:op3', 'requested', 'fleet:op2')$$, 'stays that way');
select test.throws('a job cannot start without a crew', $$select pg_temp.save('job:op2', 'assigned')$$, 'Choose the crew first');
select test.throws('a suspended crew cannot be chosen', $$select pg_temp.save('job:op2', 'assigned', 'fleet:ops')$$, 'active crew');
select test.throws('a job its crew accepted is not moved here', $$select pg_temp.save('job:op4', 'assigned', 'fleet:op2')$$, 'taken this job');
select test.lives('the crew and the notes save', $$select pg_temp.save('job:op2', 'assigned', 'fleet:op2', '  Gate code 12  ')$$);
select test.eq('they are kept', (select status || ' ' || internal_notes from public.cleanguys_jobs where id = test.id('job:op2')), 'assigned Gate code 12');
select test.eq('the history says who moved it', (select staff_id from app.status_history where subject_id = test.id('job:op2') and to_status = 'assigned'), test.id('staff:opa'));
select test.throws('an empty message is refused', $$select pg_temp.d('opa', 'admin_do', 'desk_job_message', jsonb_build_object('id', test.id('job:op1'), 'message', '  '))$$, 'Write the message');
select pg_temp.d('opa', 'admin_do', 'desk_job_message', jsonb_build_object('id', test.id('job:op1'), 'message', 'Ring twice'));
select test.throws('a fee over 100 is refused', $$select pg_temp.d('opa', 'admin_do', 'desk_fleet_fee', jsonb_build_object('id', test.id('fleet:op1'), 'fee_pct', '150'))$$, 'whole percent');
select pg_temp.d('opa', 'admin_do', 'desk_fleet_fee', jsonb_build_object('id', test.id('fleet:op1'), 'fee_pct', '9'));
select test.eq('the fee is saved', (select platform_fee_pct::int from public.cleanguys_fleets where id = test.id('fleet:op1')), 9);
select test.throws('a paid invoice is not cancelled', $$select pg_temp.d('opa', 'admin_do', 'desk_invoice_void', jsonb_build_object('id', test.id('inv:op2')))$$, 'refund');
select pg_temp.d('opa', 'admin_do', 'desk_invoice_void', jsonb_build_object('id', test.id('inv:op1')));
select test.eq('an unpaid invoice is cancelled', (select status from public.cleanguys_invoices where id = test.id('inv:op1')), 'void');
select test.throws('and only once', $$select pg_temp.d('opa', 'admin_do', 'desk_invoice_void', jsonb_build_object('id', test.id('inv:op1')))$$, 'already cancelled');

-- the crew portal by a confirmed email
select test.eq('a crew is found by its email in any case', pg_temp.f('OP1@example.test', 'whoami') ->> 'name', 'Old Crew One');
select test.ok('a client, and a suspended company, are not a crew', pg_temp.f('olive@example.test', 'whoami') is null and pg_temp.f('ops@example.test', 'whoami') is null);
select test.throws('a suspended company reads nothing', $$select pg_temp.f('ops@example.test', 'home')$$, 'for crews');
select test.throws('no email is refused, a session is not taken instead', $$select public.server('fleet_web', '{"op":"home","session":"abc"}')$$, 'for crews');
select test.throws('an app call cannot name an email', $$select public.server('fleet_app', '{"op":"home","crew_email":"op1@example.test"}')$$, 'Sign in again');
select test.eq('today shows its job', pg_temp.f('op1@example.test', 'home') #>> '{today,0,job_number}', 'OP-1');
select test.ok('another company''s job reads as nothing', pg_temp.f('op2@example.test', 'job', jsonb_build_object('id', test.id('job:op1'))) is null);
select test.throws('and cannot be moved', $$select pg_temp.f('op2@example.test', 'status', jsonb_build_object('id', test.id('job:op1'), 'status', 'en_route'))$$, 'not assigned to your crew');
select test.eq('the crew reads the Admin''s message', pg_temp.f('op1@example.test', 'job', jsonb_build_object('id', test.id('job:op1'))) #>> '{messages,0,message}', 'Ring twice');
-- a scheduled job starts, is finished, and Finance has its payout
select pg_temp.f('op1@example.test', 'status', jsonb_build_object('id', test.id('job:op1'), 'status', 'en_route'));
select pg_temp.f('op1@example.test', 'photo', jsonb_build_object('id', test.id('job:op1'), 'kind', k, 'key', 'job-photos/' || k || '/2026/12/' || gen_random_uuid() || '.jpg')) from unnest(array['before', 'after']) k;
select pg_temp.f('op1@example.test', 'status', jsonb_build_object('id', test.id('job:op1'), 'status', 'in_progress'));
select pg_temp.f('op1@example.test', 'status', jsonb_build_object('id', test.id('job:op1'), 'status', 'completed'));
select test.eq('a finished job opens one payout', (select count(*)::int from app.sub_payout where job_id = test.id('job:op1') and status = 'waiting'), 1);
select test.eq('and one Finance to-do', (select count(*)::int from app.todo where job_id = test.id('job:op1') and kind = 'sub_payout'), 1);
select test.ok('the crew sees the payout and where it is', pg_temp.f('op1@example.test', 'earnings') -> 'jobs' @> '[{"job_number":"OP-1","payout_status":"waiting"}]' and (pg_temp.f('op1@example.test', 'earnings') #>> '{jobs,0,fleet_payout_cad}')::numeric > 0);
select app.sub_job_finish(test.id('job:op1'));
select test.eq('finishing twice pays once', (select count(*)::int from app.sub_payout where job_id = test.id('job:op1')) + (select count(*)::int from app.todo where job_id = test.id('job:op1') and kind = 'sub_payout'), 2);
-- an Admin who marks a job done for the crew opens the same payout; the older page sends them to the step with its reason
select test.throws('the older page does not finish a job for the crew', $$select pg_temp.save('job:op2', 'completed', 'fleet:op2')$$, 'Put a step right');
select pg_temp.d('opa', 'staff_do', 'job_step_fix', jsonb_build_object('id', test.id('job:op2'), 'to', 'completed', 'reason', 'The crew has no phone today'));
select test.eq('an Admin''s "done" opens the payout too', (select count(*)::int from app.sub_payout where job_id = test.id('job:op2')), 1);
-- services saved in the older words match the offers
select pg_temp.f('op2@example.test', 'account_save', '{"name":"Old Crew Two","phone":"","services":["window_cleaning","window-cleaning"],"service_areas":["North York","Oakville"]}');
select test.eq('services and areas are kept under the catalogue''s names', (select services::text || service_areas::text from public.cleanguys_fleets where id = test.id('fleet:op2')), '{window-cleaning}{north-york,oakville}');
-- an application is answered through the staff door
select pg_temp.d('opa', 'staff_do', 'sub_decide', jsonb_build_object('id', test.id('fleet:opw'), 'approve', true, 'reason', ''));
select test.eq('an approved application goes to onboarding', (select status from public.cleanguys_fleets where id = test.id('fleet:opw')), 'onboarding');
