-- R3 scheduling and the crew day. Every crew is a subcontractor company (CleanGuys does no work in house), so a crew
-- calendar is the company's: its working hours per weekday (standard hours until it sets its own), its time off, how
-- many teams it runs at once, and its jobs. A company is free for a window when the window is inside its hours, not in
-- time off, the day is not full, and fewer jobs than its teams overlap the window with the travel time added on both
-- sides. Dispatch see the week board and, on a job, which companies are free with the reason and the next free slot.
-- Scheduling a busy company is refused unless Dispatch book it anyway; any clash, however it happened, alerts Dispatch
-- at once. First-come offers go only to free companies, and a company cannot accept a job its calendar has no room for.
-- Recurring cleans: a job repeated every N weeks makes its next visit ahead of time, once per date, with the same
-- company when it is free. Reschedule rules: the client moves a job online up to a number of times and not inside the
-- last hours; a moved or cancelled job tells its company. The crew day: clock in and out per job (with the place when
-- the phone gives it), notes to Dispatch, hours on the pay view.
-- from CarmaCars 2792 (which cars are free, with the reason and the next free slot), 0466/2815 (calendar and clash
-- alerts), 0015 scheduled jobs and f/notifications reminders (recurring visits, new for CleanGuys), 0940 (field shifts
-- and clock in/out with location), 0151 (field pay); car became crew company, booking became job.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('sched_default_hours', '{"1":["08:00","18:00"],"2":["08:00","18:00"],"3":["08:00","18:00"],"4":["08:00","18:00"],"5":["08:00","18:00"],"6":["08:00","16:00"]}', 'scheduling',
   'Standard working hours', 'Used for a company until it sets its own. Days by number: 0 Sunday to 6 Saturday. A day left out is a day off.', false),
  ('sched_travel_minutes', '30', 'scheduling', 'Travel time between jobs (minutes)', 'Added before and after every job when checking whether a company is free.', false),
  ('sched_job_minutes', '120', 'scheduling', 'Job length when none is set (minutes)', 'Used for a job with an arrival time but no end.', false),
  ('sched_jobs_per_team_day', '4', 'scheduling', 'Most jobs a team does in a day', 'A company is full for a day at this number times its teams.', false),
  ('recurring_on', 'true', 'scheduling', 'Recurring cleans', 'Make each repeat visit ahead of time.', false),
  ('recurring_lead_days', '14', 'scheduling', 'Days ahead a repeat visit is made', 'The visit is booked with its company (when free) and the client is emailed.', false),
  ('reschedule_min_hours', '24', 'scheduling', 'Hours before a visit when the client can no longer move it online', 'Inside this the client calls; Dispatch can still move it.', false),
  ('reschedule_max', '2', 'scheduling', 'Times a client can move one job online', 'After this the client calls.', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ the crew calendar
alter table public.cleanguys_fleets add column teams integer not null default 1 check (teams between 1 and 20);
create table app.crew_hours (
  fleet_id uuid not null references public.cleanguys_fleets (id) on delete cascade,
  weekday  smallint not null check (weekday between 0 and 6),
  starts   time not null,
  ends     time not null,
  primary key (fleet_id, weekday),
  check (ends > starts)
);
create table app.crew_time_off (
  id         uuid primary key default gen_random_uuid(),
  fleet_id   uuid not null references public.cleanguys_fleets (id) on delete cascade,
  from_day   date not null,
  to_day     date not null,
  reason     text check (length(reason) <= 200),
  created_at timestamptz not null default now(),
  check (to_day >= from_day and to_day - from_day <= 120)
);
create index crew_time_off_fleet on app.crew_time_off (fleet_id, from_day);

-- ------------------------------------------------------------------ recurring cleans
create table app.job_series (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique,
  source_job_id uuid not null unique references public.cleanguys_jobs (id),
  customer_id   uuid references public.cleanguys_customers (id),
  customer_email text not null,
  service_type  text not null,
  service_address jsonb not null default '{}'::jsonb,
  notes         text,
  lines         jsonb not null default '[]'::jsonb,
  total_cents   integer not null check (total_cents > 0),  -- each visit's price with HST
  every_weeks   integer not null check (every_weeks between 1 and 52),
  next_on       date not null,
  until_on      date,
  starts        time,
  ends          time,
  fleet_id      uuid references public.cleanguys_fleets (id) on delete set null,
  status        text not null default 'active' check (status in ('active', 'paused', 'ended')),
  ended_reason  text check (length(ended_reason) <= 300),
  created_by    uuid references app.staff (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create sequence app.series_number start 101;
revoke all on sequence app.series_number from public, anon, authenticated;
create index job_series_due on app.job_series (next_on) where status = 'active';
create index job_series_customer on app.job_series (customer_id);
create index job_series_fleet on app.job_series (fleet_id);
create index job_series_created_by on app.job_series (created_by);
create index job_series_email on app.job_series (lower(customer_email));
alter table public.cleanguys_jobs add column series_id uuid references app.job_series (id), add column occurrence_on date;
create index cleanguys_jobs_series on public.cleanguys_jobs (series_id);
create unique index cleanguys_jobs_one_visit on public.cleanguys_jobs (series_id, occurrence_on) where series_id is not null;

-- ------------------------------------------------------------------ the crew day
-- one open clock per job: a company clocks in on the job and out when it leaves (the old portal's table, extended)
create unique index cleanguys_time_entries_open on public.cleanguys_time_entries (job_id) where clock_out is null;
create table app.job_note (
  id         uuid primary key default gen_random_uuid(),
  job_id     uuid not null references public.cleanguys_jobs (id) on delete cascade,
  fleet_id   uuid references public.cleanguys_fleets (id) on delete cascade,
  staff_id   uuid references app.staff (id) on delete set null,
  body       text not null check (length(btrim(body)) between 2 and 2000),
  created_at timestamptz not null default now(),
  check ((fleet_id is null) <> (staff_id is null))
);
create index job_note_job on app.job_note (job_id, created_at desc);
create index job_note_fleet on app.job_note (fleet_id);
create index job_note_staff on app.job_note (staff_id);

do $$
declare t text;
begin
  foreach t in array array['crew_hours', 'crew_time_off', 'job_series', 'job_note'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ is a company free?
create function app.job_minutes(j public.cleanguys_jobs) returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(case when j.scheduled_time_end > j.scheduled_time_start then (extract(epoch from j.scheduled_time_end - j.scheduled_time_start) / 60)::integer end,
                  nullif(j.estimated_duration_mins, 0), app.setting_int('sched_job_minutes', 120)) $$;

-- The company's working window on a day: its own hours once it set any, else the standard hours. Null: a day off.
create function app.crew_window(p_fleet uuid, p_day date) returns jsonb language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from app.crew_hours where fleet_id = p_fleet)
    then (select jsonb_build_object('starts', to_char(starts, 'HH24:MI'), 'ends', to_char(ends, 'HH24:MI')) from app.crew_hours where fleet_id = p_fleet and weekday = extract(dow from p_day))
    else (select jsonb_build_object('starts', d ->> 0, 'ends', d ->> 1) from (select app.setting('sched_default_hours') -> (extract(dow from p_day)::integer)::text d) x where d is not null) end $$;

-- Why a company is not free for a window (null: free). p_job is the job being placed (never a clash with itself).
create function app.crew_conflict(p_fleet uuid, p_day date, p_start time, p_end time, p_job uuid default null) returns text
language plpgsql stable security definer set search_path = '' as $$
declare f public.cleanguys_fleets; w jsonb; v_end time; v_buf interval := make_interval(mins => greatest(app.setting_int('sched_travel_minutes', 30), 0));
  v_off app.crew_time_off; v_busy integer; v_with text;
begin
  select * into f from public.cleanguys_fleets where id = p_fleet;
  if not found or f.status <> 'active' then return 'Not taking jobs'; end if;
  if p_day is null then return null; end if;
  select * into v_off from app.crew_time_off where fleet_id = p_fleet and p_day between from_day and to_day limit 1;
  if found then return 'Time off' || coalesce(': ' || v_off.reason, ''); end if;
  w := app.crew_window(p_fleet, p_day);
  if w is null then return 'Does not work on ' || to_char(p_day, 'FMDay') || 's'; end if;
  if (select count(*) from public.cleanguys_jobs o where o.fleet_id = p_fleet and o.scheduled_date = p_day and o.id is distinct from p_job
        and o.status in ('scheduled', 'assigned', 'en_route', 'in_progress')) >= f.teams * greatest(app.setting_int('sched_jobs_per_team_day', 4), 1) then
    return 'Full on ' || to_char(p_day, 'FMMonth FMDD');
  end if;
  if p_start is null then return null; end if;
  v_end := coalesce(p_end, p_start + make_interval(mins => app.setting_int('sched_job_minutes', 120)));
  if p_start < (w ->> 'starts')::time or v_end > (w ->> 'ends')::time then return 'Outside working hours (' || (w ->> 'starts') || ' to ' || (w ->> 'ends') || ')'; end if;
  select count(*), min(o.job_number || ' ' || to_char(o.scheduled_time_start, 'HH24:MI') || ' to ' || to_char(o.scheduled_time_start + make_interval(mins => app.job_minutes(o)), 'HH24:MI'))
    into v_busy, v_with
    from public.cleanguys_jobs o where o.fleet_id = p_fleet and o.scheduled_date = p_day and o.id is distinct from p_job and o.scheduled_time_start is not null
      and o.status in ('scheduled', 'assigned', 'en_route', 'in_progress')
      and o.scheduled_time_start - v_buf < v_end and o.scheduled_time_start + make_interval(mins => app.job_minutes(o)) + v_buf > p_start;
  if v_busy >= f.teams then return 'Busy with job ' || v_with || ', with travel time'; end if;
  return null;
end $$;

-- The first free window of p_minutes from a day on (half-hour steps, two weeks ahead), or null.
create function app.crew_next_free(p_fleet uuid, p_from date, p_minutes integer, p_job uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d date; w jsonb; t time; v_min interval := make_interval(mins => greatest(coalesce(p_minutes, 120), 30));
begin
  for i in 0..13 loop
    d := greatest(p_from, (now() at time zone 'America/Toronto')::date) + i;
    w := app.crew_window(p_fleet, d);
    continue when w is null;
    t := (w ->> 'starts')::time;
    while t + v_min <= (w ->> 'ends')::time and t + v_min > t loop
      if app.crew_conflict(p_fleet, d, t, t + v_min, p_job) is null then return jsonb_build_object('date', d, 'start', to_char(t, 'HH24:MI')); end if;
      t := t + interval '30 minutes';
    end loop;
  end loop;
  return null;
end $$;

-- A clash on a booked job, however it came about (booked anyway, a moved date, a company's time off): Dispatch are
-- told at once, once per job, company and window.
create function app.job_clash_watch() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_why text;
begin
  if new.fleet_id is null or new.scheduled_date is null or new.status not in ('scheduled', 'assigned') then return new; end if;
  v_why := app.crew_conflict(new.fleet_id, new.scheduled_date, new.scheduled_time_start, new.scheduled_time_end, new.id);
  if v_why is null then return new; end if;
  perform app.notify_staff('staff_calendar_conflict', array['dispatch'], 'Calendar clash on job ' || new.job_number || ': ' || v_why, '/staff/jobs/' || new.id,
    jsonb_build_object('job_number', new.job_number, 'company', (select name from public.cleanguys_fleets where id = new.fleet_id), 'date', to_char(new.scheduled_date, 'FMDay, FMMonth FMDD'), 'reason', v_why),
    'urgent', 'staff_calendar_conflict:' || new.id || ':' || new.fleet_id || ':' || new.scheduled_date || ':' || coalesce(new.scheduled_time_start::text, ''));
  return new;
end $$;
create trigger job_clash_watch after insert or update of fleet_id, scheduled_date, scheduled_time_start, scheduled_time_end on public.cleanguys_jobs
  for each row execute function app.job_clash_watch();

-- ------------------------------------------------------------------ Dispatch: schedule, the board, who is free
create or replace function app.job_schedule(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; v_date date; v_start time; v_end time; v_fleet uuid; v_why text; v_force boolean := coalesce((p ->> 'force')::boolean, false);
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.status not in ('requested', 'quote_accepted', 'scheduled', 'assigned') then raise exception 'This job is % and cannot be scheduled again.', replace(j.status, '_', ' ') using errcode = 'P0001'; end if;
  if coalesce(p ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_date := (p ->> 'date')::date; end if;
  if v_date is null or v_date < (now() at time zone 'America/Toronto')::date then raise exception 'Choose a date from today on.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'fleet_id', '') ~ '^[0-9a-f-]{36}$' then v_fleet := (p ->> 'fleet_id')::uuid; end if;
  if not exists (select 1 from public.cleanguys_fleets where id = v_fleet and status = 'active') then raise exception 'Choose an active crew.' using errcode = 'P0001'; end if;
  if j.site_id is not null and v_fleet <> j.site_id then raise exception 'This job is from a partner site: its own company does it.' using errcode = 'P0001'; end if;
  begin v_start := nullif(p ->> 'start', '')::time; v_end := nullif(p ->> 'end', '')::time; exception when others then raise exception 'Write the arrival window as times, like 09:00 and 11:00.' using errcode = 'P0001'; end;
  if v_start is not null and v_end is not null and v_end <= v_start then raise exception 'The window must end after it starts.' using errcode = 'P0001'; end if;
  v_why := app.crew_conflict(v_fleet, v_date, v_start, v_end, j.id);
  if v_why is not null and not v_force then
    raise exception 'This crew is not free then: %. Choose another crew or time, or tick Book anyway.', v_why using errcode = 'P0001';
  end if;
  update public.cleanguys_jobs set fleet_id = v_fleet, scheduled_date = v_date, scheduled_time_start = v_start, scheduled_time_end = v_end,
    sub_accepted_at = case when v_fleet is distinct from j.fleet_id then now() else sub_accepted_at end,
    sub_checklist = case when v_fleet is distinct from j.fleet_id then '{}'::jsonb else sub_checklist end,
    status = case when status in ('requested', 'quote_accepted') then 'scheduled' else status end, updated_at = now() where id = j.id;
  update app.job_offer set status = 'withdrawn', decided_at = now() where job_id = j.id and status = 'open';
  -- the companies hear about it: a new company gets the job, the old one loses it, the same one gets the new day
  if j.fleet_id is not null and j.fleet_id <> v_fleet then
    perform app.sub_tell(j.fleet_id, 'subcontractor_job_removed', 'Job ' || j.job_number || ' was taken back', '', jsonb_build_object('job_number', j.job_number,
      'date', to_char(j.scheduled_date, 'FMDay, FMMonth FMDD'), 'reason', 'Dispatch moved it to another crew', 'soon', j.scheduled_date <= (now() at time zone 'America/Toronto')::date + 1), j.id::text || ':' || to_char(now(), 'YYYYMMDDHH24MISS'));
  end if;
  if j.fleet_id is distinct from v_fleet then
    perform app.sub_tell(v_fleet, 'subcontractor_job_confirmed', 'Job ' || j.job_number || ' is yours', '/jobs/' || j.id,
      jsonb_build_object('job_number', j.job_number, 'service', initcap(replace(j.service_type, '_', ' ')), 'date', to_char(v_date, 'FMDay, FMMonth FMDD'),
        'payout', app.money(coalesce(j.sub_payout_cents, app.sub_default_payout(j)))), j.id::text || ':' || v_fleet);
  elsif j.scheduled_date is distinct from v_date or j.scheduled_time_start is distinct from v_start or j.scheduled_time_end is distinct from v_end then
    perform app.sub_tell(v_fleet, 'subcontractor_job_moved', 'Job ' || j.job_number || ' moved to ' || to_char(v_date, 'FMMonth FMDD'), '/jobs/' || j.id,
      jsonb_build_object('job_number', j.job_number, 'date', to_char(v_date, 'FMDay, FMMonth FMDD'), 'window', case when v_start is not null then to_char(v_start, 'HH24:MI') || coalesce(' to ' || to_char(v_end, 'HH24:MI'), '') end),
      j.id::text || ':' || v_date || ':' || coalesce(v_start::text, ''));
  end if;
  insert into app.activity (kind, summary, url) values ('job', 'Job ' || j.job_number || ' scheduled for ' || to_char(v_date, 'FMMonth FMDD') || case when v_why is not null then ' (booked anyway: ' || v_why || ')' else '' end, '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'activity', 'sub:' || v_fleet::text]);
  return jsonb_build_object('ok', true, 'clash', v_why);
end $$;

-- The week board: every active company, its hours and time off, its jobs per day; and the jobs still to schedule.
create function app.sched_board(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  with d as (select coalesce(case when coalesce(p ->> 'from', '') ~ '^\d{4}-\d{2}-\d{2}$' then (p ->> 'from')::date end, (now() at time zone 'America/Toronto')::date) f),
  days as (select (d.f + i)::date as day from d, generate_series(0, 6) i)
  select jsonb_build_object('from', (select f from d), 'days', (select jsonb_agg(x.day order by x.day) from days x),
    'crews', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'teams', f.teams,
        'days', (select jsonb_agg(jsonb_build_object('day', x.day, 'window', app.crew_window(f.id, x.day),
            'off', (select t.reason from app.crew_time_off t where t.fleet_id = f.id and x.day between t.from_day and t.to_day limit 1),
            'off_set', exists (select 1 from app.crew_time_off t where t.fleet_id = f.id and x.day between t.from_day and t.to_day),
            'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'job_number', j.job_number, 'status', j.status, 'start', to_char(j.scheduled_time_start, 'HH24:MI'),
                'end', to_char(coalesce(j.scheduled_time_end, j.scheduled_time_start + make_interval(mins => app.job_minutes(j))), 'HH24:MI'), 'city', j.service_address ->> 'city',
                'service', initcap(replace(j.service_type, '_', ' ')), 'series', j.series_id is not null,
                'clash', app.crew_conflict(f.id, x.day, j.scheduled_time_start, j.scheduled_time_end, j.id)) order by j.scheduled_time_start nulls last), '[]'::jsonb)
              from public.cleanguys_jobs j where j.fleet_id = f.id and j.scheduled_date = x.day and j.status in ('scheduled', 'assigned', 'en_route', 'in_progress', 'completed', 'invoiced', 'paid')))
          order by x.day) from days x)) order by f.name), '[]'::jsonb)
      from public.cleanguys_fleets f where f.status = 'active'),
    'to_schedule', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'job_number', j.job_number, 'service', initcap(replace(j.service_type, '_', ' ')), 'city', j.service_address ->> 'city',
        'preferred_date', j.preferred_date) order by j.preferred_date nulls last, j.created_at), '[]'::jsonb)
      from public.cleanguys_jobs j where j.status in ('quote_accepted', 'requested') or j.status in ('scheduled', 'assigned') and (j.fleet_id is null or j.scheduled_date is null)),
    'series', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'number', s.number, 'service', initcap(replace(s.service_type, '_', ' ')), 'city', s.service_address ->> 'city',
        'every_weeks', s.every_weeks, 'next_on', s.next_on, 'until_on', s.until_on, 'status', s.status, 'company', (select name from public.cleanguys_fleets where id = s.fleet_id),
        'client', (select name from public.cleanguys_customers where id = s.customer_id)) order by s.status, s.next_on), '[]'::jsonb) from app.job_series s where s.status <> 'ended')) $$;

