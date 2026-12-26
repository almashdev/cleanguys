-- 0178 A text STOP also stops marketing email (almash REQ-132, kit 0.95.0). The kit's text stands below, copied as it is.
--   * A client is matched by the phone numbers on file for their email address: the client record, quotes, quote requests,
--     leads, the prize game, the chat, consent records, partner sites and their enquiries, crews and crew applications,
--     referral partners. A job's alternate contact is another person, so that number is not read.
--   * The server role calls public.server only (0019): it gets no table and no app function here either.

-- every phone number held for an address, each table read on its own index
create index cg_customers_text_stop on public.cleanguys_customers (lower(btrim(email)));
create index cg_quotes_text_stop on public.cleanguys_quotes (lower(btrim(customer_email)));
create index cg_fleets_text_stop on public.cleanguys_fleets (lower(btrim(owner_email)));
create index cg_fleet_applications_text_stop on public.cleanguys_fleet_applications (lower(btrim(contact_email)));
create index lead_text_stop on app.lead (lower(btrim(email)));
create index quote_request_text_stop on app.quote_request (lower(btrim(email)));
create index game_claim_text_stop on app.game_claim (lower(btrim(email)));
create index chat_conversation_text_stop on app.chat_conversation (lower(btrim(email)));
create index contact_consent_text_stop on app.contact_consent (lower(btrim(email)));
create index referral_partner_text_stop on app.referral_partner (lower(btrim(email)));
create index sub_lead_text_stop on app.sub_lead (lower(btrim(email)));
create index sub_site_text_stop on app.sub_site (lower(btrim(email)));

create function app.text_stop_phones(p_email text) returns setof text
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select phone from public.cleanguys_customers where lower(btrim(email)) = lower(btrim(p_email)) and phone is not null
  union all
  select phone from public.cleanguys_quotes where lower(btrim(customer_email)) = lower(btrim(p_email)) and phone is not null
  union all
  select phone from public.cleanguys_fleets where lower(btrim(owner_email)) = lower(btrim(p_email)) and phone is not null
  union all
  select contact_phone from public.cleanguys_fleet_applications where lower(btrim(contact_email)) = lower(btrim(p_email)) and contact_phone is not null
  union all
  select phone from app.lead where lower(btrim(email)) = lower(btrim(p_email)) and phone is not null
  union all
  select phone from app.quote_request where lower(btrim(email)) = lower(btrim(p_email)) and phone is not null
  union all
  select phone from app.game_claim where lower(btrim(email)) = lower(btrim(p_email)) and phone is not null
  union all
  select phone from app.chat_conversation where lower(btrim(email)) = lower(btrim(p_email)) and phone is not null
  union all
  select phone from app.contact_consent where lower(btrim(email)) = lower(btrim(p_email)) and phone is not null
  union all
  select phone from app.referral_partner where lower(btrim(email)) = lower(btrim(p_email)) and phone is not null
  union all
  select phone from app.sub_lead where lower(btrim(email)) = lower(btrim(p_email)) and phone is not null
  union all
  select phone from app.sub_site where lower(btrim(email)) = lower(btrim(p_email)) and phone is not null
$$;

-- Put at the top of any migration that changes a function in place. Migrations are history (spec section 4): an applied
-- migration is never edited, so a change to a function is a new migration that wraps or patches it. patch_fn stops the
-- migration when the old text is not found, so a change another migration made to the same function is noticed instead
-- of overwritten.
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

-- A new function that must be callable by the same roles as the one it replaces.
create function pg_temp.copy_grants(p_new regprocedure, p_old regprocedure) returns void
language plpgsql as $$
declare g text;
begin
  execute format('revoke all on function %s from public, anon, authenticated', p_new);
  foreach g in array array['anon', 'authenticated', 'service_role'] loop
    if has_function_privilege(g, p_old, 'execute') then execute format('grant execute on function %s to %I', p_new, g); end if;
  end loop;
end $$;

-- Use:
--   select pg_temp.patch_fn('app.price_lines(jsonb)'::regprocedure, 'old text', 'new text');

-- ------------------------------------------------------------------ the kit, sql/text-stop.sql.tmpl
-- A text STOP also stops marketing email (kit 0.95.0, REQ-132). The shared line and its STOP and START live in the hub; the hub
-- sends every business the whole list of numbers on STOP within a minute of a change and again every hour
-- (POST /internal/v1/comms/stops, textStopsRoute in @almash/kit/comms). After platform.sql.tmpl and
-- upgrade-email-routing.sql.tmpl (which writes app.email_may_send whole). Put patch-fn.sql.tmpl above this
-- text. No placeholders. A business with the holiday greetings takes them first: this text changes three of their functions.
-- THE BUSINESS WRITES ONE FUNCTION FIRST, in the same migration, above this text:
--   app.text_stop_phones(p_email text) returns setof text
--       every phone number it holds for that address (customers, leads), as stored; read by lower(btrim(p_email)), on an index.
create table app.text_stop (
  phone_key text primary key check (phone_key ~ '^[0-9]{7,10}$'),
  added_at  timestamptz not null default now()
);
create table app.text_stop_sync (
  singleton boolean primary key default true check (singleton),
  synced_at timestamptz not null
);
alter table app.text_stop enable row level security;
alter table app.text_stop_sync enable row level security;
revoke all on app.text_stop, app.text_stop_sync from public, anon, authenticated, service_role;
grant select on app.text_stop, app.text_stop_sync to service_role;

