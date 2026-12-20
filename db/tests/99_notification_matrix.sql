-- REQ-035: the notification matrix. Every catalogued event (app.notification_catalogue) has who gets it and the channel
-- it leaves on, and every code the database queues (app.notify, app.notify_staff, app.sub_tell) is catalogued, so an
-- event with no recipient or channel fails here. REQ-029: every data check row has its function.
select test.suite('notification matrix');
select test.ok('the catalogue has events', (select count(*) from app.notification_catalogue) > 80);
select test.eq('every event names who gets it', (select string_agg(code, ', ') from app.notification_catalogue where coalesce(audience, '') = ''), null::text);
select test.eq('every event has a channel', (select string_agg(code, ', ') from app.notification_catalogue where coalesce(channel, '') = '' or coalesce(category, '') = ''), null::text);
select test.eq('staff events are staff mail, and only they are', (select string_agg(code, ', ') from app.notification_catalogue where (audience = 'staff') <> (category = 'staff')), null::text);
create temp table queued as
  select distinct m[1] as code, p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   cross join lateral regexp_matches(p.prosrc, 'app\.(?:notify|notify_staff)\(\s*''([a-z][a-z0-9_]+)''', 'g') m where n.nspname = 'app'
  union
  select distinct m[1], p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   cross join lateral regexp_matches(p.prosrc, 'app\.sub_tell\([^,]+,\s*''([a-z][a-z0-9_]+)''', 'g') m where n.nspname = 'app';
select test.ok('queued codes are found in the functions', (select count(*) from queued) > 40);
select test.eq('every code the database queues is catalogued (so it has a recipient and a channel)',
  (select string_agg(q.code || ' in ' || q.fn, ', ' order by q.code) from queued q where not exists (select 1 from app.notification_catalogue c where c.code = q.code)), null::text);
select test.eq('every data check row has its check function', (select count(*)::int from app.data_check_unwired()), 0);
