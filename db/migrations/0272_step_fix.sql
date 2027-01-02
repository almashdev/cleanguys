-- 0272_step_fix: Dispatch put a job step right: a step the crew forgot, one pressed by mistake, a wrong time. With a reason, in the
-- audit log, and nobody is told unless they ask for it. See docs/changes/0272_step_fix.md.
-- Money: a step is taken back only while no money moved. A crew payout that waits for approval goes with it, an approved one stops it,
-- and an invoiced or paid job keeps its steps.
-- Also new: a job whose crew is on the way or started and never finished is a To do for Dispatch in the evening.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('step_backdate_days', '30', 'scheduling', 'A job step can be backdated (days)', 'How far back Dispatch may set the time of a step. An Admin may go back to the day the job was made.', false),
  ('job_unfinished_hour', '20', 'scheduling', 'Ask about a job that is still open in the evening (hour)', 'From this hour on the day of the job, 0 to 23, Dispatch get one To do when the crew is on the way or has started and the job is not done.', false);

-- the history keeps what was pressed and what was put right: at is when it happened, recorded_at when it was written down
alter table app.status_history add column recorded_at timestamptz, add column fix text check (fix in ('set', 'time', 'undo')), add column reason text check (length(reason) <= 300), add column undone_at timestamptz;
alter table app.status_history alter column recorded_at set default now();
comment on column app.status_history.recorded_at is 'When it was written down. Null on a step from before this: that was written down when it happened.';
comment on column app.status_history.fix is 'Null: pressed at the moment. set: staff set the step. time: staff changed its time. undo: staff took steps back.';
alter table public.cleanguys_jobs add column done_quietly boolean not null default false;
comment on column public.cleanguys_jobs.done_quietly is 'Staff marked it done and told nobody: no review request and no photo reminder go out by themselves.';

create function app.step_rank(p_status text) returns integer language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case p_status when 'scheduled' then 0 when 'assigned' then 0 when 'en_route' then 1 when 'in_progress' then 2 when 'completed' then 3 end $$;
create function app.step_words(p_status text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case app.step_rank(p_status) when 0 then 'Scheduled' when 1 then 'On the way' when 2 then 'Started' when 3 then 'Done' end $$;
-- The steps of a job that stand, each with its time and who put it right.
create function app.job_steps(p_job uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('step', h.to_status, 'at', h.at, 'by', case when h.fix is not null then (select name from app.staff where id = h.staff_id) end, 'reason', h.reason) order by app.step_rank(h.to_status)), '[]'::jsonb)
  from (select distinct on (to_status) * from app.status_history where kind = 'job' and subject_id = p_job and undone_at is null and fix is distinct from 'undo' and app.step_rank(to_status) between 1 and 3 order by to_status, id desc) h $$;

