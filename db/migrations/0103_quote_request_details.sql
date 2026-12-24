-- 0103 A quote request can hold several services, a few answers about the property, up to six photos and access notes (REQ-068).
-- service_slug stays the first service ticked, so every older caller keeps working. Access notes (a gate code) are for the crew that has
-- the job: they are never in an email, a text, an alert, a To-do or a staff list, and staff only see that there are some.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- which questions a service needs: storeys, and the size of what is worked on
alter table app.service add column asks text[] not null default '{}'
  constraint service_asks_check check (asks <@ array['storeys', 'property', 'yard', 'driveway', 'load']);
update app.service s set asks = v.asks from (values
  ('window-cleaning', array['storeys', 'property']), ('gutter-cleaning', array['storeys', 'property']), ('pressure-washing', array['property']),
  ('driveway-sealing', array['driveway']), ('snow-removal', array['driveway']), ('landscaping', array['yard']), ('leaf-cleanup', array['yard']),
  ('spring-cleanup', array['yard']), ('junk-removal', array['load'])) v(slug, asks) where v.slug = s.slug;

alter table app.quote_request
  add column service_slugs text[] not null default '{}',
  add column details jsonb not null default '{}'::jsonb,
  add column access_notes text constraint quote_request_access_notes_check check (length(access_notes) <= 500);
update app.quote_request set service_slugs = array[service_slug];

insert into app.settings (key, value, section, label, hint, is_public) values
  ('quote_photos_max', '6', 'leads', 'Photos a client can add to a request', 'Between 1 and 12.', true),
  ('quote_photos_per_hour', '30', 'security', 'Request photos from one connection (per hour)', 'More than this are refused until the hour is over.', false),
  ('quote_upload_keep_hours', '24', 'privacy', 'Unfinished photo uploads are deleted after (hours)', 'A photo whose upload never finished is not part of any request.', false);

-- photos being saved: the row is made before the bytes are stored and goes once the photo is on the request, so nothing is ever left behind
create table app.quote_upload (
  key text primary key check (key ~ '^quote-photos/[a-z0-9/-]+\.(jpg|png|webp)$'),
  request_id uuid references app.quote_request(id) on delete set null,
  created_at timestamptz not null default now()
);
create index quote_upload_request_idx on app.quote_upload (request_id);
create index quote_upload_created_idx on app.quote_upload (created_at);
alter table app.quote_upload enable row level security;
revoke all on app.quote_upload from public, anon, authenticated;

-- "A, B and C"
create function app.name_list(p_names text[]) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when coalesce(array_length(p_names, 1), 0) < 2 then p_names[1]
    else array_to_string(p_names[1:array_length(p_names, 1) - 1], ', ') || ' and ' || p_names[array_length(p_names, 1)] end $$;
create function app.service_names(p_slugs text[]) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(array_agg(s.name order by x.n), '{}') from unnest(p_slugs) with ordinality x(slug, n) join app.service s on s.slug = x.slug $$;
-- the services of a quote or its job: what the quote's lines say, else what the request asked for, else the one service on the record
create function app.services_of(p_quote uuid, p_type text) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(
    app.name_list((select array_agg(s.name order by l.first_at) from (select service_slug, min(position) first_at from app.quote_line where quote_id = p_quote and kind = 'service' and service_slug is not null group by service_slug) l join app.service s on s.slug = l.service_slug)),
    app.name_list((select nullif(app.service_names(r.service_slugs), '{}') from public.cleanguys_quotes q join app.quote_request r on r.id = q.quote_request_id where q.id = p_quote)),
    initcap(replace(coalesce(p_type, ''), '_', ' '))) $$;
-- the answers kept: only the ones the chosen services ask for, only known values
create function app.quote_details(p_slugs text[], p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_object_agg(a.k, p ->> a.k), '{}'::jsonb)
    from (select distinct unnest(s.asks) k from app.service s where s.slug = any (p_slugs)) a
   where jsonb_typeof(p) = 'object' and case when a.k = 'storeys' then p ->> a.k in ('1', '2', '3', '4') else p ->> a.k in ('small', 'medium', 'large', 'xlarge') end $$;
