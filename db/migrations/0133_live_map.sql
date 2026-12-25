-- 0133 REQ-112: the Live map. Staff who work leads (Admin and Sales) see the visitors on the site now, today and in the last 7 days on
-- a street map, with leads and jobs. Kit 0.54.0 sql/live-map.sql.tmpl filled for CleanGuys, plus app.live_map_pins from its own leads
-- and jobs. A place is rounded to about 1 km; no name, email, phone, network address or amount is on the map; visits go after 8 days.
-- The site reaches it only through public.server (visit_seen, live_map_data) and public.door (staff_read:live_map): no grant to
-- service_role. Changed functions, each by one added line: public.server, app.door, app.job_visitor_purge.

-- ---------------------------------------------------------------- 1 the visits (kit template)
create table app.visit_live (
  id         bigint generated always as identity primary key,
  session    text not null check (session ~ '^[A-Za-z0-9_-]{8,64}$'),
  visitor    text not null check (visitor ~ '^[A-Za-z0-9_-]{8,64}$'),
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  ended_at   timestamptz,
  path       text not null check (path ~ '^/[^?#[:space:]]*$' and length(path) <= 300),
  source     text check (source ~ '^[a-z0-9_]{1,20}$'),
  device     text check (device in ('phone', 'tablet', 'desktop')),
  country    text check (country ~ '^[A-Z]{2}$'),
  region     text check (region ~ '^[A-Z0-9]{1,3}$'),
  city       text check (length(city) <= 80),
  lat        numeric(5, 2) check (lat between -90 and 90),
  lng        numeric(5, 2) check (lng between -180 and 180),
  pages      integer not null default 1,
  check ((lat is null) = (lng is null))
);
create index visit_live_session on app.visit_live (session, last_seen desc);
create index visit_live_visitor on app.visit_live (visitor, last_seen desc);
create index visit_live_seen on app.visit_live (last_seen desc);
comment on table app.visit_live is 'The Live map: one visit (a new one after 30 quiet minutes). The visitor key is the daily anonymous hash; the place is rounded to 0.01 degree (about 1 km). Deleted after 8 days.';
alter table app.visit_live enable row level security;
revoke all on app.visit_live from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- 2 leads and jobs as pins
-- A lead stands at its town (the middle of it, never the address), else where the visit came from. Its visit is found through the
-- visit's own id, so the map keeps only the daily key and never the browser's id.
create function app.live_map_pins(p_from timestamptz) returns table (id text, kind text, at timestamptz, level text, visitor text, title text, href text, source text, lat double precision, lng double precision, city text, region text, country text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with town as (
    select a.slug, a.name, coalesce(a.lat, x.lat::double precision, y.lat::double precision) as lat, coalesce(a.lng, x.lng::double precision, y.lng::double precision) as lng
      from app.service_area a left join app.place x on x.slug = a.place_slug left join app.place y on y.slug = a.parent_slug)
  select l.id::text, 'lead', l.created_at,
         (select case max(case s.level when 'hot' then 2 when 'warm' then 1 end) when 2 then 'hot' when 1 then 'warm' end from app.visitor_session s where s.lead_id = l.id),
         (select v.visitor from app.visitor_session s join app.visit_live v on v.session = s.sid::text
           where s.vid = case when l.visitor ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then l.visitor::uuid end order by v.last_seen desc limit 1),
         coalesce((select x.name from app.service x where x.slug = l.service_slug), case l.form when 'game' then 'Prize game' else 'A message' end) || coalesce(' in ' || t.name, ''),
         '/staff/leads/' || l.id, nullif(l.source, 'website'), t.lat, t.lng, t.name, case when t.name is not null then 'ON' end, case when t.name is not null then 'CA' end
    from app.lead l left join town t on t.slug = l.area_slug
   where l.created_at >= p_from and l.status <> 'spam' and l.merged_into is null
  union all
  select j.id::text, 'order', j.created_at, null, null, initcap(replace(j.service_type, '_', ' ')) || coalesce(' in ' || t.name, ''), '/staff/jobs/' || j.id, null,
         t.lat, t.lng, t.name, case when t.name is not null then 'ON' end, case when t.name is not null then 'CA' end
    from public.cleanguys_jobs j left join town t on t.slug = app.job_area_slug(j)
   where j.created_at >= p_from and j.status <> 'cancelled' $$;

-- One sign of life from a page: event page (opened), beat (still open, every 45 seconds) or end (closed). Called by the brand's
-- beacon route after the bot check; false when it was not kept. One address starts at most 40 visits and opens 600 pages an hour.
create function app.visit_seen(p jsonb) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_session text := p ->> 'session';
  v_visitor text := p ->> 'visitor';
  v_event text := coalesce(p ->> 'event', 'page');
  v_path text := regexp_replace(split_part(split_part(coalesce(p ->> 'path', ''), '?', 1), '#', 1), '/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{24,})', '/private', 'gi');
  v_lat numeric := case when p ->> 'lat' ~ '^-?\d{1,2}(\.\d+)?$' then round((p ->> 'lat')::numeric, 2) end;
  v_lng numeric := case when p ->> 'lng' ~ '^-?\d{1,3}(\.\d+)?$' then round((p ->> 'lng')::numeric, 2) end;
  r app.visit_live;
begin
  if v_event not in ('page', 'beat', 'end') or v_session is null or v_visitor is null
     or v_session !~ '^[A-Za-z0-9_-]{8,64}$' or v_visitor !~ '^[A-Za-z0-9_-]{8,64}$' then return false; end if;
  v_path := left(v_path, 300);
  if v_path !~ '^/[^?#[:space:]]*$' then v_path := null; end if;
  if v_lat is null or v_lng is null or abs(v_lat) > 90 or abs(v_lng) > 180 then v_lat := null; v_lng := null; end if;
  perform pg_advisory_xact_lock(hashtextextended('visit:' || v_session, 0));
  select * into r from app.visit_live where session = v_session and visitor = v_visitor and last_seen > now() - interval '30 minutes' order by last_seen desc limit 1;
  if v_event = 'end' then
    if r.id is null or r.ended_at is not null then return false; end if;
    update app.visit_live set ended_at = now(), last_seen = now() where id = r.id;
    perform app.live_bump(array['visitors']);
    return true;
  end if;
  if r.id is null then
    if v_path is null or not app.rate_limit('visit-new:' || v_visitor, 40, interval '1 hour') then return false; end if;
    insert into app.visit_live (session, visitor, path, source, device, country, region, city, lat, lng) values (v_session, v_visitor, v_path,
      case when p ->> 'source' ~ '^[a-z0-9_]{1,20}$' then p ->> 'source' end, case when p ->> 'device' in ('phone', 'tablet', 'desktop') then p ->> 'device' end,
      case when p ->> 'country' ~ '^[A-Z]{2}$' then p ->> 'country' end, case when p ->> 'region' ~ '^[A-Z0-9]{1,3}$' then p ->> 'region' end,
      nullif(left(btrim(p ->> 'city'), 80), ''), v_lat, v_lng);
    perform app.live_bump(array['visitors']);
    return true;
  end if;
  -- a beat: at most one write in 15 seconds, and it says nothing new unless the person had left the map
  if v_event = 'beat' then
    if r.ended_at is null and r.last_seen > now() - interval '15 seconds' then return true; end if;
    update app.visit_live set last_seen = now(), ended_at = null where id = r.id;
    if r.ended_at is not null or r.last_seen < now() - interval '2 minutes' then perform app.live_bump(array['visitors']); end if;
    return true;
  end if;
  if not app.rate_limit('visit:' || v_visitor, 600, interval '1 hour') then return false; end if;
  update app.visit_live set last_seen = now(), ended_at = null, path = coalesce(v_path, path), pages = pages + 1,
    lat = coalesce(lat, v_lat), lng = case when lat is null then v_lng else lng end, city = coalesce(city, nullif(left(btrim(p ->> 'city'), 80), '')) where id = r.id;
  perform app.live_bump(array['visitors']);
  return true;
end $$;

-- What the map shows. No sign-in check here: for the brand's own internal route to the hub (signed there), never a browser's.
create function app.live_map_data() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with
  tz as (select ((now() at time zone 'America/Toronto')::date) as today),
  span as (select (today - 6)::timestamp at time zone 'America/Toronto' as from_at, today from tz),
  v as materialized (select x.*, (x.ended_at is null and x.last_seen > now() - interval '2 minutes') as live from app.visit_live x, span where x.last_seen >= span.from_at),
  person as materialized (select distinct on (visitor) * from v order by visitor, live desc, last_seen desc),
  mine as materialized (select * from (select m.*, row_number() over (partition by m.kind, m.id) as n from app.live_map_pins((select from_at from span)) m where m.kind in ('lead', 'order')) q where q.n = 1 order by q.at desc nulls last limit 400),
  pins as (
    select m.kind || ':' || m.id as id, m.kind, coalesce(round(m.lat::numeric, 2), p.lat) as lat, coalesce(round(m.lng::numeric, 2), p.lng) as lng,
      case when m.lat is null then p.city else m.city end as city, case when m.lat is null then p.region else m.region end as region, case when m.lat is null then p.country else m.country end as country,
      case when m.level in ('hot', 'warm', 'cool') then m.level end as level, coalesce(p.live, false) and row_number() over (partition by m.visitor order by m.at desc nulls last, m.id) = 1 as live, p.path, left(m.title, 120) as title,
      case when m.href ~ '^/[^/\\]' then m.href end as href, extract(epoch from (case when p.live then now() else p.last_seen end) - p.first_seen)::integer as seconds, p.device,
      coalesce(m.source, p.source) as source, m.at, 0 as ord
      from mine m left join person p on p.visitor = m.visitor
    union all
    select * from (
      select 'visit:' || p.id, 'visitor', p.lat, p.lng, p.city, p.region, p.country, null, p.live, p.path, null, null,
        extract(epoch from (case when p.live then now() else p.last_seen end) - p.first_seen)::integer, p.device, p.source, p.last_seen, 1
        from person p where not exists (select 1 from mine m where m.visitor = p.visitor) order by p.live desc, p.last_seen desc limit 600) q)
  select jsonb_build_object('at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'stale', false,
    'live_now', (select count(distinct visitor) from v where live),
    'today', (select count(distinct visitor) from v, span where (v.last_seen at time zone 'America/Toronto')::date = span.today),
    'days', (select jsonb_agg(jsonb_build_object('day', d.day, 'n', d.n) order by d.day) from (
               select g::date as day, count(distinct v.visitor) as n from span, generate_series(span.today - 6, span.today, interval '1 day') g
                 left join v on (v.last_seen at time zone 'America/Toronto')::date = g::date group by 1) d),
    'unplaced', (select count(*) from pins where lat is null or lng is null),
    'pins', coalesce((select jsonb_agg(to_jsonb(pins) - 'ord' order by live desc, ord, at desc nulls last) from pins), '[]'::jsonb))
$$;

-- The staff read: {by, aal}. The database checks the person again, whatever the route did.
create function app.live_map(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if p ->> 'aal' is distinct from 'aal2' then raise exception 'Confirm your second step to continue.' using errcode = '42501'; end if;
  if not exists (select 1 from app.staff s where s.id::text = p ->> 'by' and s.active and s.suspended_at is null and ((s.owner or s.role = 'admin') or s.role = 'sales')) then
    raise exception 'You do not have access.' using errcode = '42501';
  end if;
  return app.live_map_data();
end $$;

-- The brand's daily job: visits older than 8 days go. Returns how many.
create function app.visit_live_purge() returns integer
language sql security definer set search_path = app, pg_temp as $$
  with d as (delete from app.visit_live where last_seen < now() - interval '8 days' returning 1) select count(*)::integer from d $$;

revoke all on function app.live_map_pins(timestamptz), app.visit_seen(jsonb), app.live_map(jsonb), app.live_map_data(), app.visit_live_purge() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- 3 the entries
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'lens_state' then return app.lens_state();$old$,
  $new$    when 'lens_state' then return app.lens_state();
    when 'visit_seen' then return to_jsonb(app.visit_seen(p));
    when 'live_map_data' then return app.live_map_data();$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_read:visitors' then$old$,
  $new$    when 'staff_read:live_map' then perform app.require_role('sales'); return app.live_map(jsonb_build_object('by', p_staff, 'aal', p_aal));
    when 'staff_read:visitors' then$new$);
-- the daily purge at 03:10 takes the map's visits too
select pg_temp.patch_fn('app.job_visitor_purge()'::regprocedure, $old$(select count(*) from e))::integer$old$, $new$(select count(*) from e) + app.visit_live_purge())::integer$new$);

-- ---------------------------------------------------------------- 4 the privacy policy says it (a new version, waiting for an Admin's approval in Settings)
insert into app.legal_text (slug, version, title, body_md)
select slug, version + 1, title, replace(body_md, $o$
- **Messages and calls.**$o$, $n$
- **The area a visit comes from.** For each visit we note the approximate area (about a town), worked out from the network connection, so our team can see on a map where visits come from. We keep the area for 8 days, never the network address.
- **Messages and calls.**$n$)
  from app.legal_text where slug = 'privacy' and version = (select max(version) from app.legal_text where slug = 'privacy');
do $$ begin
  if (select body_md from app.legal_text where slug = 'privacy' order by version desc limit 1) not like '%The area a visit comes from%' then raise exception 'the privacy text has no line on the area of a visit'; end if;
end $$;
update app.schema_marker set version = 133, applied_at = now();