-- p: id, to (scheduled, en_route, in_progress, completed: the step the job is at; time:<step>: only the time of a step that stands), at (Toronto time, 2027-01-02T14:30; empty: now), reason, tell (false when left out).
create function app.job_step_fix(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  j public.cleanguys_jobs; s app.sub_payout; h app.status_history; v_only boolean := coalesce(p ->> 'to', '') like 'time:%'; v_to text := regexp_replace(p ->> 'to', '^time:', ''); v_ceil timestamptz; v_from integer; v_rank integer; v_at timestamptz; v_floor timestamptz; v_old timestamptz;
  v_reason text := nullif(left(btrim(regexp_replace(coalesce(p ->> 'reason', ''), '\s+', ' ', 'g')), 300), ''); v_tell boolean := coalesce((nullif(p ->> 'tell', ''))::boolean, false);
  v_fix text; v_client boolean := false; v_days integer := app.setting_int('step_backdate_days', 30); v_said text;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  v_from := app.step_rank(j.status); v_rank := app.step_rank(v_to);
  if v_rank is null or v_to = 'assigned' then raise exception 'Choose the step.' using errcode = 'P0001'; end if;
  if j.status in ('invoiced', 'paid') then raise exception 'This job is %, so its steps stay as they are. Money is put right under Money on the job.', j.status using errcode = 'P0001'; end if;
  if v_from is null or j.fleet_id is null then raise exception 'Set the crew first. A job that is cancelled or has no crew has no steps.' using errcode = 'P0001'; end if;
  if length(coalesce(v_reason, '')) < 5 then raise exception 'Write why you change the step. It is kept in the log.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'at', '') <> '' then
    if v_rank = 0 then raise exception 'A job that is only scheduled has no step time. Leave the time empty, and change its day under Schedule.' using errcode = 'P0001'; end if;
    begin v_at := (replace(p ->> 'at', 'T', ' '))::timestamp at time zone 'America/Toronto'; exception when others then v_at := null; end;
    if v_at is null then raise exception 'Write the day and the time it happened.' using errcode = 'P0001'; end if;
    if v_at > now() + interval '1 minute' then raise exception 'That time is still to come. Choose when it happened.' using errcode = 'P0001'; end if;
    v_at := least(v_at, now());
    if (v_at at time zone 'America/Toronto')::date < (j.created_at at time zone 'America/Toronto')::date then raise exception 'That is before this job was made.' using errcode = 'P0001'; end if;
    if current_setting('app.staff_role', true) is distinct from 'admin' and (v_at at time zone 'America/Toronto')::date < (now() at time zone 'America/Toronto')::date - v_days then
      raise exception 'A step can be set up to % days back. An Admin can go further.', v_days using errcode = 'P0001';
    end if;
    -- the steps stay in order: not before the one that stands before it, not after the one that stands after it
    select max(x.at) into v_floor from app.status_history x where x.kind = 'job' and x.subject_id = j.id and x.undone_at is null and x.fix is distinct from 'undo' and app.step_rank(x.to_status) between 1 and v_rank - 1;
    v_floor := date_trunc('minute', v_floor);
    if v_at < v_floor then raise exception 'That is before the step in front of it (%). Put that one right first.', to_char(v_floor at time zone 'America/Toronto', 'FMMonth FMDD') || ' at ' || app.clock_words((v_floor at time zone 'America/Toronto')::time) using errcode = 'P0001'; end if;
    if v_only then
      select min(x.at) into v_ceil from app.status_history x where x.kind = 'job' and x.subject_id = j.id and x.undone_at is null and x.fix is distinct from 'undo' and app.step_rank(x.to_status) > v_rank;
      if v_at > v_ceil then raise exception 'That is after the step behind it (%). Put that one right first.', to_char(v_ceil at time zone 'America/Toronto', 'FMMonth FMDD') || ' at ' || app.clock_words((v_ceil at time zone 'America/Toronto')::time) using errcode = 'P0001'; end if;
    end if;
  end if;
  if v_only and v_rank > v_from then raise exception 'The job is not at that step yet.' using errcode = 'P0001'; end if;
  v_fix := case when v_only then 'time' when v_rank > v_from then 'set' when v_rank < v_from then 'undo' else 'time' end;
  if v_fix = 'time' and v_at is null then raise exception '%', case when v_only then 'Write the day and the time it happened.' else 'The job is at this step already. Choose another step, or write the time it happened.' end using errcode = 'P0001'; end if;
  if v_fix = 'set' and v_rank >= 2 and app.job_ready(j, true) @> '[{"key":"agreement","done":false}]' then raise exception 'The client has not confirmed this booking. Book it with the reason on the quote page first.' using errcode = 'P0001'; end if;

  if v_fix = 'undo' and v_from = 3 then
    select * into s from app.sub_payout where job_id = j.id for update;
    if s.status = 'approved' or s.payout_id is not null then raise exception 'The crew''s payout for this job is approved, so the job stays done. Money that moved is not undone here.' using errcode = 'P0001'; end if;
    -- a payout nobody decided is worked out again when the job is done. One that is held keeps its note and stays held.
    if s.status = 'waiting' then
      delete from app.sub_payout where id = s.id;
      if s.rule in ('margin', 'platform_fee') then update public.cleanguys_jobs set fleet_payout_cad = null where id = j.id and round(fleet_payout_cad * 100) = s.payout_cents; end if;
      update app.todo set done_at = now(), closed_by = 'rule' where job_id = j.id and kind = 'sub_payout' and done_at is null;
    end if;
    update app.todo set done_at = now(), closed_by = 'rule' where job_id = j.id and kind = 'photos_missing' and done_at is null;
  end if;

  -- the client hears only what is true now: a step taken back or from hours ago is not news to them
  v_client := v_tell and v_fix = 'set' and (v_rank = 3 or coalesce(v_at, now()) > now() - interval '30 minutes');
  perform app.quiet(not v_client);
  if v_fix = 'set' then
    v_at := coalesce(v_at, now());
    update public.cleanguys_jobs set status = v_to, scheduled_date = coalesce(scheduled_date, (v_at at time zone 'America/Toronto')::date), sub_done_at = case when v_rank = 3 then v_at end, done_quietly = v_rank = 3 and not v_tell, updated_at = now() where id = j.id;
    insert into app.status_history (kind, subject_id, from_status, to_status, staff_id, at, fix, reason) values ('job', j.id, j.status, v_to, app.actor(), v_at, 'set', v_reason);
    if v_rank = 3 then
      update public.cleanguys_time_entries set clock_out = greatest(clock_in, v_at), duration_mins = greatest(round(extract(epoch from v_at - clock_in) / 60), 0)::integer, notes = coalesce(notes, 'Closed when Dispatch marked the job done') where job_id = j.id and clock_out is null;
      perform app.sub_job_finish(j.id);
    end if;
  else
    if v_fix = 'undo' then
      update app.status_history set undone_at = now() where kind = 'job' and subject_id = j.id and undone_at is null and app.step_rank(to_status) > v_rank;
      update public.cleanguys_jobs set status = v_to, sub_done_at = null, done_quietly = false, updated_at = now() where id = j.id;
      insert into app.status_history (kind, subject_id, from_status, to_status, staff_id, fix, reason) values ('job', j.id, j.status, v_to, app.actor(), 'undo', v_reason);
      -- a clock that runs on a job that did not start counts nothing
      if v_rank < 2 then update public.cleanguys_time_entries set clock_out = clock_in, duration_mins = 0, notes = 'The start was taken back by Dispatch' where job_id = j.id and clock_out is null; end if;
    end if;
    if v_at is not null then
      select * into h from app.status_history where kind = 'job' and subject_id = j.id and to_status = v_to and undone_at is null and fix is distinct from 'undo' order by id desc limit 1 for update;
      v_old := h.at;
      if h.id is not null then update app.status_history set at = v_at, fix = coalesce(fix, 'time'), reason = v_reason, staff_id = app.actor() where id = h.id;
      else insert into app.status_history (kind, subject_id, from_status, to_status, staff_id, at, fix, reason) values ('job', j.id, j.status, v_to, app.actor(), v_at, 'time', v_reason); end if;
      if v_rank = 3 then update public.cleanguys_jobs set sub_done_at = v_at, updated_at = now() where id = j.id; end if;
    end if;
  end if;
  perform app.quiet(false);

  v_said := case v_fix when 'set' then 'set to ' when 'undo' then 'taken back to ' else 'has a new time for ' end || app.step_words(v_to) || case when v_at is not null then ', ' || to_char(v_at at time zone 'America/Toronto', 'FMMonth FMDD') || ' at ' || app.clock_words((v_at at time zone 'America/Toronto')::time) else '' end;
  if v_tell then
    perform app.sub_tell(j.fleet_id, 'subcontractor_step_changed', 'Job ' || j.job_number || ' was ' || replace(v_said, 'has a new time for', 'given a new time for'), '/jobs/' || j.id,
      jsonb_build_object('job_number', j.job_number, 'step', app.step_words(v_to), 'at', case when v_at is not null then to_char(v_at at time zone 'America/Toronto', 'FMMonth FMDD') || ' at ' || app.clock_words((v_at at time zone 'America/Toronto')::time) end, 'reason', v_reason), j.id || ':' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISS'));
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.actor()::text, 'system'), 'job.step_' || v_fix, j.id::text,
    jsonb_strip_nulls(jsonb_build_object('job_number', j.job_number, 'from', j.status, 'to', v_to, 'at', v_at, 'at_before', v_old, 'done_at_before', j.sub_done_at, 'reason', v_reason, 'told_crew', v_tell, 'told_client', v_client,
      'payout_removed_cents', case when v_fix = 'undo' and s.status = 'waiting' then s.payout_cents end)));
  insert into app.activity (kind, summary, url) values ('job', 'Job ' || j.job_number || ' ' || v_said || '. Why: ' || v_reason || case when v_client then ' (client and crew told)' when v_tell then ' (crew told)' else ' (nobody told)' end, '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'todos', 'activity', 'payouts', 'sub:' || j.fleet_id::text]);
  return jsonb_build_object('ok', true, 'fix', v_fix, 'status', v_to, 'told', case when v_client then 'both' when v_tell then 'crew' else 'nobody' end);
end $$;

-- a crew company did not finish a job that staff marked as done: Dispatch need no notice of their own press
select pg_temp.patch_fn('app.sub_job_finish(uuid)'::regprocedure, $o$  perform app.notify_staff('staff_job_done', array['dispatch'], f.name || ' finished job ' || j.job_number, '/staff/jobs/' || j.id, jsonb_build_object('job_number', j.job_number, 'company', f.name), 'normal', 'staff_job_done:' || j.id);
  insert into app.activity (kind, summary, url) values ('job', 'Job ' || j.job_number || ' completed by ' || f.name, '/staff/jobs/' || j.id);$o$, $n$  if not exists (select 1 from app.status_history h where h.kind = 'job' and h.subject_id = j.id and h.to_status = 'completed' and h.undone_at is null and h.fix = 'set') then
    perform app.notify_staff('staff_job_done', array['dispatch'], f.name || ' finished job ' || j.job_number, '/staff/jobs/' || j.id, jsonb_build_object('job_number', j.job_number, 'company', f.name), 'normal', 'staff_job_done:' || j.id);
    insert into app.activity (kind, summary, url) values ('job', 'Job ' || j.job_number || ' completed by ' || f.name, '/staff/jobs/' || j.id);
  end if;$n$);
-- a held payout of a job that is open again waits for the job
select pg_temp.patch_fn('app.sub_payout_decide(jsonb)'::regprocedure, $o$  if v_do = 'approve' then$o$, $n$  if v_do = 'approve' then
    if app.step_rank(j.status) < 3 then raise exception 'This job is open again. Its payout waits until the job is done.' using errcode = 'P0001'; end if;$n$);
select pg_temp.patch_fn('app.job_reviews()'::regprocedure, 'b.redo_of is null and', 'b.redo_of is null and not b.done_quietly and');
select pg_temp.patch_fn('app.job_photo_watch()'::regprocedure, $o$' || case when r.fleet_id is null then 'No crew is on the job.' else$o$, $n$' || case when r.fleet_id is null then 'No crew is on the job.' when r.done_quietly then 'Dispatch marked the job done, so the crew was not reminded.' else$n$);
select pg_temp.patch_fn('app.job_photo_watch()'::regprocedure, 'if r.fleet_id is not null then', 'if r.fleet_id is not null and not r.done_quietly then');
select pg_temp.patch_fn('app.glance_job(public.cleanguys_jobs)'::regprocedure, 'h.to_status = j.status)', $n$h.to_status = j.status and h.undone_at is null and h.fix is distinct from 'undo')$n$);
-- the older Admin page: the crew's steps are put right in one place, with the reason
select pg_temp.patch_fn('app.desk_job_save(jsonb)'::regprocedure, $o$    if not j.status = any (v_working) then raise$o$, $n$    if v_to in ('en_route', 'in_progress', 'completed') or j.status in ('en_route', 'in_progress', 'completed') then raise exception 'A step of the crew is changed on the job in the staff portal, under Put a step right, with the reason.' using errcode = 'P0001'; end if;
    if not j.status = any (v_working) then raise$n$);
