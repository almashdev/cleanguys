-- 0279_address_first: a visit is confirmed once the address is known, and late follow-ups are told without the agents (platform REQ-150).
-- See docs/changes/0279_address_first.md.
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

-- the To do "follow-ups to leads are late" comes from the site's own minute tick too: only the round of the agents counted them, so
-- with the agents' server down nobody heard that leads wait. Nothing changes while that round runs. One To do, never two.
create function app._agent_follow_tick(p_now timestamptz default now()) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if extract(minute from p_now)::int % 10 <> 0 or (select swept_at from app.agent_setting) > p_now - interval '15 minutes' then return false; end if;
  if not pg_try_advisory_xact_lock(hashtext('app.agent_sweep')) then return false; end if;
  perform app._agent_follow_watch(p_now);
  return true;
end $$;
revoke all on function app._agent_follow_tick(timestamptz) from public, anon, authenticated;
select pg_temp.patch_fn('app.reply_watch(timestamptz)'::regprocedure, 'begin perform app._agent_handbacks_tick(p_now);',
  $n$begin perform app._agent_follow_tick(p_now); exception when others then raise warning 'late follow-ups: %', sqlerrm; end;
    begin perform app._agent_handbacks_tick(p_now);$n$);

-- ---------------------------------------------------------------- a visit is confirmed once we know where it is
-- "You are booked" went to the client of a job with no street address. Now that email, the reminder of the evening before and the one of the
-- morning wait, and one To do asks Dispatch for the address. Once it is saved the emails go, with the place in the calendar invite.
create function app.job_has_address(j public.cleanguys_jobs) returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$ select coalesce(btrim(j.service_address ->> 'line1'), '') <> '' $$;
revoke all on function app.job_has_address(public.cleanguys_jobs) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.job_notice()'::regprocedure, $o$declare v jsonb := app.job_notice_vars(new); v_at timestamptz;$o$,
  $n$declare v jsonb := app.job_notice_vars(new); v_at timestamptz; v_where boolean := app.job_has_address(new); v_found boolean := false; v_wait boolean := false;$n$);
select pg_temp.patch_fn('app.job_notice()'::regprocedure, $o$  -- booked: a crew is set, or the date of a job with a crew is set or moved
  if new.fleet_id is not null$o$, $n$  -- the address came in: what waited for it goes out, unless staff chose not to tell the client of this change, or the day is over
  if tg_op = 'UPDATE' and v_where and not app.job_has_address(old) then
    v_found := new.day_emailed and new.status in ('scheduled', 'assigned') and (new.scheduled_date is null or new.scheduled_date >= (now() at time zone 'America/Toronto')::date);
    v_wait := not v_found;
    update app.todo set done_at = now(), closed_by = 'rule' where job_id = new.id and kind = 'job_address' and done_at is null;
  end if;
  if tg_op = 'UPDATE' and new.status in ('completed', 'cancelled') and old.status is distinct from new.status then
    update app.todo set done_at = now(), closed_by = 'rule' where job_id = new.id and kind = 'job_address' and done_at is null;
  end if;
  -- booked: a crew is set, or the date of a job with a crew is set or moved
  if not v_wait and new.fleet_id is not null$n$);
