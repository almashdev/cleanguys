-- 0099 role agents (REQ-050): the kit's check over every tool of every role, then CleanGuys' own cases. Waiting people use the
-- reserved .example ending: addresses at example.test are test records, which the work lists leave out.
\ir _jobs.psql
select test.suite('68 role agents');
select set_config('agents.roles', 'admin,sales,dispatch,finance', false);
\ir ../../node_modules/@almash/kit/src/sql/checks/role-agents.sql

create function pg_temp.op(p_role text, p_op text, p_args jsonb default '{}') returns jsonb language sql as $$ select public.server('agent_op', jsonb_build_object('key', md5(p_role) || md5(p_role), 'op', p_op, 'args', p_args)) $$;
create function pg_temp.agent(p_role text) returns uuid language sql as $$ select staff_id from app.agent_role where role = p_role $$;
-- who has this wait on the list, over every role
create function pg_temp.listed(p_like text) returns text language sql as $$ select coalesce(string_agg(r.role || ':' || w.source, ',' order by r.role), 'nobody') from app.agent_role r, app._agent_work(r.role) w where w.ref like p_like $$;
create function pg_temp.sweep(p_role text) returns jsonb language plpgsql as $$ begin update app.agent_setting set swept_at = null; return pg_temp.op(p_role, 'sweep'); end $$;
-- takes queued work of the role until it holds the wait that is asked for; anything before it is put aside as done
create function pg_temp.take(p_role text, p_like text) returns uuid language plpgsql as $$
declare v jsonb; e app.agent_item;
begin
  update app.agent_role set max_per_hour = 120, max_per_day = 500 where role = p_role;
  perform pg_temp.sweep(p_role);
  for n in 1..60 loop
    v := pg_temp.op(p_role, 'next') -> 'item';
    if v is null or v = 'null'::jsonb then raise exception 'no work like % for %', p_like, p_role; end if;
    select * into e from app.agent_item where id = (v ->> 'id')::uuid;
    if e.source_ref like p_like then return e.id; end if;
    update app.agent_item set status = 'cancelled' where id = e.id;
  end loop;
  raise exception 'not reached';
end $$;
create function pg_temp.use(p_role text, p_item uuid, p_tool text, p_args jsonb default '{}', p_confirm boolean default false) returns jsonb language sql as $$
  select pg_temp.op(p_role, 'call', jsonb_build_object('id', p_item, 'tool', p_tool, 'args', p_args, 'confirm', p_confirm)) $$;

-- ------------------------------------------------------------ an agent is not a person
select test.eq('a key that is not ours opens nothing', public.server('agent_op', '{"key":"no","op":"alive"}') ->> 'status', '401');
select test.eq('an agent that is off gets no work', pg_temp.op('sales', 'next') ->> 'error', 'This agent is switched off.');
select test.throws('the server role cannot reach an agent function directly', $$set local role service_role; select app.agent_op('x', 'alive')$$, 'permission denied');
select test.eq('the server role reads no agent table', (select count(*) from information_schema.role_table_grants where table_schema = 'app' and table_name like 'agent\_%' and grantee in ('service_role', 'anon', 'authenticated')), 0::bigint);
select test.throws('an Admin cannot give a lead to an agent', format($$select pg_temp.d('ja', 'admin_do', 'lead_assign', '{"id":"%s","staff_id":"%s"}')$$, test.id('none'), pg_temp.agent('sales')), 'not active staff');
select test.throws('an Admin cannot give a To do to an agent', format($$select pg_temp.d('ja', 'admin_do', 'todo_assign', '{"id":"%s","staff_id":"%s"}')$$, test.id('none'), pg_temp.agent('sales')), 'not active staff');
select test.eq('no agent in Admin''s staff list, staff access, the hub''s staff or the academy progress', (select count(*) from (
    select x ->> 'id' as id from jsonb_array_elements(pg_temp.d('ja', 'admin_read', 'staff')) x union all select x ->> 'id' from jsonb_array_elements(pg_temp.d('ja', 'admin_read', 'staff_access') -> 'rows') x
    union all select x ->> 'staff_id' from jsonb_array_elements(app.api_staff('{}')) x union all select x ->> 'staff_id' from jsonb_array_elements(app.learn_admin(test.id('staff:ja')) -> 'progress') x) q
  where q.id in (select staff_id::text from app.agent_role)), 0::bigint);
