-- 0252 Crew company finders: they hand over a company on their own page, a closer works it, the fee is owed when it is active, Finance prepare and an Admin approves.
select test.suite('99 crew finders');
\ir _jobs.psql
create function pg_temp.say(p_who text, p_call text, p_name text, p jsonb default '{}') returns text language plpgsql as $$ begin return coalesce(pg_temp.d(p_who, p_call, p_name, p)::text, 'null'); exception when others then return sqlerrm; end $$;
create function pg_temp.fin(p_email text) returns text language sql as $$ select pg_temp.say('js', 'staff_do', 'referral_add', jsonb_build_object('name', 'Fay Finder', 'kind', 'crew_finder', 'email', p_email, 'phone', '+14165550160')) $$;
create function pg_temp.p() returns app.referral_partner language sql as $$ select r from app.referral_partner r where email = 'cw-fay@example.test' $$;
create function pg_temp.hand(p jsonb) returns text language plpgsql as $$ begin return pg_temp.sv('crew_lead_add', jsonb_build_object('token', (pg_temp.p()).view_token, 'contact', 'Dana Crew', 'agreed', true) || p)::text; exception when others then return sqlerrm; end $$;
create function pg_temp.c(p_company text) returns app.crew_lead language sql as $$ select c from app.crew_lead c where company = p_company $$;
create function pg_temp.act(p_who text, p_company text, p_do text, p jsonb default '{}') returns text language sql as $$ select pg_temp.say(p_who, 'staff_do', 'crew_lead_do', jsonb_build_object('id', (pg_temp.c(p_company)).id, 'do', p_do) || p) $$;
create function pg_temp.view() returns jsonb language sql as $$ select pg_temp.sv('referral_view', jsonb_build_object('token', (pg_temp.p()).view_token)) $$;
create function pg_temp.owed() returns bigint language sql as $$ select app.referral_owed((pg_temp.p()).id) $$;
create function pg_temp.apply(p_email text, p_phone text, p_from uuid default null) returns uuid language plpgsql as $$ begin
  perform pg_temp.sv('sub_apply', jsonb_strip_nulls(jsonb_build_object('company', 'Applied ' || p_email, 'contact', 'Dana Crew', 'email', p_email, 'phone', p_phone, 'services', '["gutter-cleaning"]'::jsonb, 'areas', '["ajax"]'::jsonb, 'from', p_from)));
  return (select id from public.cleanguys_fleets where owner_email = p_email); end $$;

