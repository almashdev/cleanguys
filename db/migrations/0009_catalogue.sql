-- catalogue: the services CleanGuys sells and the places it serves. Both are tables an Admin edits, so a new
-- service or city needs no release. Seeded from the existing site (7 services, 10 city pages) plus the seasonal
-- services and the municipalities of Toronto, Peel, York, Durham and Halton (open question 2, default).
-- Engine from CarmaCars 0014_reference_data; no CarmaCars rows.
create table app.service (
  slug        text primary key check (slug ~ '^[a-z][a-z0-9-]{1,59}$'),
  name        text not null,
  summary     text not null,
  audience    text not null default 'both' check (audience in ('residential', 'commercial', 'both')),
  seasonal    boolean not null default false,
  from_price_cents integer check (from_price_cents is null or from_price_cents > 0),
  price_unit  text,
  active      boolean not null default true,
  sort        integer not null default 100,
  has_page    boolean not null default false,
  updated_at  timestamptz not null default now()
);
create table app.service_area (
  slug        text primary key check (slug ~ '^[a-z][a-z0-9-]{1,59}$'),
  name        text not null,
  region      text not null,
  kind        text not null default 'municipality' check (kind in ('municipality', 'district')),
  parent_slug text references app.service_area (slug),
  also_known  text[] not null default '{}',
  active      boolean not null default true,
  has_page    boolean not null default false,
  sort        integer not null default 100
);
create index service_area_parent on app.service_area (parent_slug);
alter table app.service enable row level security;
alter table app.service_area enable row level security;
revoke all on app.service, app.service_area from public, anon, authenticated;

insert into app.service (slug, name, summary, audience, seasonal, sort, has_page) values
  ('window-cleaning', 'Window Cleaning', 'Exterior and interior window cleaning with a streak-free finish.', 'both', false, 10, true),
  ('gutter-cleaning', 'Gutter Cleaning', 'Eavestroughs cleared and downspouts flushed to keep water away from the house.', 'both', false, 20, true),
  ('pressure-washing', 'Pressure Washing', 'Driveways, patios, decks and siding washed clean.', 'both', false, 30, true),
  ('driveway-sealing', 'Driveway Sealing', 'Asphalt sealed against water, salt and sun.', 'both', false, 40, true),
  ('landscaping', 'Landscaping', 'Lawn care, garden beds and seasonal yard work.', 'both', false, 50, true),
  ('snow-removal', 'Snow Removal', 'Driveways, walkways and lots cleared after every snowfall.', 'both', true, 60, true),
  ('junk-removal', 'Junk Removal', 'Unwanted items loaded and hauled away.', 'both', false, 70, true),
  ('leaf-cleanup', 'Leaf Cleanup', 'Leaves raked, bagged and removed in the fall.', 'both', true, 80, false),
  ('spring-cleanup', 'Spring Cleanup', 'Yards cleared and tidied after winter.', 'both', true, 90, false);

insert into app.service_area (slug, name, region, kind, parent_slug, also_known, has_page, sort) values
  ('toronto', 'Toronto', 'Toronto', 'municipality', null, '{}', true, 10),
  ('mississauga', 'Mississauga', 'Peel', 'municipality', null, '{}', true, 20),
  ('brampton', 'Brampton', 'Peel', 'municipality', null, '{}', true, 30),
  ('caledon', 'Caledon', 'Peel', 'municipality', null, '{Bolton}', false, 40),
  ('vaughan', 'Vaughan', 'York', 'municipality', null, '{Woodbridge,Maple,Thornhill,Concord,Kleinburg}', true, 50),
  ('markham', 'Markham', 'York', 'municipality', null, '{Unionville}', true, 60),
  ('richmond-hill', 'Richmond Hill', 'York', 'municipality', null, '{}', true, 70),
  ('aurora', 'Aurora', 'York', 'municipality', null, '{}', false, 80),
  ('newmarket', 'Newmarket', 'York', 'municipality', null, '{}', false, 90),
  ('king', 'King', 'York', 'municipality', null, '{King City,Nobleton,Schomberg}', false, 100),
  ('whitchurch-stouffville', 'Whitchurch-Stouffville', 'York', 'municipality', null, '{Stouffville}', false, 110),
  ('east-gwillimbury', 'East Gwillimbury', 'York', 'municipality', null, '{Holland Landing,Sharon,Mount Albert}', false, 120),
  ('georgina', 'Georgina', 'York', 'municipality', null, '{Keswick,Sutton}', false, 130),
  ('pickering', 'Pickering', 'Durham', 'municipality', null, '{}', false, 140),
  ('ajax', 'Ajax', 'Durham', 'municipality', null, '{}', false, 150),
  ('whitby', 'Whitby', 'Durham', 'municipality', null, '{Brooklin}', false, 160),
  ('oshawa', 'Oshawa', 'Durham', 'municipality', null, '{}', false, 170),
  ('clarington', 'Clarington', 'Durham', 'municipality', null, '{Bowmanville,Courtice,Newcastle}', false, 180),
  ('uxbridge', 'Uxbridge', 'Durham', 'municipality', null, '{}', false, 190),
  ('scugog', 'Scugog', 'Durham', 'municipality', null, '{Port Perry}', false, 200),
  ('brock', 'Brock', 'Durham', 'municipality', null, '{Beaverton,Cannington,Sunderland}', false, 210),
  ('oakville', 'Oakville', 'Halton', 'municipality', null, '{}', true, 220),
  ('burlington', 'Burlington', 'Halton', 'municipality', null, '{}', false, 230),
  ('milton', 'Milton', 'Halton', 'municipality', null, '{}', false, 240),
  ('halton-hills', 'Halton Hills', 'Halton', 'municipality', null, '{Georgetown,Acton}', false, 250),
  ('etobicoke', 'Etobicoke', 'Toronto', 'district', 'toronto', '{}', true, 11),
  ('scarborough', 'Scarborough', 'Toronto', 'district', 'toronto', '{}', true, 12),
  ('north-york', 'North York', 'Toronto', 'district', 'toronto', '{}', true, 13);

-- The service area a typed city (or a Toronto postal code, which starts with M) belongs to. Null: not one of ours.
create function app.area_of(p_city text, p_postal text default null) returns text language sql stable security definer set search_path = '' as $$
  select slug from (
    select a.slug, 1 as rank from app.service_area a
     where a.active and (lower(a.name) = lower(btrim(coalesce(p_city, ''))) or lower(btrim(coalesce(p_city, ''))) = any (select lower(x) from unnest(a.also_known) x))
    union all
    select 'toronto', 2 where upper(btrim(coalesce(p_postal, ''))) like 'M%' and exists (select 1 from app.service_area where slug = 'toronto' and active)
  ) m order by rank limit 1 $$;
revoke all on function app.area_of(text, text) from public, anon, authenticated;

update app.schema_marker set version = 9, applied_at = now();
