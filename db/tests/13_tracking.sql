select test.suite('13 tracking and visitors');
create function pg_temp.beacon(p_sid text, p_vid text, p_consent text, p_events jsonb) returns jsonb language sql as $$
  select public.server('track_ingest', jsonb_build_object('sid', p_sid, 'vid', p_vid, 'consent', p_consent, 'device', 'phone', 'landing', '/', 'events', p_events)) $$;
select pg_temp.beacon('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 'essential',
  '[{"k":"page_view","path":"/services/gutter-cleaning?x=1"},{"k":"form_started","path":"/quote"},{"k":"contact_click","path":"/quote"}]');
select test.eq('without analytics consent only page views are kept', (select string_agg(kind, ',') from app.visitor_signal where visitor = 'bbbbbbbb-0000-4000-8000-000000000001'), 'page_view');
select test.eq('the query string is never stored', (select path from app.visitor_signal where visitor = 'bbbbbbbb-0000-4000-8000-000000000001'), '/services/gutter-cleaning');
select test.eq('the session counts the page', (select pages from app.visitor_session where sid = 'aaaaaaaa-0000-4000-8000-000000000001'), 1);
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:viz'), 'email', 'viz@example.test', 'name', 'Viz Sales', 'role', 'sales'));
select pg_temp.beacon('aaaaaaaa-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000002', 'analytics',
  '[{"k":"page_view","path":"/"},{"k":"browse","path":"/services/gutter-cleaning"},{"k":"quote_seen","path":"/quote"},{"k":"form_started","path":"/quote"},{"k":"contact_click","path":"/quote","d":{"via":"call"}},{"k":"cta_click","path":"/"},{"k":"not_a_kind","path":"/"}]');
select test.eq('with consent the signals are kept and unknown kinds dropped', (select count(*) from app.visitor_signal where visitor = 'bbbbbbbb-0000-4000-8000-000000000002'), 6::bigint);
select test.eq('the score is the sum of the rules', (select score from app.visitor_session where sid = 'aaaaaaaa-0000-4000-8000-000000000002'), 1 + 4 + 12 + 15 + 25 + 6);
select test.eq('63 points is hot', (select level from app.visitor_session where sid = 'aaaaaaaa-0000-4000-8000-000000000002'), 'hot');
select test.eq('Sales get one bell alert for a hot visitor', (select count(*) from app.alert where code = 'visitor_hot' and staff_id = test.id('staff:viz')), 1::bigint);
select pg_temp.beacon('aaaaaaaa-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000002', 'analytics', '[{"k":"page_view","path":"/about"}]');
select test.eq('still hot: no second alert', (select count(*) from app.alert where code = 'visitor_hot' and staff_id = test.id('staff:viz')), 1::bigint);
-- one kind counts up to its cap
select pg_temp.beacon('aaaaaaaa-0000-4000-8000-000000000003', 'bbbbbbbb-0000-4000-8000-000000000003', 'analytics',
  (select jsonb_agg(jsonb_build_object('k', 'contact_click', 'path', '/')) from generate_series(1, 6)));
select test.eq('six taps count as three', (select score from app.visitor_session where sid = 'aaaaaaaa-0000-4000-8000-000000000003'), 75);
-- a lead sent by the same visitor is linked to the visit
select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"viz-lead@example.test","visitor":"bbbbbbbb-0000-4000-8000-000000000002"}');
select pg_temp.beacon('aaaaaaaa-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000002', 'analytics', '[{"k":"page_view","path":"/my-request/x"}]');
select test.ok('the visit is linked to the lead', (select lead_id is not null from app.visitor_session where sid = 'aaaaaaaa-0000-4000-8000-000000000002'));
select test.ok('the lead page shows the visit trail', (select jsonb_array_length(app.lead_get(jsonb_build_object('id', lead_id)) -> 'visits') >= 6 from app.visitor_session where sid = 'aaaaaaaa-0000-4000-8000-000000000002'));
-- live list and heartbeat
select test.eq('three visitors are on the site now', (app.visitors_list('{}') ->> 'on_site_now')::integer, 3);
select public.server('track_beat', '{"sid":"aaaaaaaa-0000-4000-8000-000000000003","vid":"bbbbbbbb-0000-4000-8000-000000000003","end":"1"}');
select test.eq('a closed page leaves the live list', (app.visitors_list('{}') ->> 'on_site_now')::integer, 2);
select test.ok('the list explains the score in words', (select jsonb_array_length(v -> 'reasons') > 0 from jsonb_array_elements(app.visitors_list('{}') -> 'rows') v where v ->> 'level' = 'hot' limit 1));
-- retention
update app.visitor_session set last_at = now() - interval '100 days' where sid = 'aaaaaaaa-0000-4000-8000-000000000001';
update app.visitor_signal set at = now() - interval '100 days' where visitor = 'bbbbbbbb-0000-4000-8000-000000000001';
select test.ok('the purge reports what it deleted', (public.server('job_visitor_purge') ->> 'n')::integer >= 1);
select test.ok('visit history older than the setting is deleted', not exists (select 1 from app.visitor_session where sid = 'aaaaaaaa-0000-4000-8000-000000000001'));
-- beacon rate limit
do $$ begin for i in 1..60 loop perform public.server('track_ingest', '{"sid":"aaaaaaaa-0000-4000-8000-000000000009","vid":"bbbbbbbb-0000-4000-8000-000000000009","rate_key":"rk","events":[]}'); end loop; end $$;
select test.eq('the 61st batch in a minute is dropped', public.server('track_ingest', '{"sid":"aaaaaaaa-0000-4000-8000-000000000009","vid":"bbbbbbbb-0000-4000-8000-000000000009","rate_key":"rk","events":[]}') ->> 'reason', 'rate');
