-- 0210: today is the day in Toronto. The database runs on world time: at 9 in the evening there current_date is already tomorrow.
select test.suite('toronto days');
select test.eq('9 in the evening, winter and summer, is still that day',
  (select string_agg(((t at time zone 'America/Toronto')::date)::text, ' ' order by t) from unnest(array['2026-07-05 01:00+00', '2026-12-05 02:00+00']::timestamptz[]) t), '2026-07-04 2026-12-04');
select test.eq('no function of ours asks for the day in world time',
  (select coalesce(string_agg(n.nspname || '.' || p.proname, ', ' order by p.proname), 'none') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('app', 'internal_api', 'public') and p.prokind = 'f' and pg_get_functiondef(p.oid) ~* '\mcurrent_date\M|\mnow\(\)::date'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')), 'none');
select test.eq('and no column does by itself',
  (select coalesce(string_agg(adrelid::regclass::text, ', '), 'none') from pg_attrdef where pg_get_expr(adbin, adrelid) ~* 'current_date'), 'none');
-- a visit of today stays on its page until the day is over in Toronto, and one of yesterday is gone
create function pg_temp.seen(p_back integer) returns boolean language plpgsql as $$
begin
  update app.seo_place_stats set next_crew_date = (now() at time zone 'America/Toronto')::date - p_back where service_slug = 'gutter-cleaning' and area_slug = 'oakville';
  return app.seo_facts('gutter-cleaning', 'oakville') @> '[{"key": "next_crew_date"}]';
end $$;
select test.ok('the visit of today is on the page', pg_temp.seen(0));
select test.ok('the visit of yesterday is not', not pg_temp.seen(1));