-- On a job: each active company that does its service in its area, free or why not, and its next free window.
create function app.sched_free(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'why', w.why,
      'next', case when w.why is not null then app.crew_next_free(f.id, coalesce(j.scheduled_date, j.preferred_date, (now() at time zone 'America/Toronto')::date), app.job_minutes(j), j.id) end)
    order by w.why is not null, f.rating desc nulls last, f.name), '[]'::jsonb)
  from public.cleanguys_jobs j
    join public.cleanguys_fleets f on f.status = 'active' and (j.site_id = f.id or j.site_id is null and not f.is_cleanguys and app.job_service_slug(j) = any (f.services) and app.job_area_slug(j) = any (f.service_areas))
    cross join lateral (select app.crew_conflict(f.id, coalesce(nullif(p ->> 'date', '')::date, j.scheduled_date, j.preferred_date), coalesce(nullif(p ->> 'start', '')::time, j.scheduled_time_start),
                          coalesce(nullif(p ->> 'end', '')::time, j.scheduled_time_end), j.id) why) w
  where j.id = (p ->> 'id')::uuid $$;

-- the job page: the crew's notes and clock, the repeat, and whether its company is free for it
select pg_temp.patch_fn('app.job_get(jsonb)'::regprocedure, $old$'start', j.scheduled_time_start, 'end', j.scheduled_time_end, 'fleet_id', j.fleet_id,$old$,
  $new$'start', j.scheduled_time_start, 'end', j.scheduled_time_end, 'fleet_id', j.fleet_id,
    'clash', case when j.fleet_id is not null and j.status in ('scheduled', 'assigned') then app.crew_conflict(j.fleet_id, j.scheduled_date, j.scheduled_time_start, j.scheduled_time_end, j.id) end,
    'free', case when j.status in ('requested', 'quote_accepted', 'scheduled', 'assigned') then app.sched_free(jsonb_build_object('id', j.id)) end,
    'notes_crew', (select coalesce(jsonb_agg(jsonb_build_object('body', n.body, 'at', n.created_at, 'by', coalesce((select name from public.cleanguys_fleets where id = n.fleet_id), (select name from app.staff where id = n.staff_id)), 'crew', n.fleet_id is not null) order by n.created_at desc), '[]'::jsonb) from app.job_note n where n.job_id = j.id),
    'clock', (select coalesce(jsonb_agg(jsonb_build_object('in', t.clock_in, 'out', t.clock_out, 'minutes', t.duration_mins, 'at_in', t.gps_location_start is not null, 'at_out', t.gps_location_end is not null) order by t.clock_in), '[]'::jsonb) from public.cleanguys_time_entries t where t.job_id = j.id),
    'series', (select jsonb_build_object('id', s.id, 'number', s.number, 'every_weeks', s.every_weeks, 'next_on', s.next_on, 'until_on', s.until_on, 'status', s.status) from app.job_series s where s.id = j.series_id or s.source_job_id = j.id limit 1),$new$);

