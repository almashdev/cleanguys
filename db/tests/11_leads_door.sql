select test.suite('11 leads, To-dos and the door');
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:ada'), 'email', 'ada@example.test', 'name', 'Ada Admin', 'role', 'admin'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:sal'), 'email', 'sal@example.test', 'name', 'Sal Sales', 'role', 'sales'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:sid'), 'email', 'sid@example.test', 'name', 'Sid Sales', 'role', 'sales'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:fin'), 'email', 'fin@example.test', 'name', 'Fin Finance', 'role', 'finance'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:dis'), 'email', 'dis@example.test', 'name', 'Dis Dispatch', 'role', 'dispatch'));
create temp table q as select public.server('submit_quote_request', '{"service":"pressure-washing","email":"lee@example.test","name":"Lee Park","city":"Ajax"}') as j;
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;

select test.eq('whoami gives the role', pg_temp.d('sal', 'staff_read', 'whoami') ->> 'role', 'sales');
select test.throws('no second factor, no door', format($$select public.door('%s', 'aal1', 'staff_read', 'whoami')$$, test.id('staff:sal')), 'second step');
select test.throws('an unknown person has no access', $$select public.door('00000000-0000-0000-0000-000000000009', 'aal2', 'staff_read', 'whoami')$$, 'do not have access');
select test.throws('a name off the list is refused', $$select pg_temp.d('ada', 'admin_do', 'drop_table')$$, 'not available');
select test.throws('Sales cannot use admin calls', $$select pg_temp.d('sal', 'admin_read', 'settings')$$, 'administrators');
select test.throws('Finance cannot read leads', $$select pg_temp.d('fin', 'staff_read', 'leads')$$, 'role does not include');
select test.throws('Dispatch cannot read visitors', $$select pg_temp.d('dis', 'staff_read', 'visitors')$$, 'role does not include');
select test.lives('Finance can read its To-dos and overview', $$select pg_temp.d('fin', 'staff_read', 'todos'), pg_temp.d('fin', 'staff_read', 'overview')$$);
select test.ok('Sales see the lead in the open pool', exists (select 1 from jsonb_array_elements(pg_temp.d('sal', 'staff_read', 'leads', '{"who":"unassigned"}')) l where l ->> 'email' = 'lee@example.test'));
-- open pool: first to take it owns it
select test.eq('Sal takes the lead', pg_temp.d('sal', 'staff_do', 'lead_claim', jsonb_build_object('id', (select j ->> 'lead_id' from q))) ->> 'owner_name', 'Sal Sales');
select test.throws('Sid cannot take a lead that is taken', format($$select pg_temp.d('sid', 'staff_do', 'lead_claim', '{"id":"%s"}')$$, (select j ->> 'lead_id' from q)), 'already taken');
select test.eq('the follow-up To-do follows the owner', (select assignee from app.todo where lead_id = (select (j ->> 'lead_id')::uuid from q)), test.id('staff:sal'));
select test.throws('Sales cannot reassign a lead', format($$select pg_temp.d('sal', 'admin_do', 'lead_assign', '{"id":"%s"}')$$, (select j ->> 'lead_id' from q)), 'administrators');
-- status flow and the To-do closing itself
select test.throws('a lead cannot go from new to won', format($$select pg_temp.d('sal', 'staff_do', 'lead_status', '{"id":"%s","status":"won"}')$$, (select j ->> 'lead_id' from q)), 'cannot go from new to won');
select test.eq('new to contacted is allowed', pg_temp.d('sal', 'staff_do', 'lead_status', jsonb_build_object('id', (select j ->> 'lead_id' from q), 'status', 'contacted')) ->> 'status', 'contacted');
select test.ok('the follow-up To-do closed itself', (select done_at is not null from app.todo where lead_id = (select (j ->> 'lead_id')::uuid from q)));
select test.eq('the change is in the history with who made it', (select staff_id from app.status_history where subject_id = (select (j ->> 'lead_id')::uuid from q) and to_status = 'contacted'), test.id('staff:sal'));
select test.lives('a note is saved', format($$select pg_temp.d('sal', 'staff_do', 'lead_note', '{"id":"%s","body":"Called, wants Saturday"}')$$, (select j ->> 'lead_id' from q)));
select test.throws('an empty note is refused', format($$select pg_temp.d('sal', 'staff_do', 'lead_note', '{"id":"%s","body":"  "}')$$, (select j ->> 'lead_id' from q)), 'Write the note');
select test.eq('the lead page carries request, note and history', (select jsonb_array_length(l -> 'requests') || '/' || jsonb_array_length(l -> 'notes') || '/' || jsonb_array_length(l -> 'history')
  from (select pg_temp.d('sal', 'staff_read', 'lead', jsonb_build_object('id', (select j ->> 'lead_id' from q))) as l) x), '1/1/1');
