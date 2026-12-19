-- REQ-108: a visitor's chat message with no reply in 10 minutes opens one To do; a staff reply closes it.
select test.suite('reply watch');
insert into app.chat_conversation (id) values ('00000000-0000-4000-8000-00000000c108');
insert into app.chat_message (conversation_id, sender, body, at) values ('00000000-0000-4000-8000-00000000c108', 'visitor', 'Can you mow on Friday?', now() - interval '15 minutes');
select test.eq('the late chat message opens a To do', app.reply_watch(), 1);
select test.eq('it opens only one', app.reply_watch(), 0);
insert into app.chat_message (conversation_id, sender, body) values ('00000000-0000-4000-8000-00000000c108', 'staff', 'Yes, we can.');
select test.eq('a staff reply closes it', (select replied_by from app.reply_event where ref = '00000000-0000-4000-8000-00000000c108'), 'person');
select test.eq('the matrix shows the chat row', (select x ->> 'label' from jsonb_array_elements(app.reply_channel_matrix()) x where x ->> 'channel' = 'chat'), 'Live chat');
insert into app.staff (id, email, name, role, owner, active) values ('00000000-0000-4000-8000-0000000c1081', 'reply-admin@example.test', 'Rae Admin', 'admin', false, true);
select test.eq('an Admin reads the matrix through the door', (select x ->> 'label' from jsonb_array_elements(app.door('00000000-0000-4000-8000-0000000c1081', 'aal2', 'admin_read', 'reply_channels')) x where x ->> 'channel' = 'chat'), 'Live chat');
set role service_role;
select test.eq('the tick job runs through the entry', public.server('job_reply_watch', '{}'), '0'::jsonb);
select test.eq('the server role has no direct grant on the events', has_table_privilege('service_role', 'app.reply_event', 'select'), false);
reset role;