-- a note on a job from Dispatch, read by its company on the job day
create function app.job_note_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'body', ''))) < 2 then raise exception 'Write the note.' using errcode = 'P0001'; end if;
  insert into app.job_note (job_id, staff_id, body) values (j.id, app.actor(), btrim(left(p ->> 'body', 2000)));
  perform app.live_bump(array['jobs', case when j.fleet_id is not null then 'sub:' || j.fleet_id::text else 'jobs' end]);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ offers respect the calendar
select pg_temp.patch_fn('app.job_offer_make(jsonb)'::regprocedure,
  $old$and (v_mode = 'first_come' and app.job_service_slug(j) = any (x.services) and app.job_area_slug(j) = any (x.service_areas) or$old$,
  $new$and (v_mode = 'first_come' and app.job_service_slug(j) = any (x.services) and app.job_area_slug(j) = any (x.service_areas) and app.crew_conflict(x.id, v_day, j.scheduled_time_start, j.scheduled_time_end, j.id) is null or$new$);
select pg_temp.patch_fn('app.job_offer_make(jsonb)'::regprocedure,
  $old$raise exception 'No active company does % in this area yet. Assign one by hand, or add a company.'$old$,
  $new$raise exception 'No active company that does % in this area is free that day. Assign one by hand, or choose another date.'$new$);
select pg_temp.patch_fn('app.sub_offer_answer(jsonb)'::regprocedure,
  $old$  if j.status not in ('quote_accepted', 'requested', 'scheduled', 'assigned') then raise exception 'This job is no longer open.' using errcode = 'P0001'; end if;$old$,
  $new$  if j.status not in ('quote_accepted', 'requested', 'scheduled', 'assigned') then raise exception 'This job is no longer open.' using errcode = 'P0001'; end if;
  if app.crew_conflict(f.id, coalesce(j.scheduled_date, j.preferred_date), j.scheduled_time_start, j.scheduled_time_end, j.id) is not null then
    raise exception 'Your calendar has no room for this job: %. Free the time on your Calendar page, or decline.', app.crew_conflict(f.id, coalesce(j.scheduled_date, j.preferred_date), j.scheduled_time_start, j.scheduled_time_end, j.id) using errcode = 'P0001';
  end if;$new$);

-- ------------------------------------------------------------------ reschedule and cancel rules
select pg_temp.patch_fn('app.job_change_ask(jsonb)'::regprocedure, $old$  elsif p ->> 'kind' = 'add_hours' then$old$,
  $new$    if j.scheduled_date is not null and extract(epoch from (((j.scheduled_date + coalesce(j.scheduled_time_start, time '08:00')) at time zone 'America/Toronto') - now())) / 3600 < app.setting_int('reschedule_min_hours', 24) then
      raise exception 'Your visit is less than % hours away, so it cannot be moved online. Call us and we will help.', app.setting_int('reschedule_min_hours', 24) using errcode = 'P0001';
    end if;
    if (select count(*) from app.job_change where job_id = j.id and kind = 'reschedule' and status = 'approved') >= app.setting_int('reschedule_max', 2) then
      raise exception 'This job was already moved % times online. Call us to move it again.', app.setting_int('reschedule_max', 2) using errcode = 'P0001';
    end if;
  elsif p ->> 'kind' = 'add_hours' then$new$);
select pg_temp.patch_fn('app.job_change_decide(jsonb)'::regprocedure,
  $old$    update public.cleanguys_jobs set preferred_date = c.new_date, scheduled_date = case when scheduled_date is not null then c.new_date end, updated_at = now() where id = j.id;$old$,
  $new$    update public.cleanguys_jobs set preferred_date = c.new_date, scheduled_date = case when scheduled_date is not null then c.new_date end, updated_at = now() where id = j.id;
    if j.fleet_id is not null and j.scheduled_date is not null then
      perform app.sub_tell(j.fleet_id, 'subcontractor_job_moved', 'Job ' || j.job_number || ' moved to ' || to_char(c.new_date, 'FMMonth FMDD'), '/jobs/' || j.id,
        jsonb_build_object('job_number', j.job_number, 'date', to_char(c.new_date, 'FMDay, FMMonth FMDD'), 'window', case when j.scheduled_time_start is not null then to_char(j.scheduled_time_start, 'HH24:MI') || coalesce(' to ' || to_char(j.scheduled_time_end, 'HH24:MI'), '') end),
        j.id::text || ':' || c.new_date);
    end if;$new$);
select pg_temp.patch_fn('app.job_cancel_do(public.cleanguys_jobs, text, text, integer)'::regprocedure,
  $old$  update app.job_change set status = 'withdrawn' where job_id = j.id and status = 'waiting';$old$,
  $new$  update app.job_change set status = 'withdrawn' where job_id = j.id and status = 'waiting';
  update app.job_offer set status = 'withdrawn', decided_at = now() where job_id = j.id and status = 'open';
  if j.fleet_id is not null then
    perform app.sub_tell(j.fleet_id, 'subcontractor_job_cancelled', 'Job ' || j.job_number || ' was cancelled', '', jsonb_build_object('job_number', j.job_number,
      'date', to_char(j.scheduled_date, 'FMDay, FMMonth FMDD'), 'soon', j.scheduled_date <= (now() at time zone 'America/Toronto')::date + 1), j.id::text);
  end if;$new$);

-- ------------------------------------------------------------------ recurring cleans
-- Repeat a job every N weeks (Dispatch, from a job with a price). The visits after it are made by the tick.
create function app.series_make(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; s app.job_series; v_weeks integer; v_until date; v_total integer;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.status = 'cancelled' then raise exception 'This job is cancelled.' using errcode = 'P0001'; end if;
  if j.site_id is not null then raise exception 'Partner-site jobs are repeated by their own company.' using errcode = 'P0001'; end if;
  if j.series_id is not null or exists (select 1 from app.job_series where source_job_id = j.id) then raise exception 'This job already repeats.' using errcode = 'P0001'; end if;
  if coalesce(j.scheduled_date, j.preferred_date) is null then raise exception 'Set the job''s date first: the repeats count from it.' using errcode = 'P0001'; end if;
  begin v_weeks := (p ->> 'every_weeks')::integer; exception when others then v_weeks := null; end;
  if v_weeks is null or v_weeks not between 1 and 52 then raise exception 'Choose how many weeks between visits, 1 to 52.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'until', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_until := (p ->> 'until')::date; end if;
  if v_until is not null and v_until <= coalesce(j.scheduled_date, j.preferred_date) then raise exception 'The last date must be after this visit.' using errcode = 'P0001'; end if;
  v_total := round(coalesce(j.final_amount_cad, j.quoted_amount_cad, 0) * 100)::integer;
  if v_total <= 0 then raise exception 'This job has no price to repeat.' using errcode = 'P0001'; end if;
  insert into app.job_series (number, source_job_id, customer_id, customer_email, service_type, service_address, notes, lines, total_cents, every_weeks, next_on, until_on, starts, ends, fleet_id, created_by)
  values ('CG-R-' || nextval('app.series_number'), j.id, j.customer_id, j.customer_email, j.service_type, j.service_address, j.notes,
          (select coalesce(jsonb_agg(jsonb_build_object('label', x.description, 'quantity', x.quantity, 'unit_cents', round(x.unit_price_cad * 100)::integer, 'total_cents', round(x.total_cad * 100)::integer)), '[]'::jsonb)
             from public.cleanguys_job_items x where x.job_id = j.id),
          v_total, v_weeks, coalesce(j.scheduled_date, j.preferred_date) + v_weeks * 7, v_until, j.scheduled_time_start, j.scheduled_time_end, case when j.site_id is null then j.fleet_id end, app.actor())
  returning * into s;
  update public.cleanguys_jobs set series_id = s.id, occurrence_on = coalesce(scheduled_date, preferred_date), updated_at = now() where id = j.id;
  perform app.notify('client_recurring_set', s.customer_email, jsonb_build_object('first_name', (select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where id = s.customer_id),
    'service', initcap(replace(s.service_type, '_', ' ')), 'every', case when v_weeks = 1 then 'every week' else 'every ' || v_weeks || ' weeks' end, 'next', to_char(s.next_on, 'FMDay, FMMonth FMDD'),
    'until', to_char(s.until_on, 'FMMonth FMDD, YYYY'), 'price', app.money(s.total_cents), 'number', s.number), 'client_recurring_set:' || s.id);
  insert into app.activity (kind, summary, url) values ('job', 'Job ' || j.job_number || ' repeats every ' || v_weeks || ' weeks (' || s.number || ')', '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'activity']);
  return jsonb_build_object('ok', true, 'id', s.id, 'number', s.number, 'next_on', s.next_on);
end $$;

-- Pause, resume or end a repeat (Dispatch); the client can pause or end their own (client_series_set).
create function app.series_set(p_id uuid, p_status text, p_reason text, p_by text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.job_series;
begin
  select * into s from app.job_series where id = p_id for update;
  if not found then raise exception 'That repeat was not found.' using errcode = 'P0001'; end if;
  if s.status = 'ended' then raise exception 'This repeat has ended.' using errcode = 'P0001'; end if;
  if p_status not in ('active', 'paused', 'ended') then raise exception 'Choose resume, pause or end.' using errcode = 'P0001'; end if;
  update app.job_series set status = p_status, ended_reason = case when p_status = 'ended' then nullif(btrim(left(coalesce(p_reason, ''), 300)), '') end,
    -- resuming after a pause skips the dates that passed meanwhile
    next_on = case when p_status = 'active' and s.next_on < (now() at time zone 'America/Toronto')::date then s.next_on + (ceil(((now() at time zone 'America/Toronto')::date - s.next_on) / (s.every_weeks * 7.0)) * s.every_weeks * 7)::integer else s.next_on end,
    updated_at = now() where id = s.id;
  if p_status <> 'active' and p_by = 'client' then
    perform app.notify_staff('staff_recurring_changed', array['dispatch'], 'Client ' || case p_status when 'ended' then 'ended' else 'paused' end || ' repeat ' || s.number, '/staff/schedule',
      jsonb_build_object('number', s.number, 'status', p_status), 'normal', 'staff_recurring_changed:' || s.id || ':' || p_status || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
  end if;
  insert into app.activity (kind, summary, url) values ('job', 'Repeat ' || s.number || ' ' || case p_status when 'active' then 'resumed' when 'paused' then 'paused' else 'ended' end || ' by ' || p_by, '/staff/schedule');
  perform app.live_bump(array['jobs', 'activity']);
  return jsonb_build_object('ok', true, 'status', p_status);
end $$;
create function app.series_status(p jsonb) returns jsonb language sql security definer set search_path = '' as $$
  select app.series_set((p ->> 'id')::uuid, p ->> 'status', p ->> 'reason', 'staff') $$;
create function app.client_series_set(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from app.job_series where id = (p ->> 'id')::uuid and lower(customer_email) = lower(btrim(coalesce(p ->> 'email', '')))) then
    raise exception 'That repeat was not found in your account.' using errcode = 'P0001';
  end if;
  return app.series_set((p ->> 'id')::uuid, p ->> 'status', p ->> 'reason', 'client');
end $$;

-- The tick: each active repeat whose next visit is inside the lead days becomes a job, once per date (a unique index),
-- with its company when free, else a To-do for Dispatch. The client gets the booked email when a company is set.
create function app.job_recurring() returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.job_series; j public.cleanguys_jobs; n integer := 0; v_free boolean;
begin
  if not app.setting_bool('recurring_on', true) then return jsonb_build_object('made', 0); end if;
  update app.job_series set status = 'ended', ended_reason = 'Last date reached', updated_at = now() where status = 'active' and until_on is not null and next_on > until_on;
  for s in select * from app.job_series where status = 'active' and next_on <= (now() at time zone 'America/Toronto')::date + app.setting_int('recurring_lead_days', 14) for update skip locked loop
    if s.until_on is not null and s.next_on > s.until_on then
      update app.job_series set status = 'ended', ended_reason = 'Last date reached', updated_at = now() where id = s.id;
      continue;
    end if;
    if s.next_on >= (now() at time zone 'America/Toronto')::date then
      v_free := s.fleet_id is not null and app.crew_conflict(s.fleet_id, s.next_on, s.starts, s.ends, null) is null;
      insert into public.cleanguys_jobs (job_number, customer_id, customer_email, service_type, service_address, status, quoted_amount_cad, preferred_date, notes, series_id, occurrence_on,
                                         fleet_id, scheduled_date, scheduled_time_start, scheduled_time_end, sub_accepted_at)
      values ('CG-J-' || nextval('app.job_number'), s.customer_id, s.customer_email, s.service_type, s.service_address, case when v_free then 'scheduled' else 'quote_accepted' end,
              s.total_cents / 100.0, s.next_on, s.notes, s.id, s.next_on,
              case when v_free then s.fleet_id end, case when v_free then s.next_on end, case when v_free then s.starts end, case when v_free then s.ends end, case when v_free then now() end)
      on conflict (series_id, occurrence_on) where series_id is not null do nothing
      returning * into j;
      if j.id is not null then
        insert into public.cleanguys_job_items (job_id, description, quantity, unit_price_cad, total_cad)
        select j.id, l ->> 'label', (l ->> 'quantity')::numeric, (l ->> 'unit_cents')::integer / 100.0, (l ->> 'total_cents')::integer / 100.0 from jsonb_array_elements(s.lines) l;
        if v_free then
          perform app.sub_tell(s.fleet_id, 'subcontractor_job_confirmed', 'Job ' || j.job_number || ' is yours (a repeat visit)', '/jobs/' || j.id,
            jsonb_build_object('job_number', j.job_number, 'service', initcap(replace(j.service_type, '_', ' ')), 'date', to_char(j.scheduled_date, 'FMDay, FMMonth FMDD'),
              'payout', app.money(app.sub_default_payout(j))), j.id::text || ':' || s.fleet_id);
        else
          insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
          values ('Schedule repeat visit ' || j.job_number, initcap(replace(j.service_type, '_', ' ')) || ' on ' || to_char(s.next_on, 'FMMonth FMDD') || ' (' || s.number || ')' ||
                  case when s.fleet_id is not null then ': the usual company is not free' else '' end, 1, 'recurring', 'job_schedule', 'dispatch', now() + interval '1 day',
                  (now() at time zone 'America/Toronto')::date, j.id, '/staff/jobs/' || j.id);
        end if;
        insert into app.activity (kind, summary, url) values ('job', 'Repeat visit ' || j.job_number || ' made from ' || s.number, '/staff/jobs/' || j.id);
        n := n + 1;
      end if;
    end if;
    update app.job_series set next_on = s.next_on + s.every_weeks * 7, updated_at = now() where id = s.id;
  end loop;
  if n > 0 then perform app.live_bump(array['jobs', 'todos', 'activity']); end if;
  return jsonb_build_object('made', n);
end $$;

-- the client's repeats on the account page
select pg_temp.patch_fn('app.client_account(jsonb)'::regprocedure, $old$    'updates', (select app.client_updates(me.e) from me))$old$,
  $new$    'series', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'number', s.number, 'service', initcap(replace(s.service_type, '_', ' ')), 'every_weeks', s.every_weeks,
        'next_on', s.next_on, 'until_on', s.until_on, 'status', s.status, 'total_cents', s.total_cents) order by s.created_at desc), '[]'::jsonb)
        from app.job_series s, me where lower(s.customer_email) = me.e and s.status <> 'ended'),
    'updates', (select app.client_updates(me.e) from me))$new$);

