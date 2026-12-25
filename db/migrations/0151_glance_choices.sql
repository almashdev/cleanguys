-- 0151 The widget says what is late, and shows what the person picks (kit 0.71.0, REQ-120). The facts of a phone gain: whether a job
-- is late (its arrival time is over and nobody set off), a crew's jobs of the next seven days, and for staff the late jobs of today
-- and the quotes that wait for a client. Counts and states only, as before (0143).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
create function app.glance_late(j public.cleanguys_jobs) returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$
  select j.status in ('scheduled', 'assigned') and coalesce(j.scheduled_time_end, j.scheduled_time_start) is not null
     and (j.scheduled_date + coalesce(j.scheduled_time_end, j.scheduled_time_start)) at time zone 'America/Toronto' < now() $$;
revoke all on function app.glance_late(public.cleanguys_jobs) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.glance_job(public.cleanguys_jobs)'::regprocedure, $o$'timed', j.scheduled_time_start is not null,$o$, $n$'timed', j.scheduled_time_start is not null, 'late', app.glance_late(j),$n$);
select pg_temp.patch_fn('app.glance_facts(jsonb)'::regprocedure, $o$    return jsonb_build_object('kind', 'crew',$o$, $n$    return jsonb_build_object('kind', 'crew',
      'week', (select count(*) from public.cleanguys_jobs j where j.fleet_id = v_id::uuid and j.status = any (v_open) and j.scheduled_date between v_today and v_today + 6),$n$);
select pg_temp.patch_fn('app.glance_facts(jsonb)'::regprocedure, $o$      'requests', (select$o$, $n$      'late', (select count(*) from public.cleanguys_jobs j where j.scheduled_date = v_today and app.glance_late(j)),
      'sent', (select count(*) from public.cleanguys_quotes where status = 'sent' and expires_at > now()),
      'requests', (select$n$);

update app.schema_marker set version = 151, applied_at = now();
