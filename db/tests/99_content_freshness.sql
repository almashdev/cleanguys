select test.suite('content freshness');
insert into app.blog_post (slug, title, excerpt, body_html, published_at, updated_at) values ('old-post', 'An old post title', 'Old excerpt', '<p>Old body</p>', now() - interval '300 days', now() - interval '250 days');
update app.blog_post set updated_at = now() where slug = 'old-post';
select test.ok('a date edited by hand does not move the date', (select updated_at < now() - interval '249 days' from app.blog_post where slug = 'old-post'));
update app.gsc_link set status = 'connected', last_sync_day = null, last_attempt_at = null;
select test.eq('the sync is told the content date of each post', (public.server('gsc_sync_begin', '{}'::jsonb) -> 'content_dates' ->> '/blog/old-post') is not null, true);
update app.blog_post set body_html = '<p>New body from today</p>' where slug = 'old-post';
select test.ok('changed content moves the date', (select updated_at > now() - interval '1 minute' from app.blog_post where slug = 'old-post'));
select public.server('gsc_sync_finish', jsonb_build_object('p', jsonb_build_object('ok', true, 'window_start', '2026-11-01', 'window_end', '2026-11-28', 'totals', '{}'::jsonb,
  'candidates', jsonb_build_array(jsonb_build_object('path', '/blog/old-post', 'reason', 'stale', 'clicks', 9, 'impressions', 30)))));
select test.eq('a stale page is queued with its reason', (select reason from app.gsc_rewrite_queue where path = '/blog/old-post'), 'stale');