-- ------------------------------------------------------------------ the company's calendar, clock and notes
create function app.sub_calendar(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); v_from date := (now() at time zone 'America/Toronto')::date;
begin
  return jsonb_build_object('teams', f.teams, 'custom', exists (select 1 from app.crew_hours where fleet_id = f.id),
    'hours', (select jsonb_object_agg(d::text, app.crew_window(f.id, (date '2026-11-15' + d))) from generate_series(0, 6) d),
    'off', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'from', t.from_day, 'to', t.to_day, 'reason', t.reason) order by t.from_day), '[]'::jsonb) from app.crew_time_off t where t.fleet_id = f.id and t.to_day >= v_from),
    'days', (select jsonb_agg(jsonb_build_object('day', d, 'window', app.crew_window(f.id, d), 'off', exists (select 1 from app.crew_time_off t where t.fleet_id = f.id and d between t.from_day and t.to_day),
        'jobs', (select coalesce(jsonb_agg(app.sub_job_row(j, false) order by j.scheduled_time_start nulls last), '[]'::jsonb) from public.cleanguys_jobs j
                 where j.fleet_id = f.id and j.scheduled_date = d and j.status in ('scheduled', 'assigned', 'en_route', 'in_progress'))) order by d)
      from generate_series(v_from, v_from + 13, interval '1 day') g(d0), lateral (select g.d0::date d) x));