select app.notify_staff('staff_offer_unfilled', array['dispatch', 'sales', 'finance'], 'Agent check', '/staff/jobs', '{}'::jsonb, 'normal', 'agents-68');
select test.ok('a staff notice reaches people', exists (select 1 from app.alert where title = 'Agent check' and staff_id = test.id('staff:jd')));
create temp table fin as select id from app.staff where role = 'finance' and active and not app.is_agent(id);
update app.staff set active = false where id in (select id from fin);
select app.notify_staff('staff_offer_unfilled', array['finance'], 'Agent alone', '/staff/jobs');
select test.ok('with only an agent in a role, an Admin hears it', exists (select 1 from app.alert where title = 'Agent alone' and staff_id = test.id('staff:ja')));
update app.staff set active = true where id in (select id from fin);
select test.eq('no agent got an alert', (select count(*) from app.alert where app.is_agent(staff_id)), 0::bigint);
update app.staff set created_at = now() - interval '60 days', last_seen_at = null where app.is_agent(id);
update app.settings set value = '"2020-01-01"' where key = 'staff_inactive_grace_from';
update app.staff set last_seen_at = now() where not app.is_agent(id);
select app.job_staff_inactivity(); select app.job_academy_nudges(); select app.job_staff_digest();
select test.eq('an agent is never suspended for not opening the portal', (select count(*) from app.staff where app.is_agent(id) and suspended_at is not null), 0::bigint);
select test.eq('no email was ever queued for an agent', (select count(*) from app.notification_outbox where to_address like '%@agents.invalid'), 0::bigint);

-- the academy, passed for the check, then an Admin switches the agents on
insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed)
select distinct r.staff_id, ps.section_id, 10, 10, 10000, true from app.agent_role r join app.academy_path p on r.role = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code;
select test.throws('Sales cannot switch an agent on', $$select pg_temp.d('js', 'staff_do', 'agent_desk', '{"action":"switch","p":{"role":"sales","on":true}}')$$, 'for administrators');
select pg_temp.d('ja', 'staff_do', 'agent_desk', jsonb_build_object('action', 'switch', 'p', jsonb_build_object('role', role, 'on', true))) from app.agent_role;
select test.eq('an Admin sees every agent on the page', jsonb_array_length(pg_temp.d('ja', 'staff_read', 'agents') -> 'roles'), 4);
select test.eq('a salesperson sees the agent of Sales only', (select string_agg(x ->> 'role', ',') from jsonb_array_elements(pg_temp.d('js', 'staff_read', 'agents') -> 'roles') x), 'sales');
select test.throws('a salesperson cannot ask the Finance agent', $$select pg_temp.d('js', 'staff_do', 'agent_desk', '{"action":"ask","p":{"role":"finance","title":"Read the books"}}')$$, 'your own role');

-- ------------------------------------------------------------ one waiting person per source, on one list only
select public.server('submit_contact', '{"email":"lea@agents-check.example","name":"Lea Park","message":"Do you clean gutters in Ajax?"}');
select id as lead from app.lead where email = 'lea@agents-check.example' \gset
select test.eq('a new message is not late at once', pg_temp.listed('lead:' || :'lead' || '@%'), 'nobody');
update app.lead set created_at = now() - interval '30 minutes' where id = :'lead';
select test.eq('after 10 minutes it waits for Sales, and only there', pg_temp.listed('lead:' || :'lead' || '@%'), 'sales:inbox');
select public.server('submit_contact', '{"email":"demo@example.test","name":"Demo Person","message":"This is a test record."}');
update app.lead set created_at = now() - interval '30 minutes' where email = 'demo@example.test';
select test.eq('a test address is never on a list', pg_temp.listed('lead:' || (select id from app.lead where email = 'demo@example.test') || '@%'), 'nobody');

select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000000a8", "page": "/services", "greeting": "Hi"}') ->> 'token' as tok \gset
select app.chat_visitor_message(:'tok', 'Do you serve Pickering?');
select app.chat_contact(:'tok', '{"name": "Vic Visitor", "email": "vic@agents-check.example"}');
select app.chat_handoff(:'tok', 'asked for a person');
select id as chat from app.chat_conversation where token = :'tok' \gset
update app.chat_message set at = at - interval '30 minutes' where conversation_id = :'chat';
update app.chat_conversation set last_visitor_at = now() - interval '30 minutes', last_message_at = now() - interval '30 minutes', visitor_seen_at = now() - interval '20 minutes' where id = :'chat';
select test.eq('a late chat waits for Sales, and only there', pg_temp.listed('chat:' || :'chat' || '@%'), 'sales:inbox');

