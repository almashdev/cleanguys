-- 0104 An instant price range before a request is sent (REQ-068). Only for services whose rates an Admin has filled in: with no base
-- price or no spread nothing is worked out and nothing is shown. The written quote stays the price.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table app.quote_rate (
  service_slug text primary key references app.service(slug) on delete cascade,
  base_cents integer check (base_cents between 100 and 10000000),
  storey_cents integer check (storey_cents between 0 and 10000000),
  medium_pct integer check (medium_pct between 0 and 1000),
  large_pct integer check (large_pct between 0 and 1000),
  xlarge_pct integer check (xlarge_pct between 0 and 1000),
  spread_pct integer check (spread_pct between 0 and 90),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table app.quote_rate enable row level security;
revoke all on app.quote_rate from public, anon, authenticated;
alter table app.quote_request add column estimate jsonb;
insert into app.settings (key, value, section, label, hint, is_public) values
  ('estimate_round_cents', '500', 'services', 'Round an instant estimate to (cents)', 'The low end goes down and the high end goes up to this step.', false),
  ('estimates_per_hour', '120', 'security', 'Instant estimates from one connection (per hour)', 'More than this and no range is shown until the hour is over.', false);

-- low and high for one service, or null when a rate or an answer it needs is not there
create function app.estimate_one(p_slug text, d jsonb, p_property text) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare s app.service; r app.quote_rate; v_size text; v_pct integer := 0; v_storeys integer := 1; v_mid numeric; v_step integer := greatest(app.setting_int('estimate_round_cents', 500), 1);
begin
  select * into r from app.quote_rate where service_slug = p_slug;
  select * into s from app.service where slug = p_slug and active;
  -- a commercial site or a building of an unknown kind is always looked at first
  if r.base_cents is null or r.spread_pct is null or s.slug is null or coalesce(p_property, 'house') not in ('house', 'townhouse', 'condo') then return null; end if;
  if 'storeys' = any (s.asks) then
    if d ->> 'storeys' is null then return jsonb_build_object('needs', 'storeys'); end if;
    v_storeys := (d ->> 'storeys')::integer;
    if v_storeys > 3 or v_storeys > 1 and r.storey_cents is null then return null; end if;
  end if;
  select k into v_size from unnest(s.asks) k where k <> 'storeys' limit 1;
  if v_size is not null then
    if d ->> v_size is null then return jsonb_build_object('needs', v_size); end if;
    v_pct := case d ->> v_size when 'small' then 0 when 'medium' then r.medium_pct when 'large' then r.large_pct when 'xlarge' then r.xlarge_pct end;
    if v_pct is null then return null; end if;
  end if;
  v_mid := (r.base_cents + coalesce(r.storey_cents, 0)::numeric * (v_storeys - 1)) * (100 + v_pct) / 100;
  return jsonb_build_object('low', (floor(v_mid * (100 - r.spread_pct) / 100 / v_step) * v_step)::bigint, 'high', (ceil(v_mid * (100 + r.spread_pct) / 100 / v_step) * v_step)::bigint);
end $$;
-- the whole range: every priced service, what is still to be answered, and what only the written quote can say. Null when there is nothing to show.
create function app.quote_estimate(p_slugs text[], p_details jsonb, p_property text) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare d jsonb := app.quote_details(p_slugs, p_details); v jsonb; x record; v_lines jsonb := '[]'; v_needs text[] := '{}'; v_later text[] := '{}'; v_low bigint := 0; v_high bigint := 0;
begin
  for x in select s.slug, s.name from unnest(p_slugs) with ordinality u(slug, n) join app.service s on s.slug = u.slug and s.active order by u.n loop
    v := app.estimate_one(x.slug, d, p_property);
    if v ? 'low' then
      v_lines := v_lines || jsonb_build_object('service', x.name, 'low_cents', v -> 'low', 'high_cents', v -> 'high');
      v_low := v_low + (v ->> 'low')::bigint; v_high := v_high + (v ->> 'high')::bigint;
    else
      v_later := v_later || x.name;
      if v ? 'needs' and not (v ->> 'needs') = any (v_needs) then v_needs := v_needs || (v ->> 'needs'); end if;
    end if;
  end loop;
  if jsonb_array_length(v_lines) = 0 and cardinality(v_needs) = 0 then return null; end if;
  return jsonb_build_object('lines', v_lines, 'low_cents', v_low, 'high_cents', v_high, 'needs', to_jsonb(v_needs), 'later', to_jsonb(v_later));
end $$;
create function app.quote_estimate_public(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if jsonb_typeof(p -> 'services') is distinct from 'array' or jsonb_array_length(p -> 'services') not between 1 and 30 then return null; end if;
  if not exists (select 1 from app.quote_rate where base_cents is not null and spread_pct is not null) then return null; end if;
  if nullif(p ->> 'rate_key', '') is not null and not app.rate_limit('estimate:' || (p ->> 'rate_key'), app.setting_int('estimates_per_hour', 120), interval '1 hour') then return null; end if;
  return app.quote_estimate((select array_agg(x order by n) from (select x, min(n) n from jsonb_array_elements_text(p -> 'services') with ordinality u(x, n) group by x) y), p -> 'details', p ->> 'property_type');
end $$;

create function app.quote_rates() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', s.slug, 'name', s.name, 'asks', to_jsonb(s.asks), 'base_cents', r.base_cents, 'storey_cents', r.storey_cents, 'medium_pct', r.medium_pct,
      'large_pct', r.large_pct, 'xlarge_pct', r.xlarge_pct, 'spread_pct', r.spread_pct, 'on', r.base_cents is not null and r.spread_pct is not null) order by s.sort, s.name), '[]'::jsonb)
    from app.service s left join app.quote_rate r on r.service_slug = s.slug where s.active $$;
