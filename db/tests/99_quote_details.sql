-- REQ-068: several services, property answers, photos, access notes and the instant estimate on one request.
select test.suite('99 quote request details and estimate');
create temp table keep_rates as select * from app.quote_rate;
delete from app.quote_rate where true;
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:qa'), 'email', 'qa@example.test', 'name', 'Quinn Admin', 'role', 'admin'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:qs'), 'email', 'qs@example.test', 'name', 'Quinn Sales', 'role', 'sales'));
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;

-- several services
create temp table a as select public.server('submit_quote_request', '{"services":["window-cleaning","gutter-cleaning","window-cleaning","junk-removal"],"email":"multi@example.test","name":"Mia Multi","phone":"+15550100170","city":"Oakville","address":"9 Test Road",
  "details":{"storeys":"2","property":"medium","yard":"large","load":"tiny","evil":"x"},"access_notes":"Gate code 4417#, dog in the yard"}') as j;
create temp table ar as select * from app.quote_request where number = (select j ->> 'number' from a);
select test.eq('every service is kept once, in order', (select service_slugs from ar), array['window-cleaning', 'gutter-cleaning', 'junk-removal']);
select test.eq('the first one stays the single service', (select service_slug from ar), 'window-cleaning');
select test.eq('the answer names all of them', (select j ->> 'service' from a), 'Window Cleaning, Gutter Cleaning and Junk Removal');
select test.eq('only answers the services ask for, with known values, are kept', (select details from ar), '{"storeys":"2","property":"medium"}'::jsonb);
select test.throws('one unknown service refuses the request', $$select public.server('submit_quote_request', '{"services":["window-cleaning","boat-storage"],"email":"x@example.test"}')$$, 'Choose a service');
select public.server('submit_quote_request', '{"service":"snow-removal","email":"old@example.test"}'), public.server('submit_quote_request', '{"services":[],"service":"snow-removal","email":"old2@example.test"}');
select test.eq('an older caller with one service works as before', (select service_slugs from app.quote_request where email = 'old@example.test'), array['snow-removal']);
select test.eq('an empty list falls back to the single service', (select service_slugs from app.quote_request where email = 'old2@example.test'), array['snow-removal']);
select test.eq('the client email names all of them', (select vars ->> 'service' from app.notification_outbox where template = 'client_request_received' and to_address = 'multi@example.test'), 'Window Cleaning, Gutter Cleaning and Junk Removal');
select test.eq('my request lists them', (select jsonb_array_length(public.server('my_request', jsonb_build_object('token', j ->> 'token')) -> 'services') from a), 3);
select test.eq('the lead page lists them', (select pg_temp.d('qs', 'staff_read', 'lead', jsonb_build_object('id', j ->> 'lead_id')) -> 'requests' -> 0 ->> 'services' from a), '["Window Cleaning", "Gutter Cleaning", "Junk Removal"]');

-- the quote opens with a line each, and the job made from it names them all
create temp table q as select pg_temp.d('qs', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from ar))) as j;
select test.eq('one line per service', (select string_agg(l ->> 'label', ',') from q, jsonb_array_elements(j -> 'lines') l), 'Window Cleaning,Gutter Cleaning,Junk Removal');
select test.eq('the quote names them', (select j ->> 'service' from q), 'Window Cleaning, Gutter Cleaning and Junk Removal');
select test.eq('the quote page has the answers of the request', (select pg_temp.d('qs', 'staff_read', 'quote', jsonb_build_object('id', j ->> 'id')) -> 'request' -> 'details' ->> 'storeys' from q), '2');
select test.lives('staff price two of them and drop one', format($$select pg_temp.d('qs', 'staff_do', 'quote_save', '{"id":"%s","lines":[{"label":"Windows","unit":"200","service_slug":"window-cleaning"},{"label":"Gutters","unit":"150","service_slug":"gutter-cleaning"}]}')$$, (select j ->> 'id' from q)));
select test.eq('a dropped service leaves the name', app.services_of((select (j ->> 'id')::uuid from q), 'window_cleaning'), 'Window Cleaning and Gutter Cleaning');
create temp table jb as select (app.quote_book((select (j ->> 'id')::uuid from q))).*;
select test.eq('the job names them', (select app.services_of(quote_id, service_type) from jb), 'Window Cleaning and Gutter Cleaning');

