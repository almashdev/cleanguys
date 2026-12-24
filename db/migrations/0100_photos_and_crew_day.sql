-- 0100 Missing photos (D10): a finished job without a before and an after photo opens one To-do for Dispatch and reminds
-- the crew once; the crew can still add the missing photo, and the To-do closes itself when both are there. The crew's
-- day: today's jobs carry the address and, by the same rule as the job page, who to call.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint) values
  ('photo_missing_hours', '12', 'subcontractors', 'Ask for missing photos after (hours)', 'Hours after a job is done with no before or no after photo until Dispatch gets a To-do and the crew one reminder.'),
  ('photo_missing_days', '14', 'subcontractors', 'Look back for missing photos (days)', 'Older jobs are left alone.');
insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('subcontractor_photos_missing', 'crew', 'transactional', 'Photos missing', 'Once, the set number of hours after a job is done without its before or after photo.', false);

create function app.job_photos_missing(p_job uuid) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select array(select k from unnest(array['before', 'after']) k where not exists (select 1 from public.cleanguys_job_photos ph where ph.job_id = p_job and ph.photo_type = k)) $$;

-- the minute tick, hourly
create function app.job_photo_watch() returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r record; n integer := 0;
begin
  for r in select x.* from (
      select j.*, app.job_photos_missing(j.id) as missing, coalesce(j.sub_done_at, (j.scheduled_date + 1)::timestamp at time zone 'America/Toronto') as finished
        from public.cleanguys_jobs j where j.status in ('completed', 'invoiced', 'paid')) x
    where x.finished between now() - make_interval(days => app.setting_int('photo_missing_days', 14)) and now() - make_interval(hours => app.setting_int('photo_missing_hours', 12))
      and cardinality(x.missing) > 0 and not exists (select 1 from app.todo t where t.job_id = x.id and t.kind = 'photos_missing') loop
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, fleet_id, url)
    values ('Photos missing on job ' || r.job_number, 'No ' || array_to_string(r.missing, ' and no ') || ' photo. ' || case when r.fleet_id is null then 'No crew is on the job.' else 'The crew was reminded.' end || ' This closes itself when the photos arrive.',
      2, 'subcontractor', 'photos_missing', 'dispatch', now() + interval '1 day', (now() at time zone 'America/Toronto')::date + 1, r.id, r.fleet_id, '/staff/jobs/' || r.id);
    if r.fleet_id is not null then
      perform app.sub_tell(r.fleet_id, 'subcontractor_photos_missing', 'Add the ' || array_to_string(r.missing, ' and ') || ' photo for job ' || r.job_number, '/jobs/' || r.id,
        jsonb_build_object('job_number', r.job_number, 'missing', array_to_string(r.missing, ' and '), 'date', to_char(r.scheduled_date, 'FMDay, FMMonth FMDD')), r.id::text);
    end if;
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['todos']); end if;
  return jsonb_build_object('n', n);
end $$;

create function app.job_photo_arrived() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if cardinality(app.job_photos_missing(new.job_id)) = 0 then
    update app.todo set done_at = now(), closed_by = 'rule' where job_id = new.job_id and kind = 'photos_missing' and done_at is null;
    if found then perform app.live_bump(array['todos']); end if;
  end if;
  return new;
end $$;
create trigger job_photo_arrived after insert on public.cleanguys_job_photos for each row when (new.job_id is not null) execute function app.job_photo_arrived();

-- a done job still takes the photo it lacks, for as long as the watch looks back
select pg_temp.patch_fn('app.sub_photo_add(jsonb)'::regprocedure, $old$if j.status not in ('scheduled', 'assigned', 'en_route', 'in_progress') then$old$,
  $new$if j.status not in ('scheduled', 'assigned', 'en_route', 'in_progress') and not (j.status in ('completed', 'invoiced', 'paid') and p ->> 'kind' = any (app.job_photos_missing(j.id))
      and coalesce(j.sub_done_at, (j.scheduled_date + 1)::timestamp) > now() - make_interval(days => app.setting_int('photo_missing_days', 14))) then$new$);

select pg_temp.patch_fn('app.sub_home(jsonb)'::regprocedure, $old$'today', (select coalesce(jsonb_agg(app.sub_job_row(j, false) order by j.scheduled_time_start nulls last), '[]'::jsonb)$old$,
  $new$'today', (select coalesce(jsonb_agg(app.sub_job_row(j, false) || (select jsonb_build_object('address', x -> 'address', 'client', x -> 'client', 'client_phone', x -> 'client_phone', 'alt_contact', x -> 'alt_contact') from app.sub_job_row(j, true) x)
      order by j.scheduled_time_start nulls last, j.job_number), '[]'::jsonb)$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_sub_watch' then$old$, $new$    when 'job_photo_watch' then return app.job_photo_watch();
    when 'job_sub_watch' then$new$);

do $$
declare f text;
begin
  foreach f in array array['job_photos_missing(uuid)', 'job_photo_watch()', 'job_photo_arrived()'] loop
    execute 'revoke all on function app.' || f || ' from public, anon, authenticated';
  end loop;
end $$;
update app.schema_marker set version = 100, applied_at = now();
