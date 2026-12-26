-- 0198: every message gets its first answer, however old
select test.suite('first answer');
insert into app.lead (id, name, email, form, message, source, created_at) values (test.id('lead:fa1'), 'Fay First', 'fay@first-check.example', 'contact', 'Do you clean gutters?', 'website', now() - interval '18 days');
insert into app.lead (id, name, email, form, message, source, created_at, duplicate_of) values (test.id('lead:fa2'), 'Fay First', 'fay@first-check.example', 'contact', 'Any news on the gutters?', 'website', now() - interval '16 days', test.id('lead:fa1'));
insert into app.lead (id, name, email, form, message, source, created_at) values (test.id('lead:fa3'), 'Old Olly', 'olly@first-check.example', 'contact', 'Hello', 'website', now() - interval '61 days');
create function pg_temp.work(p uuid) returns text language sql as $$ select detail from app._agent_work('sales') where ref like 'lead:' || p || '@%' and source = 'inbox' $$;
select test.ok('a message of 18 days is work', pg_temp.work(test.id('lead:fa1')) like '%say sorry for the late answer first%');
select test.ok('with what they wrote after it', pg_temp.work(test.id('lead:fa1')) like '%Any news on the gutters?%');
select test.ok('the repeat is no second item', pg_temp.work(test.id('lead:fa2')) is null);
select test.ok('after 60 days it stays quiet', pg_temp.work(test.id('lead:fa3')) is null);
update app.lead set status = 'contacted', last_contact_at = now() where id = test.id('lead:fa1');
select test.eq('one answer counts for both', (select status || ' ' || (last_contact_at is not null) from app.lead where id = test.id('lead:fa2')), 'contacted true');

-- the To do about a wait closes with the reply
insert into app.reply_event (channel, ref, received_at) values ('chat', 'fa-ref', now() - interval '3 hours');
select app.reply_watch(now());
select test.eq('it opens', (select count(*)::int from app.todo where source = 'reply_unanswered:chat:fa-ref' and done_at is null), 1);
update app.reply_event set replied_at = now() where ref = 'fa-ref';
select app.reply_watch(now());
select test.eq('and closes', (select count(*)::int from app.todo where source = 'reply_unanswered:chat:fa-ref' and done_at is null), 0);
