-- 0234_hub_reads: pages the hub could not show yet are on its list (platform REQ-038). See docs/changes/.
-- every read still runs through the door as the person who asks: their role decides, as on the page itself
insert into app.hub_door_allow (call, name, area, label, path) values
  ('staff_read', 'photo_checks', 'work', 'Job photo checks', '/staff/check-ins'),
  ('staff_read', 'start_checks', 'work', 'Jobs starting soon', '/staff/check-ins'),
  ('staff_read', 'incidents', 'work', 'Problems on jobs', '/staff/incidents'),
  ('staff_read', 'kpis', 'running', 'Numbers', '/staff/kpis'),
  ('staff_read', 'live_now', 'running', 'Live now', '/staff/live'),
  ('staff_read', 'reviews', 'content', 'Reviews', '/staff/reviews'),
  ('staff_read', 'seo', 'content', 'SEO', '/staff/seo')
on conflict do nothing;

update app.schema_marker set version = 234, applied_at = now();
