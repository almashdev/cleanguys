-- Suppliers (REQ-112). The rules of steps and quotes are the kit's own test; here is what CleanGuys adds: the steps of a company that joins,
-- its reminders and the To-do to call, who works with prices, and the company that is asked first for a job with no crew.
select test.suite('99 suppliers');
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:' || k), 'email', k || '@example.test', 'name', n, 'role', r)) is not null
  from (values ('s9a', 'Ada Admin', 'admin'), ('s9d', 'Dov Dispatch', 'dispatch'), ('s9f', 'Fia Finance', 'finance'), ('s9s', 'Sia Sales', 'sales')) x(k, n, r);
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:s9' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.at(p uuid) returns text language sql as $$ select concat_ws(' ', t ->> 'stage', t ->> 'actor', t ->> 'done') from app.step_track('crew', p) t $$;
create function pg_temp.mails(p uuid) returns bigint language sql as $$ select count(*) from app.notification_outbox where template = 'subcontractor_step' and to_address = (select owner_email from public.cleanguys_fleets where id = p) $$;
create function pg_temp.todos(p uuid) returns text language sql as $$ select string_agg(role || ': ' || title, '; ' order by title) from app.todo where source ~ '^crew_step:' and fleet_id = p and done_at is null $$;
/** The first 14:00 in Toronto at least p days after the step began, whatever the time of day of this run. */
create function pg_temp.tick(p uuid, p_days int) returns integer language sql as $$
  select app.crew_steps_tick((t::date + p_days + (t::time > '14:00')::int + time '14:00') at time zone 'America/Toronto') from (select since at time zone 'America/Toronto' as t from app.step_pipeline where flow = 'crew' and subject_id = p) x $$;
create function pg_temp.crew(p_name text, p_status text) returns uuid language sql as $$
  insert into public.cleanguys_fleets (slug, name, owner_email, contact_name, status, applied_at) values (lower(replace(p_name, ' ', '-')), p_name, lower(replace(p_name, ' ', '-')) || '@example.test', 'Jo Joins', p_status, now()) returning id $$;
create function pg_temp.paper(p uuid, p_kind text, p_status text) returns void language sql as $$
  insert into app.sub_document (fleet_id, kind, file_key, expires_on, status) values (p, p_kind, 'sub-docs/' || p || '/' || p_kind || '.pdf', current_date + 200, p_status) $$;

-- ---------------------------------------------------------------- the steps
select pg_temp.crew('Joins Nine', 'applied') as c \gset
select app.crew_steps_tick() is not null;
select test.eq('an application waits for us', pg_temp.at(:'c'), 'application ops 0');
select test.eq('the applicant reads that we are on it, and nothing staff say to each other', (select concat_ws('|', x ->> 'owner_action', x ->> 'staff_action', x ->> 'call_script') from jsonb_array_elements(app.crew_steps(:'c') -> 'stages') x limit 1), 'We are reading your application||');
select pg_temp.tick(:'c', 30) is not null;
select test.eq('no reminder goes out while it waits for us', pg_temp.mails(:'c'), 0::bigint);
select pg_temp.d('d', 'staff_do', 'sub_decide', jsonb_build_object('id', :'c', 'approve', true)) is not null;
select app.crew_steps_tick() is not null;
select test.eq('approved: the company adds its details', pg_temp.at(:'c'), 'profile owner 1');
select test.eq('it reads what is missing and where', (select concat_ws('|', x ->> 'href', x -> 'blockers') from jsonb_array_elements(app.crew_steps(:'c') -> 'stages') x where x ->> 'code' = 'profile'),
  '/subcontractor/onboarding|["Your legal name, contact person, phone and address", "The services you do and the areas you work in"]');
select pg_temp.tick(:'c', 1) is not null;
select test.eq('nothing on the first day', pg_temp.mails(:'c'), 0::bigint);
select pg_temp.tick(:'c', 2) is not null; select pg_temp.tick(:'c', 2) is not null;
select test.eq('one email after 2 days, once', pg_temp.mails(:'c'), 1::bigint);
select test.eq('it says what, why, how long and where', (select concat_ws('|', vars ->> 'action', left(vars ->> 'why', 17), vars ->> 'time', right(vars ->> 'url', 25), vars ->> 'first_name') from app.notification_outbox where template = 'subcontractor_step' and to_address = 'joins-nine@example.test'),
  'Add your business details, services and areas|We offer you jobs|5 minutes|/subcontractor/onboarding|Jo');
