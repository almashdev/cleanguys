-- 0257 Booked calls: off until hours are set, no double booking, move and cancel, who sees what, invites, reminders, the people who leave.
set timezone to 'America/Toronto';
select test.suite('booked calls');
\ir _jobs.psql
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:js2'), 'email', 'js2@example.test', 'name', 'Max Sales', 'role', 'sales'));
create function pg_temp.say(p_who text, p_call text, p_name text, p jsonb) returns text language plpgsql as $$ begin return pg_temp.d(p_who, p_call, p_name, p)::text; exception when others then return sqlerrm; end $$;
create function pg_temp.srv(p_name text, p jsonb) returns text language plpgsql as $$ begin return public.server(p_name, p)::text; exception when others then return sqlerrm; end $$;
create function pg_temp.ask(p_email text) returns jsonb language sql as $$ select public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', p_email, 'name', 'Cal Heron', 'city', 'Ajax')) $$;
create function pg_temp.lead(p_email text) returns uuid language sql as $$ select id from app.lead where email = p_email order by created_at desc limit 1 $$;
create function pg_temp.vars(p_to text, p_code text) returns jsonb language sql as $$ select vars from app.notification_outbox where to_address = p_to and template = p_code order by created_at desc limit 1 $$;
create function pg_temp.tok(p_email text) returns text language sql as $$ select k.token::text from app.meeting_link k where k.lead_id = pg_temp.lead(p_email) or k.fleet_id = (select id from public.cleanguys_fleets where owner_email = p_email) $$;
create function pg_temp.page(p_email text) returns jsonb language sql as $$ select public.server('meeting_page', jsonb_build_object('token', pg_temp.tok(p_email))) $$;
-- the n-th time of the second open day (all its times are ahead of the notice)
create function pg_temp.at(p_email text, n integer) returns text language sql as $$ select pg_temp.page(p_email) #>> array['days', '1', 'times', n::text, 'at'] $$;
create function pg_temp.book(p_email text, p_at text, p_phone text default '905 555 0161') returns text language sql as $$ select pg_temp.srv('meeting_book', jsonb_build_object('token', pg_temp.tok(p_email), 'at', p_at, 'phone', p_phone, 'topic', 'The back gate')) $$;
create function pg_temp.call(p_email text) returns app.meeting language sql as $$ select m from app.meeting m join app.meeting_link k on k.id = m.link_id where k.token::text = pg_temp.tok(p_email) order by m.created_at desc limit 1 $$;
create function pg_temp.hours(p_who text, p_takes text, p_from text, p_to text) returns jsonb language sql as $$ select jsonb_build_object('staff_id', test.id('staff:' || p_who), 'takes', p_takes, 'hours', (select jsonb_object_agg(d::text, jsonb_build_array(p_from, p_to)) from generate_series(0, 6) d)) $$;
create function pg_temp.cal(p_to text) returns text language sql as $$ select coalesce(string_agg(calendar ->> 'method' || (calendar ->> 'seq'), ' ' order by (calendar ->> 'seq')::int, created_at, calendar ->> 'method' desc), '') from app.notification_outbox where to_address = p_to and calendar ->> 'uid' like 'call-%' $$;

-- another file leaves this address as one that bounces
delete from app.email_suppression where address in ('js@example.test', 'js2@example.test', 'jd@example.test', 'ja@example.test');

