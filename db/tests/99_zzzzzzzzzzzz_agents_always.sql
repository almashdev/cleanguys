-- 0190: an agent always answers and never promises money (REQ-050). The kit's own test covers the rules; here: the fixed text really
-- goes out through this site's own tools, for each kind of wait and with nothing opened, and a person's answer closes the To do.
select test.suite('agents always answer');
select app._agent_setup_make((select jsonb_object_agg(role, md5(role) || md5(role)) from app.agent_role));
insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed, answers)
  select distinct r.staff_id, ps.section_id, 1, 1, 10000, true, '[]'::jsonb from app.agent_role r join app.academy_path p on r.role = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code;
select app._agent_switch(role, true) from app.agent_role;
update app.agent_role set max_per_day = 500, max_per_hour = 120 where true;
insert into app.staff (id, email, name, role) values (test.id('aa:sup'), 'aa-support@example.test', 'Sol Support', 'sales');
create function pg_temp.op(p_role text, p_op text, p_args jsonb default '{}') returns jsonb language sql as $$ select app.agent_op(md5(p_role) || md5(p_role), p_op, p_args) $$;
create function pg_temp.start(p_role text, p_ref text) returns uuid language plpgsql as $$
declare v uuid; begin
  update app.agent_setting set swept_at = null; perform pg_temp.op(p_role, 'sweep');
  update app.agent_item set status = 'running', claimed_at = now() where role = p_role and split_part(source_ref, '@', 1) = p_ref and status = 'queued' returning id into v;
  if v is null then raise exception 'no work for %', p_ref; end if;
  return v; end $$;
create function pg_temp.end_it(p_role text, p_item uuid, p_result text default 'hand_back') returns text language plpgsql as $$
declare v jsonb := pg_temp.op(p_role, 'finish', jsonb_build_object('id', p_item, 'result', p_result, 'summary', 'Checked.')); begin
  return (select v ->> 'status' || ' ' || (outcome like '%They were told%') from app.agent_item where id = p_item); end $$;
create function pg_temp.todo(p_ref text) returns bigint language sql as $$ select count(*) from app.todo where source like 'agent\_handback:%' and right(source, length(p_ref)) = p_ref and done_at is null $$;

select public.server('submit_contact', '{"email": "quin@guards-check.example", "name": "Quin Question", "message": "Do you clean gutters in Ajax?"}');
update app.lead set created_at = now() - interval '30 minutes' where email = 'quin@guards-check.example';
select id as lead from app.lead where email = 'quin@guards-check.example' \gset
insert into app.chat_conversation (id, status, name, email, human_requested_at, visitor_seen_at) values (test.id('aa:chat'), 'waiting', 'Vi Visitor', 'vi@guards-check.example', now() - interval '20 minutes', now() - interval '15 minutes');
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('aa:chat'), 'visitor', 'Do you wash windows?', now() - interval '20 minutes');

select test.eq('a chat gets the fixed text, with no record opened', pg_temp.end_it('sales', pg_temp.start('sales', 'chat:' || test.id('aa:chat'))), 'handed_back true');
select test.eq('a lead too', pg_temp.end_it('sales', pg_temp.start('sales', 'lead:' || :'lead')), 'handed_back true');
select test.eq('the visitor reads it in the chat', (select count(*) from app.chat_message where conversation_id = test.id('aa:chat') and sender = 'staff' and body = app._agent_hold_text()), 1::bigint);
select test.eq('each has one To do', pg_temp.todo('chat:' || test.id('aa:chat')) || '' || pg_temp.todo('lead:' || :'lead'), '11');
-- an Admin writes the decision: the agent tells them, although the fixed text went out before (tried and taken back, so the To dos below stay)
insert into app.staff (id, email, name, role) values (test.id('aa:adm'), 'aa-admin@example.test', 'Ada Admin', 'admin');
create function pg_temp.decided(p_role text, p_kind text, p_id uuid, p_read text, p_tool text, p_key text) returns text language plpgsql as $$
declare v uuid; r jsonb; k jsonb := jsonb_build_object('id', p_id, p_key, 'Yes, we can do that. Everything you need is on our website.'); begin
  select id into v from app.agent_item where split_part(source_ref, '@', 1) = p_kind || ':' || p_id order by created_at desc limit 1;
  perform app.agent_desk_do(test.id('aa:adm'), 'answer', jsonb_build_object('id', v, 'note', 'Say yes, we can do that.'));
  update app.agent_item set status = 'running', claimed_at = now() where split_part(source_ref, '@', 1) = p_kind || ':' || p_id and status = 'queued' returning id into v;
  perform pg_temp.op(p_role, 'call', jsonb_build_object('id', v, 'tool', p_read, 'args', jsonb_build_object('id', p_id))), pg_temp.op(p_role, 'call', jsonb_build_object('id', v, 'tool', 'facts', 'args', '{}'::jsonb));
  perform pg_temp.op(p_role, 'call', jsonb_build_object('id', v, 'tool', p_tool, 'args', k));
  r := pg_temp.op(p_role, 'call', jsonb_build_object('id', v, 'tool', p_tool, 'args', k, 'confirm', true));
  raise exception using errcode = 'ZZ001', message = coalesce(r ->> 'message', case when r ? 'result' then 'sent' else r::text end);