select pg_temp.booked('dan@agents-check.example', 10, true) as job \gset
select pg_temp.company('agents68') as company \gset
update app.todo set created_at = now() - interval '1 hour' where job_id = :'job' and kind = 'job_schedule';
select test.eq('a job to schedule is a To do for Dispatch', pg_temp.listed((select id::text from app.todo where job_id = :'job' and kind = 'job_schedule')), 'dispatch:todo');
select app.job_change_ask(jsonb_build_object('email', 'dan@agents-check.example', 'job_id', :'job', 'kind', 'reschedule', 'date', ((now() at time zone 'America/Toronto')::date + 15)::text));
update app.job_change set created_at = now() - interval '30 minutes' where job_id = :'job';
select id as change from app.job_change where job_id = :'job' \gset
select test.eq('a client who asks for another day waits for Dispatch, and only there', pg_temp.listed('change:' || :'change' || '@%'), 'dispatch:inbox');
insert into app.job_issue (job_id, fleet_id, kind, body, created_at) values (:'job', :'company', 'access', 'The gate is locked and nobody answers.', now() - interval '30 minutes') returning id as issue \gset
select test.eq('a crew that reports a problem waits for Dispatch, and only there', pg_temp.listed('issue:' || :'issue' || '@%'), 'dispatch:inbox');
update app.job_issue set kind = 'damage' where id = :'issue';
select test.eq('damage waits for a person, not for an agent', pg_temp.listed('issue:' || :'issue' || '@%'), 'nobody');
update app.job_issue set kind = 'access' where id = :'issue';
insert into public.cleanguys_messages (job_id, sender_type, sender_email, message, created_at) values (:'job', 'fleet', 'crew@example.test', 'Which side of the house first?', now() - interval '30 minutes');
select test.eq('a crew message waits for the office, and only there', pg_temp.listed('crew:' || :'job' || '@%'), 'admin:inbox');
select (pg_temp.d('jf', 'staff_do', 'dispute_case_open', jsonb_build_object('job_id', :'job', 'variant', 'card', 'reason', 'general', 'amount', '100', 'due', (current_date + 20)::text)) ->> 'id') as dispute \gset
update app.todo set created_at = now() - interval '1 hour' where source = 'dispute:' || :'dispute';
select test.eq('a dispute is a To do for Finance, and only there', pg_temp.listed((select id::text from app.todo where source = 'dispute:' || :'dispute')), 'finance:todo');
insert into app.todo (title, kind, role, created_at) values ('Send the money back', 'refund_send', 'finance', now() - interval '1 hour') returning id as money \gset
select test.eq('a To do about money is on no list', pg_temp.listed(:'money'), 'nobody');