-- every action is in the audit log; reads are not
select test.ok('actions are audited with the actor', (select count(*) >= 3 from app.audit_log where actor = test.id('staff:sal')::text and action = 'staff_do'));
select test.eq('reads are not audited', (select count(*) from app.audit_log where action = 'staff_read'), 0::bigint);
-- To-dos
create temp table c as select public.server('submit_contact', '{"email":"msg@example.test","message":"Do you do condos?"}') as j;
select test.throws('a To-do can wait 7 days at most', format($$select pg_temp.d('sal', 'staff_do', 'todo_snooze', '{"id":"%s","until":"%s"}')$$, (select id from app.todo where lead_id = (select (j ->> 'lead_id')::uuid from c)), now() + interval '8 days'), '7 days at most');
select test.lives('a To-do can be snoozed for a day', format($$select pg_temp.d('sal', 'staff_do', 'todo_snooze', '{"id":"%s","until":"%s"}')$$, (select id from app.todo where lead_id = (select (j ->> 'lead_id')::uuid from c)), now() + interval '1 day'));
select test.ok('a snoozed To-do leaves the open list', not exists (select 1 from jsonb_array_elements(pg_temp.d('sal', 'staff_read', 'todos')) t where t ->> 'id' = (select id::text from app.todo where lead_id = (select (j ->> 'lead_id')::uuid from c))));
-- settings: Admin only, audited with old and new value
select test.eq('an Admin changes a setting', pg_temp.d('ada', 'admin_do', 'setting_set', '{"key":"quote_followup_minutes","value":45}') ->> 'value', '45');
select test.eq('the new value is used', app.setting_int('quote_followup_minutes'), 45);
select test.eq('the audit log holds the old and the new value', (select detail ->> 'old' || '>' || (detail ->> 'new') from app.audit_log where action = 'setting_set' order by id desc limit 1), '60>45');
select test.throws('an unknown setting is refused', $$select pg_temp.d('ada', 'admin_do', 'setting_set', '{"key":"nope","value":1}')$$, 'does not exist');
select test.ok('public facts never include a private setting', not (public.server('site_facts') ? 'email_from_address') and public.server('site_facts') ? 'business_name');
-- suspension ends access at once
update app.staff set active = false where id = test.id('staff:sid');
select test.throws('a suspended person is refused at once', $$select pg_temp.d('sid', 'staff_read', 'whoami')$$, 'do not have access');
-- an unassigned request raises the waiting alert once
update app.lead set created_at = now() - interval '20 minutes' where email = 'msg@example.test';
select test.eq('a request with no owner after the alert time is flagged', (public.server('job_request_waiting') ->> 'n')::integer >= 1, true);
select test.eq('and only once', public.server('job_request_waiting') ->> 'n', '0');

-- a To do only an Admin can act on: Admins see it, and the person an Admin gives it to
insert into app.todo (title, source) values ('A crash to look at', 'crash:todo-seen') returning id as crash \gset
create function pg_temp.sees(p_who text, p_id text) returns boolean language sql as $$
  select exists (select 1 from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'todos', '{"limit":200}')) t where t ->> 'id' = p_id) $$;
create function pg_temp.counts(p_who text) returns text language sql as $$
  select concat_ws(' ', pg_temp.d(p_who, 'staff_read', 'overview') ->> 'open_todos', pg_temp.d(p_who, 'staff_read', 'live_now') ->> 'open_todos') $$;
select count(*) as all_open, count(*) - 1 as less_one from app.todo where done_at is null and (snoozed_until is null or snoozed_until <= now()) and (role = 'sales' or role is null and assignee is null or assignee = test.id('staff:sal') or id = :'crash') \gset
select count(*) as admin_open from app.todo where done_at is null and (snoozed_until is null or snoozed_until <= now()) \gset
select test.eq('an Admin sees a crash To do, Sales does not', concat_ws(' ', pg_temp.sees('ada', :'crash'), pg_temp.sees('sal', :'crash')), 't f');
select test.eq('the numbers on Overview and Live leave it out for Sales', pg_temp.counts('sal'), :'less_one' || ' ' || :'less_one');
select test.eq('and count it for an Admin', pg_temp.counts('ada'), :'admin_open' || ' ' || :'admin_open');
update app.todo set assignee = test.id('staff:sal') where id = :'crash';
select test.eq('given to Sal, Sal sees it and Dispatch does not', concat_ws(' ', pg_temp.sees('sal', :'crash'), pg_temp.sees('dis', :'crash')), 't f');
select test.eq('Sal''s numbers count it', pg_temp.counts('sal'), :'all_open' || ' ' || :'all_open');
delete from app.todo where id = :'crash';
