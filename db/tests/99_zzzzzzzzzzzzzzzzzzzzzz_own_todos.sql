-- 0195: a To do only for the people who can do it, one count, and a finished job leaves no change request open.
select test.suite('own To dos and finished jobs');
insert into app.staff (id, email, name, role, active) values
  (test.id('staff:ota'), 'ota@example.test', 'Olive Admin', 'admin', true), (test.id('staff:ots'), 'ots@example.test', 'Sam Sales', 'sales', true),
  (test.id('staff:otd'), 'otd@example.test', 'Dee Dispatch', 'dispatch', true), (test.id('staff:otf'), 'otf@example.test', 'Finn Finance', 'finance', true);
create function pg_temp.o(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.sees(p_who text, p_title text) returns boolean language sql as $$ select pg_temp.o(p_who, 'staff_read', 'todos')::text like '%' || p_title || '%' $$;

insert into app.todo (id, title, kind, role, source) values (test.id('todo:otf'), 'OT pay out by hand', 'ot', 'finance', 'ot'), (test.id('todo:ots'), 'OT call the client', 'ot', 'sales', 'ot');
insert into app.todo (id, title, kind, role, source, assignee) values (test.id('todo:otg'), 'OT given to Dee', 'ot', 'sales', 'ot', test.id('staff:otd'));
insert into app.todo (id, title, kind, source) values (test.id('todo:otn'), 'OT for everybody', 'ot', 'ot');
select test.eq('who sees the To do of Finance', (select string_agg(w, ' ' order by w) from unnest(array['ota', 'ots', 'otd', 'otf']) w where pg_temp.sees(w, 'OT pay out by hand')), 'ota otf');
select test.eq('who sees one given to a person', (select string_agg(w, ' ' order by w) from unnest(array['ota', 'ots', 'otd', 'otf']) w where pg_temp.sees(w, 'OT given to Dee')), 'ota otd');
select test.eq('one for nobody in particular shows to all', (select count(*)::int from unnest(array['ota', 'ots', 'otd', 'otf']) w where pg_temp.sees(w, 'OT for everybody')), 4);
select test.throws('another desk cannot close it', format($$select pg_temp.o('ots', 'staff_do', 'todo_close', '{"id":"%s"}')$$, test.id('todo:otf')), 'another desk');
select test.throws('nor put it off', format($$select pg_temp.o('otd', 'staff_do', 'todo_snooze', '{"id":"%s","until":"%s"}')$$, test.id('todo:otf'), now() + interval '1 day'), 'another desk');
select test.ok('it is still open', (select done_at is null and snoozed_until is null from app.todo where id = test.id('todo:otf')));

-- the count and the list are one number, for every desk, also with one put off
select pg_temp.o('otf', 'staff_do', 'todo_snooze', jsonb_build_object('id', test.id('todo:otf'), 'until', now() + interval '1 day'));
select test.ok('one that is put off leaves the list', not pg_temp.sees('otf', 'OT pay out by hand'));
select test.eq('the Overview counts what the list shows: ' || w, (pg_temp.o(w, 'staff_read', 'overview') ->> 'open_todos')::int, jsonb_array_length(pg_temp.o(w, 'staff_read', 'todos')))
  from unnest(array['ots', 'otd', 'otf']) w;
select pg_temp.o('ots', 'staff_do', 'todo_close', jsonb_build_object('id', test.id('todo:ots')));
select test.ok('the own desk closes its To do', (select done_at is not null from app.todo where id = test.id('todo:ots')));

-- a change request ends with the job
insert into public.cleanguys_jobs (id, job_number, customer_email, status, service_address, service_type, scheduled_date, quoted_amount_cad) values
  (test.id('job:ot1'), 'OT-1', 'otc@example.test', 'scheduled', '{"line1":"1 Test Rd","city":"Ajax"}', 'window_cleaning', (now() at time zone 'America/Toronto')::date + 1, 300);
insert into app.job_change (id, job_id, kind, new_date) values (test.id('chg:ot1'), test.id('job:ot1'), 'reschedule', (now() at time zone 'America/Toronto')::date + 9);
insert into app.job_change (id, job_id, kind, hours) values (test.id('chg:ot2'), test.id('job:ot1'), 'add_hours', 2);
insert into app.todo (title, kind, role, source, job_id) values ('OT change asked', 'job_change', 'dispatch', 'client', test.id('job:ot1'));
update public.cleanguys_jobs set status = 'in_progress' where id = test.id('job:ot1');
select test.eq('once the crew works, the day cannot move, more hours can', (select string_agg(kind || ' ' || status, ', ' order by kind) from app.job_change where job_id = test.id('job:ot1')), 'add_hours waiting, reschedule withdrawn');
select test.ok('the To do stays for the hours', (select done_at is null from app.todo where job_id = test.id('job:ot1') and kind = 'job_change'));
update public.cleanguys_jobs set status = 'completed' where id = test.id('job:ot1');
select test.eq('a finished job leaves no request open', (select count(*)::int from app.job_change where job_id = test.id('job:ot1') and status = 'waiting'), 0);
select test.ok('and its To do is closed', (select done_at is not null and closed_by = 'rule' from app.todo where job_id = test.id('job:ot1') and kind = 'job_change'));
select test.throws('a late yes changes nothing', format($$select pg_temp.o('otd', 'staff_do', 'job_change_decide', '{"id":"%s","approve":true}')$$, test.id('chg:ot1')), 'not waiting');
select test.eq('nothing was added to the price', (select count(*)::int from app.job_charge where job_id = test.id('job:ot1')), 0);

-- a job that keeps failing: one alert a day
select app.job_log('{"runs":[{"name":"ot_job","ok":false,"error":"x"},{"name":"ot_job","ok":false,"error":"x"},{"name":"ot_job","ok":false,"error":"x"},{"name":"ot_job","ok":false,"error":"x"}]}');
update app.alert set created_at = now() - interval '2 hours' where title like 'The scheduled task "ot_job"%';
select app.job_log('{"runs":[{"name":"ot_job","ok":false,"error":"x"}]}');
select test.eq('two hours later no second alert', (select count(*)::int from app.alert where staff_id = test.id('staff:ota') and title like 'The scheduled task "ot_job"%'), 1);
update app.alert set created_at = now() - interval '25 hours' where title like 'The scheduled task "ot_job"%';
select app.job_log('{"runs":[{"name":"ot_job","ok":false,"error":"x"}]}');
select test.eq('the next day one more', (select count(*)::int from app.alert where staff_id = test.id('staff:ota') and title like 'The scheduled task "ot_job"%'), 2);

-- a payout above the Finance limit is an Admin's to approve
select test.eq('up to the limit Finance, above it an Admin', app.payout_desk(app.setting_int('sub_payout_finance_limit_cents', 150000)) || ' ' || app.payout_desk(app.setting_int('sub_payout_finance_limit_cents', 150000) + 1), 'finance admin');

-- a To do of a lead somebody took goes to that person, not to the other salespeople
insert into app.lead (id, name, email, form, owner_id) values (test.id('lead:ot'), 'OT lead', 'otl@example.test', 'contact', test.id('staff:ots'));
insert into app.todo (title, role, kind, lead_id) values ('OT lead work', 'sales', 'lead_followup', test.id('lead:ot'));
select test.eq('it is given to the owner of the lead', (select assignee from app.todo where title = 'OT lead work'), test.id('staff:ots'));
select set_config('app.staff_id', test.id('staff:ots')::text, false);
select test.ok('the owner sees it', app.todo_seen('sales', test.id('staff:ots')));
select test.ok('a colleague does not', not app.todo_seen('sales', test.id('staff:ota')));
select test.ok('and one nobody has is for the whole desk', app.todo_seen('sales', null));
update app.staff set suspended_at = now() where id = test.id('staff:ota');
select test.ok('one of a colleague who lost their access is for the desk again', app.todo_seen('sales', test.id('staff:ota')));
update app.staff set suspended_at = null where id = test.id('staff:ota');
update app.lead set owner_id = test.id('staff:ota') where id = test.id('lead:ot');
select test.eq('it follows the lead to the next owner', (select assignee from app.todo where title = 'OT lead work'), test.id('staff:ota'));
insert into app.lead (id, name, email, form, owner_id) values (test.id('lead:ot2'), 'OT lead 2', 'otl2@example.test', 'contact', test.id('staff:ots'));
update app.todo set lead_id = test.id('lead:ot2') where title = 'OT lead work';
select test.eq('and to the lead it is merged into', (select assignee from app.todo where title = 'OT lead work'), test.id('staff:ots'));
select set_config('app.staff_id', '', false);