select test.eq('and it is in the bell of the portal', (select count(*) from app.sub_notice where fleet_id = :'c' and code like 'subcontractor_step:%'), 1::bigint);
select test.throws('a person cannot send another one on the same day', format('select pg_temp.d(''d'', ''staff_do'', ''crew_step_nudge'', %L)', jsonb_build_object('id', :'c')), 'last day');
select test.throws('Sales sends none', format('select pg_temp.d(''s'', ''staff_do'', ''crew_step_nudge'', %L)', jsonb_build_object('id', :'c')), 'role does not include');
-- two companies at the same step on the same day: each gets its own email
select pg_temp.crew('Twin One', 'onboarding') as t1, pg_temp.crew('Twin Two', 'onboarding') as t2 \gset
select app.crew_steps_tick() is not null; select pg_temp.tick(:'t1', 2) is not null;
select test.eq('two companies at the same step both get the email', pg_temp.mails(:'t1') || ' ' || pg_temp.mails(:'t2'), '1 1');
update public.cleanguys_fleets set status = 'suspended' where id in (:'t1', :'t2');
select pg_temp.tick(:'c', 5) is not null;
select test.eq('no To-do yet', pg_temp.todos(:'c'), null);
select pg_temp.tick(:'c', 10) is not null; select pg_temp.tick(:'c', 20) is not null;
select test.eq('three emails in all', pg_temp.mails(:'c'), 3::bigint);
select test.eq('after the last one Dispatch call', pg_temp.todos(:'c'), 'dispatch: Call Joins Nine, still open: business details, services and areas');
update public.cleanguys_fleets set legal_name = 'Joins Nine Inc.', phone = '+14165550150', address = '1 Test Road', city = 'Oakville', services = '{gutter-cleaning}', service_areas = '{oakville}' where id = :'c';
select app.crew_steps_tick() is not null;
select test.eq('the details are in: the papers are next, and the call is off the list', concat_ws('|', pg_temp.at(:'c'), pg_temp.todos(:'c')), 'documents owner 2');
select pg_temp.paper(:'c', 'insurance', 'waiting'), pg_temp.paper(:'c', 'wsib', 'waiting');
select test.eq('both papers are up: the bank account is next', pg_temp.at(:'c'), 'bank owner 3');
update app.sub_document set status = 'rejected' where fleet_id = :'c' and kind = 'wsib';
select test.eq('a paper sent back is the company''s turn again', pg_temp.at(:'c'), 'documents owner 2');
select pg_temp.paper(:'c', 'wsib', 'waiting');
insert into app.connect_account (account_id, party_id, payouts_enabled, details_submitted) values ('acct_s9', :'c', true, true);
update public.cleanguys_fleets set agreement_signed_at = now() where id = :'c';
select app.crew_steps_tick() is not null;
select test.eq('everything is in: we check the papers', pg_temp.at(:'c'), 'check ops 5');
select test.throws('no reminder while it is our turn', format('select pg_temp.d(''d'', ''staff_do'', ''crew_step_nudge'', %L)', jsonb_build_object('id', :'c')), 'waits for us');
select pg_temp.d('d', 'staff_do', 'sub_document_review', jsonb_build_object('id', id, 'approve', true)) is not null from app.sub_document where fleet_id = :'c' and status = 'waiting';
select app.crew_steps_tick() is not null;
select test.eq('both approved: the company is active and has no steps', (select status from public.cleanguys_fleets where id = :'c') || ' ' || coalesce(app.crew_steps(:'c')::text, 'none'), 'active none');
select test.eq('staff see none either', pg_temp.d('s', 'staff_read', 'sub', jsonb_build_object('id', :'c')) -> 'track', 'null'::jsonb);
select pg_temp.crew('Gone Nine', 'onboarding') as g \gset
select app.crew_steps_tick() is not null; select pg_temp.tick(:'g', 2) is not null; select pg_temp.tick(:'g', 5) is not null; select pg_temp.tick(:'g', 10) is not null;
update public.cleanguys_fleets set status = 'suspended' where id = :'g';
select app.crew_steps_tick() is not null;
select test.eq('a suspended company is not called', pg_temp.todos(:'g'), null);

-- ---------------------------------------------------------------- the first choice
create function pg_temp.job(p_no text, p_day date, p_city text default 'Oakville') returns uuid language sql as $$
  insert into public.cleanguys_jobs (customer_email, job_number, status, service_type, service_address, scheduled_date, scheduled_time_start, scheduled_time_end, quoted_amount_cad)
    values ('client-nine@example.test', p_no, 'quote_accepted', 'gutter-cleaning', jsonb_build_object('city', p_city, 'line1', '2 Test Road'), p_day, '10:00', '12:00', 226) returning id $$;
