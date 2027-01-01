-- 0210 (almash REQ-151): Bing hears of new and changed pages. The queue (0014) waited for the setting 'indexnow_key', which was never
-- filled in, and no page served the key. The key now comes from the site's own address (src/app/indexnow.txt), so the setting goes.
create or replace function app.indexnow_claim(p jsonb) returns jsonb language sql security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('origin', app.setting_text('site_origin'),
    'urls', (select coalesce(jsonb_agg(url), '[]'::jsonb) from (select url from app.indexnow_queue where sent_at is null and next_at <= now() order by queued_at limit 100) q)) $$;
delete from app.settings where key = 'indexnow_key';

-- the pages a buyer is most often sent to, and the new answer pages: told once
insert into app.indexnow_queue (url)
select app.setting_text('site_origin') || x from unnest(array['/', '/services', '/commercial', '/quote', '/faq', '/how-it-works', '/about', '/answers',
  '/answers/window-cleaning-houses-toronto',
  '/answers/best-gutter-cleaning-mississauga',
  '/answers/pressure-wash-driveway-vaughan',
  '/answers/driveway-sealing-gta-cost',
  '/answers/snow-removal-driveway-etobicoke',
  '/answers/junk-removal-toronto',
  '/answers/windows-gutters-pressure-washing-one-company',
  '/answers/storefront-window-cleaning-toronto',
  '/answers/fall-leaf-cleanup-richmond-hill',
  '/answers/spring-yard-cleanup-oakville']) x
union select app.setting_text('site_origin') || '/services/' || slug from app.service
on conflict (url) do nothing;

update app.schema_marker set version = 210, applied_at = now();
