-- 0128 Weather for outdoor jobs: twice a day the forecast for the next days is kept per forecast city, and a scheduled job
-- whose service has a limit (rain, wind, cold) shows a flag on the schedule, on the job and to the crew. The day before,
-- Dispatch gets a To-do with the next day the crew is free and the weather is fine. Nothing is moved or sent by itself:
-- Dispatch save the new day on the job, as for any other change. No forecast, no flags: nothing else depends on it.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint) values
  ('weather_on', 'true', 'weather', 'Check the forecast for outdoor jobs', 'Read twice a day from Environment and Climate Change Canada.'),
  ('weather_driveway_sealing_wet_pct', '40', 'weather', 'Driveway sealing: rain chance (percent)', 'A job is flagged from this chance of rain or snow. Empty for no limit.'),
  ('weather_driveway_sealing_low_c', '10', 'weather', 'Driveway sealing: coldest night (degrees C)', 'A job is flagged when the night before or after is colder. Empty for no limit.'),
  ('weather_pressure_washing_wet_pct', '60', 'weather', 'Pressure washing: rain chance (percent)', 'A job is flagged from this chance of rain or snow. Empty for no limit.'),
  ('weather_window_cleaning_wind_kmh', '40', 'weather', 'Window cleaning: wind (km/h)', 'A job is flagged from this wind or gust. Empty for no limit.'),
  ('weather_gutter_cleaning_wind_kmh', '40', 'weather', 'Gutter cleaning: wind (km/h)', 'A job is flagged from this wind or gust. Empty for no limit.');

create table app.weather_day (
  station  text not null,
  day      date not null,
  lat      double precision not null,
  lng      double precision not null,
  wet_pct  integer,
  wind_kmh integer,
  low_c    numeric(5,1),
  high_c   numeric(5,1),
  summary  text,
  seen_at  timestamptz not null default now(),
  primary key (station, day)
);
comment on table app.weather_day is 'Forecast by city and day (Environment and Climate Change Canada). Read again twice a day; old days are deleted (0128).';
alter table app.weather_day enable row level security;
revoke all on app.weather_day from public, anon, authenticated;