select pg_temp.patch_fn('app.job_notice()'::regprocedure, $o$(tg_op = 'INSERT' or new.fleet_id is distinct$o$, $n$(tg_op = 'INSERT' or v_found or new.fleet_id is distinct$n$);
select pg_temp.patch_fn('app.job_notice()'::regprocedure, $o$    perform app.notify('client_job_scheduled', new.customer_email, v, 'client_job_scheduled:' || new.id || ':' || coalesce(new.fleet_id::text, '') || ':' || coalesce(new.scheduled_date::text, '') || ':' || coalesce(new.scheduled_time_start::text, '') || ':' || new.cal_seq);$o$, $n$    if v_where then
      perform app.notify('client_job_scheduled', new.customer_email, v, 'client_job_scheduled:' || new.id || ':' || coalesce(new.fleet_id::text, '') || ':' || coalesce(new.scheduled_date::text, '') || ':' || coalesce(new.scheduled_time_start::text, '') || ':' || new.cal_seq);
    elsif current_setting('app.quiet', true) is distinct from '1' and not exists (select 1 from app.todo where job_id = new.id and kind = 'job_address' and done_at is null) then
      insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
      values ('Add the street address of ' || coalesce(new.job_number, 'a new job'), 'The client is not told that the visit is booked until we know where it is. Ask them for the address and save it on the job. The email then goes out by itself.', 1, 'job', 'job_address', 'dispatch',
        now() + interval '4 hours', (now() at time zone 'America/Toronto')::date, new.id, '/staff/jobs/' || new.id);
      perform app.live_bump(array['todos']);
    end if;$n$);
select pg_temp.patch_fn('app.job_notice()'::regprocedure, $o$    if new.scheduled_date is not null then$o$, $n$    if v_where and new.scheduled_date is not null then$n$);
select pg_temp.patch_fn('app.job_today_reminders(timestamptz)'::regprocedure, $o$and fleet_id is not null and day_emailed$o$, $n$and fleet_id is not null and day_emailed and app.job_has_address(cleanguys_jobs)$n$);
-- "Email the client" on a job with no address: the changes of the price go, the day follows by itself once the address is saved
select pg_temp.patch_fn('app.job_tell(jsonb)'::regprocedure, $o$and j.status in ('scheduled', 'assigned') then$o$, $n$and j.status in ('scheduled', 'assigned') and app.job_has_address(j) then$n$);

-- with nothing else to tell, it says what is missing in place of "Emailed"
select pg_temp.patch_fn('app.job_tell(jsonb)'::regprocedure, $o$  if j.status = 'cancelled' then raise$o$, $n$  if v_ids is null and j.status in ('scheduled', 'assigned') and not app.job_has_address(j) then raise exception 'Write the street address on the job first. Then press Email it now.' using errcode = 'P0001'; end if;
  if j.status = 'cancelled' then raise$n$);

-- the address box on the job, for Dispatch, only while there is none
create function app.job_address_add(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; v_line text := left(btrim(coalesce(p ->> 'line1', '')), 160); v_city text := nullif(left(btrim(coalesce(p ->> 'city', '')), 80), ''); v_post text := nullif(upper(left(btrim(coalesce(p ->> 'postal', '')), 10)), '');
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if app.job_has_address(j) then raise exception 'This job has its address already.' using errcode = 'P0001'; end if;
  if v_line !~ '[0-9]' or length(v_line) < 5 then raise exception 'Write the street address with its number.' using errcode = 'P0001'; end if;
  update public.cleanguys_jobs set service_address = coalesce(service_address, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('line1', v_line, 'city', v_city, 'postal', v_post)) where id = j.id;
  insert into app.activity (kind, summary, url) values ('job', 'Address added to ' || j.job_number, '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'activity', 'todos']);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.job_address_add(jsonb) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:job_tell' then$old$, $new$    when 'staff_do:job_address' then perform app.require_role('dispatch'); return app.job_address_add(p);
    when 'staff_do:job_tell' then$new$);

-- the line "Full address" of the list before a job opens that box
select pg_temp.patch_fn('app.job_ready(public.cleanguys_jobs,boolean)'::regprocedure, $o$'There is no street address on this job. Ask the client.', 'who', case when p_crew then 'Dispatch' end)$o$,
  $n$'There is no street address on this job. Ask the client.', 'who', case when p_crew then 'Dispatch' end, 'href', case when not p_crew then v_page || '#address' end, 'act', 'Add it')$n$);

-- the jobs that wait for an address today: their reminders wait too, so Dispatch hears it now
update app.notification_outbox o set status = 'suppressed', dedupe_key = null from public.cleanguys_jobs j
 where o.template = 'client_job_reminder' and o.status = 'queued' and o.dedupe_key like 'client_job_reminder:' || j.id || ':%' and not app.job_has_address(j);
insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
select 'Add the street address of ' || coalesce(j.job_number, 'a job'), 'The client gets no reminder of the visit until we know where it is. Ask them for the address and save it on the job. The email then goes out by itself.', 1, 'job', 'job_address', 'dispatch',
    now() + interval '4 hours', (now() at time zone 'America/Toronto')::date, j.id, '/staff/jobs/' || j.id
  from public.cleanguys_jobs j where j.status in ('scheduled', 'assigned') and j.fleet_id is not null and j.day_emailed and not app.job_has_address(j)
   and j.scheduled_date >= (now() at time zone 'America/Toronto')::date;

update app.schema_marker set version = 279, applied_at = now();