-- ---- off until hours are set
select pg_temp.ask('mt-ann@example.test');
select test.eq('no hours: no link in the email and no card', (pg_temp.vars('mt-ann@example.test', 'client_request_received') ? 'call_url')::text || (select count(*) from app.meeting_link), 'false0');
select test.eq('no hours: staff cannot send a link', pg_temp.say('js', 'staff_do', 'meeting', jsonb_build_object('do', 'invite', 'lead_id', pg_temp.lead('mt-ann@example.test'))), 'No call can be booked here. An Admin sets the hours on Schedule, and a closed lead or a company that has joined gets no link.');
select test.throws('Sales cannot set hours', $$select pg_temp.d('js', 'admin_do', 'meeting_hours_save', pg_temp.hours('js', 'lead', '09:00', '10:00'))$$, '');
select test.throws('Finance does not see the calls', $$select pg_temp.d('jf', 'staff_read', 'meetings')$$, '');
select test.eq('an end before the start is refused by its day', pg_temp.say('ja', 'admin_do', 'meeting_hours_save', pg_temp.hours('js', 'lead', '10:00', '09:00')), 'Check Sunday: give a start and an end, and the end comes after the start.');
select test.eq('Sales cannot open a company, so they take no calls of one', pg_temp.say('ja', 'admin_do', 'meeting_hours_save', pg_temp.hours('js', 'both', '09:00', '10:00')), 'Sales take calls from clients only.');
select pg_temp.d('ja', 'admin_do', 'meeting_hours_save', pg_temp.hours('js', 'lead', '09:00', '10:00'));
select pg_temp.d('ja', 'admin_do', 'meeting_hours_save', pg_temp.hours('jd', 'crew', '13:00', '14:00'));
select test.ok('the change is in the log', exists (select 1 from app.audit_log where action = 'meeting.hours' and subject = test.id('staff:js')::text));