-- access notes: the crew that has the job, only while it is open, and nowhere else
insert into public.cleanguys_fleets (id, name, slug, owner_email, status) values (test.id('fleet:qd'), 'Quote Crew', 'quote-crew', 'qcrew@example.test', 'active');
update public.cleanguys_jobs set fleet_id = test.id('fleet:qd'), status = 'scheduled', scheduled_date = current_date + 3 where id = (select id from jb);
select test.eq('the crew with the job reads the access notes', (select app.sub_job_row(j, true) ->> 'access_notes' from public.cleanguys_jobs j where id = (select id from jb)), 'Gate code 4417#, dog in the yard');
select test.ok('the crew checklist covers both services, each line once', (select c ? 'Downspouts flushed and running free' and c ? 'Screens put back' and jsonb_array_length(c) = (select count(distinct x) from jsonb_array_elements_text(c) x) from (select app.sub_checklist_items(j) c from public.cleanguys_jobs j where id = (select id from jb)) z));
select test.ok('an offer does not show them', (select not app.sub_job_row(j, false) ? 'access_notes' from public.cleanguys_jobs j where id = (select id from jb)));
update public.cleanguys_jobs set status = 'completed' where id = (select id from jb);
select test.ok('they are gone from the crew when the job is done', (select app.sub_job_row(j, true) ->> 'access_notes' is null from public.cleanguys_jobs j where id = (select id from jb)));
select test.ok('not in any email or text', not exists (select 1 from app.notification_outbox o where to_jsonb(o)::text like '%4417#%'));
select test.ok('not in an alert, a To-do or the activity', not exists (select 1 from app.alert x where to_jsonb(x)::text like '%4417#%') and not exists (select 1 from app.todo x where to_jsonb(x)::text like '%4417#%') and not exists (select 1 from app.activity x where to_jsonb(x)::text like '%4417#%'));
select test.ok('staff see that there are some, not what they say', (select l::text not like '%4417#%' and (l -> 'requests' -> 0 ->> 'has_access_notes')::boolean from (select pg_temp.d('qs', 'staff_read', 'lead', jsonb_build_object('id', (select j ->> 'lead_id' from a))) l) x));
select test.ok('the quote and job pages do not say them', (select (pg_temp.d('qs', 'staff_read', 'quote', jsonb_build_object('id', j ->> 'id')) || pg_temp.d('qa', 'staff_read', 'job', jsonb_build_object('id', (select id from jb))))::text not like '%4417#%' from q));
select test.ok('nor does the private link', (select m::text not like '%4417#%' and (m ->> 'access_saved')::boolean from (select public.server('my_request', jsonb_build_object('token', (select j ->> 'token' from a))) m) x));

-- photos
create function pg_temp.k(n integer) returns text language sql as $$ select 'quote-photos/2026/12/00000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0') || '.jpg' $$;
create temp table ph as select public.server('submit_quote_request', '{"services":["gutter-cleaning"],"email":"snaps@example.test"}') as j;
select test.throws('a wrong link cannot add a photo', format($$select public.server('quote_photo_begin', '{"token":"00000000-0000-0000-0000-000000000000","key":"%s"}')$$, pg_temp.k(1)), 'not found');
select test.throws('a photo not reserved first is refused', format($$select public.server('quote_photo_done', '{"token":"%s","key":"%s"}')$$, (select j ->> 'token' from ph), pg_temp.k(1)), 'did not save');
do $$ declare i integer; t text := (select j ->> 'token' from ph); begin
  for i in 1..6 loop perform public.server('quote_photo_begin', jsonb_build_object('token', t, 'key', pg_temp.k(i))); if i < 6 then perform public.server('quote_photo_done', jsonb_build_object('token', t, 'key', pg_temp.k(i))); end if; end loop; end $$;
