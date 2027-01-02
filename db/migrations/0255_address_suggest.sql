-- 0255 Address suggestions while a person types (address-autocomplete).
-- Our own table of Canadian addresses from Statistics Canada's Open Database of Addresses (Open Government Licence, Canada): no outside
-- service sees what is typed. Empty until scripts/addresses/load.mjs has run: then the fields stay plain text fields.
-- Ported from the ajar build (its 0015). Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_address_suggest.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table app.ca_address (
  id       bigint generated always as identity primary key,
  province text not null check (province ~ '^[A-Z]{2}$'),
  num      text check (length(num) <= 20),
  street   text not null check (length(street) between 1 and 120),
  unit     text check (length(unit) <= 20),
  city     text check (length(city) <= 80),
  postal   text check (postal ~ '^[A-Z][0-9][A-Z] [0-9][A-Z][0-9]$'),
  lat      real,
  lng      real
);
comment on table app.ca_address is 'Civic addresses near our crews, for suggestions in address fields. Contains information licensed under the Open Government Licence, Canada (Statistics Canada, Open Database of Addresses).';
alter table app.ca_address enable row level security;
revoke all on app.ca_address from public, anon, authenticated, service_role;

-- The search key, the same for the rows and for what is typed: small letters, no accents, short street types and directions. The index is built on it.
create function app.addr_norm(p text) returns text
language sql immutable parallel safe set search_path = pg_catalog, pg_temp as $$
  select btrim(regexp_replace(
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
      ' ' || regexp_replace(lower(translate(coalesce(p, ''), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿÀÂÄÁÃÅÇÉÈÊËÍÌÎÏÑÓÒÔÖÕÚÙÛÜÝ', 'aaaaaaceeeeiiiinooooouuuuyyAAAAAACEEEEIIIINOOOOOUUUUY')), '[^a-z0-9]+', ' ', 'g') || ' ',
      ' street ', ' st ', 'g'), ' avenue ', ' ave ', 'g'), ' road ', ' rd ', 'g'), ' drive ', ' dr ', 'g'), ' boulevard ', ' blvd ', 'g'),
      ' crescent ', ' cres ', 'g'), ' court ', ' crt ', 'g'), ' place ', ' pl ', 'g'), ' lane ', ' ln ', 'g'), ' circle ', ' cir ', 'g'),
      ' terrace ', ' terr ', 'g'), ' highway ', ' hwy ', 'g'), ' north ', ' n ', 'g'), ' south ', ' s ', 'g'), ' east ', ' e ', 'g'),
      ' west ', ' w ', 'g')) $$;
create index ca_address_key on app.ca_address (app.addr_norm(coalesce(num, '') || ' ' || street || ' ' || coalesce(city, '')) text_pattern_ops);

insert into app.settings (key, value, section, label, hint) values
  ('address_suggest_per_hour', '300', 'visitors', 'Address suggestions per hour', 'How many times one visitor can ask for address suggestions in an hour. 0 turns them off: typing by hand always works.');

-- A typed start ("65 front st w"): one range of the index, stopped early. The units of one building are one line.
create function app.address_suggest(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = pg_catalog, pg_temp as $$
declare v_q text := app.addr_norm(left(coalesce(p ->> 'q', ''), 120)); v_max integer := app.setting_int('address_suggest_per_hour', 300);
begin
  if length(v_q) < 4 or v_q !~ '^[0-9]' or v_q !~ '[a-z]' or v_max <= 0 then return jsonb_build_object('items', '[]'::jsonb); end if;
  if nullif(p ->> 'rate_key', '') is not null and not app.rate_limit('address:' || (p ->> 'rate_key'), v_max, interval '1 hour') then return jsonb_build_object('items', '[]'::jsonb, 'limited', true); end if;
  return jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('line', o.line, 'city', o.city, 'postal', o.postal) order by o.k) from (
    select x.k, min(x.line) line, min(x.city) city, case when count(distinct x.postal) = 1 then min(x.postal) end postal from (
      select app.addr_norm(coalesce(a.num, '') || ' ' || a.street || ' ' || coalesce(a.city, '')) k, btrim(coalesce(a.num, '') || ' ' || a.street) line, a.city, a.postal from app.ca_address a
       where app.addr_norm(coalesce(a.num, '') || ' ' || a.street || ' ' || coalesce(a.city, '')) like v_q || '%' order by 1 limit 200) x
    group by x.k order by x.k limit 6) o), '[]'::jsonb));
end $$;
revoke all on function app.addr_norm(text), app.address_suggest(jsonb) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'site_facts' then$old$, $new$    when 'address_suggest' then return app.address_suggest(p);
    when 'site_facts' then$new$);

update app.schema_marker set version = 255, applied_at = now();
