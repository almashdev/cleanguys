-- 0153: two people of the team, one opens a waiting chat, the menus of both drop and it still waits; an alert opened on one device is
-- read on the other, for that person only.
select test.suite('alert seen');
select test.mk_staff('seenada', 'sales') as ada \gset
select test.mk_staff('seensam', 'sales') as sam \gset
create function pg_temp.menu(p_who uuid) returns integer language sql as $$ select (app.door(p_who, 'aal2', 'staff_read', 'alerts', '{}') ->> 'unread')::integer $$;
create function pg_temp.seen(p_who uuid, p_ids text[], p_path text) returns jsonb language sql as $$ select public.server('alert_seen', jsonb_build_object('staff', p_who, 'ids', to_jsonb(p_ids), 'path', p_path)) $$;
select pg_temp.menu(:'ada') as a0, pg_temp.menu(:'sam') as s0 \gset
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000153e1", "page": "/"}') ->> 'token' as tok \gset
select app.chat_visitor_message(:'tok', 'May I speak with a person?');
select app.chat_handoff(:'tok', 'asked for a person');
select id as cid from app.chat_conversation where token = :'tok' \gset
select test.eq('it waits: an alert each', pg_temp.menu(:'ada') || ' ' || pg_temp.menu(:'sam'), concat_ws(' ', :a0 + 1, :s0 + 1));
select public.server('kit_chat_thread', jsonb_build_object('p_by', :'ada', 'p', jsonb_build_object('id', :'cid')));
select test.eq('Ada opens it: both menus drop', pg_temp.menu(:'ada') || ' ' || pg_temp.menu(:'sam'), concat_ws(' ', :a0, :s0));
select test.eq('it still waits for an answer', (select concat_ws(' ', x ->> 'unread', x ->> 'needs_reply', x ->> 'status') from jsonb_array_elements(app.chat_inbox(:'sam', '{}') -> 'chats') x where x ->> 'id' = :'cid'), '0 true waiting');
insert into app.alert (staff_id, code, tier, title, url) select x, 'test_153', 'normal', 'A lead', '/staff/leads/00000000-0000-4000-8000-0000000153aa' from unnest(array[:'ada', :'sam']::uuid[]) x;
select test.eq('Ada opens the page on her phone', pg_temp.seen(:'ada', '{}', '/staff/leads/00000000-0000-4000-8000-0000000153aa'), '1'::jsonb);
select test.eq('it is read on her computer, and Sam still has his', pg_temp.menu(:'ada') || ' ' || pg_temp.menu(:'sam'), concat_ws(' ', :a0, :s0 + 1));
select id as aid from app.alert where staff_id = :'sam' and code = 'test_153' \gset
select test.eq('Sam opens the alert in his list', pg_temp.seen(:'sam', array[:'aid'], ''), '1'::jsonb);
