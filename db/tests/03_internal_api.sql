select test.suite('03 internal API');
select public.server('submit_quote_request', '{"service":"window-cleaning","email":"api-lead@example.test","phone":"+15550100101","name":"Api Lead","city":"Markham"}');
insert into public.cleanguys_customers (id, email, name, phone) values (test.id('cust:api'), 'api-client@example.test', 'Api Client', '(555) 010-0102');
insert into public.cleanguys_jobs (id, job_number, customer_id, customer_email, service_address, service_type, status, quoted_amount_cad) values
  (test.id('job:api'), 'CG-T-0001', test.id('cust:api'), 'api-client@example.test', '{"line1":"1 Test St","city":"Markham"}', 'Window Cleaning', 'scheduled', 249.50);
insert into public.cleanguys_invoices (job_id, customer_email, amount_cad, status, paid_at) values (test.id('job:api'), 'api-client@example.test', 100.25, 'paid', now());

create function pg_temp.keys(j jsonb) returns text language sql as $$ select string_agg(k, ',' order by k) from jsonb_object_keys(j) k $$;
select test.eq('leads rows have the documented fields', pg_temp.keys(public.server('api_leads', '{}') -> 0),
  'assignee_staff_id,created_at,currency,customer_id,has_email,has_phone,heat,id,last_contact_at,message,name,next_step,source,status,url,value_cents');
select test.eq('todos rows have the documented fields', pg_temp.keys(public.server('api_todos', '{"status":"open"}') -> 0),
  'assignee_staff_id,closed_at,detail,due_at,id,kind,opened_at,priority,role,status,title,url');
select test.eq('activity rows have the documented fields', pg_temp.keys(public.server('api_activity', '{}') -> 0),
  'actor_label,actor_staff_id,at,id,object_id,object_kind,summary,url,verb');
select test.eq('orders rows have the documented fields', pg_temp.keys(public.server('api_orders', '{}') -> 0),
  'assignee_staff_id,balance_cents,currency,customer_id,customer_name,ends_at,id,kind,message,number,paid_cents,placed_at,starts_at,status,status_group,total_cents,url');
select test.eq('the main work item is a job', public.server('api_orders', '{}') -> 0 ->> 'kind', 'job');
select test.eq('job money is integer cents', (public.server('api_orders', '{}') -> 0 ->> 'total_cents'), '24950');
select test.eq('scheduled is in the waiting group', public.server('api_orders', '{}') -> 0 ->> 'status_group', 'waiting');
select test.eq('changes carries todos, alerts, activity and counts', pg_temp.keys(public.server('api_changes', '{}')), 'activity,alerts,counts,todos');
select test.ok('counts include open leads, quotes open and jobs today', public.server('api_changes', '{}') -> 'counts' ?& array['open_leads', 'quotes_open', 'jobs_today', 'open_todos']);
select test.ok('activity summaries carry no email address', not exists (select 1 from jsonb_array_elements(public.server('api_activity', '{}')) a where a ->> 'summary' ~ '@'));
select test.eq('limit is respected (limit + 1 rows mark another page)', jsonb_array_length(public.server('api_leads', '{"limit": 1}')) <= 2, true);
select test.eq('money summary adds paid invoices in cents', public.server('api_money_summary', '{}') ->> 'gross_cents', '10025');
-- the shared phone line: who is this number?
select test.eq('a client is found by phone in any format', public.server('api_customer_lookup', '{"phone":"+15550100102"}') ->> 'kind', 'client');
select test.eq('the client''s open job is listed', public.server('api_customer_lookup', '{"phone":"+15550100102"}') -> 'items' -> 0 ->> 'kind', 'job');
select test.eq('a lead is found by phone', public.server('api_customer_lookup', '{"phone":"+15550100101"}') ->> 'kind', 'lead');
select test.eq('consent is reported for CleanGuys', public.server('api_customer_lookup', '{"phone":"+15550100101"}') -> 'consent' ->> 'email', 'granted');
select test.ok('an unknown number is not found', public.server('api_customer_lookup', '{"phone":"+15550109999"}') is null or public.server('api_customer_lookup', '{"phone":"+15550109999"}') = 'null'::jsonb);
-- staff sync and revoke
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:hub'), 'email', 'hub-person@example.test', 'name', 'Hub Person', 'role', 'sales'));
select test.eq('staff sync adds the person', (select role from app.staff where id = test.id('staff:hub')), 'sales');
select test.throws('staff sync refuses an unknown role', format($$select public.server('staff_sync', '{"staff_id":"%s","email":"x@example.test","role":"wizard"}')$$, test.id('staff:x')), 'Unknown role');
select public.server('staff_revoke', jsonb_build_object('sid', 'sid-1'));
select test.eq('a revoked session reads as revoked', public.server('session_state', jsonb_build_object('sid', 'sid-1', 'staff_id', test.id('staff:hub'))) ->> 'revoked', 'true');
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:hub'), 'email', 'hub-person@example.test', 'role', 'sales', 'status', 'ended'));
select test.eq('an ended person is not active at once', public.server('session_state', jsonb_build_object('sid', 'sid-2', 'staff_id', test.id('staff:hub'))) ->> 'active', 'false');
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:hub'), 'email', 'hub-person@example.test', 'name', 'Hub Person', 'role', 'sales', 'status', 'active'));
select public.server('staff_revoke', jsonb_build_object('staff_id', test.id('staff:hub')));
select test.eq('a revoke by person ends every session from before, and leaves them staff', (select (x ->> 'revoked') || (x ->> 'active') from public.server('session_state', jsonb_build_object('sid', 'sid-3', 'staff_id', test.id('staff:hub'), 'since', extract(epoch from now())::bigint - 60)) x), 'truetrue');
-- the message as the hub sends it, with mv (0278)
create function pg_temp.hub_says(p jsonb) returns text language sql as $$
  select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:hub'), 'email', 'hub-person@example.test', 'name', 'Hub Person', 'role', 'sales', 'mv', 4, 'status', 'active') || p) ->> 'ok' $$;