-- a limit of a service, null when it has none ("weather_<service>_<what>")
create function app.weather_limit(p_service text, p_what text) returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when s.value #>> '{}' ~ '^-?[0-9]+$' then (s.value #>> '{}')::integer end from app.settings s where s.key = 'weather_' || replace(p_service, '-', '_') || '_' || p_what $$;
create function app.weather_minds(p_service text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(app.weather_limit(p_service, 'wet_pct'), app.weather_limit(p_service, 'wind_kmh'), app.weather_limit(p_service, 'low_c')) is not null $$;

-- where a service area is; a district without its own point takes its city's
create function app.weather_point(p_area text, out lat double precision, out lng double precision) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select x.lat::double precision, x.lng::double precision from app.service_area a join app.place x on x.slug in (a.slug, a.place_slug, a.parent_slug) and x.lat is not null and x.lng is not null
   where a.slug = p_area order by x.slug = a.slug desc, x.slug = a.place_slug desc nulls last limit 1 $$;

-- the forecast nearest an area on a day, read within the last day and a half and within about 60 km
create function app.weather_at(p_area text, p_day date) returns app.weather_day language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select w.* from app.weather_point(p_area) p join app.weather_day w on w.day = p_day and w.seen_at > now() - interval '36 hours'
   where power((w.lat - p.lat) * 111, 2) + power((w.lng - p.lng) * 80, 2) < 3600
   order by power((w.lat - p.lat) * 111, 2) + power((w.lng - p.lng) * 80, 2) limit 1 $$;

create function app.weather_reasons(p_service text, w app.weather_day) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select array_remove(array[
    case when w.wet_pct >= app.weather_limit(p_service, 'wet_pct') then case when w.wet_pct >= 100 then 'rain or snow expected' else w.wet_pct || '% chance of rain or snow' end end,
    case when w.wind_kmh >= app.weather_limit(p_service, 'wind_kmh') then 'wind up to ' || w.wind_kmh || ' km/h' end,
    case when coalesce(w.low_c, w.high_c) < app.weather_limit(p_service, 'low_c') then 'down to ' || trim_scale(coalesce(w.low_c, w.high_c)) || ' degrees' end], null) $$;

-- the flag of a job on its day: null when the weather is fine, unknown, or the job is under way
create function app.job_weather(j public.cleanguys_jobs) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('day', w.day, 'why', array_to_string(r, ', '), 'summary', w.summary, 'seen_at', w.seen_at)
    from app.weather_at(app.job_area_slug(j), j.scheduled_date) w cross join lateral app.weather_reasons(app.job_service_slug(j), w) r
   where app.setting_bool('weather_on', true) and j.status in ('scheduled', 'assigned') and j.scheduled_date >= (now() at time zone 'America/Toronto')::date and w.day is not null and cardinality(r) > 0 $$;

-- the next day in the forecast with fine weather when the job's own crew is free at the same time
create function app.job_weather_next(j public.cleanguys_jobs) returns date language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select d.day from generate_series(j.scheduled_date + 1, (now() at time zone 'America/Toronto')::date + 7, interval '1 day') g cross join lateral (select g::date as day) d
    cross join lateral app.weather_at(app.job_area_slug(j), d.day) w
   where w.day is not null and cardinality(app.weather_reasons(app.job_service_slug(j), w)) = 0
     and (j.fleet_id is null or app.crew_conflict(j.fleet_id, d.day, j.scheduled_time_start, j.scheduled_time_end, j.id) is null)
   order by d.day limit 1 $$;

-- what to read: the box around the jobs of the next days whose service minds the weather; null when there is none
create function app.weather_begin() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when app.setting_bool('weather_on', true) and count(p.lat) > 0 then jsonb_build_object('west', min(p.lng) - 0.4, 'south', min(p.lat) - 0.3, 'east', max(p.lng) + 0.4, 'north', max(p.lat) + 0.3) end
    from public.cleanguys_jobs j cross join lateral app.weather_point(app.job_area_slug(j)) p
   where j.status in ('scheduled', 'assigned') and j.scheduled_date between (now() at time zone 'America/Toronto')::date and (now() at time zone 'America/Toronto')::date + 7
     and app.weather_minds(app.job_service_slug(j)) $$;

create function app.weather_save(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_today date := (now() at time zone 'America/Toronto')::date; r record; v_next date; n integer := 0; v_title text;
begin
  insert into app.weather_day (station, day, lat, lng, wet_pct, wind_kmh, low_c, high_c, summary)
  select distinct on (left(s ->> 'name', 80), (d ->> 'day')::date) left(s ->> 'name', 80), (d ->> 'day')::date, (s ->> 'lat')::double precision, (s ->> 'lng')::double precision, (d ->> 'wet_pct')::numeric::integer, (d ->> 'wind_kmh')::numeric::integer, (d ->> 'low_c')::numeric,
         (d ->> 'high_c')::numeric, left(d ->> 'text', 400)
    from jsonb_array_elements(coalesce(p -> 'stations', '[]'::jsonb)) s cross join lateral jsonb_array_elements(coalesce(s -> 'days', '[]'::jsonb)) d
   where (d ->> 'day')::date between v_today and v_today + 10
  on conflict (station, day) do update set lat = excluded.lat, lng = excluded.lng, wet_pct = excluded.wet_pct, wind_kmh = excluded.wind_kmh, low_c = excluded.low_c, high_c = excluded.high_c, summary = excluded.summary, seen_at = now();
  delete from app.weather_day where day < v_today or seen_at < now() - interval '3 days';
  -- a To-do whose job is fine again closes itself
  update app.todo t set done_at = now(), closed_by = 'rule' from public.cleanguys_jobs j where j.id = t.job_id and t.kind = 'job_weather' and t.done_at is null and app.job_weather(j) is null;
  for r in select j.*, x ->> 'why' as why from public.cleanguys_jobs j cross join lateral app.job_weather(j) x where j.scheduled_date in (v_today, v_today + 1) and x is not null loop
    v_title := 'Weather for job ' || r.job_number || ' on ' || to_char(r.scheduled_date, 'FMMonth FMDD');
    continue when exists (select 1 from app.todo t where t.job_id = r.id and t.kind = 'job_weather' and t.title = v_title);
    v_next := app.job_weather_next((select j from public.cleanguys_jobs j where j.id = r.id));
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, fleet_id, url)
    values (v_title, upper(left(r.why, 1)) || substr(r.why, 2) || '. ' || coalesce('Next fine day with the crew free: ' || to_char(v_next, 'FMDay, FMMonth FMDD') || '.', 'No fine day with the crew free in the forecast yet.'),
      1, 'weather', 'job_weather', 'dispatch', now() + interval '3 hours', v_today, r.id, r.fleet_id, '/staff/jobs/' || r.id);
    n := n + 1;
  end loop;
  perform app.live_bump(array['jobs', 'todos']);
  return jsonb_build_object('todos', n);
end $$;

create function app.job_weather_moved() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.scheduled_date is distinct from old.scheduled_date or new.status not in ('scheduled', 'assigned') then
    update app.todo set done_at = now(), closed_by = 'rule' where job_id = new.id and kind = 'job_weather' and done_at is null;
  end if;
  return new;
end $$;
create trigger job_weather_moved after update of scheduled_date, status on public.cleanguys_jobs for each row execute function app.job_weather_moved();

-- ------------------------------------------------------------------ the three places that show it
select pg_temp.patch_fn('app.sched_board(jsonb)'::regprocedure, $old$'series', j.series_id is not null,$old$, $new$'series', j.series_id is not null, 'weather', app.job_weather(j) ->> 'why',$new$);
select pg_temp.patch_fn('app.job_get(jsonb)'::regprocedure, $old$    'clash', case when j.fleet_id$old$, $new$    'weather', (select w || jsonb_build_object('next', app.job_weather_next(j)) from app.job_weather(j) w where w is not null),
    'clash', case when j.fleet_id$new$);
select pg_temp.patch_fn('app.sub_job(jsonb)'::regprocedure, $old$jsonb_build_object('mine', true)$old$, $new$jsonb_build_object('mine', true, 'weather', app.job_weather(j))$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_sub_watch' then$old$, $new$    when 'weather_begin' then return app.weather_begin();
    when 'weather_save' then return app.weather_save(p);
    when 'job_sub_watch' then$new$);

do $$
declare f text;
begin
  foreach f in array array['weather_limit(text, text)', 'weather_minds(text)', 'weather_point(text)', 'weather_at(text, date)', 'weather_reasons(text, app.weather_day)', 'job_weather(public.cleanguys_jobs)',
    'job_weather_next(public.cleanguys_jobs)', 'weather_begin()', 'weather_save(jsonb)', 'job_weather_moved()'] loop
    execute 'revoke all on function app.' || f || ' from public, anon, authenticated';
  end loop;
end $$;
update app.schema_marker set version = 128, applied_at = now();
