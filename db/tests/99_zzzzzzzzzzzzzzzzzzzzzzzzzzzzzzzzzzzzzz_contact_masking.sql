-- 0246: who reads a phone number is decided in the database, for every list, page, search, export and the app alike.
select test.suite('phone numbers covered by role');
\ir _jobs.psql
create function pg_temp.dv(p_who text, p_call text, p_name text, p jsonb default '{}') returns text language plpgsql as $$ begin return coalesce(public.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p)::text, 'null'); exception when others then return sqlerrm; end $$;
create function pg_temp.level(p_role text, p_to text) returns void language sql as $$ update app.settings set value = to_jsonb(p_to) where key = 'contacts_' || p_role $$;
create temp table m as select pg_temp.booked('cm1@example.test', 10) job, pg_temp.company('cmc') crew;
alter table m add client uuid; alter table m add lead uuid; alter table m add partner uuid; alter table m add chat uuid; alter table m add thread uuid;
update m set client = (select customer_id from public.cleanguys_jobs where id = m.job) where true;
update public.cleanguys_customers set phone = '+14165550177' where id = (select client from m);
update public.cleanguys_jobs set fleet_id = (select crew from m), status = 'assigned', alt_contact_name = 'Test Neighbour', alt_contact_phone = '+14165550178' where id = (select job from m);
update public.cleanguys_fleets set phone = '+14165550179' where id = (select crew from m);
with l as (insert into app.lead (name, email, phone, source, message) values ('Masked Lead', 'cm2@example.test', '+14165550180', 'form', 'Please ring me at (416) 555-0181 after five') returning id) update m set lead = l.id from l where true;
with r as (insert into app.referral_partner (name, kind, email, phone, code) values ('Test Partner', 'realtor', 'cm3@example.test', '+14165550182', 'CMTEST') returning id) update m set partner = r.id from r where true;
with c as (insert into app.chat_conversation (name, phone) values ('Chat Person', '+14165550183') returning id) update m set chat = c.id from c where true;
with t as (insert into app.phone_thread (phone) values ('+14165550184') returning id) update m set thread = t.id from t where true;
insert into app.phone_message (id, thread_id, direction, body, at) select 'cm-text-1', thread, 'in', 'Call my wife on 416-555-0185', now() - interval '1 hour' from m;

