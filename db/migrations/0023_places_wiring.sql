-- places_wiring: the service areas use the shared Ontario place set (kit places) instead of a place list of our own.
-- Each of the 25 municipalities we serve points at its app.place row; the three Toronto districts are ours alone.
-- The quality gate now also needs the place's own facts (population and coordinates from a named source, null in the
-- shared set today), so every place page stays noindex until those are filled. The server reads places through
-- app.seo_page only: the direct table grant of the kit template is taken back, as for every other app table.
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

alter table app.service_area add column place_slug text references app.place (slug) on update cascade;
create index service_area_place on app.service_area (place_slug);
update app.service_area a set place_slug = p.slug from app.place p where a.kind = 'municipality' and p.slug = a.slug and p.tier in ('single', 'lower');
do $$ begin
  if (select count(*) from app.service_area where kind = 'municipality' and place_slug is null) > 0 then
    raise exception 'a served municipality is missing from the shared place set: %', (select string_agg(slug, ', ') from app.service_area where kind = 'municipality' and place_slug is null);
  end if;
end $$;

select pg_temp.patch_fn('app.seo_facts(text, text)'::regprocedure,
  $old$if v_base_lat is not null and v_base_lng is not null and a.lat is not null and a.lng is not null then
    v_km := app.km_between(v_base_lat, v_base_lng, a.lat, a.lng);$old$,
  $new$-- the shared place set first, our own row for a district it does not hold
  select coalesce(pl.lat::double precision, a.lat), coalesce(pl.lng::double precision, a.lng) into a.lat, a.lng
    from (select 1) one left join app.place pl on pl.slug = a.place_slug;
  if v_base_lat is not null and v_base_lng is not null and a.lat is not null and a.lng is not null then
    v_km := app.km_between(v_base_lat, v_base_lng, a.lat, a.lng);$new$);
select pg_temp.patch_fn('app.seo_facts(text, text)'::regprocedure,
  $old$  -- vetted local facts loaded with a named source$old$,
  $new$  if (select pl.population from app.place pl where pl.slug = a.place_slug) is not null then
    v := v || jsonb_build_object('key', 'population', 'label', 'Population (2021 census)', 'value', (select pl.population from app.place pl where pl.slug = a.place_slug));
  end if;
  -- vetted local facts loaded with a named source$new$);
-- the place's own facts are part of the gate: population and coordinates (a distance needs the coordinates)
select pg_temp.patch_fn('app.seo_passes(jsonb)'::regprocedure,
  $old$and exists (select 1 from jsonb_array_elements(p_facts) f where f ->> 'key' = 'next_crew_date')$old$,
  $new$and exists (select 1 from jsonb_array_elements(p_facts) f where f ->> 'key' = 'next_crew_date')
       and exists (select 1 from jsonb_array_elements(p_facts) f where f ->> 'key' = 'population')$new$);

revoke all on app.place from service_role;

update app.schema_marker set version = 23, applied_at = now();