select test.ok('off: no finder is added', pg_temp.fin('cw-fay@example.test') like 'Crew company finders are off.%');
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"crew_finders_on","value":true}');
select test.ok('on without a fee is still off', pg_temp.fin('cw-fay@example.test') like 'Crew company finders are off.%');
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"crew_finder_fee_cents","value":10000}');
select test.ok('Sales add one', pg_temp.fin('cw-fay@example.test') like '%"ok": true%');
select test.ok('their email names the fee and the page, not a link for clients', (select count(*) = 1 and bool_and(vars ->> 'fee' = '$100.00' and vars ->> 'page_url' like '%/refer/%') from app.notification_outbox where template = 'crew_finder_invite' and to_address = 'cw-fay@example.test') and not exists (select 1 from app.notification_outbox where template = 'referral_partner_invite' and to_address = 'cw-fay@example.test'));
select test.ok('their code brings no clients', app.referral_tag((public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"cw-client@example.test","city":"Ajax"}') ->> 'lead_id')::uuid, (pg_temp.p()).code) like 'No active%');

select test.eq('each thing that is missing is said', string_agg(pg_temp.hand(x::jsonb), ' | ' order by o), 'Write the name of the company. | Write the name of the person we talk to. | Add their phone number or email address. | That email address does not look right. Check it and try again. | That phone number does not look right. Include the area code. | Ask them first, then tick that they agreed to hear from us. | You cannot hand over your own company. Apply on our site instead.')
  from unnest(array['{}', '{"company":"Blue Ladder","contact":""}', '{"company":"Blue Ladder"}', '{"company":"Blue Ladder","email":"x"}', '{"company":"Blue Ladder","phone":"12"}', '{"company":"Blue Ladder","email":"cw-blue@example.test","agreed":false}', '{"company":"Me","phone":"416 555 0160"}']) with ordinality v(x, o);
select test.ok('a wrong link opens nothing', pg_temp.hand('{"token":"00000000-0000-0000-0000-000000000000"}') like 'This page was not found.%');
select test.ok('a company is handed over', pg_temp.hand('{"company":"Blue Ladder","email":"CW-blue@example.test","phone":"416 555 0161","city":"Ajax","note":"Two vans"}') = '{"ok": true}');
select test.ok('twice is once', pg_temp.hand('{"company":"Blue Ladder again","phone":"416 555 0161"}') like 'You handed over this company already.%' and (select count(*) from app.crew_lead where partner_id = (pg_temp.p()).id) = 1);
select test.eq('Sales and Dispatch hear, and Sales have one To do', (select string_agg(distinct s.role, ',' order by s.role) from app.alert a join app.staff s on s.id = a.staff_id where a.code = 'staff_crew_lead_new') || (select count(*) from app.todo where source = 'crew_lead:' || (pg_temp.c('Blue Ladder')).id and role = 'sales' and done_at is null), 'dispatch,sales1');
select pg_temp.apply('cw-known@example.test', '+14165550162');
select test.ok('a company we know is no find', pg_temp.hand('{"company":"Known","email":"cw-known@example.test"}') like 'We know this company already%' and pg_temp.hand('{"company":"Known","phone":"416 555 0162"}') like 'We know this company already%');

select test.ok('Finance do not work them', pg_temp.say('jf', 'staff_read', 'crew_leads') like '%role%' and pg_temp.act('jf', 'Blue Ladder', 'take') like '%role%');
select test.ok('take it first', pg_temp.act('js', 'Blue Ladder', 'talked') = 'Take this company first.');
select pg_temp.act('js', 'Blue Ladder', 'take');
select test.ok('one person has it', pg_temp.act('jd', 'Blue Ladder', 'take') like 'Someone else%' and pg_temp.act('jd', 'Blue Ladder', 'talked') like '%with a colleague%');
select pg_temp.act('js', 'Blue Ladder', 'talked');
select test.ok('talked: the To do is done and the finder sees the step', not exists (select 1 from app.todo where source = 'crew_lead:' || (pg_temp.c('Blue Ladder')).id and done_at is null) and pg_temp.view() #>> '{finder,rows,0,status}' = 'talking');
select test.ok('closing needs a reason', pg_temp.act('js', 'Blue Ladder', 'close') like 'Write why.%');
select test.ok('closed and opened again', pg_temp.act('js', 'Blue Ladder', 'close', '{"why":"Too busy now"}') like '%true%' and (pg_temp.c('Blue Ladder')).status = 'closed' and pg_temp.act('js', 'Blue Ladder', 'reopen') like '%true%' and (pg_temp.c('Blue Ladder')).status = 'talking');
select test.ok('the finder never reads the reason', pg_temp.view()::text !~ 'busy');
select pg_temp.act('js', 'Blue Ladder', 'invite');
select test.ok('the application goes out filled in', (select count(*) from app.notification_outbox where template = 'subcontractor_referral_invite' and to_address = 'cw-blue@example.test') = 1
  and pg_temp.sv('sub_referral_prefill', jsonb_build_object('token', (select token from app.role_referral where crew_lead_id = (pg_temp.c('Blue Ladder')).id))) ->> 'company' = 'Blue Ladder' and pg_temp.act('js', 'Blue Ladder', 'invite') like 'They have the application already%');

-- the company applies with another address, through the link
create temp table f as select pg_temp.apply('cw-other@example.test', '+14165550163', (select token from app.role_referral where crew_lead_id = (pg_temp.c('Blue Ladder')).id)) as id;
select test.ok('the link joins it', (pg_temp.c('Blue Ladder')).status = 'applied' and (pg_temp.c('Blue Ladder')).fleet_id = (select id from f));
select test.ok('an applied company is answered under Subcontractors', pg_temp.act('js', 'Blue Ladder', 'close', '{"why":"Not now"}') like 'They applied.%');
update public.cleanguys_fleets set status = 'onboarding' where id = (select id from f);
select test.eq('approved is not active: nothing is owed', pg_temp.owed(), 0::bigint);
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"crew_finder_fee_cents","value":20000}');
update public.cleanguys_fleets set status = 'active' where id = (select id from f);
select test.eq('active: the fee of the day it was handed over', pg_temp.owed(), 10000::bigint);
update public.cleanguys_fleets set status = 'paused' where id = (select id from f); update public.cleanguys_fleets set status = 'active' where id = (select id from f);
select test.eq('and once', pg_temp.owed() || ' ' || (select count(*) from app.notification_outbox where template = 'crew_finder_earned'), '10000 1');
select test.eq('the page shows it', (pg_temp.view() #>> '{finder,rows,0,status}') || ' ' || (pg_temp.view() #>> '{lines,0,service}') || ' ' || (pg_temp.view() #>> '{lines,0,cents}'), 'active Blue Ladder 10000');
select test.ok('Finance have a To do, and no money moves by itself', exists (select 1 from app.todo where kind = 'referral_payout' and role = 'finance' and source = 'referral:' || (pg_temp.p()).id and done_at is null) and not exists (select 1 from app.payout where party_id = (pg_temp.p()).id));

-- Finance prepare, an Admin approves
select test.ok('Sales prepare nothing', pg_temp.say('js', 'staff_do', 'referral_payout', jsonb_build_object('id', (pg_temp.p()).id, 'cents', 10000)) like '%role%');
select pg_temp.d('jf', 'staff_do', 'referral_payout', jsonb_build_object('id', (pg_temp.p()).id, 'cents', 10000));
create temp table y as select id from app.payout where party_id = (pg_temp.p()).id;
update app.payout set eligible_at = now() - interval '1 minute' where id = (select id from y);
select app.payouts_manual_todos(50);
select test.eq('it waits, also when its day came', (select status from app.payout where id = (select id from y)) || (select count(*) from app.todo where source = 'payout:' || (select id from y)), 'held0');
select test.eq('an Admin has the To do', (select count(*) from app.todo where source = 'crew_finder_payout:' || (select id from y) and role = 'admin' and done_at is null), 1::bigint);
select test.ok('Finance cannot approve it', pg_temp.say('jf', 'admin_do', 'payout_release', jsonb_build_object('id', (select id from y))) like '%administrators%');
select pg_temp.d('ja', 'admin_do', 'payout_release', jsonb_build_object('id', (select id from y)));
select app.payouts_manual_todos(50);
select test.eq('approved: a person sends it like any payout', (select status from app.payout where id = (select id from y)) || (select count(*) from app.todo where source = 'payout:' || (select id from y) and done_at is null) || (select count(*) from app.todo where source = 'crew_finder_payout:' || (select id from y) and done_at is null), 'pending10');
select app.ledger_sweep('{"no_statement":true}');
select test.eq('the books have the fee', (select l.debit_cents || ' ' || g.memo from app.journal g join app.journal_line l on l.journal_id = g.id and l.account_code = '5110' where g.source_key = 'referral:' || (select id from app.referral_earning where partner_id = (pg_temp.p()).id)), '10000 Finder''s fee for the crew company Blue Ladder');

-- joined by hand, and by the same number
select pg_temp.hand('{"company":"Red Hose","phone":"416 555 0164"}'), pg_temp.hand('{"company":"Green Mop","email":"cw-green@example.test"}');
select test.eq('without an address no application is sent', pg_temp.act('jd', 'Red Hose', 'take') || left(pg_temp.act('jd', 'Red Hose', 'invite'), 26), '{"ok": true}There is no email address.');
select pg_temp.apply('cw-red@example.test', '(416) 555-0164');
select test.eq('the same number is the same company', (pg_temp.c('Red Hose')).status, 'applied');
create temp table g as select pg_temp.apply('cw-hidden@example.test', '+14165550165') as id;
select pg_temp.act('jd', 'Green Mop', 'take');
select test.ok('another address is joined by a person, never one from before', pg_temp.d('jd', 'staff_read', 'crew_leads', jsonb_build_object('id', (pg_temp.c('Green Mop')).id)) #> '{one,applications}' @> jsonb_build_array(jsonb_build_object('id', (select id from g)))
  and pg_temp.act('jd', 'Green Mop', 'join', jsonb_build_object('fleet_id', (select id from public.cleanguys_fleets where owner_email = 'cw-known@example.test'))) like '%applied before%' and pg_temp.act('jd', 'Green Mop', 'join', '{"fleet_id":"x"}') = 'Choose the application.');
select pg_temp.act('jd', 'Green Mop', 'join', jsonb_build_object('fleet_id', (select id from g)));
select test.ok('joined: it follows that application', (pg_temp.c('Green Mop')).status = 'applied' and (pg_temp.c('Green Mop')).fleet_id = (select id from g));
update public.cleanguys_fleets set status = 'declined' where id = (pg_temp.c('Red Hose')).fleet_id;
select test.ok('declined: closed, and nothing is owed', (pg_temp.c('Red Hose')).status = 'closed' and pg_temp.owed() = 0);
select pg_temp.d('js', 'staff_do', 'referral_change', jsonb_build_object('id', (pg_temp.p()).id, 'do', 'pause'));
select test.ok('a paused finder hands over nothing', pg_temp.hand('{"company":"New Co","phone":"416 555 0166"}') like 'Your page is paused%' and not (pg_temp.view() #>> '{finder,open}')::boolean);
select pg_temp.d('js', 'staff_do', 'referral_change', jsonb_build_object('id', (pg_temp.p()).id, 'do', 'resume'));
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"crew_finders_on","value":false}'), pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"crew_finder_fee_cents","value":0}');
select test.ok('switched off: the page stays, the form is closed', pg_temp.hand('{"company":"New Co","phone":"416 555 0166"}') like 'We take no new companies%' and pg_temp.view() ->> 'earned_cents' = '10000');