create function app.quote_rate_save(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_slug text := p ->> 'slug'; k text; v_base integer; v_storey integer; v_old jsonb; v_new jsonb;
begin
  if not exists (select 1 from app.service where slug = v_slug and active) then raise exception 'That service was not found.' using errcode = 'P0001'; end if;
  foreach k in array array['medium_pct', 'large_pct', 'xlarge_pct', 'spread_pct'] loop
    if nullif(btrim(coalesce(p ->> k, '')), '') is not null and (p ->> k !~ '^\s*[0-9]{1,4}\s*$' or (p ->> k)::integer > case when k = 'spread_pct' then 90 else 1000 end) then
      raise exception '%', case when k = 'spread_pct' then 'Enter the spread as a whole percent from 0 to 90.' else 'Enter each size as a whole percent from 0 to 1000.' end using errcode = 'P0001';
    end if;
  end loop;
  if nullif(btrim(coalesce(p ->> 'base', '')), '') is not null then
    v_base := app.cents(p ->> 'base');
    if v_base is null or v_base not between 100 and 10000000 then raise exception 'Enter the starting price in dollars, from 1 to 100000.' using errcode = 'P0001'; end if;
  end if;
  if nullif(btrim(coalesce(p ->> 'storey', '')), '') is not null then
    v_storey := app.cents(p ->> 'storey');
    if v_storey is null or v_storey not between 0 and 10000000 then raise exception 'Enter the price of each extra storey in dollars.' using errcode = 'P0001'; end if;
  end if;
  select to_jsonb(r) into v_old from app.quote_rate r where service_slug = v_slug;
  insert into app.quote_rate as r (service_slug, base_cents, storey_cents, medium_pct, large_pct, xlarge_pct, spread_pct, updated_by)
  values (v_slug, v_base, v_storey, nullif(btrim(p ->> 'medium_pct'), '')::integer, nullif(btrim(p ->> 'large_pct'), '')::integer, nullif(btrim(p ->> 'xlarge_pct'), '')::integer,
          nullif(btrim(p ->> 'spread_pct'), '')::integer, nullif(current_setting('app.staff_id', true), '')::uuid)
  on conflict (service_slug) do update set base_cents = excluded.base_cents, storey_cents = excluded.storey_cents, medium_pct = excluded.medium_pct, large_pct = excluded.large_pct,
    xlarge_pct = excluded.xlarge_pct, spread_pct = excluded.spread_pct, updated_by = excluded.updated_by, updated_at = now()
  returning to_jsonb(r) into v_new;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(nullif(current_setting('app.staff_id', true), ''), 'system'), 'quote_rate_save', v_slug, jsonb_build_object('old', v_old, 'new', v_new));
  return jsonb_build_object('ok', true, 'on', v_base is not null and nullif(btrim(p ->> 'spread_pct'), '') is not null);
end $$;
revoke all on function app.estimate_one(text, jsonb, text), app.quote_estimate(text[], jsonb, text), app.quote_estimate_public(jsonb), app.quote_rates(), app.quote_rate_save(jsonb) from public, anon, authenticated;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'admin_do:service_save' then return app.service_save(p);$o$, $new$    when 'admin_do:service_save' then return app.service_save(p);
    when 'admin_read:quote_rates' then return app.quote_rates();
    when 'admin_do:quote_rate_save' then return app.quote_rate_save(p);$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $o$    when 'my_request' then return app.my_request(p);$o$, $new$    when 'my_request' then return app.my_request(p);
    when 'quote_estimate' then return app.quote_estimate_public(p);$new$);

-- the range the client saw is kept on the request, worked out here and never taken from the browser
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, 'service_slugs, details, access_notes)', 'service_slugs, details, access_notes, estimate)');
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $o$nullif(btrim(left(coalesce(p ->> 'access_notes', ''), 500)), '')$o$,
  $new$nullif(btrim(left(coalesce(p ->> 'access_notes', ''), 500)), ''),
         (select e from app.quote_estimate(v_slugs, p -> 'details', p ->> 'property_type') e where jsonb_array_length(e -> 'lines') > 0)$new$);
select pg_temp.patch_fn('app.my_request(jsonb)'::regprocedure, $o$'details', q.details,$o$, $new$'details', q.details, 'estimate', q.estimate,$new$);
select pg_temp.patch_fn('app.lead_get(jsonb)'::regprocedure, $o$'details', q.details,$o$, $new$'details', q.details, 'estimate', q.estimate,$new$);
select pg_temp.patch_fn('app.quote_get(jsonb)'::regprocedure, $o$'details', r.details,$o$, $new$'details', r.details, 'estimate', r.estimate,$new$);

update app.schema_marker set version = 104, applied_at = now();
