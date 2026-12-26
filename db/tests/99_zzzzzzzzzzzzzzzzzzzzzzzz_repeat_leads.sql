-- 0202: a repeated message is answered when the first one is already closed
select test.suite('repeat leads');
create function pg_temp.work(p uuid) returns text language sql as $$ select detail from app._agent_work('sales') where ref like 'lead:' || p || '@%' and source = 'inbox' $$;
create function pg_temp.msg(p text, p_days integer, p_of text default null) returns void language sql as $$
  insert into app.lead (id, name, email, form, message, source, created_at, duplicate_of)
  values (test.id('lead:' || p), 'Rita Repeat', left(p, 2) || '@repeat-check.example', 'contact', 'Words of ' || p, 'website', now() - make_interval(days => p_days), test.id('lead:' || p_of)) $$;
select pg_temp.msg('ra1', 9), pg_temp.msg('ra2', 8, 'ra1'), pg_temp.msg('ra3', 7, 'ra1');
select test.ok('while the first waits the repeats are part of it', pg_temp.work(test.id('lead:ra1')) like '%Words of ra2%Words of ra3%' and pg_temp.work(test.id('lead:ra2')) is null);
update app.lead set status = 'spam' where id = test.id('lead:ra1');
select test.ok('the first is closed: the second is work and holds the third', pg_temp.work(test.id('lead:ra2')) like '%Words of ra3%');
select test.ok('the third is no item of its own', pg_temp.work(test.id('lead:ra3')) is null);
update app.lead set status = 'contacted', last_contact_at = now() where id = test.id('lead:ra2');
select test.eq('one answer counts for the third', (select status from app.lead where id = test.id('lead:ra3')), 'contacted');
select test.eq('a lead closed as spam stays spam', (select status from app.lead where id = test.id('lead:ra1')), 'spam');

-- the first was answered, then they write again
select pg_temp.msg('rb1', 9);
update app.lead set status = 'contacted', last_contact_at = now() - interval '8 days' where id = test.id('lead:rb1');
select pg_temp.msg('rb2', 1, 'rb1');
select test.ok('a message after the answer is work', pg_temp.work(test.id('lead:rb2')) is not null);

-- a salesperson has the first one
select pg_temp.msg('rc1', 9);
update app.lead set status = 'contacted', last_contact_at = now() - interval '8 days', owner_id = (select id from app.staff order by id limit 1) where id = test.id('lead:rc1');
select pg_temp.msg('rc2', 1, 'rc1');
select test.ok('the repeat of a taken lead stays with the person', (select owner_id is not null from app.lead where id = test.id('lead:rc1')) and pg_temp.work(test.id('lead:rc2')) is null);
