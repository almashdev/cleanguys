-- 0166 REQ-112: the Live map's small read, so the map can ask every few seconds who is on the site now. Kit 0.74.0
-- sql/live-map-now.sql.tmpl filled for CleanGuys as in 0133. The people who may read it are the same: Admin and Sales, after their
-- second step. No grant to a browser role or to service_role: it is reached through public.door (staff_read:live_map) alone.
-- Changed functions: app.quote_upload_stale and app.quote_upload_gone (pictures of a bug report that was never sent), app.live_map (the `part` line), app.door (hands the part on).

-- Open visits only (the index on last_seen), one per person, with the id of the pin the whole map gives them: the newest lead or
-- order of that visitor, else the visit. It shows nothing the whole map does not. `mark` moves when a lead or an order came in
-- (the newest and how many, each kind by itself, so a date in the future hides nothing): the page then reads the whole map.
create function app.live_map_now() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with
  mine as materialized (select m.id, m.kind, m.visitor, m.at from app.live_map_pins(((now() at time zone 'America/Toronto')::date - 6)::timestamp at time zone 'America/Toronto') m where m.kind in ('lead', 'order')),
  person as (select distinct on (x.visitor) x.* from app.visit_live x where x.ended_at is null and x.last_seen > now() - interval '2 minutes' order by x.visitor, x.last_seen desc),
  who as (select distinct on (m.visitor) m.visitor, m.kind, m.id from mine m where m.visitor in (select visitor from person) order by m.visitor, m.at desc nulls last, m.id),
  here as (
    select coalesce(w.kind || ':' || w.id, 'visit:' || p.id) as id, coalesce(w.kind, 'visitor') as kind, p.lat, p.lng, p.city, p.region, p.country, true as live, p.path, p.device, p.source,
      extract(epoch from now() - p.first_seen)::integer as seconds, p.last_seen as at
      from person p left join who w on w.visitor = p.visitor order by p.last_seen desc limit 600)
  select jsonb_build_object('at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'live_now', (select count(*) from person),
    'mark', coalesce((select string_agg(concat_ws(' ', q.kind, extract(epoch from q.at), q.n), ' ' order by q.kind) from (select kind, max(at) as at, count(distinct id) as n from mine group by kind) q), ''),
    'now', coalesce((select jsonb_agg(to_jsonb(here) order by at desc) from here), '[]'::jsonb))
$$;

-- the staff read of 0133, with the small one in it: {by, aal, part?}
create or replace function app.live_map(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if p ->> 'aal' is distinct from 'aal2' then raise exception 'Confirm your second step to continue.' using errcode = '42501'; end if;
  if not exists (select 1 from app.staff s where s.id::text = p ->> 'by' and s.active and s.suspended_at is null and ((s.owner or s.role = 'admin') or s.role = 'sales')) then
    raise exception 'You do not have access.' using errcode = '42501';
  end if;
  if p ->> 'part' = 'now' then return app.live_map_now(); end if;
  return app.live_map_data();
end $$;

revoke all on function app.live_map_now(), app.live_map(jsonb) from public, anon, authenticated, service_role;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$return app.live_map(jsonb_build_object('by', p_staff, 'aal', p_aal));$old$,
  $new$return app.live_map(jsonb_build_object('by', p_staff, 'aal', p_aal, 'part', p ->> 'part'));$new$);

-- Pictures of a bug report that was never sent: they go out ahead of the report, so one that no report names after eight days leaves the
-- store with the other unfinished uploads (the cleanup of 0123: the file first, then its row).
create or replace function app.quote_upload_stale() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(key), '[]'::jsonb) from (
    (select key from app.quote_upload where created_at < now() - make_interval(hours => greatest(app.setting_int('quote_upload_keep_hours', 24), 1)) order by created_at limit 100)
    union all
    (select r.answer #>> '{shot,path}' from app.upload_receipt r where r.place = 'bug-shot' and r.created_at < now() - interval '8 days' and r.answer #>> '{shot,path}' like 'bug-reports/%'
      and not exists (select from app.bug_report b where b.screenshots @> jsonb_build_array(jsonb_build_object('path', r.answer #>> '{shot,path}'))) order by r.created_at limit 100)) x $$;
create or replace function app.quote_upload_gone(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  delete from app.quote_upload where key in (select jsonb_array_elements_text(p -> 'keys')) and created_at < now() - interval '1 hour';
  delete from app.upload_receipt where place = 'bug-shot' and created_at < now() - interval '8 days' and answer #>> '{shot,path}' in (select jsonb_array_elements_text(p -> 'keys'));
  return jsonb_build_object('ok', true);
end $$;

update app.schema_marker set version = 166, applied_at = now();
