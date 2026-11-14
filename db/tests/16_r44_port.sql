-- Release 44 port (0025): Sales read their own leads and the open pool, never a lead someone else owns; they give a
-- lead only to themselves; the hub list follows the rule; a Call reads the number on the server for the owner.
select test.suite('r44 port');
select test.mk_staff('r44a', 'sales') as a \gset
select test.mk_staff('r44b', 'sales') as b \gset
select test.mk_staff('r44adm', 'admin') as adm \gset
insert into app.lead (form, name, email, phone) values ('contact', 'Pool Person', 'pool44@example.test', '+15550100301'), ('contact', 'Held Person', 'held44@example.test', '+15550100302');
update app.lead set owner_id = :'b' where email = 'held44@example.test';
select id as pool from app.lead where email = 'pool44@example.test' \gset
select id as held from app.lead where email = 'held44@example.test' \gset
select test.ok('Sales sees the open pool', app.door(:'a', 'aal2', 'staff_read', 'leads', '{}')::text like '%Pool Person%');
select test.ok('but not a lead another person owns', app.door(:'a', 'aal2', 'staff_read', 'leads', '{}')::text not like '%Held Person%');
select test.ok('the lead does not open for them', app.door(:'a', 'aal2', 'staff_read', 'lead', jsonb_build_object('id', :'held')) is null);
select test.throws('nor takes a note', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_note', '{"id":"%s","body":"x"}')$$, :'a', :'held'), 'not found');
select test.throws('a Call needs the lead taken', format($$select app.door(%L, 'aal2', 'staff_read', 'lead_call', '{"id":"%s"}')$$, :'a', :'pool'), 'Take the lead');
select app.door(:'a', 'aal2', 'staff_do', 'lead_claim', jsonb_build_object('id', :'pool'));
select test.eq('once taken, the Call reads the number on the server', app.door(:'a', 'aal2', 'staff_read', 'lead_call', jsonb_build_object('id', :'pool')) ->> 'phone', '+15550100301');
select test.ok('an Admin sees every lead', app.door(:'adm', 'aal2', 'staff_read', 'leads', '{}')::text like '%Held Person%');
select test.ok('the hub list for a Sales actor leaves out other people''s leads', app.api_leads(jsonb_build_object('only_owner', :'a'))::text not like '%Held Person%');
select test.ok('and the hub read of that lead is empty', app.api_lead(jsonb_build_object('id', :'held', 'only_owner', :'a')) is null);
