-- SEO pages: the first programmatic family, CG1 "service in place" (/services/<service>/<place>), with the quality
-- gate ON. A page is indexed, listed in the sitemap and linked only when it carries enough real local facts; a page
-- below the gate still answers for people with noindex. Every fact comes from a row: nothing is invented.
-- from CarmaCars 0095 (terms and place_hub), 0115 and 2402 section D (synonyms), 0097/0124/1101 (IndexNow),
-- 2350/2402 (scope switches); place_terms became seo_term, the page read is app.seo_page.
alter table app.service_area
  add column lat double precision check (lat between 41 and 57),
  add column lng double precision check (lng between -96 and -73),
  add column facts jsonb not null default '{}'::jsonb,
  add column facts_source text,
  add column facts_updated_at timestamptz;

-- A search term for a service. A synonym points at its group term and answers 301 to it.
create table app.seo_term (
  slug           text primary key check (slug ~ '^[a-z][a-z0-9-]{1,59}$'),
  label          text not null,
  service_slug   text not null references app.service (slug),
  canonical_slug text references app.seo_term (slug),
  active         boolean not null default true,
  check (canonical_slug is null or canonical_slug <> slug)
);
create index seo_term_service on app.seo_term (service_slug);
create index seo_term_canonical on app.seo_term (canonical_slug);
insert into app.seo_term (slug, label, service_slug) select slug, name, slug from app.service;
insert into app.seo_term (slug, label, service_slug, canonical_slug) values
  ('eavestrough-cleaning', 'Eavestrough cleaning', 'gutter-cleaning', 'gutter-cleaning'),
  ('power-washing', 'Power washing', 'pressure-washing', 'pressure-washing'),
  ('window-washing', 'Window washing', 'window-cleaning', 'window-cleaning'),
  ('driveway-sealcoating', 'Driveway sealcoating', 'driveway-sealing', 'driveway-sealing'),
  ('snow-plowing', 'Snow plowing', 'snow-removal', 'snow-removal'),
  ('snow-clearing', 'Snow clearing', 'snow-removal', 'snow-removal'),
  ('junk-hauling', 'Junk hauling', 'junk-removal', 'junk-removal'),
  ('lawn-care', 'Lawn care', 'landscaping', 'landscaping'),
  ('fall-cleanup', 'Fall cleanup', 'leaf-cleanup', 'leaf-cleanup'),
  ('yard-cleanup', 'Yard cleanup', 'spring-cleanup', 'spring-cleanup');
-- a synonym of a synonym is repointed at the group
create function app.seo_term_flatten() returns trigger language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if new.canonical_slug is not null then
    select canonical_slug into v from app.seo_term where slug = new.canonical_slug;
    if v is not null then new.canonical_slug := v; end if;
  end if;
  return new;
end $$;
create trigger seo_term_flatten before insert or update of canonical_slug on app.seo_term for each row execute function app.seo_term_flatten();

-- Our own numbers per service and place, refreshed from real rows by the hourly job. Counts and medians only.
create table app.seo_place_stats (
  service_slug       text not null references app.service (slug),
  area_slug          text not null references app.service_area (slug),
  jobs_12m           integer not null default 0,
  quotes_accepted    integer not null default 0,
  median_quote_cents integer,
  next_crew_date     date,
  updated_at         timestamptz not null default now(),
  primary key (service_slug, area_slug)
);
create index seo_place_stats_area on app.seo_place_stats (area_slug);

create table app.indexnow_queue (
  url        text primary key,
  queued_at  timestamptz not null default now(),
  next_at    timestamptz not null default now(),
  attempts   integer not null default 0,
  sent_at    timestamptz
);
create index indexnow_queue_due on app.indexnow_queue (next_at) where sent_at is null;

do $$
declare t text;
begin
  foreach t in array array['seo_term', 'seo_place_stats', 'indexnow_queue'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

create function app.km_between(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision) returns numeric language sql immutable set search_path = '' as $$
  select round((6371 * 2 * asin(sqrt(power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))))::numeric, 1) $$;