exception when sqlstate 'ZZ001' then return sqlerrm; end $$;
select test.eq('the decision reaches them: chat', pg_temp.decided('sales', 'chat', test.id('aa:chat'), 'chat', 'chat_reply', 'body'), 'sent');
select test.eq('the decision reaches them: lead', pg_temp.decided('sales', 'lead', :'lead', 'lead', 'lead_reply', 'body'), 'sent');
insert into app.chat_message (conversation_id, sender, staff_id, body, at) values (test.id('aa:chat'), 'staff', test.id('aa:sup'), 'Yes, we do.', now() + interval '1 second');
select app._agent_handbacks_tick(now() + interval '2 seconds');
select test.eq('a person''s answer closes the To do, the other stays open', pg_temp.todo('chat:' || test.id('aa:chat')) || '' || pg_temp.todo('lead:' || :'lead'), '01');
update app.lead set last_contact_at = now() + interval '1 second' where id = :'lead';
select app._agent_handbacks_tick(now() + interval '2 seconds');
select test.eq('so does a call to the lead', pg_temp.todo('lead:' || :'lead'), 0::bigint);
-- a promise is refused, an answer goes out
update app.chat_message set at = now() - interval '40 minutes' where conversation_id = test.id('aa:chat');
update app.chat_conversation set visitor_seen_at = now(), status = 'waiting', assigned_to = null where id = test.id('aa:chat');
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('aa:chat'), 'visitor', 'And gutters?', now() - interval '10 minutes');
select pg_temp.start('sales', 'chat:' || test.id('aa:chat')) as i \gset
create function pg_temp.say(p_item uuid, p_text text, p_yes boolean default false) returns jsonb language sql as $$ select pg_temp.op('sales', 'call', jsonb_build_object('id', p_item, 'tool', 'chat_reply', 'args', jsonb_build_object('id', test.id('aa:chat'), 'body', p_text), 'confirm', p_yes)) $$;
select pg_temp.op('sales', 'call', jsonb_build_object('id', :'i'::uuid, 'tool', 'chat', 'args', jsonb_build_object('id', test.id('aa:chat')))), pg_temp.op('sales', 'call', jsonb_build_object('id', :'i'::uuid, 'tool', 'facts', 'args', '{}'::jsonb));
select test.ok('money is never promised', pg_temp.say(:'i', 'We will refund your deposit today.') ->> 'message' ~ 'Only a person gives money|This business never says that');
select test.ok('nobody is told to wait with paying', pg_temp.say(:'i', 'Please hold off on paying for now.') ->> 'message' ~ 'Never tell anybody to wait|This business never says that');
select test.ok('a plain answer goes out', pg_temp.say(:'i', 'Yes, we clean gutters. Send the quote form on our site and our team writes your quote.') ? 'preview');
select pg_temp.say(:'i', 'Yes, we clean gutters. Send the quote form on our site and our team writes your quote.', true);
select test.eq('an answer ends it', pg_temp.end_it('sales', :'i', 'done'), 'done false');
select test.ok('nothing here is open to a browser', not has_table_privilege('authenticated', 'app.agent_hold_mail', 'select') and not has_function_privilege('anon', 'app._agent_hold(app.agent_item)', 'execute'));