select pg_temp.patch_fn('app.job_get(jsonb)'::regprocedure, $o$    || jsonb_build_object('booked_anyway',$o$, $n$    || jsonb_build_object('steps', case when app.step_rank(j.status) is not null and j.fleet_id is not null then app.job_steps(j.id) end,
      'booked_anyway',$n$);
-- a file for the card company says when a time was written down, when that is not when it happened
select pg_temp.patch_fn('app.dispute_pack(jsonb)'::regprocedure, $o$'done_at', j.sub_done_at)$o$, $n$'done_at', j.sub_done_at,
      'done_written_at', (select h.recorded_at from app.status_history h where h.kind = 'job' and h.subject_id = j.id and h.to_status = 'completed' and h.undone_at is null and h.fix is not null order by h.id desc limit 1))$n$);

insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('subcontractor_step_changed', 'crew', 'transactional', 'A job step was changed', 'Dispatch put a step of a job right and choose to tell the crew.', false);
select pg_temp.patch_fn('app.push_title(text)'::regprocedure, $o$    when 'subcontractor_job_moved' then$o$, $n$    when 'subcontractor_step_changed' then 'A job step was changed'
    when 'subcontractor_job_moved' then$n$);

-- ------------------------------------------------------------------ a job that is still open in the evening
insert into app.alert_rule (rule, label, grp, who, tier, topic, hint) values
  ('staff_job_unfinished', 'A job was not marked done', 'jobs', '{dispatch,admin}', 'normal', 'jobs', 'The day is over and the crew is still on the way or at work. Said once; the To do closes when the job moves on.');
