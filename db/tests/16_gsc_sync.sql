select test.suite('15 Search Console sync');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000000e1', 'gsc-admin@example.test', 'Gia Admin', 'admin', false, true),
  ('00000000-0000-4000-8000-0000000000e2', 'gsc-sales@example.test', 'Sam Sales', 'sales', false, true);
create function pg_temp.begin(p jsonb default '[]') returns jsonb language sql as $$ select public.server('gsc_sync_begin', jsonb_build_object('pages', p)) $$;

select test.eq('not connected: no sync is due', pg_temp.begin() ->> 'due', 'false');
select test.throws('only an administrator connects', $$ select public.server('gsc_connect', jsonb_build_object('token', 'tok', 'email', 'a@example.test', 'staff', '00000000-0000-4000-8000-0000000000e2')) $$);
select test.throws('a missing token is refused', $$ select public.server('gsc_connect', jsonb_build_object('token', '', 'email', 'a@example.test', 'staff', '00000000-0000-4000-8000-0000000000e1')) $$);
select test.ok('without a vault the token cannot be stored, and the link stays as it was',
  to_regnamespace('vault') is not null or (select status from app.gsc_link) = 'not_connected');
update app.gsc_link set status = 'connected', account_email = 'a@example.test', connected_by = '00000000-0000-4000-8000-0000000000e1';

select test.eq('connected: a sync is due', pg_temp.begin('[{"path":"/services/gutter-cleaning"},{"path":"/bad path"}]') ->> 'due', 'true');
select test.eq('a second try inside the hour is not due', pg_temp.begin() ->> 'due', 'false');
update app.gsc_link set last_attempt_at = null;
select test.eq('only clean sitemap paths are inspected', (pg_temp.begin('[{"path":"/services/gutter-cleaning"},{"path":"/bad path"}]') -> 'pages')::text, '["/services/gutter-cleaning"]');

create temp table fin as select public.server('gsc_sync_finish', jsonb_build_object('p', jsonb_build_object('ok', true, 'property', 'sc-domain:example.test',
  'window_start', '2026-11-01', 'window_end', '2026-11-28', 'totals', jsonb_build_object('clicks', 5, 'impressions', 200, 'ctr', 0.025, 'position', 11.2),
  'pages', jsonb_build_array(jsonb_build_object('path', '/services/gutter-cleaning', 'clicks', 5, 'impressions', 200, 'ctr', 0.025, 'position', 11.2)),
  'rows', jsonb_build_array(jsonb_build_object('path', '/services/gutter-cleaning', 'query', 'gutter cleaning oakville', 'clicks', 5, 'impressions', 120, 'position', 9)),
  'candidates', jsonb_build_array(jsonb_build_object('path', '/services/gutter-cleaning', 'reason', 'position', 'impressions', 200, 'queries', jsonb_build_array(jsonb_build_object('query', 'Gutter Cleaning Oakville', 'impressions', 120)))),
  'inspected', jsonb_build_array(jsonb_build_object('path', '/services/gutter-cleaning', 'state', 'Submitted and indexed', 'bucket', 'indexed')))) ) as r;
select test.eq('the finish stores pages, queries, inspections and the queue', (select (r - 'ok')::text from fin), '{"rows": 1, "pages": 1, "queued": 1, "inspected": 1}');
select test.eq('totals are kept on the link', (select impressions from app.gsc_link), 200::bigint);
select test.eq('today is marked done', (select last_sync_day from app.gsc_link), (now() at time zone 'America/Toronto')::date);
select test.eq('no second sync the same day', pg_temp.begin() ->> 'due', 'false');
select test.eq('the queue query is cleaned', (select queries -> 0 ->> 'query' from app.gsc_rewrite_queue), 'gutter cleaning oakville');
select test.eq('the staff page reads the same numbers', (public.door('00000000-0000-4000-8000-0000000000e2', 'aal2', 'staff_read', 'seo') -> 'link' ->> 'clicks'), '5');
select test.throws('disconnect is for administrators', $$ select public.door('00000000-0000-4000-8000-0000000000e2', 'aal2', 'admin_do', 'gsc_disconnect') $$);

select public.server('gsc_sync_finish', jsonb_build_object('p', jsonb_build_object('ok', false, 'error', 'token revoked', 'reconnect', true)));
select test.eq('a revoked token marks the link and tells the admins', (select status from app.gsc_link), 'error');
select test.eq('the admin gets an alert', (select count(*) from app.alert where code = 'gsc_reconnect' and staff_id = '00000000-0000-4000-8000-0000000000e1'), 1::bigint);
select test.eq('sales gets none', (select count(*) from app.alert where code = 'gsc_reconnect' and staff_id = '00000000-0000-4000-8000-0000000000e2'), 0::bigint);
select public.door('00000000-0000-4000-8000-0000000000e1', 'aal2', 'admin_do', 'gsc_disconnect');
select test.eq('disconnect clears the link', (select status from app.gsc_link), 'not_connected');

-- 0172: a page people found in search stays in search
update app.gsc_link set status = 'connected', connected_by = '00000000-0000-4000-8000-0000000000e1';
select public.server('gsc_sync_finish', jsonb_build_object('p', jsonb_build_object('ok', true, 'property', 'sc-domain:example.test', 'window_start', '2026-12-01', 'window_end', '2026-12-20', 'totals', '{}'::jsonb,
  'pages', '[{"path":"/get/window-cleaning/house/in/canada-ontario-toronto","clicks":1,"impressions":2,"position":40},{"path":"/get/window-cleaning/condo/in/canada-ontario-toronto","clicks":0,"impressions":900,"position":21}]'::jsonb, 'queries', '[]'::jsonb)));
select test.ok('0172: the page with a click is kept', public.server('seo_earned_paths') @> '["/get/window-cleaning/house/in/canada-ontario-toronto"]');
select test.ok('0172: a page shown far down is not', not public.server('seo_earned_paths') @> '["/get/window-cleaning/condo/in/canada-ontario-toronto"]');