-- the crew's access notes for a job; a repeat visit reads them from the job it repeats
create function app.job_access_notes(j public.cleanguys_jobs) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select r.access_notes from public.cleanguys_quotes q join app.quote_request r on r.id = q.quote_request_id
   where j.status in ('scheduled', 'assigned', 'en_route', 'in_progress')
     and q.id = coalesce(j.quote_id, (select o.quote_id from app.job_series s join public.cleanguys_jobs o on o.id = s.source_job_id where s.id = j.series_id)) $$;
revoke all on function app.name_list(text[]), app.service_names(text[]), app.services_of(uuid, text), app.quote_details(text[], jsonb), app.job_access_notes(public.cleanguys_jobs) from public, anon, authenticated;

-- the request itself
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $o$  v_pref date;
begin
  select * into v_service from app.service where slug = p ->> 'service' and active;
  if not found then raise exception 'Choose a service so we know what to quote.' using errcode = 'P0001'; end if;$o$,
$new$  v_pref date;
  v_slugs text[];
  v_all text;
begin
  -- several services, or the one service an older caller sends
  if jsonb_typeof(p -> 'services') = 'array' and jsonb_array_length(p -> 'services') > 0 then
    if exists (select 1 from jsonb_array_elements_text(p -> 'services') x where not exists (select 1 from app.service s where s.slug = x and s.active)) then
      raise exception 'Choose a service so we know what to quote.' using errcode = 'P0001';
    end if;
    select array_agg(slug order by n) into v_slugs from (select x.slug, min(x.n) n from jsonb_array_elements_text(p -> 'services') with ordinality x(slug, n) group by x.slug) d;
  else
    v_slugs := array[p ->> 'service'];
  end if;
  select * into v_service from app.service where slug = v_slugs[1] and active;
  if not found then raise exception 'Choose a service so we know what to quote.' using errcode = 'P0001'; end if;
  p := p || jsonb_build_object('service', v_slugs[1]);
  v_all := app.name_list(app.service_names(v_slugs));$new$);
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, 'preferred_date, notes, photo_keys, path)', 'preferred_date, notes, photo_keys, path, service_slugs, details, access_notes)');
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $o$         nullif(left(p ->> 'path', 300), '')
    from app.lead l$o$, $new$         nullif(left(p ->> 'path', 300), ''), v_slugs, app.quote_details(v_slugs, p -> 'details'), nullif(btrim(left(coalesce(p ->> 'access_notes', ''), 500)), '')
    from app.lead l$new$);
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $o$v_title := v_service.name ||$o$,
  $new$v_title := v_service.name || case when array_length(v_slugs, 1) > 1 then ' and ' || (array_length(v_slugs, 1) - 1) || ' more' else '' end ||$new$);
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $o$'service', v_service.name$o$, $new$'service', v_all$new$);

select pg_temp.patch_fn('app.my_request(jsonb)'::regprocedure, $o$'service', s.name,$o$,
  $new$'service', app.name_list(app.service_names(q.service_slugs)), 'services', to_jsonb(app.service_names(q.service_slugs)), 'details', q.details, 'photos', cardinality(q.photo_keys),
                            'photos_max', app.setting_int('quote_photos_max', 6), 'can_add_photos', q.status in ('requested', 'quoted'), 'access_saved', q.access_notes is not null,$new$);
select pg_temp.patch_fn('app.lead_row(app.lead)'::regprocedure, $o$'service', (select name from app.service where slug = l.service_slug),$o$,
  $new$'service', coalesce((select app.name_list(app.service_names(q.service_slugs)) from app.quote_request q where q.lead_id = l.id order by q.created_at desc limit 1), (select name from app.service where slug = l.service_slug)),$new$);
select pg_temp.patch_fn('app.lead_get(jsonb)'::regprocedure, $o$'service', (select name from app.service where slug = q.service_slug),$o$,
  $new$'service', app.name_list(app.service_names(q.service_slugs)), 'services', to_jsonb(app.service_names(q.service_slugs)), 'details', q.details, 'has_access_notes', q.access_notes is not null,$new$);
select pg_temp.patch_fn('app.client_account(jsonb)'::regprocedure, $o$'service', s.name, 'created_at', r.created_at)$o$,
  $new$'service', app.name_list(app.service_names(r.service_slugs)), 'created_at', r.created_at)$new$);