-- ---- the three settings
select test.eq('Sales and Dispatch read numbers, Finance presses', (select string_agg(key || '=' || (value #>> '{}'), ' ' order by key) from app.settings where key like 'contacts\_%'), 'contacts_dispatch=full contacts_finance=press contacts_sales=full');
select test.ok('an Admin reads them always', app.contact_level('admin') = 'full');
select test.eq('a role nobody decided about presses', app.contact_level('another'), 'press');
select test.ok('only three words fit', pg_temp.dv('ja', 'admin_do', 'setting_set', '{"key": "contacts_sales", "value": "some"}') like '%Write full, press or hidden.%');
select test.ok('only an Admin changes them', pg_temp.dv('jf', 'admin_do', 'setting_set', '{"key": "contacts_finance", "value": "full"}') = 'This is for administrators.');

-- ---- what a covered number looks like
select test.eq('press keeps the last four', app.contact_cover('+14165550177', 'press'), '••• ••• 0177');
select test.eq('hidden keeps nothing', app.contact_cover('(416) 555-0177', 'hidden'), '•••');
select test.eq('our own number stays', app.contact_cover(app.setting_text('support_phone'), 'hidden'), app.setting_text('support_phone'));
select test.eq('inside words, in each way people write one', app.contact_cover_text('A 416-555-0177, B (416) 555-0178, C +14165550179, D 1 416 555 0180, E 4165550181.', 'press'),
  'A ••• ••• 0177, B ••• ••• 0178, C ••• ••• 0179, D ••• ••• 0180, E ••• ••• 0181.');
select test.eq('a date, a price, a postal code and an id stay', app.contact_covered('{"at": "2027-01-02T10:00:00.123456+00:00", "id": "41655501-7741-4655-8017-416555017741", "m": "$1,234.56 on 2027-03-04, L1Z 1A1", "url": "/staff/jobs?q=4165550177", "n": 4165550177}', 'hidden'),
  '{"at": "2027-01-02T10:00:00.123456+00:00", "id": "41655501-7741-4655-8017-416555017741", "m": "$1,234.56 on 2027-03-04, L1Z 1A1", "url": "/staff/jobs?q=4165550177", "n": 4165550177}'::jsonb);

-- ---- lists and pages
select test.ok('Sales reads the lead in full', pg_temp.dv('js', 'staff_read', 'lead', jsonb_build_object('id', lead)) like '%+14165550180%') from m;
select test.ok('Dispatch reads the job in full', pg_temp.dv('jd', 'staff_read', 'job', jsonb_build_object('id', job)) like '%+14165550177%') from m;
select test.ok('Finance reads the job with the number covered', x like '%••• ••• 0177%' and x like '%••• ••• 0178%' and x !~ '416555017') from m, lateral (select pg_temp.dv('jf', 'staff_read', 'job', jsonb_build_object('id', job)) x) z;
select test.ok('and the crew company', x like '%••• ••• 0179%' and x !~ '4165550179') from m, lateral (select pg_temp.dv('jf', 'staff_read', 'sub', jsonb_build_object('id', crew)) x) z;
select test.ok('and the referral partner', x like '%••• ••• 0182%' and x !~ '4165550182') from m, lateral (select pg_temp.dv('jf', 'staff_read', 'referrals', jsonb_build_object('id', partner)) x) z;
select pg_temp.level('sales', 'press'), pg_temp.level('dispatch', 'hidden');
select test.ok('Sales on press: the lead, and a number in the words of the lead', x like '%••• ••• 0180%' and x like '%ring me at ••• ••• 0181 after%' and x !~ '(416|555-?)018') from m, lateral (select pg_temp.dv('js', 'staff_read', 'lead', jsonb_build_object('id', lead)) x) z;
select test.ok('the list of leads too', x ~ 'Masked Lead' and x !~ '4165550180') from (select pg_temp.dv('js', 'staff_read', 'leads') x) z;
select test.ok('Dispatch on hidden: the job shows no digit of it', x like '%•••%' and x !~ '(4165550177|••• 0177)') from m, lateral (select pg_temp.dv('jd', 'staff_read', 'job', jsonb_build_object('id', job)) x) z;
select test.ok('unanswered texts: neither the number nor the one written in the text', x like '%my wife on •••%' and regexp_replace(x, '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|\d{4}-\d\d-\d\dT[0-9:.]+', '', 'g') !~ '0184|0185') from (select pg_temp.dv('jd', 'staff_read', 'unanswered') x) z; -- an id or a moment can hold those four digits by chance

-- ---- the inbox, and the live chat that has its own calls
select test.ok('the conversation is covered', x !~ '0184|0185' and x like '%•••%') from m, lateral (select pg_temp.dv('jd', 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', 'text:' || thread)) x) z;
select test.ok('the live chat list is covered', x ~ 'Chat Person' and x !~ '0183') from (select public.server('kit_chat_inbox', jsonb_build_object('p_by', test.id('staff:jd')))::text x) z;
select test.ok('and read in full by an Admin', public.server('kit_chat_inbox', jsonb_build_object('p_by', test.id('staff:ja')))::text like '%+14165550183%');

-- ---- a search cannot find a number out digit by digit
select test.ok('four digits find nothing for Sales', pg_temp.dv('js', 'staff_read', 'search', '{"q": "0180"}') !~ 'Masked Lead');
select test.ok('the whole number does', pg_temp.dv('js', 'staff_read', 'search', '{"q": "4165550180"}') ~ 'Masked Lead');
select test.ok('an Admin still searches by four', pg_temp.dv('ja', 'staff_read', 'search', '{"q": "0180"}') ~ 'Masked Lead');
select test.ok('the list of jobs the same', pg_temp.dv('jd', 'staff_read', 'jobs', '{"q": "50177"}') = '[]' and pg_temp.dv('ja', 'staff_read', 'jobs', '{"q": "50177"}') ~ 'Test Client');
select test.ok('and the inbox', pg_temp.dv('jd', 'staff_read', 'inbox', '{"what": "find", "q": "50177"}') !~ 'cm1@example.test' and pg_temp.dv('ja', 'staff_read', 'inbox', '{"what": "find", "q": "50177"}') ~ 'cm1@example.test');

select test.ok('nor the list of the inbox by a part of it', pg_temp.dv('jd', 'staff_read', 'inbox', jsonb_build_object('what', 'list', 'q', q)) !~ ('text:' || thread)) from m, unnest(array['0184', '50184', '0185', '555-0185']) q;
select test.ok('a whole number and the other words are found', pg_temp.dv('jd', 'staff_read', 'inbox', '{"what": "list", "q": "416 555 0184"}') ~ ('text:' || thread) and pg_temp.dv('jd', 'staff_read', 'inbox', '{"what": "list", "q": "my wife"}') ~ ('text:' || thread)) from m;
select test.ok('an Admin finds the conversation by four digits', pg_temp.dv('ja', 'staff_read', 'inbox', '{"what": "list", "q": "0184"}') ~ ('text:' || thread)) from m;
select test.eq('every search by phone asks how many digits it needs', (select string_agg(p.proname, ', ' order by p.proname) from pg_proc p where p.pronamespace in ('app'::regnamespace, 'public'::regnamespace) and p.proname not in ('desk_read', 'account_merges')   -- these two are for an Admin
    and exists (select 1 from regexp_split_to_table(p.prosrc, E'\n') l where l ~* 'phone' and l ~* '(\mlike ''%'' \|\||\mlike q\.|position\()') and p.prosrc !~ 'phone_digits_min|contact_cover'), null);

-- ---- a company that a finder handed over, and a booked call (0252, 0257)
with l as (insert into app.crew_lead (partner_id, company, contact, phone, fee_cents) select partner, 'Masked Crew', 'Pat Masked', '+14165550186', 10000 from m returning id) select set_config('cm.crew_lead', id::text, false) from l;
select test.eq('Sales shows its number', pg_temp.dv('js', 'staff_do', 'contact_show', jsonb_build_object('kind', 'crew_lead', 'id', current_setting('cm.crew_lead')))::jsonb #>> '{numbers,0,phone}', '+14165550186');
select test.eq('Dispatch calls it', pg_temp.dv('jd', 'staff_do', 'contact_call', jsonb_build_object('kind', 'crew_lead', 'id', current_setting('cm.crew_lead')))::jsonb ->> 'name', 'Masked Crew');
select test.eq('Finance does neither', pg_temp.dv('jf', 'staff_do', 'contact_show', jsonb_build_object('kind', 'crew_lead', 'id', current_setting('cm.crew_lead'))), 'Your role does not include this.');
select test.eq('the log names the company', app.audit_about('crew_lead:' || current_setting('cm.crew_lead')), 'Masked Crew');
with k as (insert into app.meeting_link (lead_id) select lead from m returning id), c as (insert into app.meeting (link_id, staff_id, starts_at, ends_at, phone) select id, test.id('staff:js'), now() + interval '2 days', now() + interval '2 days 15 minutes', '+14165550187' from k returning id) select set_config('cm.meeting', id::text, false) from c;
select test.eq('a booked call of a lead: Sales', pg_temp.dv('js', 'staff_do', 'contact_call', jsonb_build_object('kind', 'meeting', 'id', current_setting('cm.meeting')))::jsonb ->> 'phone', '+14165550187');
select test.eq('not Dispatch, who have no leads', pg_temp.dv('jd', 'staff_do', 'contact_call', jsonb_build_object('kind', 'meeting', 'id', current_setting('cm.meeting'))), 'That was not found.');
delete from app.meeting where id = current_setting('cm.meeting')::uuid;

-- ---- the press that shows one
select test.eq('Sales shows the lead''s number', pg_temp.dv('js', 'staff_do', 'contact_show', jsonb_build_object('kind', 'lead', 'id', lead))::jsonb #>> '{numbers,0,phone}', '+14165550180') from m;
select test.eq('the log has who and whose, never the number', (select a.actor || '|' || a.subject || '|' || (a.detail::text ~ '0180') from app.audit_log a where action = 'phone_number.shown' order by a.id desc limit 1), test.id('staff:js') || '|lead:' || lead || '|false') from m;
select test.eq('one press, one line', (select count(*) from app.audit_log where action like '%contact_show%' or action = 'phone_number.shown' and subject not like 'crew\_lead:%'), 1::bigint);
select test.eq('a job shows both people', jsonb_array_length(pg_temp.dv('jf', 'staff_do', 'contact_show', jsonb_build_object('kind', 'job', 'id', job))::jsonb -> 'numbers'), 2) from m;
select test.eq('hidden has no press', pg_temp.dv('jd', 'staff_do', 'contact_show', jsonb_build_object('kind', 'job', 'id', job)), 'Your role does not show phone numbers. Use the Call button, or ask an Admin.') from m;
select test.eq('Finance has no leads', pg_temp.dv('jf', 'staff_do', 'contact_show', jsonb_build_object('kind', 'lead', 'id', lead)), 'Your role does not include this.') from m;
select test.eq('nor Dispatch partners', pg_temp.dv('jd', 'staff_do', 'contact_call', jsonb_build_object('kind', 'partner', 'id', partner)), 'Your role does not include this.') from m;
select test.eq('nothing that is not there', pg_temp.dv('js', 'staff_do', 'contact_show', jsonb_build_object('kind', 'client', 'id', gen_random_uuid())), 'That was not found.');
select test.eq('nor another kind', pg_temp.dv('js', 'staff_do', 'contact_show', jsonb_build_object('kind', 'staff', 'id', test.id('staff:ja'))), 'Choose whose number.');

-- ---- the call, at every level
select test.eq('Dispatch on hidden still calls: the server gets the number', pg_temp.dv('jd', 'staff_do', 'contact_call', jsonb_build_object('kind', 'job', 'id', job, 'n', '1'))::jsonb ->> 'phone', '+14165550178') from m;
select test.eq('and it is in the log', (select a.subject from app.audit_log a where action = 'call.started' order by a.id desc limit 1), 'job:' || job) from m;
select test.eq('there is no third number', pg_temp.dv('jd', 'staff_do', 'contact_call', jsonb_build_object('kind', 'job', 'id', job, 'n', '2')), 'There is no phone number to call.') from m;
select test.eq('a lead is called by who took it', pg_temp.dv('js', 'staff_do', 'contact_call', jsonb_build_object('kind', 'lead', 'id', lead)), 'Take the lead first, then call.') from m;

-- ---- nothing saves the cover over the number
select test.ok('a form with a covered number is refused', pg_temp.dv('js', 'staff_do', 'lead_email', '{"body": "Is it still ••• ••• 0180?"}') like 'A covered phone number cannot be saved.%');
select test.eq('the next call starts clean', coalesce(current_setting('app.contact_cover', true), ''), '');
