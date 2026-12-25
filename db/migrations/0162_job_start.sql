-- 0162 (almash REQ-112): the start of a job. A taken day or time offers the nearest free ones, Good to go or Not yet before the crew
-- starts, and a job that is not ready, a crew that has not started and "nobody is here" each open one To do whose alert comes back.
-- Test: db/tests/40_job_start.sql.
-- From here to the next numbered part: @almash/kit sql/start-watch.sql.tmpl.
-- The start of a job (kit 0.80.0, REQ-112).
-- After alerts.sql.tmpl. No placeholders.
--   app.damage_words(text, more)  the words about damage in a message, or null. A deposit waits while a customer or staff
--                                 message since the start has some, until a person says it is not damage to charge.
--   app.says_here(text)           "I'm here", "nobody is here", "waiting outside": the customer stands at the door.
--   app.watch_sync(kind, rows)    what is wrong right now, as the brand's own query sees it. Each thing opens one To do and
--                                 an alert that comes back until somebody closes the To do; the To do closes by itself
--                                 when the thing is no longer in the list.

-- A quoted email, "no damage", "damage waiver" and "damage deposit" are not about damage. p_more: the brand's own words, a
-- regular expression ('stain(s|ed)?|torn').
create function app.damage_words(p_text text, p_more text default null) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  with c as (
    select regexp_replace(regexp_replace(regexp_replace(regexp_replace(translate(left(coalesce(p_text, ''), 20000), '’‘', ''''''),
             '(\n|^)\s*(-{3,} ?(Original|Forwarded) ?[Mm]essage|_{10,}\s*\n|From: [^\n]*\n(Sent|Date): )[\s\S]*', ''),
             '(^|\n)\s*On [^\n]*[0-9][^\n]*wrote:', '', 'g'),
             '(^|\n)>[^\n]*', '', 'g'),
             '\m(no|not any|without( any)?|zero|any) (new |visible |other )?(damages?|scratch(es)?|dents?|cracks?|marks?|accidents?)(,? ?(or |nor |and )?(any |new )?(damages?|scratch(es)?|dents?|cracks?|marks?|accidents?))*\M|\m(not|isn''t|wasn''t|aren''t|never|didn''t|nothing( is| was)?|did not|don''t) (damaged?|broken?|break|cracked|crack|scratched|scratch|dented|torn|ripped|bent)(,? (or |nor |and )?(damaged?|broken?|break|cracked|crack|scratched|scratch|dented|torn|ripped|bent))*\M|\m(accidental )?damage (waiver|protection|coverage|cover|policy|deposit|hold)\M|\mdamages? deposit\M|\mby accident\M|\mscratch that\M|\mtorn between\M', ' ', 'gi') as t),
  m as (select t, regexp_instr(t, '\m(damag(e|es|ed|ing)|scratch(es|ed)?|dent(s|ed)?|scrap(ed|es)|crash(ed)? (it|into)|accidents?|crack(s|ed)?|shattered|smash(ed)?|broke|broken|snapped|bent|ripped|torn|chipped|leaking|burn(t|ed)|repair(s|ed|ing)?|stopped working|(it|item|unit|machine|tool|camera|battery|motor|engine|screen|button|switch) (does|did|do)(n''t| not) (work|turn on|start)' || coalesce('|' || nullif(p_more, ''), '') || ')\M', 1, 1, 0, 'i') as at from c)
  select case when at > 0 then btrim(case when at > 71 then '...' else '' end || regexp_replace(substr(t, greatest(at - 70, 1), 200), '\s+', ' ', 'g')
                                     || case when length(t) > greatest(at - 70, 1) + 199 then '...' else '' end) end from m $$;

-- Said at the door, so the words end the thought: "I'm here", not "I'm here to help".
create function app.says_here(p_text text) returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$
  with t as (select translate(left(coalesce(p_text, ''), 5000), '’‘', '''''') as x)
  select x ~* ('\m(i''?m|i am|we''?re|we are)( already| just)? ((here|outside|downstairs)|at the (location|office|address|place|door|gate|entrance|building))( now| already| waiting)?\s*([.,!?\n]|$|(and|but|where|can|please|is|are)\M)'
            || '|\m(i|we)(''?ve| have|''?ve just| have just| just)? arrived\M|\mjust arrived\M'
            || '|\m(no ?one|nobody|noone)( is|''?s)? (here|there|around|answering|at the (location|office|address|place|door|gate|entrance|building))\M'
            || '|\m(waiting|standing) (here|outside)\M(?! (of|for the) )|\mwaiting for (you|someone|anyone) (here|outside|at the (door|gate|entrance))') from t $$;