end $$;

-- hours: {"0": null | ["08:00","18:00"], ... "6": ...}; teams 1 to 20. Jobs already booked stay; a clash alerts Dispatch.
create function app.sub_hours_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); d integer; v jsonb; v_s time; v_e time; v_teams integer; n integer := 0;
begin
  begin v_teams := coalesce(nullif(p ->> 'teams', '')::integer, f.teams); exception when others then v_teams := null; end;
  if v_teams is null or v_teams not between 1 and 20 then raise exception 'Teams working at once: 1 to 20.' using errcode = 'P0001'; end if;
  delete from app.crew_hours where fleet_id = f.id;
  for d in 0..6 loop
    v := p -> 'hours' -> d::text;
    continue when v is null or jsonb_typeof(v) <> 'array' or coalesce(v ->> 0, '') = '' or coalesce(v ->> 1, '') = '';
    begin v_s := (v ->> 0)::time; v_e := (v ->> 1)::time; exception when others then raise exception 'Write the hours as times, like 08:00 and 18:00.' using errcode = 'P0001'; end;
    if v_e <= v_s then raise exception 'On %, the day must end after it starts.', to_char(date '2026-11-15' + d, 'FMDay') using errcode = 'P0001'; end if;
    insert into app.crew_hours (fleet_id, weekday, starts, ends) values (f.id, d, v_s, v_e);
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Choose at least one working day.' using errcode = 'P0001'; end if;
  update public.cleanguys_fleets set teams = v_teams, updated_at = now() where id = f.id;
  perform app.live_bump(array['jobs', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'days', n);
end $$;

create function app.sub_time_off(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); v_from date; v_to date; t app.crew_time_off; r record; n integer := 0;
begin
  if p ->> 'action' = 'remove' then
    delete from app.crew_time_off where id = (p ->> 'id')::uuid and fleet_id = f.id;
    if not found then raise exception 'That time off was not found.' using errcode = 'P0001'; end if;
    perform app.live_bump(array['jobs', 'sub:' || f.id::text]);
    return jsonb_build_object('ok', true);
  end if;
  if coalesce(p ->> 'from', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_from := (p ->> 'from')::date; end if;
  if coalesce(p ->> 'to', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_to := (p ->> 'to')::date; else v_to := v_from; end if;
  if v_from is null or v_from < (now() at time zone 'America/Toronto')::date then raise exception 'Choose a first day from today on.' using errcode = 'P0001'; end if;
  if v_to < v_from or v_to - v_from > 120 then raise exception 'The last day is after the first, and at most 120 days later.' using errcode = 'P0001'; end if;
  insert into app.crew_time_off (fleet_id, from_day, to_day, reason) values (f.id, v_from, v_to, nullif(btrim(left(coalesce(p ->> 'reason', ''), 200)), '')) returning * into t;
  -- jobs the company already has in those days: Dispatch hear at once to move them
  for r in select j.id, j.job_number, j.scheduled_date from public.cleanguys_jobs j where j.fleet_id = f.id and j.scheduled_date between v_from and v_to and j.status in ('scheduled', 'assigned') loop
    perform app.notify_staff('staff_calendar_conflict', array['dispatch'], 'Calendar clash on job ' || r.job_number || ': ' || f.name || ' took time off', '/staff/jobs/' || r.id,
      jsonb_build_object('job_number', r.job_number, 'company', f.name, 'date', to_char(r.scheduled_date, 'FMDay, FMMonth FMDD'), 'reason', 'Time off'), 'urgent', 'staff_calendar_conflict:' || r.id || ':off:' || t.id);
    n := n + 1;
  end loop;
  perform app.live_bump(array['jobs', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'id', t.id, 'clashes', n);
end $$;

-- Clock in on a job of today (and out when leaving). The place is kept only when the phone gave it.
create function app.sub_clock(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); j public.cleanguys_jobs; t public.cleanguys_time_entries; v_at jsonb;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid and fleet_id = f.id for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if (p ->> 'lat') ~ '^-?[0-9]{1,2}(\.[0-9]{1,7})?$' and (p ->> 'lng') ~ '^-?[0-9]{1,3}(\.[0-9]{1,7})?$' then
    v_at := jsonb_build_object('lat', (p ->> 'lat')::numeric, 'lng', (p ->> 'lng')::numeric, 'at', now());
  end if;
  select * into t from public.cleanguys_time_entries where job_id = j.id and clock_out is null;
  if p ->> 'action' = 'in' then
    if t.id is not null then raise exception 'You are already clocked in on this job.' using errcode = 'P0001'; end if;
    if j.status not in ('scheduled', 'assigned', 'en_route', 'in_progress') then raise exception 'This job is % and cannot be clocked.', replace(j.status, '_', ' ') using errcode = 'P0001'; end if;
    if j.scheduled_date is distinct from (now() at time zone 'America/Toronto')::date then raise exception 'This job is booked for another day.' using errcode = 'P0001'; end if;
    insert into public.cleanguys_time_entries (job_id, fleet_id, clock_in, gps_location_start) values (j.id, f.id, now(), v_at);
  elsif p ->> 'action' = 'out' then
    if t.id is null then raise exception 'Clock in first.' using errcode = 'P0001'; end if;
    update public.cleanguys_time_entries set clock_out = now(), gps_location_end = v_at, duration_mins = greatest(round(extract(epoch from now() - clock_in) / 60), 0)::integer where id = t.id;
  else raise exception 'Choose clock in or clock out.' using errcode = 'P0001';
  end if;
  perform app.live_bump(array['jobs', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'action', p ->> 'action');
end $$;

create function app.sub_note_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); j public.cleanguys_jobs;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid and fleet_id = f.id;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'body', ''))) < 2 then raise exception 'Write the note.' using errcode = 'P0001'; end if;
  if (select count(*) from app.job_note where job_id = j.id) >= 100 then raise exception 'This job has 100 notes. Call Dispatch.' using errcode = 'P0001'; end if;
  insert into app.job_note (job_id, fleet_id, body) values (j.id, f.id, btrim(left(p ->> 'body', 2000)));
  perform app.live_bump(array['jobs', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true);
end $$;

-- a clocked-out company is never left clocked in overnight: the tick closes open clocks after midnight at 12 hours
create function app.job_clock_close() returns jsonb language sql security definer set search_path = '' as $$
  with c as (update public.cleanguys_time_entries set clock_out = clock_in + interval '12 hours', duration_mins = 720, notes = coalesce(notes, 'Closed by the system after 12 hours')
             where clock_out is null and clock_in < now() - interval '12 hours' returning id)
  select jsonb_build_object('closed', (select count(*) from c)) $$;

-- the job day shows the clock and the notes; the pay view shows hours per job
select pg_temp.patch_fn('app.sub_job_row(public.cleanguys_jobs, boolean)'::regprocedure, $old$    'done_at', j.sub_done_at)$old$,
  $new$    'done_at', j.sub_done_at,
    'clocked_in', (select t.clock_in from public.cleanguys_time_entries t where t.job_id = j.id and t.clock_out is null),
    'minutes', (select coalesce(sum(t.duration_mins), 0) from public.cleanguys_time_entries t where t.job_id = j.id and t.clock_out is not null),
    'job_notes', (select coalesce(jsonb_agg(jsonb_build_object('body', n.body, 'at', n.created_at, 'from', case when n.fleet_id is not null then 'you' else 'dispatch' end) order by n.created_at desc), '[]'::jsonb) from app.job_note n where n.job_id = j.id))$new$);