-- ---- a lead books
create temp table r as select pg_temp.ask('mt-bob@example.test') as j;
select pg_temp.ask('mt-cyd@example.test');
select test.eq('the email carries the link', pg_temp.vars('mt-bob@example.test', 'client_request_received') ->> 'call_url' like '%/call/' || pg_temp.tok('mt-bob@example.test'), true);
select test.eq('four calls of 15 minutes in an hour', (select string_agg(t ->> 'label', ', ') from jsonb_array_elements(pg_temp.page('mt-bob@example.test') #> '{days,1,times}') t), '9:00 a.m., 9:15 a.m., 9:30 a.m., 9:45 a.m.');
select test.ok('nothing inside the notice, nothing past the last day', (select min((t ->> 'at')::timestamptz) >= now() + interval '4 hours' and max((t ->> 'at')::timestamptz) < now() + interval '15 days' from jsonb_array_elements(pg_temp.page('mt-bob@example.test') -> 'days') d, jsonb_array_elements(d -> 'times') t));
select test.eq('no number: it is asked', pg_temp.book('mt-bob@example.test', pg_temp.at('mt-bob@example.test', 1), ''), 'Write the phone number we call, with the area code.');
select test.eq('a time that is not on the list', pg_temp.book('mt-bob@example.test', (now() + interval '5 minutes')::text), 'Choose a time.');
select test.eq('a real time that is not on the list', pg_temp.book('mt-bob@example.test', to_char(now() + interval '2 minutes', 'YYYY-MM-DD"T"HH24:MI:SSOF')), 'That time is not available any more. Choose another one.');
create temp table t as select pg_temp.at('mt-bob@example.test', 1) as one, pg_temp.at('mt-bob@example.test', 2) as two;
select test.ok('it is booked', pg_temp.book('mt-bob@example.test', (select one from t)) like '%"ok": true%');
select test.eq('the lead has its number and its person', (select phone || owner_id from app.lead where id = pg_temp.lead('mt-bob@example.test')), '+19055550161' || test.id('staff:js'));
select test.eq('the time is gone for the next person', (select string_agg(t ->> 'label', ', ') from jsonb_array_elements(pg_temp.page('mt-cyd@example.test') #> '{days,1,times}') t), '9:00 a.m., 9:30 a.m., 9:45 a.m.');
select test.eq('and cannot be booked twice', pg_temp.book('mt-cyd@example.test', (select one from t)), 'That time is not available any more. Choose another one.');
select test.throws('not even by a row written straight into the table', $$insert into app.meeting (link_id, staff_id, starts_at, ends_at, phone) select k.id, test.id('staff:js'), (select one::timestamptz + interval '10 minutes' from t), (select one::timestamptz + interval '20 minutes' from t), '+19055550161' from app.meeting_link k where k.token::text = pg_temp.tok('mt-cyd@example.test')$$, 'just taken');
select test.eq('a To do for the person who calls', (select assignee || kind || (due_at = (select one::timestamptz from t))::text from app.todo where lead_id = pg_temp.lead('mt-bob@example.test') and source like 'meeting:%' and done_at is null), test.id('staff:js') || 'calltrue');
select test.eq('both get the invite', pg_temp.cal('mt-bob@example.test') || ' ' || pg_temp.cal('js@example.test'), 'REQUEST0 REQUEST0');
select test.eq('pressed twice: one call, no second email', pg_temp.book('mt-bob@example.test', (select one from t)) like '%ok%' and (select count(*) = 1 from app.notification_outbox where template = 'client_call_booked' and to_address = 'mt-bob@example.test'), true);
select test.ok('the link alone shows no name of theirs but the first, and four digits', pg_temp.page('mt-bob@example.test')::text !~ 'Heron|9055550161|mt-bob' and pg_temp.page('mt-bob@example.test') #>> '{call,phone_end}' = '0161');
select test.eq('a wrong link', pg_temp.srv('meeting_book', jsonb_build_object('token', gen_random_uuid(), 'at', (select one from t))) || coalesce(pg_temp.srv('meeting_page', '{"token":"x"}'), ' null'), 'This link does not work any more. Call us or write to us. null');
select test.eq('their request page opens it', public.server('my_request', jsonb_build_object('token', (select j ->> 'token' from r))) #>> '{call,url}', '/call/' || pg_temp.tok('mt-bob@example.test'));
select pg_temp.ask('mt-bob@example.test');
select test.eq('a second request with the same address shows nothing of the first', public.server('my_request', jsonb_build_object('token', (select j ->> 'token' from r))) -> 'call', 'null'::jsonb);

-- ---- who sees it
create function pg_temp.seen(p_who text) returns text language sql as $$ select coalesce((select string_agg(c ->> 'who', ',') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'meetings', jsonb_build_object('from', ((select one::timestamptz from t) at time zone 'America/Toronto')::date)) -> 'calls') c), '') $$;
select test.eq('its seller and an Admin, not a colleague or Dispatch', pg_temp.seen('js') || '/' || pg_temp.seen('ja') || '/' || pg_temp.seen('js2') || '/' || pg_temp.seen('jd'), 'Cal Heron/Cal Heron//');
select test.eq('a colleague cannot cancel it', pg_temp.say('js2', 'staff_do', 'meeting', jsonb_build_object('do', 'cancel', 'id', (pg_temp.call('mt-bob@example.test')).id, 'reason', 'Not mine')), 'That call was not found.');
select test.eq('the lead page shows it', pg_temp.d('js', 'staff_read', 'lead', jsonb_build_object('id', pg_temp.lead('mt-bob@example.test'))) #>> '{meeting,call,start}', '09:15');

-- ---- move and cancel
select pg_temp.book('mt-bob@example.test', (select two from t), '');
select test.eq('a move is the same event, higher', pg_temp.cal('mt-bob@example.test') || ' ' || pg_temp.cal('js@example.test'), 'REQUEST0 REQUEST1 REQUEST0 REQUEST1');
select test.eq('the To do moved, there is one', (select count(*) || (max(due_at) = (select two::timestamptz from t))::text from app.todo where source = 'meeting:' || (pg_temp.call('mt-bob@example.test')).id), '1true');
select test.eq('the old time is open again', pg_temp.at('mt-cyd@example.test', 1)::timestamptz, (select one::timestamptz from t));
select test.eq('staff give a reason', pg_temp.say('js', 'staff_do', 'meeting', jsonb_build_object('do', 'cancel', 'id', (pg_temp.call('mt-bob@example.test')).id)), 'Write the reason. They read it in the email.');
select test.eq('a call that is ahead is not done', pg_temp.say('js', 'staff_do', 'meeting', jsonb_build_object('do', 'done', 'id', (pg_temp.call('mt-bob@example.test')).id)), 'The call has not started. Move it or cancel it.');
select pg_temp.d('js', 'staff_do', 'meeting', jsonb_build_object('do', 'move', 'id', (pg_temp.call('mt-bob@example.test')).id, 'at', (select one from t)));
select pg_temp.srv('meeting_cancel', jsonb_build_object('token', pg_temp.tok('mt-bob@example.test')));
select test.eq('cancelled for both', pg_temp.cal('mt-bob@example.test') || ' / ' || pg_temp.cal('js@example.test'), 'REQUEST0 REQUEST1 REQUEST2 CANCEL3 / REQUEST0 REQUEST1 REQUEST2 CANCEL3');
select test.eq('the To do is closed', (select count(*) from app.todo where source like 'meeting:%' and done_at is null), 0::bigint);
select test.eq('there is nothing more to cancel', pg_temp.srv('meeting_cancel', jsonb_build_object('token', pg_temp.tok('mt-bob@example.test'))), 'There is no call to cancel.');
select test.ok('and it can be booked again', pg_temp.book('mt-bob@example.test', (select one from t)) like '%"ok": true%');

-- ---- the reminder, once; the answer after the call
update app.meeting set created_at = created_at - interval '3 days' where status = 'cancelled';
update app.meeting set starts_at = now() + interval '30 minutes', ends_at = now() + interval '45 minutes', created_at = now() - interval '1 day' where id = (pg_temp.call('mt-bob@example.test')).id;
select test.eq('reminded once', (public.server('job_meetings', '{}') ->> 'reminded') || (public.server('job_meetings', '{}') ->> 'reminded'), '10');
select test.eq('both of them', (select string_agg(to_address, ' ' order by to_address) from app.notification_outbox where template like '%call\_reminder'), 'js@example.test mt-bob@example.test');
update app.meeting set starts_at = now() - interval '30 minutes', ends_at = now() - interval '15 minutes' where id = (pg_temp.call('mt-bob@example.test')).id;
select pg_temp.d('js', 'staff_do', 'meeting', jsonb_build_object('do', 'done', 'id', (pg_temp.call('mt-bob@example.test')).id));
select test.eq('we talked: the lead is contacted', (select status from app.lead where id = pg_temp.lead('mt-bob@example.test')), 'contacted');

-- ---- a day off; another owner; somebody who leaves; spam
select pg_temp.book('mt-cyd@example.test', (select one from t));
select pg_temp.d('ja', 'admin_do', 'meeting_hours_save', pg_temp.hours('js', 'lead', '09:00', '10:00') || jsonb_build_object('off', jsonb_build_array(((select one::timestamptz from t) at time zone 'America/Toronto')::date)));
select test.eq('a day off is not offered', (select count(*) from jsonb_array_elements(pg_temp.page('mt-bob@example.test') -> 'days') d where (d ->> 'day')::date = ((select one::timestamptz from t) at time zone 'America/Toronto')::date), 0::bigint);
update app.lead set owner_id = test.id('staff:js2') where id = pg_temp.lead('mt-cyd@example.test');
select test.eq('another owner takes the call along', (pg_temp.call('mt-cyd@example.test')).staff_id::text || ' ' || pg_temp.cal('js2@example.test'), test.id('staff:js2') || ' REQUEST1');
select pg_temp.d('ja', 'admin_do', 'meeting_hours_save', pg_temp.hours('js', 'lead', '09:00', '10:00'));
update app.staff set active = false where id = test.id('staff:js2');
select public.server('job_meetings', '{}');
select test.eq('somebody left: a colleague with those hours has it', (pg_temp.call('mt-cyd@example.test')).staff_id, test.id('staff:js'));
update app.staff set active = true where id = test.id('staff:js2');
create temp table n as select count(*) c from app.notification_outbox where to_address = 'mt-cyd@example.test';
update app.lead set status = 'spam' where id = pg_temp.lead('mt-cyd@example.test');
select test.eq('spam: cancelled, and nobody is written to', (pg_temp.call('mt-cyd@example.test')).status || (select count(*) - (select c from n) from app.notification_outbox where to_address = 'mt-cyd@example.test'), 'cancelled0');
select test.eq('and the link is closed', pg_temp.page('mt-cyd@example.test') ->> 'open', 'false');

-- ---- a company that is joining
select public.server('sub_apply', '{"company":"Crew Mt","contact":"Pat Mt","email":"mt-crew@example.test","phone":"416 555 0150","services":["gutter-cleaning"],"areas":["ajax"]}');
select test.eq('the application email carries the link', pg_temp.vars('mt-crew@example.test', 'subcontractor_application_received') ->> 'call_url' like '%/call/' || pg_temp.tok('mt-crew@example.test'), true);
select test.ok('a company books with Dispatch, on the number we have', pg_temp.book('mt-crew@example.test', pg_temp.at('mt-crew@example.test', 0), '') like '%ok%' and (pg_temp.call('mt-crew@example.test')).staff_id = test.id('staff:jd') and (pg_temp.call('mt-crew@example.test')).phone = '+14165550150');
select test.eq('with its notice on their page and the invite', (select count(*) from app.sub_notice where code like 'subcontractor_call_booked%') || pg_temp.cal('mt-crew@example.test') || pg_temp.cal('jd@example.test'), '1REQUEST0REQUEST0');
select test.eq('Dispatch see the company, not Sales', pg_temp.d('jd', 'staff_read', 'sub', jsonb_build_object('id', (select id from public.cleanguys_fleets where owner_email = 'mt-crew@example.test'))) #>> '{meeting,call,who}', 'Crew Mt');
select test.ok('Sales cannot send it the link', pg_temp.say('js', 'staff_do', 'meeting', jsonb_build_object('do', 'invite', 'fleet_id', (select id from public.cleanguys_fleets where owner_email = 'mt-crew@example.test'))) not like '%ok%');
select pg_temp.d('jd', 'staff_do', 'sub_decide', jsonb_build_object('id', (select id from public.cleanguys_fleets where owner_email = 'mt-crew@example.test'), 'approve', false, 'reason', 'Outside our area for now.'));
select test.eq('declined: the call is cancelled and they know', (pg_temp.call('mt-crew@example.test')).status || pg_temp.cal('mt-crew@example.test'), 'cancelledREQUEST0 CANCEL1');

-- ---- a company that is suspended: it is no application any more, and it can book nothing
select public.server('sub_apply', '{"company":"Crew Sus","contact":"Sid Sus","email":"mt-sus@example.test","phone":"416 555 0151","services":["gutter-cleaning"],"areas":["ajax"]}');
select pg_temp.book('mt-sus@example.test', pg_temp.at('mt-sus@example.test', 0), '');
update public.cleanguys_fleets set status = 'suspended' where owner_email = 'mt-sus@example.test';
select test.eq('suspended: cancelled by us, no word of an application, no link', (select (v ->> 'by_us') || coalesce(v ->> 'reason', ' none') || (v ? 'call_url')::text from (select pg_temp.vars('mt-sus@example.test', 'subcontractor_call_cancelled') as v) x), 'true nonefalse');
select test.eq('declined: the reason, and no link either', (select (v ->> 'reason') || (v ? 'call_url')::text from (select pg_temp.vars('mt-crew@example.test', 'subcontractor_call_cancelled') as v) x), 'Your application is closed.false');

-- ---- a claim (0250) waits for the booked call
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"lead_claim_minutes","value":60}');
select pg_temp.ask('mt-claim@example.test'), pg_temp.ask('mt-claim2@example.test');
select pg_temp.d('js', 'staff_do', 'lead_claim', jsonb_build_object('id', pg_temp.lead(x))) from unnest(array['mt-claim@example.test', 'mt-claim2@example.test']) x;
select pg_temp.book('mt-claim@example.test', pg_temp.at('mt-claim@example.test', 3));
create function pg_temp.own(p_email text) returns uuid language sql as $$ select owner_id from app.lead where id = pg_temp.lead(p_email) $$;
select app.lead_waves_tick((pg_temp.call('mt-claim@example.test')).starts_at - interval '1 minute');
select test.ok('a call lies ahead: it stays, the one without a call is open again', pg_temp.own('mt-claim@example.test') = test.id('staff:js') and pg_temp.own('mt-claim2@example.test') is null);
select test.eq('its time starts after the call', (select claim_until from app.lead where id = pg_temp.lead('mt-claim@example.test')), app.lead_claim_end((pg_temp.call('mt-claim@example.test')).ends_at, 60));
select app.lead_waves_tick(app.lead_claim_end((pg_temp.call('mt-claim@example.test')).ends_at, 60));
select test.ok('after it, with nothing done, it is open again', pg_temp.own('mt-claim@example.test') is null);
select pg_temp.d('js', 'staff_do', 'lead_claim', jsonb_build_object('id', pg_temp.lead('mt-claim@example.test')));
select test.ok('taken while a call lies ahead: the same', (select claim_until > (pg_temp.call('mt-claim@example.test')).ends_at from app.lead where id = pg_temp.lead('mt-claim@example.test')));
select pg_temp.d('js', 'staff_do', 'meeting', jsonb_build_object('do', 'cancel', 'id', (pg_temp.call('mt-claim@example.test')).id, 'reason', 'I am away'));
select test.ok('the call is off: the time runs from now', (select claim_until <= app.lead_claim_end(clock_timestamp(), 60) from app.lead where id = pg_temp.lead('mt-claim@example.test')));
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"lead_claim_minutes","value":0}');

-- ---- two leads of one person become one
create temp table m1 as select (public.server('submit_contact', '{"email":"mt-two@example.test","name":"Two Heron","message":"Do you do gutters","path":"/contact"}') ->> 'lead_id')::uuid as id;
create temp table m2 as select (pg_temp.ask('mt-two@example.test') ->> 'lead_id')::uuid as id;
select pg_temp.d('js', 'staff_do', 'lead_claim', jsonb_build_object('id', id)) from (select id from m1 union all select id from m2) x;
select public.server('meeting_book', jsonb_build_object('token', (select token from app.meeting_link where lead_id = (select id from m2)), 'at', (select two from t), 'phone', '905 555 0162'));
select pg_temp.d('js', 'staff_do', 'lead_merge', jsonb_build_object('id', (select id from m2)));
select test.eq('the call goes along to the lead that stays', pg_temp.d('js', 'staff_read', 'lead', jsonb_build_object('id', (select id from m1))) #>> '{meeting,call,start}', '09:30');

-- ---- the client asks to be deleted
select public.server('client_delete', '{"email":"mt-two@example.test"}');
select test.eq('their calls and links go with them', (select count(*) from app.meeting_link where lead_id in (select id from m1 union all select id from m2)) || (select count(*) from app.meeting where phone = '+19055550162')::text, '00');
select pg_temp.d('ja', 'admin_do', 'meeting_hours_save', jsonb_build_object('staff_id', test.id('staff:js'), 'takes', 'lead', 'hours', '{}'::jsonb));
select test.eq('no hours again: everything is closed', pg_temp.page('mt-bob@example.test') ->> 'open', 'false');
select test.eq('no browser role reads a call', (select count(*) from unnest(array['anon', 'authenticated']) r, unnest(array['app.meeting', 'app.meeting_link', 'app.meeting_hours', 'app.meeting_off']) t where has_table_privilege(r, t, 'select')), 0::bigint);
