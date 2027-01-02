-- Writing to crew companies we do not know yet (0263): off at first, one message at a time by a person, a reason for each address, a cap per
-- day, and the stop list.
select test.suite('99 supplier outreach');
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:ou' || k), 'email', 'ou' || k || '@example.test', 'name', n, 'role', r)) is not null
  from (values ('a', 'Oda Admin', 'admin'), ('d', 'Ole Dispatch', 'dispatch'), ('f', 'Ora Finance', 'finance'), ('s', 'Oz Sales', 'sales')) x(k, n, r);
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:ou' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.a(p_name text, p jsonb) returns jsonb language sql as $$ select pg_temp.d('a', 'admin_do', p_name, p) $$;
create function pg_temp.set(p_key text, p_value jsonb) returns jsonb language sql as $$ select pg_temp.a('setting_set', jsonb_build_object('key', p_key, 'value', p_value)) $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
create function pg_temp.co(p text, p_kind text default 'crew') returns uuid language sql as $$
  select (pg_temp.d('d', 'staff_do', 'sourcing_supplier_save', jsonb_build_object('kind', p_kind, 'name', 'Outreach ' || p, 'contact_name', 'Kim ' || p, 'contact_email', p || '@example.test')) ->> 'id')::uuid $$;
create function pg_temp.basis(p_id uuid, p_basis text default 'published', p_days integer default 0) returns jsonb language sql as $$
  select pg_temp.a('outreach_basis', jsonb_build_object('id', p_id, 'basis', p_basis, 'source', 'Contact page, https://crew.example.test/contact', 'since', pg_temp.today() - p_days, 'no_refusal', true)) $$;
create function pg_temp.write(p_id uuid) returns jsonb language sql as $$ select pg_temp.a('outreach_save', jsonb_build_object('id', p_id, 'subject', 'Jobs for your crew', 'body', 'We look for a crew like yours. Would you like to talk?')) $$;
create function pg_temp.row(p_id uuid) returns jsonb language sql as $$ select r from jsonb_array_elements(pg_temp.d('a', 'admin_read', 'outreach') -> 'rows') r where r ->> 'id' = p_id::text $$;
create function pg_temp.send(p_id uuid) returns jsonb language plpgsql as $$
declare m jsonb := pg_temp.row(p_id) #> '{messages,0}';
begin return pg_temp.a('outreach_approve', jsonb_build_object('id', m ->> 'id', 'seen', m ->> 'seen')); end $$;
create function pg_temp.mails(p text) returns bigint language sql as $$ select count(*) from app.notification_outbox where template = 'subcontractor_invite' and to_address = p || '@example.test' $$;
create function pg_temp.q(p_call text, p_id uuid) returns text language sql as $$ select format('select pg_temp.%s(%L)', p_call, p_id) $$;

select pg_temp.co('north') as n, pg_temp.co('south') as s, pg_temp.co('east') as e, pg_temp.co('west') as w, pg_temp.co('soap', 'supplies') as soap \gset

-- off, and for an Admin only
select test.throws('off: nothing is written', pg_temp.q('write', :'n'), 'is off');
select pg_temp.set('outreach_on', 'true') is not null;
select pg_temp.set('mailing_address', '""') is not null;
select test.throws('no mailing address: nothing is written', pg_temp.q('write', :'n'), 'mailing address');
select pg_temp.set('mailing_address', '"1 Test Road, Oakville, Ontario"') is not null;
select test.throws(r || ' does not read it', format('select pg_temp.d(%L, ''admin_read'', ''outreach'')', k), 'administrators') from (values ('d', 'Dispatch'), ('f', 'Finance'), ('s', 'Sales')) x(k, r);
select test.throws('Dispatch does not send', $$select pg_temp.d('d', 'admin_do', 'outreach_approve', '{}')$$, 'administrators');
select test.throws('only crew companies', pg_temp.q('write', :'soap'), 'not found');