-- a number however it was typed: without its extension, its last ten digits (a shorter one whole, from seven)
create function app.text_stop_key(p_phone text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when length(d) >= 7 then right(d, 10) end from (select regexp_replace(regexp_replace(coalesce(p_phone, ''), '(x|#|poste).*$', '', 'i'), '[^0-9]', '', 'g') as d) x $$;

create function app.email_texted_stop(p_email text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.text_stop_phones(p_email) p(phone) cross join lateral regexp_split_to_table(p.phone, '[,;/]') n(one) join app.text_stop s on s.phone_key = app.text_stop_key(n.one)) $$;

-- did the hub tell us lately who is on STOP? The greetings wait until it did.
create function app.text_stops_known() returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.text_stop_sync where synced_at > now() - interval '1 day') $$;

-- the whole list each time: a number that is no longer on it sent START. Marketing email already waiting for a new one is held.
create function app.text_stops_set(p_numbers jsonb) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_keys text[]; v_new integer;
begin
  if jsonb_typeof(p_numbers) is distinct from 'array' then raise exception 'The list of numbers is missing.' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct k), '{}') into v_keys from (select app.text_stop_key(x) as k from jsonb_array_elements_text(p_numbers) x) y where k is not null;
  if (select count(*) from jsonb_array_elements_text(p_numbers) x where app.text_stop_key(x) is null) > 0 then
    raise exception 'That is not a phone number.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('app.text_stops_set'));
  delete from app.text_stop where phone_key <> all (v_keys);
  insert into app.text_stop (phone_key) select unnest(v_keys) on conflict do nothing;
  get diagnostics v_new = row_count;
  insert into app.text_stop_sync (synced_at) values (now()) on conflict (singleton) do update set synced_at = excluded.synced_at;
  if v_new > 0 then
    update app.notification_outbox set status = 'suppressed', last_error = 'texted STOP'
     where status = 'queued' and category = 'marketing' and app.email_texted_stop(to_address);
  end if;
  return cardinality(v_keys);
end $$;
revoke all on function app.text_stop_phones(text), app.text_stop_key(text), app.email_texted_stop(text), app.text_stops_known(), app.text_stops_set(jsonb) from public, anon, authenticated;
grant execute on function app.text_stop_phones(text), app.text_stop_key(text), app.email_texted_stop(text), app.text_stops_known(), app.text_stops_set(jsonb) to service_role;

-- the one question every marketing email asks, and the guard of the outbox with it
select pg_temp.patch_fn('app.email_may_send(text,text)'::regprocedure, $o$(s.reason in ('bounce', 'complaint') or p_category = 'marketing'))$o$,
  $n$(s.reason in ('bounce', 'complaint') or p_category = 'marketing')) and not (p_category = 'marketing' and app.email_texted_stop(p_address))$n$);

-- the holiday greetings, where the business has them
do $$
begin
  if to_regprocedure('app.greeting_may(text)') is null then return; end if;
  perform pg_temp.patch_fn('app.greeting_may(text)'::regprocedure, $o$and not exists (select 1 from app.email_suppression s where s.address = lower(btrim(p_email)))$o$,
    $n$and not exists (select 1 from app.email_suppression s where s.address = lower(btrim(p_email))) and not app.email_texted_stop(p_email)$n$);
  perform pg_temp.patch_fn('app.greeting_open(timestamptz)'::regprocedure, $o$if not s.enabled then return 'off'; end if;$o$,
    $n$if not s.enabled then return 'off'; end if;
  if not app.text_stops_known() then return 'waiting for the STOP list'; end if;$n$);
  perform pg_temp.patch_fn('app.greeting_next(integer,timestamptz)'::regprocedure, $o$and h.enabled and s.enabled$o$, $n$and h.enabled and s.enabled and app.text_stops_known()$n$);
end $$;
-- ------------------------------------------------------------------ the end of the kit's text
revoke all on function app.text_stop_phones(text), app.text_stop_key(text), app.email_texted_stop(text), app.text_stops_known(), app.text_stops_set(jsonb) from service_role;
revoke all on app.text_stop, app.text_stop_sync from service_role;

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'greeting_open' then return to_jsonb(app.greeting_open());$old$, $new$    when 'greeting_open' then return to_jsonb(app.greeting_open());
    when 'text_stops_set' then return to_jsonb(app.text_stops_set(p -> 'p_numbers'));$new$);

update app.schema_marker set version = 178, applied_at = now();
