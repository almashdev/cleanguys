-- 0242: a lead who left only a phone number gets up to four texts by day. Off until an Admin turns it on; an answer, a STOP, a colleague or the end of the lead stops them.
set timezone to 'America/Toronto';
select test.suite('texts to leads');
\ir _jobs.psql
update app.lead set created_at = created_at - interval '40 days' where phone is not null and nullif(btrim(email), '') is null;
select public.server('text_stops_set', '{"p_numbers":["+14165550139"]}');
create temp table t as select ((now() at time zone 'America/Toronto')::date + 1)::timestamp as day;
create function pg_temp.at(p_day integer, p_hour numeric) returns timestamptz language sql as $$ select (day + make_interval(days => p_day, mins => (p_hour * 60)::integer)) at time zone 'America/Toronto' from t $$;
create function pg_temp.lead(p_name text, p_phone text, p_email text default null, p_at timestamptz default pg_temp.at(0, 10)) returns uuid language sql as $$
  insert into app.lead (source, form, name, phone, email, service_slug, created_at) values ('website', 'contact', p_name, p_phone, p_email, 'gutter-cleaning', p_at) returning id $$;
create function pg_temp.due(p_at timestamptz) returns text language sql as $$ select coalesce(string_agg(l.name || ':' || (x ->> 'step'), ',' order by l.name), '') from jsonb_array_elements(app.lead_texts_due(p_at)) x join app.lead l on l.id = (x ->> 'lead_id')::uuid $$;
create function pg_temp.go(p_lead uuid, p_step integer, p_at timestamptz, p_heard text default '', p_seen boolean default true) returns text language sql as $$
  select (r ->> 'sent') || coalesce(' ' || (r ->> 'why'), '') from app.lead_text_go(jsonb_build_object('lead_id', p_lead, 'step', p_step, 'heard', p_heard, 'seen', p_seen), p_at) r $$;
create function pg_temp.left(p_lead uuid) returns void language sql as $$ update app.text_outbox set status = 'sent' where id in (select text_id from app.lead_text_step where lead_id = p_lead) and status = 'queued' $$;
create function pg_temp.todo(p_lead uuid) returns text language sql as $$ select coalesce(string_agg(split_part(title, ' ', 1) || ' ' || role, ','), '') from app.todo where source = 'lead_text:' || p_lead and done_at is null $$;
create temp table l as select pg_temp.lead('Ana Uno', '416 555 0131') ana, pg_temp.lead('Bo', '4165550132') bo, pg_temp.lead('Cy Mail', '4165550133', 'cy@example.test') cy, pg_temp.lead('Di', '4165550134', null, pg_temp.at(-2, 10)) di,
  pg_temp.lead('Ed', '4165550139') ed, pg_temp.lead('Flo', '4165550136') flo, pg_temp.lead('Gus', '4165550137') gus;

select test.eq('it is off at first: nothing is due', pg_temp.due(pg_temp.at(0, 12)), '');
select test.eq('and nothing goes', pg_temp.go(ana, 1, pg_temp.at(0, 12)), 'false') from l;
select test.ok('the hub does not get the leads while it is off', pg_temp.sv('api_customers_changes', '{"limit":200}')::text !~ 'Ana Uno');
update app.settings set value = 'true' where key = 'lead_text_on';
select test.eq('within the hour a colleague can call first', pg_temp.due(pg_temp.at(0, 10.5)), '');
select test.eq('then: no one with an email, none from before, none who texted STOP', pg_temp.due(pg_temp.at(0, 12)), 'Ana Uno:1,Bo:1,Flo:1,Gus:1');
select test.eq('not in the evening', pg_temp.due(pg_temp.at(0, 20)), '');
select test.eq('a person is asked about once by their newest lead', (select count(*) from app.lead_text_next(pg_temp.at(0, 12)) n where n.phone = '+14165550131'), 1::bigint);
delete from app.text_stop_sync;
select test.eq('without the STOP list of the line none goes', pg_temp.due(pg_temp.at(0, 12)), '');
select public.server('text_stops_set', '{"p_numbers":["+14165550139"]}');

select test.eq('the first goes', pg_temp.go(ana, 1, pg_temp.at(0, 12), '', false), 'true') from l;
select test.ok('in our words, by first name, with no hole in them', (select t.body like 'Hi Ana, %gutter cleaning%' and t.body !~ '[{}]' and t.template is null and t.sent_by is null and t.to_phone = '+14165550131' from app.text_outbox t join app.lead_text_step s on s.text_id = t.id, l where s.lead_id = ana));
select test.eq('asked twice it goes once', pg_temp.go(ana, 1, pg_temp.at(0, 12)), 'false not due') from l;
select pg_temp.left(ana) from l;
select test.eq('the lead stays new: a text by itself is no answer', (select status || coalesce(last_contact_at::text, '') from app.lead, l where id = ana), 'new');
select test.ok('staff read what happens by itself', pg_temp.d('js', 'staff_read', 'lead', jsonb_build_object('id', ana)) ->> 'text_follow' like 'Follow-up by text: 1 of 4 sent.%Take this lead to stop them.') from l;
select test.eq('the second is due a day later', pg_temp.due(pg_temp.at(0, 19)) || '|' || (pg_temp.due(pg_temp.at(1, 12.1)) like 'Ana Uno:2%'), 'Bo:1,Flo:1,Gus:1|true');
select test.eq('our first text does not stand on the line: no second one', pg_temp.go(ana, 2, pg_temp.at(1, 12.1), '', false), 'false unseen') from l;
select test.eq('the second', pg_temp.go(ana, 2, pg_temp.at(1, 12.1)), 'true') from l; select pg_temp.left(ana) from l;
select test.eq('the third, 3 days after the first', pg_temp.go(ana, 3, pg_temp.at(3, 11.9)) || ',' || pg_temp.go(ana, 3, pg_temp.at(3, 12.1)), 'false not due,true') from l; select pg_temp.left(ana) from l;
select test.eq('the fourth is the last', pg_temp.go(ana, 4, pg_temp.at(7, 12.1)), 'true') from l; select pg_temp.left(ana) from l;
select test.ok('there is no fifth', pg_temp.due(pg_temp.at(20, 12)) !~ 'Ana' and app.lead_text_says(ana) like 'All 4 %') from l;

