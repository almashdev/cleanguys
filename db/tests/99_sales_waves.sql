-- 0250 A lead goes out in waves, a claim without work runs out, one person answers at a time.
select test.suite('99 lead waves');
\ir _jobs.psql
create function pg_temp.say(p_who text, p_call text, p_name text, p jsonb default '{}') returns text language plpgsql as $$ begin return coalesce(pg_temp.d(p_who, p_call, p_name, p)::text, 'null'); exception when others then return sqlerrm; end $$;
create function pg_temp.set(p_key text, p_value jsonb) returns void language sql as $$ select pg_temp.d('ja', 'admin_do', 'setting_set', jsonb_build_object('key', p_key, 'value', p_value)) $$;
-- only the three of this suite sell here
create temp table others as select id from app.staff where role = 'sales' and active;
update app.staff set active = false where id in (select id from others);
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:w' || n), 'email', 'w' || n || '@example.test', 'name', x, 'role', 'sales')) from (values (1, 'Ana One'), (2, 'Ben Two'), (3, 'Cy Three')) v(n, x);
update app.staff set created_at = now() - make_interval(days => 400 - substr(email, 2, 1)::int) where email ~ '^w[123]@example.test$';
create function pg_temp.ask(p_key text) returns uuid language sql as $$ select (public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', 'wave-' || p_key || '@example.test', 'name', 'Wave ' || p_key, 'phone', '+1416555014' || length(p_key), 'city', 'Ajax')) ->> 'lead_id')::uuid $$;
create function pg_temp.told(p_lead uuid, p_code text default null) returns text language sql as $$ select coalesce(string_agg(split_part(s.name, ' ', 1), ',' order by s.name), '') from app.alert a join app.staff s on s.id = a.staff_id where a.url = '/staff/leads/' || p_lead and (p_code is null or a.code = p_code) and s.email ~ '^w[123]@' $$;
create function pg_temp.l(p_lead uuid) returns app.lead language sql as $$ select l from app.lead l where id = p_lead $$;
create function pg_temp.turn(p_lead uuid) returns void language sql as $$ update app.lead_wave set opens_at = opens_at - interval '5 minutes' where lead_id = p_lead $$;

select test.eq('everything that changes who gets a lead is off', (select string_agg(key || '=' || (value #>> '{}'), ' ' order by key) from app.settings where key in ('lead_waves_on', 'lead_claim_minutes')), 'lead_claim_minutes=0 lead_waves_on=false');
create temp table t as select pg_temp.ask('off') as off;
select test.eq('off: everybody hears at once', pg_temp.told(off), 'Ana,Ben,Cy') from t;
select test.ok('off: no waves, no end of a claim', not exists (select 1 from app.lead_wave) and pg_temp.say('w3', 'staff_do', 'lead_claim', jsonb_build_object('id', off)) like '%"owner_name": "Cy Three"%' and (pg_temp.l(off)).claim_until is null) from t;

select pg_temp.set('lead_waves_on', 'true'), pg_temp.set('lead_claim_minutes', '60');
create temp table u as select pg_temp.ask('one') as a;
select test.eq('on: the first person hears', pg_temp.told(a), 'Ana') from u;
select test.ok('the others see it and when it is theirs', pg_temp.d('w2', 'staff_read', 'lead', jsonb_build_object('id', a)) ->> 'opens_at' is not null and pg_temp.d('w1', 'staff_read', 'lead', jsonb_build_object('id', a)) ->> 'opens_at' is null) from u;
select test.ok('they cannot take it on Leads', pg_temp.say('w2', 'staff_do', 'lead_claim', jsonb_build_object('id', a)) like 'This lead goes to other people first. It is open to you at %') from u;
select test.ok('nor in the inbox', pg_temp.say('w2', 'staff_do', 'inbox_do', jsonb_build_object('do', 'take', 'c', 'lead:' || a)) like 'This lead goes to other people first%') from u;
select test.ok('nor by writing to them', pg_temp.say('w2', 'staff_do', 'lead_email', jsonb_build_object('id', a, 'subject', 'Hello', 'body', 'Hello there', 'html', '<p>x</p>', 'text', 'x')) like 'This lead goes to other people first%' and not exists (select 1 from app.lead_email_sent where lead_id = a::text)) from u;
select app.lead_waves_tick();
select test.eq('before the time nobody else hears', pg_temp.told(a), 'Ana') from u;
select pg_temp.turn(a) from u; select app.lead_waves_tick(); select app.lead_waves_tick();
select test.eq('then the second, once', pg_temp.told(a), 'Ana,Ben') from u;
select test.eq('with an email of its own', (select count(*) from app.notification_outbox where template = 'staff_lead_open' and to_address = 'w2@example.test' and vars ->> 'title' = 'Your turn: Gutter Cleaning in Ajax'), 1::bigint);
select test.ok('the second takes it, in the inbox', (pg_temp.d('w2', 'staff_do', 'inbox_do', jsonb_build_object('do', 'take', 'c', 'lead:' || a)) ->> 'ok')::boolean and (pg_temp.l(a)).owner_id = test.id('staff:w2')) from u;
select pg_temp.turn(a) from u; select app.lead_waves_tick();
select test.eq('taken: the third never hears', pg_temp.told(a), 'Ana,Ben') from u;
create temp table u2 as select pg_temp.ask('second') as b;
select test.eq('the next lead starts with who waited longest', pg_temp.told(b), 'Ben') from u2;
select test.ok('an Admin takes it at any time', pg_temp.say('ja', 'staff_do', 'lead_claim', jsonb_build_object('id', b)) like '%Jo Admin%') from u2;
select test.ok('and gives it to anybody', pg_temp.say('ja', 'admin_do', 'lead_assign', jsonb_build_object('id', b, 'staff_id', test.id('staff:w3'))) like '%Cy Three%') from u2;
select test.ok('Dispatch and Finance take no leads', pg_temp.say('jd', 'staff_do', 'lead_claim', jsonb_build_object('id', b)) like '%role%' and pg_temp.say('jf', 'staff_do', 'lead_claim', jsonb_build_object('id', b)) like '%role%') from u2;

-- a claim
select test.eq('work time runs from 8 am to 8 pm in Toronto', string_agg(to_char(app.lead_claim_end(x::timestamptz, 60) at time zone 'America/Toronto', 'DD HH24:MI'), ', ' order by o), '05 11:00, 06 08:30, 06 09:00, 05 09:00')
  from unnest(array['2027-07-05 10:00 America/Toronto', '2027-07-05 19:30 America/Toronto', '2027-07-05 23:00 America/Toronto', '2027-07-05 03:00 America/Toronto']) with ordinality v(x, o);
select test.eq('also over the change of the clocks', to_char(app.lead_claim_end('2027-03-13 19:30 America/Toronto', 60) at time zone 'America/Toronto', 'DD HH24:MI'), '14 08:30');
select test.ok('the page says until when it is theirs', pg_temp.d('w2', 'staff_read', 'lead', jsonb_build_object('id', a)) ->> 'claim_until' is not null) from u;
select test.eq('the inbox says who has it', pg_temp.d('w2', 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', 'lead:' || a)) ->> 'with', 'Ben') from u;
select app.lead_waves_tick();
select test.eq('in time: it stays', (pg_temp.l(a)).owner_id, test.id('staff:w2')) from u;
update app.lead set claim_until = now() - interval '1 minute' where id in (select a from u union select b from u2);
select pg_temp.d('w3', 'staff_do', 'lead_note', jsonb_build_object('id', b, 'body', 'Calls after lunch')) from u2;
select app.lead_waves_tick();
select test.ok('nothing done: it is open again, here and in the inbox', (pg_temp.l(a)).owner_id is null and pg_temp.d('w3', 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', 'lead:' || a)) ->> 'with' is null) from u;
select test.ok('everybody hears, each in their own words', pg_temp.told(a, 'staff_lead_open') = 'Ana,Ben,Ben,Cy' and exists (select 1 from app.alert where staff_id = test.id('staff:w2') and title = 'Your time ran out: Gutter Cleaning in Ajax' and url = '/staff/leads/' || a)) from u;
select test.ok('the lead and the log say it', exists (select 1 from app.lead_note where lead_id = a and body like 'Nobody called or wrote in time%Ben Two.') and exists (select 1 from app.audit_log where action = 'lead.claim_ended' and subject = a::text)) from u;
select test.ok('its To do is for the team again', (select bool_and(assignee is null) from app.todo where lead_id = a and done_at is null)) from u;
select test.eq('a note is work: that one stays', (pg_temp.l(b)).owner_id, test.id('staff:w3')) from u2;
select test.ok('the third may take it now', pg_temp.say('w3', 'staff_do', 'lead_claim', jsonb_build_object('id', a)) like '%Cy Three%') from u;
select test.ok('another one cannot', pg_temp.say('w1', 'staff_do', 'lead_claim', jsonb_build_object('id', a)) = 'Someone else has already taken this lead.') from u;
select pg_temp.d('w3', 'staff_do', 'lead_outcome', jsonb_build_object('id', a, 'result', 'no_answer')) from u;
update app.lead set claim_until = now() - interval '1 minute' where id in (select a from u); select app.lead_waves_tick();
select test.eq('a call keeps it', (pg_temp.l(a)).owner_id, test.id('staff:w3')) from u;
select pg_temp.set('lead_waves_on', 'false');
create temp table u3 as select pg_temp.ask('threes') as c;
select pg_temp.d('w1', 'staff_do', 'lead_claim', jsonb_build_object('id', c)) from u3;
select test.eq('taken on Leads, the inbox knows', pg_temp.d('w1', 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', 'lead:' || c)) ->> 'with', 'Ana') from u3;
select pg_temp.d('w1', 'staff_do', 'inbox_do', jsonb_build_object('do', 'release', 'c', 'lead:' || c)) from u3;
select test.ok('given back: the others hear and may take it', pg_temp.told(c, 'staff_lead_open') = 'Ben,Cy' and pg_temp.say('w3', 'staff_do', 'lead_claim', jsonb_build_object('id', c)) like '%Cy Three%') from u3;

-- a chat has somebody already
select pg_temp.set('lead_waves_on', 'true');
create temp table u4 as select pg_temp.ask('chat4') as d;
insert into app.chat_conversation (lead_ref) select d::text from u4;
select test.ok('a lead from a chat is for whoever answers', (select pg_temp.d('w' || n, 'staff_read', 'lead', jsonb_build_object('id', d)) ->> 'opens_at' is null from u4, generate_series(1, 3) n order by 1 limit 1));

-- an agent answered: for the people it is still open
create temp table ua as select pg_temp.ask('agents6') as g;
select app._agent_setup_make((select jsonb_object_agg(role, md5(role) || md5(role)) from app.agent_role)) where not exists (select 1 from app.agent_role where role = 'sales' and staff_id is not null);
create temp table bot as select staff_id as id from app.agent_role where role = 'sales';
create temp table bot_was as select s.* from app.staff s, bot where s.id = bot.id;
update app.staff set active = true, suspended_at = null where id in (select id from bot);
select test.ok('there is an agent for Sales', id is not null) from bot;
select public.door(bot.id, 'aal2', 'staff_do', 'lead_status', jsonb_build_object('id', g, 'status', 'contacted')) from ua, bot;
select test.ok('the agent answered and has not taken it', (pg_temp.l(g)).status = 'contacted' and (pg_temp.l(g)).owner_id is null) from ua;
create temp table ub as select pg_temp.told(g) as t from ua;
select pg_temp.turn(g) from ua; select app.lead_waves_tick();
select test.ok('the next wave still hears', length(pg_temp.told(g)) > length(t) and pg_temp.told(g, 'staff_lead_open') <> '') from ua, ub;
select pg_temp.say('ja', 'admin_do', 'lead_assign', jsonb_build_object('id', g, 'staff_id', test.id('staff:w1'))) from ua;
select pg_temp.say('ja', 'staff_do', 'inbox_do', jsonb_build_object('do', 'release', 'c', 'lead:' || g)) from ua;
select test.ok('and a claim on it has an end', pg_temp.say('w3', 'staff_do', 'lead_claim', jsonb_build_object('id', g)) like '%Cy Three%' and (pg_temp.l(g)).claim_until is not null) from ua;
insert into app.status_history (kind, subject_id, from_status, to_status, staff_id) select 'lead', g, 'contacted', 'contacted', test.id('staff:w3') from ua;
update app.staff s set active = w.active, suspended_at = w.suspended_at from bot_was w where w.id = s.id;
select test.ok('a person moved it: then it is worked on', not app.lead_untouched(pg_temp.l(g))) from ua;

-- being answered
create temp table u5 as select pg_temp.ask('answer') as e;
select pg_temp.set('lead_waves_on', 'false'), pg_temp.set('lead_claim_minutes', '0');
create function pg_temp.an(p_who text, p_do text) returns text language sql as $$ select pg_temp.say(p_who, 'staff_do', 'answering', jsonb_build_object('c', 'lead:' || e, 'do', p_do)) from u5 $$;
select test.eq('nobody writes', pg_temp.an('w1', 'look'), '{"by": null}');
select test.eq('Ana starts', pg_temp.an('w1', 'hold'), '{"by": null}');
select test.eq('Ben sees it, and cannot start as well', pg_temp.an('w2', 'look') || pg_temp.an('w2', 'hold') || (pg_temp.d('w2', 'staff_read', 'lead', jsonb_build_object('id', e)) ->> 'answering'), '{"by": "Ana"}{"by": "Ana"}Ana') from u5;
select test.ok('nor take it or send', pg_temp.say('w2', 'staff_do', 'lead_claim', jsonb_build_object('id', e)) like 'Ana is answering this person now.%' and pg_temp.say('w2', 'staff_do', 'inbox_do', jsonb_build_object('do', 'take', 'c', 'lead:' || e)) like 'Ana is answering%'
  and pg_temp.say('ja', 'staff_do', 'lead_email', jsonb_build_object('id', e, 'subject', 'Hello', 'body', 'Hello there', 'html', '<p>x</p>', 'text', 'x')) like 'Ana is answering%') from u5;
select test.ok('Finance has no answer box', pg_temp.an('jf', 'hold') like '%role%');
select test.ok('a conversation that is not there tells nothing', pg_temp.say('w1', 'staff_do', 'answering', '{"c":"lead:nope","do":"hold"}') = '{"by": null}');
select test.ok('Ana sends', pg_temp.say('w1', 'staff_do', 'lead_email', jsonb_build_object('id', e, 'subject', 'Hello', 'body', 'Hello there', 'html', '<p>x</p>', 'text', 'x')) like '{%') from u5;
select test.ok('and the hold is over', not exists (select 1 from app.answer_hold where conv = 'lead:' || e)) from u5;
select pg_temp.an('w1', 'hold'); update app.answer_hold set until = now() - interval '1 second';
select test.eq('it ends by itself', pg_temp.an('ja', 'look'), '{"by": null}');
select pg_temp.an('w1', 'hold'); select pg_temp.an('w1', 'drop');
select test.ok('and when she stops', not exists (select 1 from app.answer_hold where staff_id = test.id('staff:w1')));
select pg_temp.an('w1', 'hold'), pg_temp.set('lead_answer_minutes', '0');
select test.eq('0 turns it off', pg_temp.an('ja', 'hold'), '{"by": null}');
select pg_temp.set('lead_answer_minutes', '3'); delete from app.answer_hold where true;
update app.staff set active = false where email ~ '^w[123]@example.test$';
update app.staff set active = true where id in (select id from others);
