-- 0065 Check-ins desk (REQ-068, gap row D10): the before and after photos of every recent job, the jobs missing them first.
-- From CarmaCars /admin/check-ins (handover photos). Changed for CleanGuys: the handover is the crew's before and after job
-- photos (public.cleanguys_job_photos, photo_type before, in_progress, after). Read only; Dispatch and Admin.

create function app.job_photo_checks(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('job_id', r.id, 'job_number', r.job_number, 'status', r.status, 'date', r.scheduled_date, 'crew', r.crew,
      'client', r.client, 'city', r.city, 'before', r.before, 'progress', r.progress, 'after', r.after,
      'missing', array_remove(array[case when r.status in ('in_progress', 'completed', 'invoiced', 'paid') and r.before = 0 then 'before' end,
                                    case when r.status in ('completed', 'invoiced', 'paid') and r.after = 0 then 'after' end], null))
      order by (r.status in ('in_progress', 'completed', 'invoiced', 'paid') and (r.before = 0 or (r.status <> 'in_progress' and r.after = 0))) desc, r.scheduled_date desc, r.job_number), '[]'::jsonb)
  from (select j.id, j.job_number, j.status, j.scheduled_date, f.name crew, c.name client, j.service_address ->> 'city' city,
               count(*) filter (where ph.photo_type = 'before') before, count(*) filter (where ph.photo_type = 'in_progress') progress, count(*) filter (where ph.photo_type = 'after') after
          from public.cleanguys_jobs j
          left join public.cleanguys_fleets f on f.id = j.fleet_id
          left join public.cleanguys_customers c on c.id = j.customer_id
          left join public.cleanguys_job_photos ph on ph.job_id = j.id
         where j.status in ('assigned', 'en_route', 'in_progress', 'completed', 'invoiced', 'paid')
           and j.scheduled_date between (now() at time zone 'America/Toronto')::date - least(coalesce((p ->> 'days')::integer, 14), 60) and (now() at time zone 'America/Toronto')::date + 1
         group by j.id, f.name, c.name
         limit 300) r $$;
revoke all on function app.job_photo_checks(jsonb) from public, anon, authenticated;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_read:photo_checks' then perform app.require_role('dispatch'); return app.job_photo_checks(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);

update app.schema_marker set version = 65, applied_at = now();