create function pg_temp.hub_is() returns text language sql as $$ select concat_ws(' ', role, active::text, email, hub_mv, owner::text) from app.staff where id = test.id('staff:hub') $$;
update app.staff set owner = true where id = test.id('staff:hub');
select pg_temp.hub_says('{}'), pg_temp.hub_says('{"status":"ended","mv":3}');
select test.eq('the message before the last one changes nothing', pg_temp.hub_is(), 'sales true hub-person@example.test 4 true');
select pg_temp.hub_says('{"status":"ended","mv":5,"email":"other@example.test","role":"finance"}');
select test.eq('an end changes that only, not the email', pg_temp.hub_is(), 'sales false hub-person@example.test 5 true');
select pg_temp.hub_says(jsonb_build_object('status', 'ended', 'staff_id', test.id('staff:hub-new'), 'email', 'staff-hub-new@example.test'));
select test.eq('the end of somebody who was never here opens nothing', (select active::text from app.staff where id = test.id('staff:hub-new')), 'false');
create function pg_temp.hub_in(p_key text, p_mv integer, p_owner boolean default false) returns text language sql as $$
  select case when (r ->> 'refused')::boolean then 'refused' else 'in' end from public.server('staff_sync', jsonb_build_object('staff_id', test.id(p_key), 'email', replace(p_key, ':', '-') || '@example.test', 'name', 'Hub Person', 'role', 'sales', 'owner', p_owner, 'mv', p_mv, 'signed_in', true)) r $$;
select test.eq('a sign-in under way when the hub ended the person opens nothing', (select string_agg(pg_temp.hub_in(k, m), ' ' order by k, m) from (values ('staff:hub-new', 3), ('staff:hub-new', 4), ('staff:hub', 4), ('staff:hub', 5)) x(k, m))
  || ' ' || (select string_agg(active::text, ' ') from app.staff where id in (test.id('staff:hub'), test.id('staff:hub-new'))), 'refused refused refused refused false false');
select pg_temp.hub_in('staff:hub-new', 0, true) as owner_in \gset
select test.eq('an owner signs in without a membership, and the count stays', :'owner_in' || (select ' ' || active || ' ' || hub_mv from app.staff where id = test.id('staff:hub-new')), 'in true 4');
update app.staff set owner = false, active = false where id = test.id('staff:hub-new');
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:hub-new'), 'email', 'staff-hub-new@example.test', 'role', 'sales', 'status', 'active', 'mv', 5));
select test.eq('let back in by the hub, they sign in', pg_temp.hub_in('staff:hub-new', 5) || ' ' || (select active::text from app.staff where id = test.id('staff:hub-new')), 'in true');
select test.eq('with a role from before a change they do not', public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:hub-new'), 'email', 'staff-hub-new@example.test', 'role', 'admin', 'mv', 4, 'signed_in', true)) ->> 'refused', 'true');
select pg_temp.hub_says('{"mv":6}');
update app.staff set owner = false where id = test.id('staff:hub');
create function pg_temp.since(p interval) returns text language sql as $$ select public.server('session_state', jsonb_build_object('sid', 'sid-4', 'staff_id', test.id('staff:hub'), 'since', extract(epoch from now() - p)::bigint)) ->> 'revoked' $$;
delete from app.revoked_sessions where staff_id = test.id('staff:hub');
select public.server('staff_revoke', jsonb_build_object('staff_id', test.id('staff:hub'), 'before', now() - interval '1 hour'));
select test.eq('a new authenticator ends the sessions from before it only', pg_temp.since('2 hours') || pg_temp.since('10 minutes'), 'truefalse');
-- actions: once per idempotency key
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:act'), 'email', 'act@example.test', 'name', 'Act Or', 'role', 'sales'));
select test.eq('todo.close closes the To-do', public.server('api_action', jsonb_build_object('idempotency_key', 'k-1', 'staff_id', test.id('staff:act'), 'action', 'todo.close',
  'target', jsonb_build_object('kind', 'todo', 'id', (select id from app.todo where done_at is null order by created_at limit 1)))) ->> 'status', 'done');
select test.eq('the same key answers the same and does nothing more', public.server('api_action', jsonb_build_object('idempotency_key', 'k-1', 'staff_id', test.id('staff:act'), 'action', 'todo.close',
  'target', jsonb_build_object('kind', 'todo', 'id', (select id from app.todo order by created_at limit 1)))) ->> 'status', 'done');
update app.staff set suspended_at = now() where id = test.id('staff:act');
select test.throws('a person whose access is paused does nothing from the hub, as at the door', format($$select public.server('api_action', '{"idempotency_key":"k-3","staff_id":"%s","action":"todo.close","target":{"id":"%s"}}')$$, test.id('staff:act'), test.id('job:api')), 'do not have access');
select test.throws('nor reads bug reports', $$select app.bug_reports_read(test.id('staff:act'))$$, 'Bug reports are for staff');
update app.staff set suspended_at = null where id = test.id('staff:act');
select test.throws('an unknown action is refused', format($$select public.server('api_action', '{"idempotency_key":"k-2","staff_id":"%s","action":"order.delete","target":{"id":"%s"}}')$$, test.id('staff:act'), test.id('job:api')), 'not available');