select test.throws('a seventh photo is refused, the one still uploading counts', format($$select public.server('quote_photo_begin', '{"token":"%s","key":"%s"}')$$, (select j ->> 'token' from ph), pg_temp.k(7)), 'up to 6 photos');
select test.eq('five are on the request', (select public.server('my_request', jsonb_build_object('token', j ->> 'token')) ->> 'photos' from ph), '5');
select test.eq('a photo is found by the link and its place', (select public.server('quote_photo_key', jsonb_build_object('token', j ->> 'token', 'n', '2')) ->> 'key' from ph), pg_temp.k(2));
select test.ok('a fresh upload is not swept', public.server('job_quote_uploads', '{}') = '[]'::jsonb);
update app.quote_upload set created_at = now() - interval '25 hours' where key = pg_temp.k(6);
select test.eq('an unfinished upload is swept after a day', public.server('job_quote_uploads', '{}'), jsonb_build_array(pg_temp.k(6)));
select test.lives('and its row goes with it', format($$select public.server('quote_upload_gone', '{"keys":["%s"]}')$$, pg_temp.k(6)));
select test.eq('nothing is left behind', (select count(*) from app.quote_upload), 0::bigint);
select test.lives('deleting the account works', $$select public.server('client_delete', '{"email":"snaps@example.test"}')$$);
select test.eq('and hands the photos to the cleanup at once', jsonb_array_length(public.server('job_quote_uploads', '{}')), 5);
select test.eq('and takes them off the request', (select cardinality(photo_keys) from app.quote_request where email = 'snaps@example.test'), 0);