create table app.watch_open (
  kind       text not null,
  key        text not null check (char_length(key) between 1 and 200),
  todo_id    uuid references app.todo (id) on delete set null,
  opened_at  timestamptz not null default now(),
  alerted_at timestamptz,
  alerts     integer not null default 0,
  alert_ids  uuid[] not null default '{}',
  primary key (kind, key)
);
create index watch_open_todo on app.watch_open (todo_id);
alter table app.watch_open enable row level security;
revoke all on app.watch_open from public, anon, authenticated, service_role;
grant select on app.watch_open to service_role;

-- p_rows, an array of: key (this one thing), code (its rule in app.alert_rule), title, detail, url, role (who does the To do),
-- priority (1), every (minutes between two alerts, none: said once), max (alerts in all, 12), quiet (true: no alert now, the
-- To do stands). Answers {opened: [keys], alerted: [keys], closed: n}. A To do a person closed means somebody took it: it is
-- not opened again and nothing more is said while the thing lasts.
create function app.watch_sync(p_kind text, p_rows jsonb, p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  x jsonb; w app.watch_open; r app.alert_rule; v_todo uuid; v_n integer; v_closed integer := 0;
  v_opened jsonb := '[]'; v_alerted jsonb := '[]'; v_url text; c record;
begin
  perform pg_advisory_xact_lock(hashtext('watch:' || p_kind));
  -- gone: the To do closes by itself
  for w in delete from app.watch_open o where o.kind = p_kind
             and not exists (select 1 from jsonb_array_elements(coalesce(p_rows, '[]')) e where e ->> 'key' = o.key) returning * loop
    update app.todo set done_at = p_now where id = w.todo_id and done_at is null;
    get diagnostics v_n = row_count; v_closed := v_closed + v_n;
    update app.alert set read_at = p_now where id = any (w.alert_ids) and read_at is null;
  end loop;
  for x in select e from jsonb_array_elements(coalesce(p_rows, '[]')) e loop
    v_url := case when x ->> 'url' ~ '^/[^/\\]' then left(x ->> 'url', 300) else '/staff' end;
    select * into w from app.watch_open where kind = p_kind and key = x ->> 'key';
    if not found then
      insert into app.todo (title, priority, source, due) values (left(x ->> 'title', 300), coalesce((x ->> 'priority')::integer, 1), 'watch:' || p_kind || ':' || (x ->> 'key'), null) returning id into v_todo;
      -- a business whose To dos have an owner role, a link and words gets them filled
      for c in select attname from pg_attribute where attrelid = 'app.todo'::regclass and not attisdropped and attname in ('role', 'url', 'detail', 'kind') loop
        execute format('update app.todo set %I = coalesce($2, %1$I) where id = $1', c.attname) using v_todo,
          case c.attname when 'role' then x ->> 'role' when 'url' then v_url when 'detail' then left(x ->> 'detail', 1000) else p_kind end;
      end loop;
      insert into app.watch_open (key, kind, todo_id, opened_at) values (x ->> 'key', p_kind, v_todo, p_now) returning * into w;
      v_opened := v_opened || to_jsonb(w.key);
    elsif w.todo_id is null or exists (select 1 from app.todo t where t.id = w.todo_id and t.done_at is not null) then
      continue;   -- somebody took it
    else
      update app.todo set title = left(x ->> 'title', 300) where id = w.todo_id and title is distinct from left(x ->> 'title', 300);
      if x ->> 'detail' is not null and exists (select 1 from pg_attribute where attrelid = 'app.todo'::regclass and attname = 'detail' and not attisdropped) then
        execute 'update app.todo set detail = $2 where id = $1 and detail is distinct from $2' using w.todo_id, left(x ->> 'detail', 1000);
      end if;
    end if;
    continue when coalesce((x ->> 'quiet')::boolean, false) or w.alerts >= coalesce((x ->> 'max')::integer, 12)
      or exists (select 1 from app.todo t where t.id = w.todo_id and t.snoozed_until > p_now)
      or (w.alerted_at is not null and (x ->> 'every' is null or w.alerted_at > p_now - make_interval(mins => (x ->> 'every')::integer)));
    select * into r from app.alert_rule where rule = x ->> 'code' and enabled;
    continue when r.rule is null;
    -- the one before is read, so a person sees one line and not twelve
    update app.alert set read_at = p_now where id = any (w.alert_ids) and read_at is null;
    with a as (
      insert into app.alert (staff_id, code, tier, title, body, url, grp)
        select s.id, r.rule, r.tier, left(x ->> 'title', 200), left(x ->> 'detail', 400), v_url, r.grp
          from app.staff s where s.active and s.email not like '%@agents.invalid' and (s.role = any (r.who) or (s.owner and 'admin' = any (r.who))) returning id)
    update app.watch_open set alerted_at = p_now, alerts = alerts + 1, alert_ids = coalesce((select array_agg(id) from a), '{}') where kind = p_kind and key = w.key;
    perform app.live_bump(array['alerts', 'todos', r.topic]);
    v_alerted := v_alerted || to_jsonb(w.key);
  end loop;
  return jsonb_build_object('opened', v_opened, 'alerted', v_alerted, 'closed', v_closed);
end $$;

revoke all on function app.damage_words(text, text), app.says_here(text), app.watch_sync(text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function app.damage_words(text, text), app.says_here(text), app.watch_sync(text, jsonb, timestamptz) to service_role;
-- the tick and the pages come in through public.server and the door
revoke execute on function app.damage_words(text, text), app.says_here(text), app.watch_sync(text, jsonb, timestamptz) from service_role;
revoke all on app.watch_open from service_role;

-- 2. CleanGuys
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('job_start_watch_hours', '24', 'scheduling', 'Watch a job before its start (hours)', 'From this many hours before a job starts, Dispatch gets a To do when it is not ready: no crew, no agreement, no deposit or no valid insurance.', false),
  ('job_start_every_minutes', '10', 'scheduling', 'Repeat an alert near the start (minutes)', 'In the last 2 hours, and when somebody says nobody is there, the alert comes back this often until somebody closes the To do.', false),
  ('job_start_late_minutes', '20', 'scheduling', 'Alert when the crew has not started (minutes)', 'This long after the arrival window ends with the crew not on the way, Dispatch is alerted.', false);

-- 2a. The nearest free days and times of a crew.
-- The free starts of a crew on one day, the nearest to the asked time first (no time asked: the first of the day).
create function app.crew_day_free(p_fleet uuid, p_day date, p_near time, p_minutes integer, p_job uuid, p_limit integer) returns time[]
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare w jsonb := app.crew_window(p_fleet, p_day); v_len integer := greatest(coalesce(p_minutes, 120), 30); v_from integer; v_to integer; v_near integer; v_out time[] := '{}'; m integer;
begin
  if w is null or app.crew_conflict(p_fleet, p_day, null, null, p_job) is not null then return v_out; end if;
  v_from := (extract(epoch from (w ->> 'starts')::time) / 60)::integer; v_to := (extract(epoch from (w ->> 'ends')::time) / 60)::integer - v_len;
  v_near := coalesce((extract(epoch from p_near) / 60)::integer, v_from);
  for m in select x from generate_series(v_from, v_to, 30) x order by abs(x - v_near), x loop
    exit when cardinality(v_out) >= p_limit;
    if app.crew_conflict(p_fleet, p_day, time '00:00' + make_interval(mins => m), time '00:00' + make_interval(mins => m + v_len), p_job) is null then v_out := v_out || (time '00:00' + make_interval(mins => m)); end if;
  end loop;
  return v_out;
end $$;

-- What to offer instead when a crew is not free: two times on the asked day, then the nearest days, then other crews free at that time.
-- Empty when the crew is free. p: id (a job) or issue_id (the free visit of a problem), fleet_id, date, start, end.
create function app.job_free_times(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; v_fleet uuid; v_date date; v_start time; v_end time; v_len integer; v_out jsonb := '[]'; v_today date := (now() at time zone 'America/Toronto')::date; d date; t time; f record; v_self uuid;
begin
  select * into j from public.cleanguys_jobs where id = coalesce((p ->> 'id')::uuid, (select coalesce(i.visit_job_id, i.job_id) from app.job_issue i where i.id = (p ->> 'issue_id')::uuid));
  if not found then return v_out; end if;
  begin v_fleet := nullif(p ->> 'fleet_id', '')::uuid; v_date := nullif(p ->> 'date', '')::date; v_start := nullif(p ->> 'start', '')::time; v_end := nullif(p ->> 'end', '')::time; exception when others then return v_out; end;
  v_self := j.id;
  if v_fleet is null or v_date is null or v_date < v_today or app.crew_conflict(v_fleet, v_date, v_start, v_end, v_self) is null then return v_out; end if;
  v_len := case when v_end > v_start then (extract(epoch from v_end - v_start) / 60)::integer else coalesce(nullif(j.estimated_duration_mins, 0), app.setting_int('sched_job_minutes', 120)) end;
  for d in select x::date from generate_series(greatest(v_date - 7, v_today)::timestamp, (v_date + 14)::timestamp, interval '1 day') x order by abs(x::date - v_date), x loop
    exit when jsonb_array_length(v_out) >= 4;
    foreach t in array app.crew_day_free(v_fleet, d, v_start, v_len, v_self, case when d = v_date then 2 else 1 end) loop
      continue when ((d + t) at time zone 'America/Toronto') < now();
      v_out := v_out || jsonb_build_object('label', to_char(d, 'FMDay, FMMonth FMDD') || ' at ' || app.clock_words(t),
        'set', jsonb_build_object('fleet_id', v_fleet, 'date', d, 'start', to_char(t, 'HH24:MI'), 'end', to_char(t + make_interval(mins => v_len), 'HH24:MI')));
    end loop;
  end loop;
  if j.site_id is null then
    for f in select x ->> 'id' id, x ->> 'name' name from jsonb_array_elements(app.sched_free(jsonb_build_object('id', j.id, 'date', v_date, 'start', v_start, 'end', v_end))) x where x ->> 'why' is null and x ->> 'id' <> v_fleet::text limit 2 loop
      v_out := v_out || jsonb_build_object('label', f.name || ' at the time you asked', 'set', jsonb_build_object('fleet_id', f.id, 'date', v_date, 'start', coalesce(to_char(v_start, 'HH24:MI'), ''), 'end', coalesce(to_char(v_end, 'HH24:MI'), '')));
    end loop;
  end if;
  return v_out;
end $$;

-- The client asks for a day their crew is booked: the nearest days it is free, and nothing about why. Empty when the day is free.
create function app.client_free_days(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs := app.client_job_of(p ->> 'email', (p ->> 'id')::uuid); v_date date; v_first date := (now() at time zone 'America/Toronto')::date + app.setting_int('quote_min_days_ahead', 2); d date; v_out jsonb := '[]';
begin
  if j.id is null or j.fleet_id is null or coalesce(p ->> 'date', '') !~ '^\d{4}-\d{2}-\d{2}$' then return v_out; end if;
  v_date := (p ->> 'date')::date;
  if v_date < v_first or cardinality(app.crew_day_free(j.fleet_id, v_date, j.scheduled_time_start, app.job_minutes(j), j.id, 1)) > 0 then return v_out; end if;
  for d in select x::date from generate_series(greatest(v_date - 7, v_first)::timestamp, (v_date + 14)::timestamp, interval '1 day') x where x::date is distinct from j.scheduled_date order by abs(x::date - v_date), x loop
    exit when jsonb_array_length(v_out) >= 3;
    if cardinality(app.crew_day_free(j.fleet_id, d, j.scheduled_time_start, app.job_minutes(j), j.id, 1)) > 0 then
      v_out := v_out || jsonb_build_object('label', to_char(d, 'FMDay, FMMonth FMDD'), 'set', jsonb_build_object('date', d));
    end if;
  end loop;
  return v_out || jsonb_build_object('label', to_char(v_date, 'FMDay, FMMonth FMDD') || ' anyway', 'set', jsonb_build_object('date', v_date, 'anyway', '1'));
end $$;
select pg_temp.patch_fn('app.job_change_ask(jsonb)'::regprocedure, $old$  elsif p ->> 'kind' = 'add_hours' then$old$, $new$    if coalesce(p ->> 'anyway', '') <> '1' and jsonb_array_length(app.client_free_days(jsonb_build_object('email', p ->> 'email', 'id', j.id, 'date', v_date))) > 0 then
      raise exception 'Your crew is not free that day. Choose one of the nearest free days, or ask for this day anyway and we will look for another crew.' using errcode = 'P0001';
    end if;
  elsif p ->> 'kind' = 'add_hours' then$new$);

-- 2b. Good to go or Not yet: one list for the staff page, the crew's page, the phone app, the rule that refuses the start and the watch.
-- p_crew: what the company sees. Nothing about money, and what the office must do says so.
create function app.job_ready(j public.cleanguys_jobs, p_crew boolean) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare q public.cleanguys_quotes; f public.cleanguys_fleets; v_page text := case when p_crew then '/subcontractor/jobs/' || j.id else '/staff/jobs/' || j.id end; v_out jsonb := '[]'; v_ok boolean; v_docs boolean; w jsonb; v_clash text;
begin
  select * into q from public.cleanguys_quotes where id = j.quote_id;
  select * into f from public.cleanguys_fleets where id = j.fleet_id;
  -- a repeat visit and a free visit follow the first booking; a partner site's client accepts on that site
  v_ok := q.id is null or j.site_id is not null or q.signed_at is not null or q.booked_by is not null;
  v_docs := f.id is null or f.is_cleanguys or (app.sub_doc_ok(f.id, 'insurance') and app.sub_doc_ok(f.id, 'wsib'));
  if p_crew then
    v_out := v_out || jsonb_build_object('key', 'agreement', 'label', 'Booking confirmed', 'done', v_ok, 'who', case when not v_ok then 'Dispatch' end, 'hint', 'The client has not signed yet. Do not start the work before Dispatch confirms it.');
  else
    v_out := v_out || jsonb_build_object('key', 'agreement', 'label', 'Agreement signed', 'done', v_ok, 'hint', 'Send the client the quote link again, or book it with the reason on the quote page.', 'href', '/staff/quotes/' || q.id, 'act', 'Open the quote');
    if coalesce(q.deposit_cents, 0) > 0 then
      -- booked by staff without a card: their decision, so it does not hold the start
      v_out := v_out || jsonb_build_object('key', 'deposit', 'label', 'Deposit paid', 'done', q.deposit_paid_at is not null, 'optional', q.booked_by is not null or j.site_id is not null, 'hint', app.money(q.deposit_cents) || ' is not paid yet.', 'href', '/staff/quotes/' || q.id, 'act', 'Open the quote');
    end if;
    v_out := v_out || jsonb_build_object('key', 'crew', 'label', 'Crew and day set', 'done', f.id is not null and j.scheduled_date is not null, 'hint', 'Choose who does the job and on which day.', 'href', v_page || '#schedule', 'act', 'Schedule');
    v_clash := case when f.id is not null and j.scheduled_date is not null and j.status in ('scheduled', 'assigned') then app.crew_conflict(f.id, j.scheduled_date, j.scheduled_time_start, j.scheduled_time_end, j.id) end;
    if v_clash is not null then v_out := v_out || jsonb_build_object('key', 'clash', 'label', 'Crew free at that time', 'done', false, 'optional', true, 'hint', v_clash || '.', 'href', v_page || '#schedule', 'act', 'Change it'); end if;
  end if;
  v_out := v_out || jsonb_build_object('key', 'time', 'label', 'Arrival time set', 'done', j.scheduled_time_start is not null, 'optional', true, 'hint', 'The client does not know when the crew arrives.', 'who', case when p_crew then 'Dispatch' end, 'href', v_page || '#schedule', 'act', 'Set it');
  v_out := v_out || jsonb_build_object('key', 'address', 'label', 'Full address', 'done', coalesce(btrim(j.service_address ->> 'line1'), '') <> '', 'optional', true, 'hint', 'There is no street address on this job. Ask the client.', 'who', case when p_crew then 'Dispatch' end);
  if f.id is not null and not f.is_cleanguys then
    v_out := v_out || jsonb_build_object('key', 'cover', 'label', 'Insurance and WSIB valid', 'done', v_docs, 'hint', case when p_crew then 'Your proof is missing or has ended. Send the new one, then Dispatch approves it.' else f.name || ': the proof is missing, ended or waits for a check.' end,
      'href', case when p_crew then '/subcontractor/onboarding' else '/staff/subcontractors/' || f.id end, 'act', case when p_crew then 'Send it' else 'Check it' end);
  end if;
  w := app.job_weather(j);
  if w is not null then v_out := v_out || jsonb_build_object('key', 'weather', 'label', 'Fine weather', 'done', false, 'optional', true, 'hint', upper(left(w ->> 'why', 1)) || substr(w ->> 'why', 2) || '.'); end if;
  if p_crew then
    v_out := v_out || jsonb_build_object('key', 'before', 'label', 'Before photos', 'done', exists (select 1 from public.cleanguys_job_photos where job_id = j.id and photo_type = 'before'), 'optional', true,
      'hint', 'Take them when you arrive, before you touch anything.', 'href', '#photos', 'act', 'Add photos');
  end if;
  return v_out;
end $$;
-- What stands in the way, in the words of the list; null when nothing does.
create function app.job_not_ready(j public.cleanguys_jobs, p_crew boolean) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select string_agg(l ->> 'label', ', ' order by n) from jsonb_array_elements(app.job_ready(j, p_crew)) with ordinality x(l, n) where not (l ->> 'done')::boolean and not coalesce((l ->> 'optional')::boolean, false) $$;

-- An unconfirmed booking cannot start. Proof of insurance that has ended does not stop a crew at the door: the list and the watch say it a day before.
select pg_temp.patch_fn('app.sub_job_status(jsonb)'::regprocedure, $old$  if v_to = 'completed' then
    if not exists$old$, $new$  if v_to = 'in_progress' and app.job_ready(j, true) @> '[{"key":"agreement","done":false}]' then raise exception 'The client has not confirmed this booking yet. Call Dispatch before you start.' using errcode = 'P0001'; end if;
  if v_to = 'completed' then
    if not exists$new$);
select pg_temp.patch_fn('app.fleet_app(jsonb)'::regprocedure, $old$    if v_to = 'in_progress' and not exists$old$, $new$    if v_to = 'in_progress' and app.job_ready(j, true) @> '[{"key":"agreement","done":false}]' then raise exception 'The client has not confirmed this booking yet. Call Dispatch before you start.' using errcode = 'P0001'; end if;
    if v_to = 'in_progress' and not exists$new$);
select pg_temp.patch_fn('app.sub_job(jsonb)'::regprocedure, $old$'weather', app.job_weather(j))$old$, $new$'weather', app.job_weather(j), 'ready', case when j.status in ('scheduled', 'assigned', 'en_route') then app.job_ready(j, true) end)$new$);
select pg_temp.patch_fn('app.job_get(jsonb)'::regprocedure, $old$    'fee_defaults', jsonb_build_object($old$, $new$    'ready', case when j.status in ('quote_accepted', 'scheduled', 'assigned', 'en_route') then app.job_ready(j, false) end,
    'fee_defaults', jsonb_build_object($new$);

-- The jobs of today and the next two days that have not started, the first one first (Check-ins).
create function app.job_start_checks() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('job_id', j.id, 'job_number', j.job_number, 'status', j.status, 'date', coalesce(j.scheduled_date, j.preferred_date), 'start', j.scheduled_time_start, 'end', j.scheduled_time_end,
      'crew', f.name, 'client', c.name, 'city', j.service_address ->> 'city', 'lines', app.job_ready(j, false)) order by coalesce(j.scheduled_date, j.preferred_date), j.scheduled_time_start nulls last, j.job_number), '[]'::jsonb)
  from public.cleanguys_jobs j left join public.cleanguys_fleets f on f.id = j.fleet_id left join public.cleanguys_customers c on c.id = j.customer_id
  where j.status in ('quote_accepted', 'scheduled', 'assigned', 'en_route')
    and coalesce(j.scheduled_date, j.preferred_date) between (now() at time zone 'America/Toronto')::date and (now() at time zone 'America/Toronto')::date + 2 $$;

-- 2c. The watch, every minute. A partner site's own jobs are theirs to schedule: only what people say at the door is watched there.
insert into app.alert_rule (rule, label, grp, who, tier, topic, hint) values
  ('staff_job_not_ready', 'A job is near its start and not ready', 'jobs', '{dispatch,admin}', 'urgent', 'jobs', 'From the hours set in Settings before the start. It comes back in the last 2 hours until the job is ready or the To do is closed.'),
  ('staff_job_late', 'A crew has not started', 'jobs', '{dispatch,admin}', 'urgent', 'jobs', 'The arrival window has ended and the crew is not on the way.'),
  ('staff_job_here', 'Somebody is at the door', 'jobs', '{dispatch,admin}', 'urgent', 'jobs', 'Somebody writes in the website chat that they are there or that nobody is, or the crew writes that nobody is.');
insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('staff_job_not_ready', 'staff', 'staff', 'A job is near its start and not ready', 'A job starts within the hours set and has no crew, agreement, deposit or valid insurance.', true),
  ('staff_job_late', 'staff', 'staff', 'A crew has not started', 'The arrival window has ended and the crew is not on the way.', true),
  ('staff_job_here', 'staff', 'staff', 'Somebody is at the door', 'Near the start of a job, somebody writes in the website chat that they are there or that nobody is, or the crew writes that nobody is.', true);

create function app.job_start_watch(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_rows jsonb := '[]'; r record; v_out jsonb; v_hour integer := extract(hour from p_now at time zone 'America/Toronto'); v_every integer := greatest(app.setting_int('job_start_every_minutes', 10), 1); v_late integer := app.setting_int('job_start_late_minutes', 20); v_missing text; v_said text; v_fresh boolean; v_when text; v_row jsonb; s record;
begin
  for r in
    select j, j.id, j.job_number, j.status, j.site_id, j.scheduled_time_start is not null timed, j.customer_email, coalesce(c.phone, '') phone,
           (d.day + coalesce(j.scheduled_time_start, time '08:00')) at time zone 'America/Toronto' starts,
           (d.day + coalesce(j.scheduled_time_end, j.scheduled_time_start, time '17:00')) at time zone 'America/Toronto' until, d.day
      from public.cleanguys_jobs j cross join lateral (select coalesce(j.scheduled_date, j.preferred_date) as day) d left join public.cleanguys_customers c on c.id = j.customer_id
     where j.status in ('quote_accepted', 'scheduled', 'assigned', 'en_route')
       and (d.day between (p_now at time zone 'America/Toronto')::date - 1 and (p_now at time zone 'America/Toronto')::date + 1 + app.setting_int('job_start_watch_hours', 24) / 24
         or exists (select 1 from app.watch_open o where o.kind = 'job_start' and o.key in ('ready:' || j.id, 'late:' || j.id, 'here:' || j.id)))
  loop
    -- a To do opens until 3 hours after the end. One that is open stays until the job starts, moves or is cancelled: time alone solves nothing.
    v_fresh := p_now <= r.until + interval '3 hours';
    v_when := case when r.day = (p_now at time zone 'America/Toronto')::date then 'today' else to_char(r.day, 'FMDay') end || case when r.timed then ' at ' || app.clock_words((r.starts at time zone 'America/Toronto')::time) else '' end;
    if r.site_id is null and p_now >= r.starts - make_interval(hours => app.setting_int('job_start_watch_hours', 24)) and (v_fresh or exists (select 1 from app.watch_open where kind = 'job_start' and key = 'ready:' || r.id)) then
      v_missing := app.job_not_ready(r.j, false);
      if v_missing is not null then
        v_rows := v_rows || jsonb_build_object('key', 'ready:' || r.id, 'job', r.id, 'code', 'staff_job_not_ready', 'role', 'dispatch', 'url', '/staff/jobs/' || r.id,
          'title', 'Job ' || r.job_number || ' is ' || v_when || ' and not ready', 'detail', 'Still needed: ' || v_missing || '.',
          'every', case when p_now > r.starts - interval '2 hours' then v_every end, 'quiet', p_now < r.starts - interval '2 hours' and v_hour not between 7 and 19);
      end if;
    end if;
    if r.site_id is null and r.timed and r.status in ('scheduled', 'assigned') and p_now >= r.until + make_interval(mins => v_late) and (v_fresh or exists (select 1 from app.watch_open where kind = 'job_start' and key = 'late:' || r.id)) then
      v_rows := v_rows || jsonb_build_object('key', 'late:' || r.id, 'job', r.id, 'code', 'staff_job_late', 'role', 'dispatch', 'url', '/staff/jobs/' || r.id,
        'title', 'Job ' || r.job_number || ': the crew has not started', 'detail', 'The crew was due by ' || app.clock_words((r.until at time zone 'America/Toronto')::time) || ' and is not on the way. Call the crew, then the client.', 'every', v_every);
    end if;
    if p_now >= r.starts - interval '1 hour' and (v_fresh or exists (select 1 from app.watch_open where kind = 'job_start' and key = 'here:' || r.id)) then
      select m.who || ' ' || left(regexp_replace(btrim(m.body), '\s+', ' ', 'g'), 200) into v_said from (
        -- the website chat is the only place a client writes before the job is done; nobody proved the email or phone typed there
        select 'In the website chat, somebody with the client''s email or phone (not checked) says:' who, x.body, x.at from app.chat_message x join app.chat_conversation v on v.id = x.conversation_id
          where x.sender = 'visitor' and x.at > r.starts - interval '1 hour' and app.says_here(x.body)
            and (lower(v.email) = lower(r.customer_email) or length(regexp_replace(r.phone, '\D', '', 'g')) >= 10 and right(regexp_replace(v.phone, '\D', '', 'g'), 10) = right(regexp_replace(r.phone, '\D', '', 'g'), 10))
        -- a crew that arrives is good news; a crew that finds nobody is not
        union all select 'The crew says:', b.body, b.created_at from (select message body, created_at from public.cleanguys_messages where job_id = r.id and sender_type = 'fleet' union all select body, created_at from app.job_note where job_id = r.id and fleet_id is not null union all select body, created_at from app.job_issue where job_id = r.id and by_kind = 'crew') b
          where b.created_at > r.starts - interval '1 hour' and app.says_here(b.body) and b.body ~* '\m(no ?one|nobody|noone|waiting|locked)\M') m
       where m.at <= least(p_now, r.until + interval '3 hours') order by m.at desc limit 1;
      if v_said is not null then
        v_rows := v_rows || jsonb_build_object('key', 'here:' || r.id, 'job', r.id, 'code', 'staff_job_here', 'role', 'dispatch', 'url', '/staff/jobs/' || r.id,
          'title', 'Job ' || r.job_number || ': somebody is at the door', 'detail', v_said, 'every', v_every);
      end if;
      v_said := null;
    end if;
  end loop;
  v_out := app.watch_sync('job_start', v_rows, p_now);
  for v_row in select e from jsonb_array_elements(v_rows) e where v_out -> 'opened' ? (e ->> 'key') loop
    update app.todo t set job_id = (v_row ->> 'job')::uuid from app.watch_open o where o.kind = 'job_start' and o.key = v_row ->> 'key' and t.id = o.todo_id;
    -- one email when it opens, to Dispatch (an Admin while there is no Dispatch); the alerts come back, the email does not
    for s in select id, email from app.staff x where x.active and x.suspended_at is null and not app.is_agent(x.id)
               and (x.role = 'dispatch' or x.role = 'admin' and not exists (select 1 from app.staff y where y.active and y.suspended_at is null and not app.is_agent(y.id) and y.role = 'dispatch'))
               and not exists (select 1 from app.alert_mute m where m.staff_id = x.id and m.code = v_row ->> 'code') loop
      perform app.notify(v_row ->> 'code', s.email, jsonb_build_object('title', v_row ->> 'title', 'detail', v_row ->> 'detail', 'url', v_row ->> 'url'), (v_row ->> 'code') || ':' || (v_row ->> 'job') || ':' || to_char(p_now, 'YYYYMMDD') || ':' || s.id);
    end loop;
  end loop;
  return v_out;
end $$;

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_photo_watch' then return app.job_photo_watch();$old$, $new$    when 'job_photo_watch' then return app.job_photo_watch();
    when 'job_start_watch' then return app.job_start_watch();
    when 'client_free_days' then return app.client_free_days(p);$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_read:photo_checks' then$old$, $new$    when 'staff_read:start_checks' then perform app.require_role('dispatch'); return app.job_start_checks();
    when 'staff_read:job_free_times' then perform app.require_role('dispatch'); return app.job_free_times(p);
    when 'staff_read:photo_checks' then$new$);

revoke all on function app.crew_day_free(uuid, date, time, integer, uuid, integer), app.job_free_times(jsonb), app.client_free_days(jsonb), app.job_ready(public.cleanguys_jobs, boolean), app.job_not_ready(public.cleanguys_jobs, boolean),
  app.job_start_checks(), app.job_start_watch(timestamptz) from public, anon, authenticated, service_role;

update app.schema_marker set version = 162, applied_at = now();