-- The page-specific facts of one service in one place. A fact with no data is simply absent.
create function app.seo_facts(p_service text, p_area text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  a app.service_area;
  st app.seo_place_stats;
  v jsonb := '[]'::jsonb;
  v_base_lat double precision := nullif(app.setting_text('crew_base_lat'), '')::double precision;
  v_base_lng double precision := nullif(app.setting_text('crew_base_lng'), '')::double precision;
  v_km numeric;
  k text;
begin
  select * into a from app.service_area where slug = p_area;
  select * into st from app.seo_place_stats where service_slug = p_service and area_slug = p_area;
  if v_base_lat is not null and v_base_lng is not null and a.lat is not null and a.lng is not null then
    v_km := app.km_between(v_base_lat, v_base_lng, a.lat, a.lng);
    v := v || jsonb_build_object('key', 'distance_km', 'label', 'Distance from our crew base', 'value', v_km, 'operating', true);
  end if;
  if st.next_crew_date is not null and st.next_crew_date >= current_date then
    v := v || jsonb_build_object('key', 'next_crew_date', 'label', 'Next crew date in this area', 'value', st.next_crew_date, 'operating', true);
  end if;
  if st.jobs_12m >= app.setting_int('seo_jobs_count_min', 3) then
    v := v || jsonb_build_object('key', 'jobs_12m', 'label', 'Jobs done here in the last 12 months', 'value', st.jobs_12m);
  end if;
  if st.quotes_accepted >= app.setting_int('seo_quote_median_min', 5) and st.median_quote_cents is not null then
    v := v || jsonb_build_object('key', 'median_quote_cents', 'label', 'Median accepted quote', 'value', st.median_quote_cents);
  end if;
  -- vetted local facts loaded with a named source (census, climate normals): each key is one fact
  for k in select jsonb_object_keys(a.facts) loop
    v := v || jsonb_build_object('key', k, 'label', a.facts -> k ->> 'label', 'value', a.facts -> k -> 'value', 'source', coalesce(a.facts -> k ->> 'source', a.facts_source));
  end loop;
  return v;
end $$;

-- Does the page pass the gate: enough facts, inside the service radius with a crew date, and the family switched on.
create function app.seo_passes(p_facts jsonb) returns boolean language sql stable security definer set search_path = '' as $$
  select app.setting_bool('seo_family_cg1_index', true) and (
    not app.setting_bool('place_quality_gate', true)
    or jsonb_array_length(p_facts) >= app.setting_int('seo_min_facts', 8)
       and exists (select 1 from jsonb_array_elements(p_facts) f where f ->> 'key' = 'next_crew_date')
       and exists (select 1 from jsonb_array_elements(p_facts) f where f ->> 'key' = 'distance_km' and (f ->> 'value')::numeric <= app.setting_int('service_radius_km', 60))) $$;

-- One read per page: status ok (with facts, score and links), redirect (a synonym, one hop) or gone (unknown or off).
create function app.seo_page(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  t app.seo_term;
  s app.service;
  a app.service_area;
  v_facts jsonb;
  v_pass boolean;
begin
  if coalesce(p ->> 'family', 'cg1') <> 'cg1' then return jsonb_build_object('status', 'gone'); end if;
  select * into t from app.seo_term where slug = p ->> 'term' and active;
  select * into a from app.service_area where slug = p ->> 'place' and active;
  if t.slug is null or a.slug is null then return jsonb_build_object('status', 'gone'); end if;
  if t.canonical_slug is not null then return jsonb_build_object('status', 'redirect', 'to', '/services/' || t.canonical_slug || '/' || a.slug); end if;
  select * into s from app.service where slug = t.service_slug and active;
  if s.slug is null then return jsonb_build_object('status', 'gone'); end if;
  v_facts := app.seo_facts(s.slug, a.slug);
  v_pass := app.seo_passes(v_facts);
  return jsonb_build_object('status', 'ok', 'indexable', v_pass, 'fact_count', jsonb_array_length(v_facts), 'facts', v_facts,
    'service', jsonb_build_object('slug', s.slug, 'name', s.name, 'summary', s.summary, 'seasonal', s.seasonal, 'has_page', s.has_page,
      'from_price_cents', case when app.setting_bool('price_from_show') then s.from_price_cents end, 'price_unit', s.price_unit),
    'place', jsonb_build_object('slug', a.slug, 'name', a.name, 'region', a.region, 'kind', a.kind, 'parent', a.parent_slug,
      'parent_name', (select name from app.service_area where slug = a.parent_slug), 'has_page', a.has_page, 'also_known', to_jsonb(a.also_known)),
    'also_searched', (select coalesce(jsonb_agg(label order by label), '[]'::jsonb) from app.seo_term where canonical_slug = t.slug and active),
    -- links go only to pages that pass the gate; the hand-written service and city pages are always safe targets
    'nearby', (select coalesce(jsonb_agg(jsonb_build_object('slug', n.slug, 'name', n.name) order by n.sort), '[]'::jsonb)
                 from (select x.slug, x.name, x.sort from app.service_area x
                        where x.active and x.slug <> a.slug and x.region = a.region and app.seo_passes(app.seo_facts(s.slug, x.slug)) order by x.sort limit 6) n),
    'related', (select coalesce(jsonb_agg(jsonb_build_object('slug', r.slug, 'name', r.name) order by r.sort), '[]'::jsonb)
                  from (select x.slug, x.name, x.sort from app.service x where x.active and x.has_page and x.slug <> s.slug order by x.sort limit 4) r));
end $$;

-- The gated place pages for the sitemap (and nothing else).
create function app.seo_sitemap(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', '/services/' || t.slug || '/' || a.slug, 'lastmod', coalesce(st.updated_at, a.facts_updated_at))), '[]'::jsonb)
    from app.seo_term t join app.service s on s.slug = t.service_slug and s.active
    cross join app.service_area a
    left join app.seo_place_stats st on st.service_slug = s.slug and st.area_slug = a.slug
   where t.active and t.canonical_slug is null and a.active and app.seo_passes(app.seo_facts(s.slug, a.slug)) $$;

-- Public catalogue reads for the site.
create function app.catalogue(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'services', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name, 'summary', summary, 'seasonal', seasonal, 'has_page', has_page,
        'from_price_cents', case when app.setting_bool('price_from_show') then from_price_cents end, 'price_unit', price_unit) order by sort), '[]'::jsonb) from app.service where active),
    'areas', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name, 'region', region, 'kind', kind, 'has_page', has_page) order by sort), '[]'::jsonb) from app.service_area where active),
    'terms', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'canonical', canonical_slug)), '[]'::jsonb) from app.seo_term where active)) $$;