-- the reason for the address comes first
select test.throws('no reason recorded', pg_temp.q('write', :'n'), 'Record why');
select test.throws('a published address needs its link', format('select pg_temp.a(''outreach_basis'', %L)', jsonb_build_object('id', :'n', 'basis', 'published', 'source', 'Their website', 'since', pg_temp.today(), 'no_refusal', true)), 'Add the link');
select test.throws('and a look at the page', format('select pg_temp.a(''outreach_basis'', %L)', jsonb_build_object('id', :'n', 'basis', 'published', 'source', 'https://crew.example.test', 'since', pg_temp.today())), 'no unsolicited email');
select test.throws('no day in the future', format('select pg_temp.basis(%L, ''given'', -3)', :'n'), 'today or earlier');
select test.throws('no made-up reason', format('select pg_temp.basis(%L, ''because'')', :'n'), 'Choose why');
select pg_temp.basis(:'n') is not null; select pg_temp.basis(:'s', 'inquiry', 200) is not null; select pg_temp.basis(:'e', 'business', 400) is not null;
select test.throws('a question from 200 days ago no longer counts', pg_temp.q('write', :'s'), 'ran out');
select test.eq('work from 400 days ago counts for two years', pg_temp.row(:'e') ->> 'block', null);

-- a draft goes nowhere; a person sends it
select pg_temp.write(:'n') is not null;
select test.eq('a draft is no email', pg_temp.mails('north') || ' ' || (pg_temp.row(:'n') #>> '{messages,0,state}'), '0 draft');
select test.throws('not what was on the screen', format('select pg_temp.a(''outreach_approve'', %L)', jsonb_build_object('id', pg_temp.row(:'n') #>> '{messages,0,id}', 'seen', 'older')), 'changed after you opened');
select pg_temp.send(:'n') is not null;
select test.eq('one email, with the words, the unsubscribe link and the link to apply', (select concat_ws('|', category, vars ->> 'text', unsubscribe_url like 'https://%/api/unsubscribe?t=%', vars ->> 'url' like 'https://%/become-a-subcontractor?from=%', vars ->> 'by') from app.notification_outbox where template = 'subcontractor_invite'), 'marketing|We look for a crew like yours. Would you like to talk?|t|t|Oda Admin');
select test.throws('sent once', pg_temp.q('send', :'n'), 'went out already');
-- pressed at night it waits for the morning, so the test moves it to now
update app.notification_outbox set send_after = now() - interval '2 hours' where template = 'subcontractor_invite' and status = 'queued';
select test.eq('it waits for the next run, other marketing stays off', (select bool_or(r ->> 'template' = 'subcontractor_invite') from jsonb_array_elements(app.outbox_claim(200) -> 'rows') r)::text || app.setting_bool('marketing_on', false), 'truefalse') where (select (value #>> '{}')::boolean from app.settings where key = 'marketing_on') is false;
select test.throws('no second message within the gap', pg_temp.q('write', :'n'), 'Write again from');
-- taken back while it waits
select pg_temp.write(:'e') is not null; select pg_temp.send(:'e') is not null;
select pg_temp.a('outreach_do', jsonb_build_object('do', 'back', 'id', pg_temp.row(:'e') #>> '{messages,0,id}')) is not null;
select test.eq('taken back: a draft again, and the email does not go', (pg_temp.row(:'e') #>> '{messages,0,state}') || ' ' || (select status from app.notification_outbox where template = 'subcontractor_invite' and to_address = 'east@example.test'), 'draft suppressed');

-- the cap
select pg_temp.set('outreach_daily_cap', '1') is not null;
select test.throws('the cap of the day', pg_temp.q('send', :'e'), 'the most in one day');
select pg_temp.set('outreach_daily_cap', '10') is not null;
select pg_temp.send(:'e') is not null;
select test.eq('sent again after it was taken back', pg_temp.mails('east'), 2::bigint);
select test.throws('a cap is a number', $$select pg_temp.set('outreach_daily_cap', '"lots"')$$, 'whole number from 0 to 50');

-- sent, answered, applied
update app.notification_outbox set status = 'sent', sent_at = now() where template = 'subcontractor_invite' and status = 'queued';
select test.eq('it went out', pg_temp.row(:'n') #>> '{messages,0,state}', 'sent');
select test.throws('too late to take it back', format('select pg_temp.a(''outreach_do'', %L)', jsonb_build_object('do', 'back', 'id', pg_temp.row(:'n') #>> '{messages,0,id}')), 'went out already');
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, status) values ('<ou1@example.test>', 'north@example.test', 'hello@example.test', 'Re: Jobs for your crew', 'Sounds good, call me.', now(), 'waiting');
select test.eq('an email back is the answer', concat_ws('|', pg_temp.row(:'n') #>> '{messages,0,state}', pg_temp.row(:'n') #>> '{messages,0,answer}'), 'answered|By email: Re: Jobs for your crew');
select test.throws('who answered gets no more of these', pg_temp.q('write', :'n'), 'answered');
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, status) values ('<ou2@example.test>', 'east@example.test', 'hello@example.test', 'Re: Jobs', 'Please stop writing to us.', now(), 'waiting');
select test.eq('"stop" in the answer: the address is on the stop list', (pg_temp.row(:'e') ->> 'stopped') || (select count(*) from app.contact_consent where email = 'east@example.test' and status = 'withdrawn'), 'true1');
select public.server('sub_apply', jsonb_build_object('company', 'North Crew', 'contact', 'Kim North', 'email', 'office-north@example.test', 'phone', '416 555 0150', 'services', '["gutter-cleaning"]'::jsonb, 'areas', '["oakville"]'::jsonb,
  'from', (select link from app.outreach where supplier_id = :'n'))) is not null;
select test.eq('applied with the link of the message, from another address', concat_ws('|', pg_temp.row(:'n') #>> '{messages,0,state}', (select referred_by from public.cleanguys_fleets where owner_email = 'office-north@example.test'), (pg_temp.row(:'n') ->> 'ours') = (select id::text from public.cleanguys_fleets where owner_email = 'office-north@example.test')), 'applied|Invited by Oda Admin|t');
select test.eq('the pay terms suggest who brought it', pg_temp.d('a', 'staff_read', 'sub', jsonb_build_object('id', (select id from public.cleanguys_fleets where owner_email = 'office-north@example.test'))) #>> '{pay_terms,suggested}', test.id('staff:oua')::text);

-- the stop list
select pg_temp.basis(:'w', 'given') is not null; select pg_temp.write(:'w') is not null; select pg_temp.send(:'w') is not null;
select public.server('unsubscribe', jsonb_build_object('token', (select split_part(unsubscribe_url, 't=', 2) from app.notification_outbox where template = 'subcontractor_invite' and to_address = 'west@example.test'))) is not null;
select test.eq('one tap in the email: the one that waits does not go either', (pg_temp.row(:'w') ->> 'stopped') || ' ' || (select status from app.notification_outbox where template = 'subcontractor_invite' and to_address = 'west@example.test'), 'true suppressed');
select pg_temp.co('phone') as ph \gset
select pg_temp.basis(:'ph', 'given') is not null; select pg_temp.write(:'ph') is not null;
select pg_temp.a('outreach_do', jsonb_build_object('do', 'stop', 'id', :'ph')) is not null;
select test.eq('asked by phone: stopped, and the draft is gone', (pg_temp.row(:'ph') ->> 'stopped') || jsonb_array_length(pg_temp.row(:'ph') -> 'messages'), 'true0');
select test.throws('no message to a stopped address', pg_temp.q('write', :'ph'), 'asked us to stop');
-- switched off while one waits: it does not go
select pg_temp.co('late') as l \gset
select pg_temp.basis(:'l', 'given') is not null; select pg_temp.write(:'l') is not null; select pg_temp.send(:'l') is not null;
select pg_temp.set('outreach_on', 'false') is not null;
select test.eq('off: what waits stays', (select count(*) from jsonb_array_elements(app.outbox_claim(200) -> 'rows') r where r ->> 'template' = 'subcontractor_invite'), 0::bigint);
select pg_temp.set('mailing_address', '""') is not null;