create function app.job_unfinished_watch(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_rows jsonb; v_out jsonb; x jsonb; v_hour integer := least(greatest(app.setting_int('job_unfinished_hour', 20), 0), 23);
begin
  select coalesce(jsonb_agg(jsonb_build_object('key', j.id::text, 'code', 'staff_job_unfinished', 'role', 'dispatch', 'url', '/staff/jobs/' || j.id || '#steps', 'title', 'Job ' || j.job_number || ' was not marked done',
      'detail', 'It is still ' || lower(app.step_words(j.status)) || ' from ' || to_char(j.scheduled_date, 'FMDay, FMMonth FMDD') || '. Ask the crew, then put the step right with the time it happened. Close this To do when the crew comes back another day.',
      'quiet', extract(hour from p_now at time zone 'America/Toronto') not between 7 and 21) order by j.scheduled_date, j.job_number), '[]'::jsonb) into v_rows
    from public.cleanguys_jobs j where j.site_id is null and j.fleet_id is not null and j.status in ('en_route', 'in_progress')
     and p_now >= (j.scheduled_date + make_interval(hours => v_hour)) at time zone 'America/Toronto';
  v_out := app.watch_sync('job_unfinished', v_rows, p_now);
  for x in select e from jsonb_array_elements_text(v_out -> 'opened') k(id) join jsonb_array_elements(v_rows) r(e) on r.e ->> 'key' = k.id loop
    update app.todo t set job_id = (x ->> 'key')::uuid from app.watch_open o where o.kind = 'job_unfinished' and o.key = x ->> 'key' and t.id = o.todo_id;
  end loop;
  return v_out;
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:invoice_make' then$old$, $new$    when 'staff_do:job_step_fix' then perform app.require_role('dispatch'); return app.job_step_fix(p);
    when 'staff_do:invoice_make' then$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_start_watch' then return$old$, $new$    when 'job_unfinished_watch' then return app.job_unfinished_watch();
    when 'job_start_watch' then return$new$);

revoke all on function app.step_rank(text), app.step_words(text), app.job_steps(uuid), app.job_step_fix(jsonb), app.job_unfinished_watch(timestamptz) from public, anon, authenticated, service_role;
update app.schema_marker set version = 272, applied_at = now();