-- Hourly: our own counts per service and place from real job rows (the imported job tables until jobs move in R2).
create function app.job_seo_stats() returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into app.seo_place_stats as st (service_slug, area_slug, jobs_12m, quotes_accepted, median_quote_cents, updated_at)
  select s.slug, a.slug,
         count(*) filter (where j.status in ('completed', 'invoiced', 'paid') and j.created_at > now() - interval '12 months'),
         count(*) filter (where j.quoted_amount_cad is not null and j.status not in ('requested', 'quoted')),
         (percentile_cont(0.5) within group (order by j.quoted_amount_cad) filter (where j.quoted_amount_cad is not null and j.status not in ('requested', 'quoted')) * 100)::integer,
         now()
    from public.cleanguys_jobs j
    join app.service s on lower(s.name) = lower(j.service_type) or s.slug = j.service_type
    join app.service_area a on a.slug = app.area_of(j.service_address ->> 'city', j.service_address ->> 'postal_code')
   group by s.slug, a.slug
  on conflict (service_slug, area_slug) do update set jobs_12m = excluded.jobs_12m, quotes_accepted = excluded.quotes_accepted,
    median_quote_cents = excluded.median_quote_cents, updated_at = case when (st.jobs_12m, st.quotes_accepted, st.median_quote_cents) is distinct from (excluded.jobs_12m, excluded.quotes_accepted, excluded.median_quote_cents) then now() else st.updated_at end;
  get diagnostics n = row_count;
  -- a page whose numbers changed and that passes the gate is queued for IndexNow
  insert into app.indexnow_queue (url)
  select app.setting_text('site_origin') || '/services/' || st.service_slug || '/' || st.area_slug from app.seo_place_stats st
   where st.updated_at > now() - interval '2 minutes' and app.seo_passes(app.seo_facts(st.service_slug, st.area_slug))
  on conflict (url) do update set sent_at = null, next_at = now(), attempts = 0;
  return n;
end $$;

create function app.indexnow_claim(p jsonb) returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object('key', app.setting_text('indexnow_key'), 'origin', app.setting_text('site_origin'),
    'urls', case when app.setting_text('indexnow_key') = '' then '[]'::jsonb else
      (select coalesce(jsonb_agg(url), '[]'::jsonb) from (select url from app.indexnow_queue where sent_at is null and next_at <= now() order by queued_at limit 100) q) end) $$;
-- result: ok true marks them sent; otherwise back off (429 by the wait given, else 1 hour doubling to a day).
create function app.indexnow_result(p jsonb) returns void language sql security definer set search_path = '' as $$
  update app.indexnow_queue q set
    sent_at = case when (p ->> 'ok')::boolean then now() end,
    attempts = q.attempts + 1,
    next_at = case when (p ->> 'ok')::boolean then q.next_at
                   else now() + least(interval '1 day', coalesce(make_interval(secs => nullif(p ->> 'retry_after', '')::integer), interval '1 hour' * power(2, least(q.attempts, 5)))) end
  where q.url in (select jsonb_array_elements_text(p -> 'urls')) $$;

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

update app.schema_marker set version = 14, applied_at = now();