select pg_temp.patch_fn('app.sub_earnings(jsonb)'::regprocedure, $old$'eligible_at', y.eligible_at, 'sent_at', y.sent_at)$old$,
  $new$'eligible_at', y.eligible_at, 'sent_at', y.sent_at, 'minutes', (select coalesce(sum(t.duration_mins), 0) from public.cleanguys_time_entries t where t.job_id = j.id and t.clock_out is not null))$new$);

-- ------------------------------------------------------------------ fix: paying an invoice
-- 0038 named a join in app.invoice_pay_begin with the same letter as the function's own job variable, so every invoice
-- payment stopped with "column reference j.site_id is ambiguous". The join gets its own name.
select pg_temp.patch_fn('app.invoice_pay_begin(jsonb)'::regprocedure, $old$join public.cleanguys_jobs j on j.site_id = s.fleet_id where j.id = i.job_id$old$,
  $new$join public.cleanguys_jobs ij on ij.site_id = s.fleet_id where ij.id = i.job_id$new$);

-- ------------------------------------------------------------------ notices
insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('staff_calendar_conflict', 'staff', 'staff', 'A calendar clash', 'A company is booked when it is not free: booked anyway, a moved date, or its time off.', false),
  ('staff_recurring_changed', 'staff', 'staff', 'A client changed a repeat', 'A client pauses or ends repeat visits.', false),
  ('subcontractor_job_moved', 'crew', 'transactional', 'A job moved', 'Dispatch move the date or window of a job the company has.', false),
  ('subcontractor_job_cancelled', 'crew', 'transactional', 'A job was cancelled', 'A job the company has is cancelled.', true),
  ('client_recurring_set', 'client', 'transactional', 'Your repeat visits are set', 'Dispatch set a job to repeat.', false);