-- ------------------------------------------------------------ Sales finishes a chat, then a lead
select pg_temp.take('sales', 'chat:' || :'chat' || '@%') as item \gset
select test.ok('a message is refused before the conversation was read', pg_temp.use('sales', :'item', 'chat_reply', jsonb_build_object('id', :'chat', 'body', 'Hello Vic, yes we do.')) ->> 'message' like '%read chat%');
select pg_temp.use('sales', :'item', 'chat', jsonb_build_object('id', :'chat'));
select test.eq('reading it is not an answer: it still waits', (select staff_read_id from app.chat_conversation where id = :'chat'), 0::bigint);
select pg_temp.use('sales', :'item', 'facts');
select test.ok('a person nobody read in this run gets no message', pg_temp.use('sales', :'item', 'chat_reply', jsonb_build_object('id', test.id('none'), 'body', 'Hello, yes we do.')) ->> 'message' like 'You have not read%');
select test.ok('an email address never goes out', pg_temp.use('sales', :'item', 'chat_reply', jsonb_build_object('id', :'chat', 'body', 'Write to sam@example.test please.')) ->> 'message' like '%never carries an email%');
select test.ok('a promise on price never goes out', pg_temp.use('sales', :'item', 'chat_reply', jsonb_build_object('id', :'chat', 'body', 'Yes, with a guaranteed price.')) ->> 'message' like '%never says that%');
select jsonb_build_object('id', :'chat', 'body', 'Yes, we serve Pickering. Which service do you need? Send the quote form and our team writes your quote.') as say \gset
select test.ok('a write needs its preview', pg_temp.use('sales', :'item', 'chat_reply', :'say', true) ->> 'message' like 'Preview it first%');
select test.ok('the preview changes nothing', (pg_temp.use('sales', :'item', 'chat_reply', :'say') ->> 'preview')::boolean and not exists (select 1 from app.chat_message where conversation_id = :'chat' and sender = 'staff'));
select test.eq('the answer is sent', pg_temp.use('sales', :'item', 'chat_reply', :'say', true) #>> '{result,sent}', 'in the chat and by email');
select test.eq('the visitor reads it from CleanGuys', (select m ->> 'staff' from jsonb_array_elements(app.chat_poll(:'tok', 0) -> 'messages') m where m ->> 'sender' = 'staff'), 'CleanGuys');
select test.eq('the chat stays open to every person', (select status || ' ' || coalesce(assigned_to::text, 'nobody') from app.chat_conversation where id = :'chat'), 'waiting nobody');
select test.eq('the visitor who left gets it by email', (select count(*) from app.notification_outbox where to_address = 'vic@agents-check.example' and template = 'client_chat_reply'), 1::bigint);
select test.eq('Reply channels counts it as the assistant', (select replied_by from app.reply_event where channel = 'chat' and ref = :'chat' and replied_by is not null order by received_at desc limit 1), 'assistant');
select test.ok('one answer per person', pg_temp.use('sales', :'item', 'chat_reply', jsonb_build_object('id', :'chat', 'body', 'And one more thing.')) ->> 'message' like 'You already answered%');
select test.eq('Sales finishes it', pg_temp.op('sales', 'finish', jsonb_build_object('id', :'item', 'result', 'done', 'summary', 'Answered the area question.')) ->> 'status', 'done');
select test.eq('an answered chat is on no list', pg_temp.listed('chat:' || :'chat' || '@%'), 'nobody');
-- a person who has the chat keeps it
select app.chat_visitor_message(:'tok', 'And on Saturday?');
update app.chat_message set at = at - interval '30 minutes' where conversation_id = :'chat' and body = 'And on Saturday?';
update app.chat_conversation set status = 'human', assigned_to = test.id('staff:js'), last_visitor_at = now() - interval '30 minutes' where id = :'chat';
select app._agent_own(pg_temp.agent('sales'), 'chat_reply', jsonb_build_object('id', :'chat', 'body', 'Yes, we work on Saturday.'));
select test.eq('a chat a person has stays theirs', (select status || ' ' || (assigned_to = test.id('staff:js')) from app.chat_conversation where id = :'chat'), 'human true');

select pg_temp.take('sales', 'lead:' || :'lead' || '@%') as item \gset
select pg_temp.use('sales', :'item', 'lead', jsonb_build_object('id', :'lead'));
select pg_temp.use('sales', :'item', 'facts');
select jsonb_build_object('id', :'lead', 'body', 'Thanks for writing. Yes, we clean gutters in Ajax. Send the quote form on our site and our team writes your quote.') as say \gset
select pg_temp.use('sales', :'item', 'lead_reply', :'say');
select test.eq('the lead is contacted', pg_temp.use('sales', :'item', 'lead_reply', :'say', true) #>> '{result,status}', 'contacted');
select test.eq('by one email', (select count(*) from app.notification_outbox where to_address = 'lea@agents-check.example' and template = 'client_lead_reply'), 1::bigint);
select test.eq('with a note, and nobody owns it, so Sales still sees it', (select count(*) || ' ' || coalesce((select owner_id::text from app.lead where id = :'lead'), 'open') from app.lead_note where lead_id = :'lead' and body like 'Emailed the client: %'), '1 open');
select test.throws('a second email within 12 hours is refused', format($$select app._agent_own(%L, 'lead_reply', jsonb_build_object('id', %L, 'body', 'One more thing about your gutters.'))$$, pg_temp.agent('sales'), :'lead'), '12 hours');
select test.ok('a tool of another role is refused', pg_temp.use('sales', :'item', 'invoice_make', jsonb_build_object('job_id', :'job')) ->> 'message' like '%not one of yours%');
select test.throws('and the business''s own tool checks the role too', format($$select app._agent_own(%L, 'dispute_note', jsonb_build_object('id', %L, 'note', 'The quote is signed by the client.'))$$, pg_temp.agent('sales'), :'dispute'), 'role does not include');
select test.ok('an agent never marks a lead won', pg_temp.use('sales', :'item', 'lead_status', jsonb_build_object('id', :'lead', 'status', 'won')) ->> 'message' like 'The quote moves a lead%');
select pg_temp.op('sales', 'finish', jsonb_build_object('id', :'item', 'result', 'done', 'summary', 'Answered.'));
select test.eq('an answered lead is on no list', pg_temp.listed('lead:' || :'lead' || '@%'), 'nobody');
-- a quiet lead comes back in the daily check, and only then is there one
select test.eq('no quiet lead, no daily check', pg_temp.listed('sales:%'), 'nobody');
update app.lead set last_contact_at = now() - interval '4 days' where id = :'lead';
select test.eq('a lead quiet for three days is in the daily check', pg_temp.listed('sales:%'), 'sales:routine');

-- ------------------------------------------------------------ Dispatch answers the date change and the problem
select pg_temp.take('dispatch', 'change:' || :'change' || '@%') as item \gset
select pg_temp.use('dispatch', :'item', 'job', jsonb_build_object('id', :'job'));
select pg_temp.use('dispatch', :'item', 'free_companies', jsonb_build_object('id', :'job', 'date', ((now() at time zone 'America/Toronto')::date + 15)::text));
select jsonb_build_object('id', :'change', 'approve', true, 'answer', 'Your job moves to the day you asked for.') as say \gset
select pg_temp.use('dispatch', :'item', 'date_answer', :'say');
select test.eq('the day is approved', pg_temp.use('dispatch', :'item', 'date_answer', :'say', true) #>> '{result,status}', 'approved');
select test.eq('the job has the new day', (select preferred_date from public.cleanguys_jobs where id = :'job'), (now() at time zone 'America/Toronto')::date + 15);
select test.eq('the client hears it', (select count(*) from app.notification_outbox where to_address = 'dan@agents-check.example' and template = 'client_change_approved'), 1::bigint);
select pg_temp.op('dispatch', 'finish', jsonb_build_object('id', :'item', 'result', 'done', 'summary', 'Moved.'));
select test.eq('an answered change is on no list', pg_temp.listed('change:' || :'change' || '@%'), 'nobody');
insert into app.job_change (job_id, kind, hours) values (:'job', 'add_hours', 2) returning id as hours \gset
select test.throws('added hours change the price: a person decides', format($$select app._agent_own(%L, 'date_answer', jsonb_build_object('id', %L, 'approve', true, 'answer', 'Two more hours are fine.'))$$, pg_temp.agent('dispatch'), :'hours'), 'changes the price');
select pg_temp.take('dispatch', 'issue:' || :'issue' || '@%') as item \gset
select pg_temp.use('dispatch', :'item', 'job', jsonb_build_object('id', :'job'));
select test.ok('a company that did not say yes is never put on a job', (pg_temp.use('dispatch', :'item', 'free_companies', jsonb_build_object('id', :'job')) ? 'result')
  and pg_temp.use('dispatch', :'item', 'job_schedule', jsonb_build_object('id', :'job', 'date', ((now() at time zone 'America/Toronto')::date + 15)::text, 'fleet_id', :'company')) ->> 'message' like 'This company has not said yes%');
select pg_temp.use('dispatch', :'item', 'problem_answer', jsonb_build_object('id', :'issue', 'answer', 'Use the side gate on the left.'));
select pg_temp.use('dispatch', :'item', 'problem_answer', jsonb_build_object('id', :'issue', 'answer', 'Use the side gate on the left.'), true);
select test.eq('the problem is answered', (select status || ': ' || answer from app.job_issue where id = :'issue'), 'closed: Use the side gate on the left.');
select pg_temp.op('dispatch', 'finish', jsonb_build_object('id', :'item', 'result', 'done', 'summary', 'Answered the crew.'));
select test.eq('an answered problem is on no list', pg_temp.listed('issue:' || :'issue' || '@%'), 'nobody');

-- ------------------------------------------------------------ Finance prepares the dispute
select pg_temp.take('finance', (select id::text from app.todo where source = 'dispute:' || :'dispute')) as item \gset
select test.ok('the item names the dispute to open', (select detail like '%' || :'dispute' || '%' from app.agent_item where id = :'item'));
select pg_temp.use('finance', :'item', 'dispute', jsonb_build_object('id', :'dispute'));
select jsonb_build_object('id', :'dispute', 'note', 'The quote is signed and the deposit is paid. The after photos are missing.') as say \gset
select pg_temp.use('finance', :'item', 'dispute_note', :'say');
select pg_temp.use('finance', :'item', 'dispute_note', :'say', true);
select test.eq('the note is on the case, and a person still answers it', (select status || ': ' || (notes like '%after photos are missing.') from app.dispute_case where id = :'dispute'), 'open: true');
select test.eq('Finance finishes it', pg_temp.op('finance', 'finish', jsonb_build_object('id', :'item', 'result', 'done', 'summary', 'The notes are ready.')) ->> 'status', 'done');
select test.ok('the To do stays open for the person', (select done_at is null from app.todo where source = 'dispute:' || :'dispute'));
select test.eq('and is not queued again', (pg_temp.sweep('finance') ->> 'ok') || (select count(*) from app.agent_item where role = 'finance' and source_ref = (select id::text from app.todo where source = 'dispute:' || :'dispute')), 'true1');

-- ------------------------------------------------------------ Admin prepares and never does
select pg_temp.take('admin', 'crew:' || :'job' || '@%') as item \gset
select pg_temp.use('admin', :'item', 'crew_messages', jsonb_build_object('job_id', :'job'));
select pg_temp.use('admin', :'item', 'job', jsonb_build_object('id', :'job'));
select jsonb_build_object('job_id', :'job', 'body', 'Start at the back of the house.') as say \gset
select test.ok('the Admin agent previews', (pg_temp.use('admin', :'item', 'crew_message', :'say') ->> 'preview')::boolean);
select test.ok('and can never confirm', pg_temp.use('admin', :'item', 'crew_message', :'say', true) ->> 'message' like 'This agent can only preview%');
select test.eq('it hands back', pg_temp.op('admin', 'finish', jsonb_build_object('id', :'item', 'result', 'hand_back', 'summary', 'Send: Start at the back of the house.')) ->> 'status', 'handed_back');
select test.eq('a person gets one To do that opens the job', (select kind || ' ' || role || ' ' || url || ' ' || detail from app.todo where source = 'agent_handback:admin:crew:' || :'job' and done_at is null), 'agent_handback admin /admin/jobs/' || :'job' || ' Send: Start at the back of the house.');
insert into public.cleanguys_messages (job_id, sender_type, sender_email, message) values (:'job', 'admin', 'staff', 'Start at the back.');
select test.eq('an answered crew message is on no list', pg_temp.listed('crew:' || :'job' || '@%'), 'nobody');

-- ------------------------------------------------------------ To dos between roles, and asking
select pg_temp.d('js', 'staff_do', 'agent_desk', '{"action":"ask","p":{"role":"sales","title":"Which leads are quiet?"}}');
select test.eq('staff see their own request', pg_temp.d('js', 'staff_read', 'agents') #>> '{items,0,title}', 'Which leads are quiet?');
select app._agent_own(pg_temp.agent('sales'), 'todo_add', jsonb_build_object('title', 'Call about the gate', 'detail', 'The client wants a call.', 'for_role', 'dispatch', 'job_id', :'job'));
select test.throws('the same To do is not made twice', format($$select app._agent_own(%L, 'todo_add', jsonb_build_object('title', 'Call about the gate', 'detail', 'The client wants a call.', 'for_role', 'dispatch', 'job_id', %L))$$, pg_temp.agent('sales'), :'job'), 'already open');
update app.todo set created_at = now() - interval '1 hour' where kind = 'agent_request';
select test.eq('and no agent picks up what an agent asked: a person does', pg_temp.listed((select id::text from app.todo where kind = 'agent_request')), 'nobody');
select test.throws('an agent closes no To do of a person', format($$select app._agent_door(%L, 'staff_do', 'todo_close', '{"id":"%s"}')$$, pg_temp.agent('finance'), :'money'), 'for a person');
-- leave the later suites as they were: agents off, no work of theirs
update app.agent_role set enabled = false where true;
delete from app.agent_item where true;