create function pg_temp.offers(p uuid) returns text language sql as $$ select string_agg(f.name || ' ' || o.mode || ' ' || o.status, '; ' order by o.created_at, f.name) from app.job_offer o join public.cleanguys_fleets f on f.id = o.fleet_id where o.job_id = p $$;
/** A Tuesday that is far enough. */
select current_date + 14 + (9 - extract(isodow from current_date)::int) % 7 as day \gset
select pg_temp.crew('Other Nine', 'active') as o \gset
update public.cleanguys_fleets set services = '{gutter-cleaning}', service_areas = '{oakville}' where id = :'o';
select pg_temp.paper(:'o', 'insurance', 'approved'), pg_temp.paper(:'o', 'wsib', 'approved');
select pg_temp.job('J-9801', :'day') as j1 \gset
select app.job_sub_watch() is not null;
select test.eq('without a first choice a job waits for Dispatch', pg_temp.offers(:'j1'), null);
select test.throws('only an Admin chooses', format('select pg_temp.d(''d'', ''admin_do'', ''crew_first'', %L)', jsonb_build_object('id', :'c', 'on', true)), 'administrators');
select test.throws('a company that is suspended cannot be it', format('select pg_temp.d(''a'', ''admin_do'', ''crew_first'', %L)', jsonb_build_object('id', :'g', 'on', true)), 'Only an active company');
select pg_temp.d('a', 'admin_do', 'crew_first', jsonb_build_object('id', :'c', 'on', true)) is not null;
select app.job_sub_watch() is not null; select app.job_sub_watch() is not null;
select test.eq('the first choice is asked, once', pg_temp.offers(:'j1'), 'Joins Nine assigned open');
select test.eq('at the standard payout', (select payout_cents from app.job_offer where job_id = :'j1'), (select app.sub_default_payout(j) from public.cleanguys_jobs j where id = :'j1'));
update app.job_offer set status = 'declined', decided_at = now() where job_id = :'j1';
select app.job_sub_watch() is not null;
select test.eq('it said no: Dispatch find a company, and it is not asked again', pg_temp.offers(:'j1') || ' / ' || (select count(*) from app.todo where job_id = :'j1' and kind = 'offer_unfilled' and done_at is null), 'Joins Nine assigned declined / 1');
update public.cleanguys_jobs set scheduled_date = :'day'::date + 1 where id = :'j1';
select app.job_sub_watch() is not null;
select test.eq('the job moved: it is asked again', pg_temp.offers(:'j1'), 'Joins Nine assigned declined; Joins Nine assigned open');
-- a person chose somebody else
select pg_temp.job('J-9802', :'day') as j2 \gset
select pg_temp.d('d', 'staff_do', 'job_offer', jsonb_build_object('id', :'j2', 'mode', 'assigned', 'fleet_ids', jsonb_build_array(:'o'))) is not null;
select app.job_sub_watch() is not null;
select test.eq('an offer a person made stays', pg_temp.offers(:'j2'), 'Other Nine assigned open');
update app.job_offer set status = 'accepted' where job_id = :'j2'; update public.cleanguys_jobs set fleet_id = :'o', status = 'scheduled' where id = :'j2';
select app.job_sub_watch() is not null;
select test.eq('and so does the company that has the job', pg_temp.offers(:'j2'), 'Other Nine assigned accepted');
-- it may not do the work
select pg_temp.job('J-9803', :'day', 'Ajax') as j3 \gset
select app.job_sub_watch() is not null;
select test.eq('outside its areas it is not asked', pg_temp.offers(:'j3'), null);
insert into app.crew_time_off (fleet_id, from_day, to_day) values (:'c', :'day'::date + 7, :'day'::date + 8);
select pg_temp.job('J-9804', :'day'::date + 7) as j4 \gset
select app.job_sub_watch() is not null;
select test.eq('nor on a day off', pg_temp.offers(:'j4'), null);
-- a person offered it the job already, and it said no, or lost the job again
select pg_temp.job('J-9806', :'day'::date + 3) as j6 \gset
select pg_temp.d('d', 'staff_do', 'job_offer', jsonb_build_object('id', :'j6', 'mode', 'first_come', 'fleet_ids', jsonb_build_array(:'c', :'o'))) is not null;
select test.eq('two companies that are asked together both get the email', (select count(distinct to_address) from app.notification_outbox where dedupe_key like '%' || :'j6' || '%' and to_address in ('joins-nine@example.test', 'other-nine@example.test')), 2::bigint);
update app.job_offer set status = 'declined', decided_at = now() where job_id = :'j6';
select app.job_sub_watch() is not null;
select test.eq('it said no to a person: the site does not ask again', (select string_agg(o.mode || ' ' || o.status, '; ') from app.job_offer o where o.job_id = :'j6' and o.fleet_id = :'c'), 'first_come declined');
select pg_temp.job('J-9807', :'day') as j7 \gset
update public.cleanguys_jobs set fleet_id = :'c', status = 'scheduled' where id = :'j7';
select pg_temp.d('d', 'staff_do', 'job_offer_withdraw', jsonb_build_object('id', :'j7', 'reason', 'Another crew goes')) is not null;
select app.job_sub_watch() is not null;
select test.eq('a job that was taken back from it is not offered to it', pg_temp.offers(:'j7'), null);
select pg_temp.job('J-9808', :'day') as j8 \gset
select app.job_sub_watch() is not null;
update public.cleanguys_jobs set scheduled_date = :'day'::date + 2 where id = :'j8';
update app.job_offer set status = 'declined', decided_at = now() where job_id = :'j8';
select app.job_sub_watch() is not null;
select test.eq('it said no after the job moved: that is an answer for the new day', pg_temp.offers(:'j8'), 'Joins Nine assigned declined');
-- its papers ran out today, and the watch has not paused it yet
update app.sub_document set expires_on = current_date - 2 where fleet_id = :'c' and kind = 'insurance';
select pg_temp.job('J-9809', :'day') as j9 \gset
select app.first_choice_run() is not null;
select test.eq('without valid papers it is not asked', pg_temp.offers(:'j9'), null);
update public.cleanguys_fleets set status = 'paused', paused_reason = 'quality' where id = :'c';
select pg_temp.job('J-9805', :'day') as j5 \gset
select app.job_sub_watch() is not null;
select test.eq('nor while it is paused', pg_temp.offers(:'j5'), null);
select pg_temp.d('a', 'admin_do', 'crew_first', jsonb_build_object('id', :'o', 'on', true)) is not null;
select test.eq('there is one first choice, and the list shows it', (select string_agg(x ->> 'name', ',') from jsonb_array_elements(pg_temp.d('s', 'staff_read', 'subs')) x where (x ->> 'first_choice')::boolean), 'Other Nine');
select pg_temp.d('a', 'admin_do', 'crew_first', jsonb_build_object('id', :'o', 'on', false)) is not null;
select test.eq('or none', (select count(*) from public.cleanguys_fleets where first_choice), 0::bigint);

