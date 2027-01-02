-- 0271_booked_anyway: a crew's time is blocked by booked work only, and booking over it is a decision with a reason.
-- See docs/changes/0271_booked_anyway.md. What was there (0044): only jobs that are scheduled, assigned, on the way or in progress
-- block a crew, with the travel time as the buffer on both sides; a cancelled or finished job lets go at once. New: a full day names
-- its jobs; "Book anyway" needs the reason, which is kept on the job and in the audit log with what was in the way; an approved new
-- date of a client, a visit that makes a job right and the older Admin page follow the same rule; two bookings of one crew at the
-- same moment wait for each other, so both cannot pass the check.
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

alter table public.cleanguys_jobs add column clash_reason text check (length(clash_reason) <= 300), add column clash_by uuid references app.staff (id) on delete set null;
create index cleanguys_jobs_clash_by on public.cleanguys_jobs (clash_by) where clash_by is not null;
comment on column public.cleanguys_jobs.clash_reason is 'Why staff booked this crew over something in its calendar. Empty: nothing was in the way.';

-- One booking of a crew at a time: the second one reads what the first one wrote.
create function app.crew_lock(p_fleet uuid) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  select pg_advisory_xact_lock(hashtextextended('crew:' || p_fleet, 0)) where p_fleet is not null $$;

-- The one rule of booking over a clash. Answers what is in the way (null: nothing); refuses it without a decision and a reason,
-- and writes the decision down. p_no: the refusal, with % for what is in the way.
create function app.crew_booking_check(p_job uuid, p_fleet uuid, p_day date, p_start time, p_end time, p jsonb, p_no text) returns text
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_why text; v_reason text := nullif(left(btrim(regexp_replace(coalesce(p ->> 'force_reason', ''), '\s+', ' ', 'g')), 300), ''); v_force boolean := coalesce((p ->> 'force')::boolean, false);
begin
  perform app.crew_lock(p_fleet);
  v_why := app.crew_conflict(p_fleet, p_day, p_start, p_end, p_job);
  if v_why is not null then
    if not v_force then raise exception '%', replace(p_no, '%', v_why) using errcode = 'P0001'; end if;
    if length(coalesce(v_reason, '')) < 5 then raise exception 'Write why you book it anyway (% is in the way). It is kept on the job.', v_why using errcode = 'P0001'; end if;
    insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.actor()::text, 'system'), 'job.booked_anyway', p_job::text,
      jsonb_build_object('fleet_id', p_fleet, 'date', p_day, 'start', p_start, 'end', p_end, 'in_the_way', v_why, 'reason', v_reason));
  end if;
  update public.cleanguys_jobs set clash_reason = case when v_why is not null then v_reason end, clash_by = case when v_why is not null then app.actor() end
   where id = p_job and (clash_reason is not null or v_why is not null);
  return v_why;
end $$;

select pg_temp.patch_fn('app.crew_conflict(uuid,date,time without time zone,time without time zone,uuid)'::regprocedure, $o$    return 'Full on ' || to_char(p_day, 'FMMonth FMDD');$o$,
  $n$    return 'Full on ' || to_char(p_day, 'FMMonth FMDD') || (select case when count(*) between 1 and 4 then ' with ' || string_agg(o.job_number, ', ' order by o.scheduled_time_start nulls last, o.job_number) else ' with ' || count(*) || ' jobs' end
      from public.cleanguys_jobs o where o.fleet_id = p_fleet and o.scheduled_date = p_day and o.id is distinct from p_job and o.status in ('scheduled', 'assigned', 'en_route', 'in_progress'));$n$);

select pg_temp.patch_fn('app.job_schedule(jsonb)'::regprocedure, $o$  v_why := app.crew_conflict(v_fleet, v_date, v_start, v_end, j.id);
  if v_why is not null and not v_force then
    raise exception 'This crew is not available then: %. Choose another crew or time, or tick Book anyway.', v_why using errcode = 'P0001';
  end if;$o$, $n$  v_why := app.crew_booking_check(j.id, v_fleet, v_date, v_start, v_end, p, 'This crew is not available then: %. Choose another crew or time, or tick Book anyway and write why.');$n$);
select pg_temp.patch_fn('app.job_schedule(jsonb)'::regprocedure, $o$; v_force boolean := coalesce((p ->> 'force')::boolean, false);$o$, ';');
select pg_temp.patch_fn('app.job_schedule(jsonb)'::regprocedure, $o$' (booked anyway: ' || v_why || ')'$o$, $n$' (booked anyway: ' || v_why || '. Why: ' || btrim(left(p ->> 'force_reason', 300)) || ')'$n$);
select pg_temp.patch_fn('app.problem_visit(jsonb)'::regprocedure, $o$'force', coalesce((p ->> 'force')::boolean, false)$o$, $n$'force', coalesce((p ->> 'force')::boolean, false), 'force_reason', p ->> 'force_reason'$n$);

-- a new date the client asked for: approved over a clash only with the reason
select pg_temp.patch_fn('app.job_change_decide(jsonb)'::regprocedure, $o$  update app.job_change set status = case when v_approve$o$, $n$  if v_approve and c.kind = 'reschedule' and j.fleet_id is not null and j.scheduled_date is not null then
    perform app.crew_booking_check(j.id, j.fleet_id, c.new_date, j.scheduled_time_start, j.scheduled_time_end, p, 'The crew is not available that day: %. Decline and name another day, give the job to another crew first, or tick Book anyway and write why.');
  end if;
  update app.job_change set status = case when v_approve$n$);
-- a yes to a date we asked for: the crew is looked at once, with nobody else booking it meanwhile
select pg_temp.patch_fn('app.job_date_answer(jsonb)'::regprocedure, $o$  if v_yes and j.fleet_id is not null then v_clash :=$o$, $n$  if v_yes then perform app.crew_lock(j.fleet_id); end if;
  if v_yes and j.fleet_id is not null then v_clash :=$n$);
select pg_temp.patch_fn('app.sub_offer_answer(jsonb)'::regprocedure, $o$  if app.crew_conflict(f.id,$o$, $n$  perform app.crew_lock(f.id);
  if app.crew_conflict(f.id,$n$);
-- the older Admin page has no place for a reason: it books no crew over a clash
select pg_temp.patch_fn('app.desk_job_save(jsonb)'::regprocedure, $o$  if v_to in ('assigned', 'en_route', 'in_progress') and v_fleet is null$o$, $n$  if v_fleet is not null and v_fleet is distinct from j.fleet_id and j.scheduled_date is not null then
    perform app.crew_booking_check(j.id, v_fleet, j.scheduled_date, j.scheduled_time_start, j.scheduled_time_end, '{}', 'This crew is not available then: %. Choose another crew, or book it in the staff portal with the reason.');
  end if;
  if v_to in ('assigned', 'en_route', 'in_progress') and v_fleet is null$n$);

select pg_temp.patch_fn('app.job_get(jsonb)'::regprocedure, $o$    || jsonb_build_object('over_cents',$o$, $n$    || jsonb_build_object('booked_anyway', case when j.clash_reason is not null then jsonb_build_object('reason', j.clash_reason, 'by', (select name from app.staff where id = j.clash_by)) end,
      'over_cents',$n$);

update app.settings set label = 'Buffer between jobs (minutes)', hint = 'Travel time, added before and after every job when checking whether a company is available. 0: none.' where key = 'sched_travel_minutes';

revoke all on function app.crew_lock(uuid), app.crew_booking_check(uuid, uuid, date, time, time, jsonb, text) from public, anon, authenticated, service_role;
update app.schema_marker set version = 271, applied_at = now();