-- what stops them
select pg_temp.go(bo, 1, pg_temp.at(0, 12)), pg_temp.left(bo) from l;
select test.eq('an answer ends it', pg_temp.go(bo, 2, pg_temp.at(1, 12.1), 'them'), 'false answered') from l;
select test.eq('with one To do for Sales', pg_temp.todo(bo), 'Answer sales') from l;
select test.ok('and it is never due again', pg_temp.due(pg_temp.at(2, 12)) !~ 'Bo') from l;
select pg_temp.go(flo, 1, pg_temp.at(0, 12)) from l;
update app.lead set owner_id = test.id('staff:js') where id = (select flo from l);
select pg_temp.due(pg_temp.at(0, 12.1));
select test.eq('a colleague takes the lead: it ends and a text that waits is dropped', (select x.ended_why || ' ' || t.status from app.lead_text x join app.lead_text_step s using (lead_id) join app.text_outbox t on t.id = s.text_id, l where x.lead_id = flo), 'taken dropped');
select pg_temp.go(gus, 1, pg_temp.at(0, 12)), pg_temp.left(gus) from l;
select public.server('text_stops_set', '{"p_numbers":["+14165550139","+14165550137"]}');
select pg_temp.due(pg_temp.at(0, 13));
select test.eq('STOP ends it', app.lead_text_says(gus), '1 text sent by itself. They texted STOP: call them instead.') from l;
select test.eq('and even asked for, none goes', pg_temp.go(gus, 2, pg_temp.at(1, 13)), 'false stop') from l;

-- late and not delivered are seen
-- a person writes to them: the text waits, and goes when nobody answered
create temp table h as select pg_temp.lead('Hol', '4165550140') hol;
insert into app.answer_hold (conv, staff_id, until) select 'lead:' || hol, test.id('staff:js'), clock_timestamp() + interval '3 minutes' from h;
select test.eq('while a person writes no text goes', pg_temp.go(hol, 1, pg_temp.at(0, 12)) || (select count(*) from app.lead_text where lead_id = hol), 'false held0') from h;
update app.answer_hold set until = clock_timestamp() - interval '1 second' where conv like 'lead:%';
select test.ok('after it the text goes', pg_temp.due(pg_temp.at(0, 12)) like '%Hol:1%' and pg_temp.go(hol, 1, pg_temp.at(0, 12)) = 'true') from h; select pg_temp.left(hol) from h;
select test.eq('what this site texted is told to the tick', (select count(*) from jsonb_array_elements(app.lead_texts_due(pg_temp.at(1, 12.1))) x, h where x ->> 'lead_id' = hol::text and x #>> '{ours,0,body}' like 'Hi Hol,%'), 1::bigint);
select pg_temp.go(hol, 2, pg_temp.at(1, 12.1), 'us') from h;
create temp table m as select pg_temp.lead('Hal', '4165550138') hal, pg_temp.lead('Ivy', '4165550135') ivy;
select pg_temp.go(hal, 1, pg_temp.at(0, 12)), pg_temp.left(hal), pg_temp.go(ivy, 1, pg_temp.at(0, 12)) from m;
select pg_temp.due(pg_temp.at(2, 13));
select test.eq('a day late: one To do to call', pg_temp.todo(hal), 'Call sales') from m;
select pg_temp.due(pg_temp.at(2, 14));
select test.eq('not a second one', pg_temp.todo(hal), 'Call sales') from m;
select pg_temp.go(hal, 2, pg_temp.at(2, 14)) from m;
select test.eq('it goes after all: the To do closes', pg_temp.todo(hal), '') from m;
update app.text_outbox set status = 'failed' where id in (select text_id from app.lead_text_step, m where lead_id = ivy);
select test.eq('the line refused it: again after three hours', pg_temp.go(ivy, 1, pg_temp.at(0, 13)) || ',' || pg_temp.go(ivy, 1, pg_temp.at(0, 15.1)), 'false not due,true') from m;
update app.text_outbox set status = 'failed' where id in (select text_id from app.lead_text_step, m where lead_id = ivy);
select pg_temp.go(ivy, 1, pg_temp.at(0, 18.2)) from m;
update app.text_outbox set status = 'failed' where id in (select text_id from app.lead_text_step, m where lead_id = ivy);
select pg_temp.due(pg_temp.at(0, 18.5));
select test.eq('three times: it ends, and Sales calls', pg_temp.todo(ivy) || ' ' || (select ended_why from app.lead_text where lead_id = ivy), 'Call sales failed') from m;

select test.ok('while it is on the hub knows who the number belongs to', pg_temp.sv('api_customers_changes', '{"limit":200}')::text ~ '"kind": "lead"');
update app.settings set value = '""' where key = 'lead_text_words_3';
select test.eq('an empty text ends the series there', app.lead_text_steps(), 2);
select test.throws('only an Admin changes the switch', $$select pg_temp.d('js', 'admin_do', 'setting_set', '{"key":"lead_text_on","value":"false"}')$$, '');
update app.settings set value = 'false' where key = 'lead_text_on';
select test.eq('switched off: nothing is due', pg_temp.due(pg_temp.at(3, 12)), '');