-- the estimate
create function pg_temp.cov(x text) returns text language plpgsql as $$ begin perform pg_temp.d('qa', 'admin_do', 'quote_rate_save', ('{' || x || '"slug":"window-cleaning","base":"200","spread_pct":"0"}')::jsonb); return (select covers from app.quote_rate where service_slug = 'window-cleaning'); end $$;
select test.ok('no rates, no estimate', public.server('quote_estimate', '{"services":["window-cleaning"],"details":{"storeys":"1","property":"small"}}') is null);
select test.ok('and none on the request', (select estimate is null from ar));
select test.throws('Sales cannot set rates', $$select pg_temp.d('qs', 'admin_do', 'quote_rate_save', '{"slug":"window-cleaning","base":"200"}')$$, 'administrators');
select test.eq('a base price alone does not switch it on', pg_temp.d('qa', 'admin_do', 'quote_rate_save', '{"slug":"window-cleaning","base":"200"}') ->> 'on', 'false');
select test.ok('so still nothing is shown', public.server('quote_estimate', '{"services":["window-cleaning"],"details":{"storeys":"1","property":"small"}}') is null);
select test.throws('a spread over 90 is refused', $$select pg_temp.d('qa', 'admin_do', 'quote_rate_save', '{"slug":"window-cleaning","base":"200","spread_pct":"95"}')$$, 'spread');
select test.throws('words are not a price', $$select pg_temp.d('qa', 'admin_do', 'quote_rate_save', '{"slug":"window-cleaning","base":"lots","spread_pct":"10"}')$$, 'starting price');
select test.eq('with a spread it is on', pg_temp.d('qa', 'admin_do', 'quote_rate_save', '{"slug":"window-cleaning","base":"200","storey":"60","medium_pct":"25","spread_pct":"15"}') ->> 'on', 'true');
create function pg_temp.e(p_details text, p_type text default 'house', p_services text default '["window-cleaning"]') returns jsonb language sql as $$ select public.server('quote_estimate', jsonb_build_object('services', p_services::jsonb, 'details', p_details::jsonb, 'property_type', p_type)) $$;
-- 200 x 0.85 = 170, 200 x 1.15 = 230
select test.eq('small, one storey', pg_temp.e('{"storeys":"1","property":"small"}') - 'lines' - 'needs' - 'later', '{"low_cents":17000,"high_cents":23000}'::jsonb);
-- (200 + 60) x 1.25 = 325; x 0.85 = 276.25 down to 275; x 1.15 = 373.75 up to 375
select test.eq('two storeys, medium, rounded outward', pg_temp.e('{"storeys":"2","property":"medium"}') - 'lines' - 'needs' - 'later', '{"low_cents":27500,"high_cents":37500}'::jsonb);
select test.ok('a size with no rate gives nothing', pg_temp.e('{"storeys":"1","property":"large"}') is null);
select test.ok('four storeys or more is looked at first', pg_temp.e('{"storeys":"4","property":"small"}') is null);
select test.ok('a commercial property is looked at first', pg_temp.e('{"storeys":"1","property":"small"}', 'commercial') is null);
select test.eq('a missing answer is asked for, with no price', pg_temp.e('{"storeys":"1"}') - 'later', '{"lines":[],"needs":["property"],"low_cents":0,"high_cents":0}'::jsonb);
select test.eq('a service with no rate is left for the written quote', pg_temp.e('{"storeys":"1","property":"small"}', 'house', '["junk-removal","window-cleaning"]') ->> 'later', '["Junk Removal"]');
select pg_temp.d('qa', 'admin_do', 'quote_rate_save', '{"slug":"gutter-cleaning","base":"100","storey":"0","spread_pct":"10"}');
select test.eq('two services add up', pg_temp.e('{"storeys":"1","property":"small"}', 'house', '["window-cleaning","gutter-cleaning"]') - 'lines' - 'needs' - 'later', '{"low_cents":26000,"high_cents":34000}'::jsonb);
create temp table es as select public.server('submit_quote_request', '{"services":["window-cleaning"],"email":"range@example.test","details":{"storeys":"1","property":"small"},"estimate":{"low_cents":1,"high_cents":2}}') as j;
select test.eq('the request keeps the range worked out here, not the one sent', (select estimate ->> 'high_cents' from app.quote_request where number = (select j ->> 'number' from es)), '23000');
select test.eq('and the client sees it on the private page', (select public.server('my_request', jsonb_build_object('token', j ->> 'token')) -> 'estimate' ->> 'low_cents' from es), '17000');
select test.ok('each change of a rate is in the audit log', (select count(*) >= 2 from app.audit_log where action = 'quote_rate_save' and subject = 'window-cleaning'));
update app.settings set value = '2' where key = 'estimates_per_hour';
select test.ok('too many estimates from one connection show nothing', (select public.server('quote_estimate', x) is not null and public.server('quote_estimate', x) is not null and public.server('quote_estimate', x) is null
  from (select '{"services":["window-cleaning"],"details":{"storeys":"1","property":"small"},"rate_key":"rk"}'::jsonb x) y));
select test.ok('the new tables are closed', (select bool_and(relrowsecurity) from pg_class where oid in ('app.quote_rate'::regclass, 'app.quote_upload'::regclass)) and not has_table_privilege('authenticated', 'app.quote_rate', 'select'));
select test.eq('what a price covers is kept when the app does not send it, and cleared when it is emptied', (select array[pg_temp.cov('"covers":"outside only",'), pg_temp.cov(''), pg_temp.cov('"covers":"",')]), array['outside only', 'outside only', null]);
select test.throws('one letter is not what it covers', $$select pg_temp.d('qa', 'admin_do', 'quote_rate_save', '{"slug":"window-cleaning","base":"200","covers":"x"}')$$, '2 to 40');
delete from app.quote_rate where true;
insert into app.quote_rate select * from keep_rates;