-- the quote builder opens with one line for each service asked for
select pg_temp.patch_fn('app.quote_draft(jsonb)'::regprocedure, $o$  values (q.id, 1, 'service', s.slug, s.name, 1, coalesce(s.from_price_cents, 0), coalesce(s.from_price_cents, 0));$o$,
  $new$  select q.id, x.n, 'service', v.slug, v.name, 1, coalesce(v.from_price_cents, 0), coalesce(v.from_price_cents, 0)
    from unnest(r.service_slugs) with ordinality x(slug, n) join app.service v on v.slug = x.slug;$new$);
-- a line named after a service is that service, whatever row it was typed in
select pg_temp.patch_fn('app.quote_save(jsonb)'::regprocedure, $o$(select slug from app.service where slug = l ->> 'service_slug'),$o$,
  $new$coalesce((select slug from app.service where position(lower(name) in lower(l ->> 'label')) > 0 order by sort limit 1), (select slug from app.service where slug = l ->> 'service_slug')),$new$);
select pg_temp.patch_fn('app.quote_get(jsonb)'::regprocedure, $o$  select app.quote_row(q) || jsonb_build_object($o$,
  $new$  select app.quote_row(q) || jsonb_build_object('request', (select jsonb_build_object('services', to_jsonb(app.service_names(r.service_slugs)), 'property_type', r.property_type, 'details', r.details,
      'photos', to_jsonb(r.photo_keys), 'has_access_notes', r.access_notes is not null, 'notes', r.notes) from app.quote_request r where r.id = q.quote_request_id), $new$);

-- every place that names the service of a quote or a job names all of them
do $$
declare f record; d text; n integer := 0;
begin
  for f in select p.oid, p.prosrc from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f' and p.proname <> 'services_of'
     and (position($a$initcap(replace(j.service_type, '_', ' '))$a$ in p.prosrc) > 0 or p.prosrc ~ $b$initcap\(replace\(coalesce\((q|new|j|q\.service_type, j)\.service_type, ''\), '_', ' '\)\)$b$)
     and p.proname not in ('job_request_notice', 'portal_request_notice') loop
    d := pg_get_functiondef(f.oid);
    d := replace(d, $a$initcap(replace(j.service_type, '_', ' '))$a$, 'app.services_of(j.quote_id, j.service_type)');
    d := replace(d, $a$initcap(replace(coalesce(j.service_type, ''), '_', ' '))$a$, 'app.services_of(j.quote_id, j.service_type)');
    d := replace(d, $a$initcap(replace(coalesce(q.service_type, ''), '_', ' '))$a$, 'app.services_of(q.id, q.service_type)');
    d := replace(d, $a$initcap(replace(coalesce(new.service_type, ''), '_', ' '))$a$, 'app.services_of(new.id, new.service_type)');
    d := replace(d, $a$initcap(replace(coalesce(q.service_type, j.service_type, ''), '_', ' '))$a$, 'app.services_of(coalesce(q.id, j.quote_id), coalesce(q.service_type, j.service_type))');
    execute d; n := n + 1;
  end loop;
  if n < 25 then raise exception 'only % functions name a service: one was missed', n; end if;
end $$;

-- a job with several services has the checklist lines of each of them, every line once
create or replace function app.sub_checklist_items(j public.cleanguys_jobs) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with slugs as (select service_slug slug, min(position) n from app.quote_line where quote_id = j.quote_id and kind = 'service' and service_slug is not null group by service_slug)
  select case when (select count(*) from slugs) > 1 then
    (select jsonb_agg(x.line order by x.n, x.i) from (
       select distinct on (l.line) l.line, s.n, l.i from slugs s, jsonb_array_elements(coalesce(app.setting('sub_checklists') -> s.slug, app.setting('sub_checklists') -> 'default', '[]'::jsonb)) with ordinality l(line, i) order by l.line, s.n, l.i) x)
  else coalesce(app.setting('sub_checklists') -> app.job_service_slug(j), app.setting('sub_checklists') -> 'default', '[]'::jsonb) end $$;

-- the crew that has the job reads the access notes, only while the job is open
select pg_temp.patch_fn('app.sub_job_row(public.cleanguys_jobs, boolean)'::regprocedure, $o$    'notes', j.notes, 'lines',$o$, $new$    'notes', j.notes, 'access_notes', app.job_access_notes(j), 'lines',$new$);
select pg_temp.patch_fn('app.fleet_app(jsonb)'::regprocedure, $o$      'notes', j.notes,
      'address'$o$, $new$      'notes', j.notes, 'access_notes', app.job_access_notes(j),
      'address'$new$);

-- photos: the private link of the request is the key, given only after the request passed the form's own checks
create function app.quote_photo_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.quote_request; v_max integer := least(greatest(app.setting_int('quote_photos_max', 6), 1), 12);
begin
  if coalesce(p ->> 'token', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  select * into r from app.quote_request where view_token = (p ->> 'token')::uuid for update;
  if not found then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  if r.status not in ('requested', 'quoted') then raise exception 'This request is closed, so photos cannot be added.' using errcode = 'P0001'; end if;
  if not app.rate_limit('quote_photo:' || coalesce(nullif(p ->> 'rate_key', ''), r.id::text), app.setting_int('quote_photos_per_hour', 30), interval '1 hour') then
    raise exception 'That is a lot of photos in a short time. Try again in an hour, or call us.' using errcode = 'P0001';
  end if;
  if cardinality(r.photo_keys) + (select count(*) from app.quote_upload where request_id = r.id and created_at > now() - interval '10 minutes') >= v_max then
    raise exception 'You can add up to % photos.', v_max using errcode = 'P0001';
  end if;
  insert into app.quote_upload (key, request_id) values (p ->> 'key', r.id);
  return jsonb_build_object('ok', true);
end $$;
create function app.quote_photo_done(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.quote_request;
begin
  delete from app.quote_upload where key = p ->> 'key' and request_id in (select id from app.quote_request where view_token::text = p ->> 'token');
  if not found then raise exception 'The photo did not save. Try again.' using errcode = 'P0001'; end if;
  update app.quote_request set photo_keys = photo_keys || (p ->> 'key'), updated_at = now() where view_token::text = p ->> 'token' returning * into r;
  perform app.live_bump(array['leads', 'quotes']);
  return jsonb_build_object('ok', true, 'photos', cardinality(r.photo_keys));
end $$;
create function app.quote_photo_key(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('key', q.photo_keys[(p ->> 'n')::integer]) from app.quote_request q
   where (p ->> 'token') ~ '^[0-9a-f-]{36}$' and (p ->> 'n') ~ '^[1-9][0-9]?$' and q.view_token = (p ->> 'token')::uuid $$;
create function app.quote_upload_stale() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(key), '[]'::jsonb) from (select key from app.quote_upload where created_at < now() - make_interval(hours => greatest(app.setting_int('quote_upload_keep_hours', 24), 1)) order by created_at limit 100) x $$;
create function app.quote_upload_gone(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  delete from app.quote_upload where key in (select jsonb_array_elements_text(p -> 'keys')) and created_at < now() - interval '1 hour';
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.quote_photo_begin(jsonb), app.quote_photo_done(jsonb), app.quote_photo_key(jsonb), app.quote_upload_stale(), app.quote_upload_gone(jsonb) from public, anon, authenticated;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $o$    when 'my_request' then return app.my_request(p);$o$, $new$    when 'my_request' then return app.my_request(p);
    when 'quote_photo_begin' then return app.quote_photo_begin(p);
    when 'quote_photo_done' then return app.quote_photo_done(p);
    when 'quote_photo_key' then return app.quote_photo_key(p);
    when 'job_quote_uploads' then return app.quote_upload_stale();
    when 'quote_upload_gone' then return app.quote_upload_gone(p);$new$);

-- a client who deletes the account: the photos of the home go at the next cleanup, the gate code at once
select pg_temp.patch_fn('app.client_delete(jsonb)'::regprocedure, $o$  update app.lead set name = null, phone = null, message = null, updated_at = now() where email = v_email;$o$,
  $new$  update app.lead set name = null, phone = null, message = null, updated_at = now() where email = v_email;
  insert into app.quote_upload (key, request_id, created_at) select k, r.id, '-infinity'::timestamptz from app.quote_request r, unnest(r.photo_keys) k where r.email = v_email on conflict do nothing;
  update app.quote_request set photo_keys = '{}', access_notes = null, updated_at = now() where email = v_email;$new$);

update app.schema_marker set version = 103, applied_at = now();