-- ---------------------------------------------------------------- supplier prices
select test.throws('Sales does not work with supplier prices', $$select pg_temp.d('s', 'staff_read', 'sourcing')$$, '');
select test.ok('our companies are in the list of suppliers', (select count(*) = 1 from jsonb_array_elements(pg_temp.d('f', 'staff_read', 'sourcing') -> 'suppliers') x where x ->> 'name' = 'Other Nine' and x ->> 'kind' = 'crew'));
select pg_temp.d('d', 'staff_do', 'sourcing_item_save', jsonb_build_object('title', 'Job J-9805', 'work', true, 'requested', true, 'about_kind', 'job', 'about_ref', :'j5')) is not null;
select x ->> 'id' as qi, x #>> '{about,href}' as href from jsonb_array_elements(pg_temp.d('d', 'staff_read', 'sourcing') -> 'items') x where x ->> 'title' = 'Job J-9805' \gset
select test.eq('the bids of a job lead back to the job', :'href', '/staff/jobs/' || :'j5');
select pg_temp.d('d', 'staff_do', 'sourcing_quote_save', jsonb_build_object('item_id', :'qi', 'kind', 'crew', 'ref', :'o', 'unit_price', '140', 'currency', 'CAD', 'asked', '[]'::jsonb)) is not null;
select test.eq('a bid is there, not yet confirmed', (select concat_ws('|', q ->> 'supplier', q ->> 'unit_price', q ->> 'verified') from jsonb_array_elements(pg_temp.d('f', 'staff_read', 'sourcing') -> 'items') x, jsonb_array_elements(x -> 'quotes') q where x ->> 'id' = :'qi'), 'Other Nine|140|false');
set role service_role;
select test.throws('the server role goes through the door only', 'select app.sourcing_door(''sourcing'', ''{}'', null, ''admin'')', 'permission denied');
select test.throws('and reads no table of it', 'select 1 from app.first_choice_ask', 'permission denied');
select test.ok('the tick may run the steps', public.server('crew_steps_tick', '{}') is not null);
reset role;
set role anon;
select test.throws('a browser calls none of it', 'select app.crew_steps_tick()', 'permission denied');
reset role;