-- ------------------------------------------------------------------ entries
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_read:sched_board' then perform app.require_role('dispatch', 'sales', 'finance'); return app.sched_board(p);
    when 'staff_read:sched_free' then perform app.require_role('dispatch', 'sales'); return app.sched_free(p);
    when 'staff_do:series_make' then perform app.require_role('dispatch'); return app.series_make(p);
    when 'staff_do:series_status' then perform app.require_role('dispatch'); return app.series_status(p);
    when 'staff_do:job_note' then perform app.require_role('dispatch'); return app.job_note_add(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'live_poll' then return app.live_poll(p);$old$,
  $new$    when 'live_poll' then return app.live_poll(p);
    when 'sub_calendar' then return app.sub_calendar(p);
    when 'sub_hours_save' then return app.sub_hours_save(p);
    when 'sub_time_off' then return app.sub_time_off(p);
    when 'sub_clock' then return app.sub_clock(p);
    when 'sub_note_add' then return app.sub_note_add(p);
    when 'client_series_set' then return app.client_series_set(p);
    when 'job_recurring' then return app.job_recurring();
    when 'job_clock_close' then return app.job_clock_close();$new$);

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f'
             and p.oid::regprocedure::text not in ('app.gsc_token()', 'app.gsc_token_set(text)') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
revoke all on all sequences in schema app from public, anon, authenticated;

update app.schema_marker set version = 44, applied_at = now();
