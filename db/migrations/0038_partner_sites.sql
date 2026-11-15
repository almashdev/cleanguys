-- Partner sites (white label): a subcontractor company can turn on its own branded copy of the site, under its own
-- name, logo and colour, on a subdomain of the neutral partner root domain or on its own domain (Caddy on-demand TLS
-- asks /internal/tls-allowed). It sells the same services at its own prices, never below CleanGuys' floor per service.
-- Requests and bookings from its site are its own: the request goes to its portal (never to CleanGuys Sales), it sends
-- the quote, the client accepts, signs and pays the same way, and the job is its own (no offer round). CleanGuys keeps
-- the platform fee from the payout. Its clients get every email in the company's branding: the outbox row carries the
-- site, and the sender renders it with the company's name, colour and reply address. CleanGuys and other brands never
-- show on a partner site.
-- from the Zillions storefront tenants (custom domains, subdomains, on-demand TLS); new for CleanGuys: the price floor,
-- the platform fee on the payout, leads owned by the company, partner-branded client emails.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('wl_on', 'true', 'partner_sites', 'Partner sites on', 'Subcontractor companies can turn on their own branded site.', false),
  ('wl_platform_fee_pct', '10', 'partner_sites', 'Platform fee on partner-site jobs (percent)', 'Kept from the price before tax of every job booked on a partner site. One site can have its own fee.', false),
  ('wl_root_domain', '""', 'partner_sites', 'Partner root domain', 'A neutral domain with no CleanGuys name (for example partnersites.ca). Free sites are <name>.<this domain>. Empty: companies use their own domain only.', false),
  ('wl_email_from_address', '""', 'partner_sites', 'Partner email sender address', 'The address partner-site emails come from, on the partner root domain (for example no-reply@partnersites.ca). The company''s name is the sender name and its email the reply address. A site goes live only once this is set.', false)
on conflict (key) do nothing;

-- the lowest price a partner site may sell each service at (before tax), set by an Admin in Services
alter table app.service add column wl_floor_cents integer check (wl_floor_cents is null or wl_floor_cents > 0);

create table app.sub_site (
  fleet_id      uuid primary key references public.cleanguys_fleets (id) on delete cascade,
  slug          text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'),
  custom_domain text unique check (custom_domain is null or custom_domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$'),
  brand_name    text not null check (length(btrim(brand_name)) between 2 and 60),
  tagline       text check (length(tagline) <= 120),
  about         text check (length(about) <= 1500),
  color         text not null default '#1e40af' check (color ~ '^#[0-9a-f]{6}$'),
  logo_key      text check (logo_key is null or logo_key ~ '^site-logos/[a-z0-9/-]+\.(jpg|png)$'),
  phone         text,
  email         text check (email is null or email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$'),
  status        text not null default 'draft' check (status in ('draft', 'live', 'paused')),
  fee_bps       integer check (fee_bps between 0 and 5000),
  paused_reason text check (length(paused_reason) <= 300),
  live_at       timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create table app.sub_price (
  fleet_id     uuid not null references app.sub_site (fleet_id) on delete cascade,
  service_slug text not null references app.service (slug),
  from_cents   integer not null check (from_cents > 0),
  primary key (fleet_id, service_slug)
);
create index sub_price_service on app.sub_price (service_slug);

create sequence app.wl_number start 1001;
revoke all on sequence app.wl_number from public, anon, authenticated;
-- A request from a partner site: the company's own lead.
create table app.sub_lead (
  id             uuid primary key default gen_random_uuid(),
  number         text not null unique,
  fleet_id       uuid not null references public.cleanguys_fleets (id) on delete cascade,
  service_slug   text not null references app.service (slug),
  name           text not null check (length(btrim(name)) between 2 and 120),
  email          text not null check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$'),
  phone          text,
  address        text check (length(address) <= 200),
  city           text check (length(city) <= 80),
  postal         text check (length(postal) <= 10),
  preferred_date date,
  notes          text check (length(notes) <= 2000),
  status         text not null default 'new' check (status in ('new', 'quoted', 'won', 'lost')),
  quote_id       uuid references public.cleanguys_quotes (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index sub_lead_fleet on app.sub_lead (fleet_id, created_at desc);
create index sub_lead_service on app.sub_lead (service_slug);
create index sub_lead_quote on app.sub_lead (quote_id);

alter table public.cleanguys_quotes add column site_id uuid references public.cleanguys_fleets (id);
create index cleanguys_quotes_site on public.cleanguys_quotes (site_id);
alter table app.notification_outbox add column site_id uuid references public.cleanguys_fleets (id);
create index notification_outbox_site on app.notification_outbox (site_id);

do $$
declare t text;
begin
  foreach t in array array['sub_site', 'sub_price', 'sub_lead'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ the partner client agreement (no brand named)
insert into app.agreement_version (kind, version, title, body, body_sha256) select 'partner_service_agreement', 1, 'Service Agreement', b, app.sha256_hex(b) from (select
$body$# Service Agreement

## The work
{{company}} will carry out {{service}} at {{address}} for {{client_name}}, as listed in quote {{quote_number}}. The total is {{total}}, including HST. Deposit: {{deposit}}.

## The date
The requested date is {{date}}. The arrival window is confirmed by email before the day. Weather or safety can move the date; if it does, the next free date is offered at the same price.

## Access and preparation
- Leave gates unlocked and outdoor taps working where the work needs water.
- Move cars, furniture, planters and anything fragile away from the work areas.
- Say before the day if there are pets, alarms, delicate surfaces or anything else to know.

## Payment
Any deposit is paid when the quote is accepted and counts toward the total. Payments are taken by a secure payment provider on behalf of {{company}}. The balance is invoiced when the job is done and is due within {{due_days}} days. Extra work asked for on the day is quoted first and added only with your yes.

## Changes and cancellation
You can move the date for free up to {{free_hours}} hours before the visit. Cancel more than {{free_hours}} hours before and the deposit comes back in full. Cancel between {{free_hours}} and {{late_hours}} hours before and {{mid_pct}} percent of the total is kept. Cancel less than {{late_hours}} hours before and {{late_pct}} percent of the total is kept. A fee is only ever taken from a deposit you paid and is never more than it. If the job is cancelled by {{company}}, everything you paid comes back.

## Care and quality
If something is missed, say so within 7 days and it is put right at no charge. Damage caused during the work is repaired or paid for.

## Privacy
Your details are used only to quote, book, carry out and invoice this work.
$body$ as b) x;

-- ------------------------------------------------------------------ helpers
create function app.wl_fee_bps(p_fleet uuid) returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select fee_bps from app.sub_site where fleet_id = p_fleet), least(greatest(app.setting_int('wl_platform_fee_pct', 10), 0), 50) * 100) $$;
create function app.wl_origin(s app.sub_site) returns text language sql stable security definer set search_path = '' as $$
  select 'https://' || coalesce(s.custom_domain, s.slug || '.' || nullif(app.setting_text('wl_root_domain'), '')) $$;
-- The live site for a host name: <slug>.<partner root> or a custom domain; the company must be active.
create function app.wl_site_for_host(p_host text) returns app.sub_site language sql stable security definer set search_path = '' as $$
  select s.* from app.sub_site s join public.cleanguys_fleets f on f.id = s.fleet_id
   where s.status = 'live' and f.status = 'active' and app.setting_bool('wl_on', true)
     and (s.custom_domain = lower(p_host) or nullif(app.setting_text('wl_root_domain'), '') is not null and lower(p_host) = s.slug || '.' || lower(app.setting_text('wl_root_domain')))
   limit 1 $$;
-- Words a partner's name, address or domain may not use: the platform's own brand.
create function app.wl_name_ok(p text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p, '') !~* '(clean[^a-z0-9]*guys|almash)' $$;

-- ------------------------------------------------------------------ the company's portal: its site
create function app.wl_site_get(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); s app.sub_site;
begin
  select * into s from app.sub_site where fleet_id = f.id;
  return jsonb_build_object('on', app.setting_bool('wl_on', true), 'company_status', f.status, 'root', nullif(app.setting_text('wl_root_domain'), ''),
    'sender_ready', app.setting_text('wl_email_from_address') <> '', 'fee_pct', app.wl_fee_bps(f.id) / 100.0,
    'site', case when s.fleet_id is null then null else jsonb_build_object('slug', s.slug, 'custom_domain', s.custom_domain, 'brand_name', s.brand_name, 'tagline', s.tagline, 'about', s.about,
      'color', s.color, 'logo_key', s.logo_key, 'phone', s.phone, 'email', s.email, 'status', s.status, 'paused_reason', s.paused_reason, 'origin', app.wl_origin(s), 'live_at', s.live_at) end,
    'services', (select coalesce(jsonb_agg(jsonb_build_object('slug', v.slug, 'name', v.name, 'floor_cents', v.wl_floor_cents,
        'from_cents', (select from_cents from app.sub_price x where x.fleet_id = f.id and x.service_slug = v.slug)) order by v.sort), '[]'::jsonb)
      from app.service v where v.active and v.slug = any (coalesce(f.services, '{}'))),
    'leads', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'number', l.number, 'name', l.name, 'service', (select name from app.service where slug = l.service_slug), 'city', l.city,
        'status', l.status, 'created_at', l.created_at, 'quote', (select jsonb_build_object('number', q.number, 'status', q.status, 'total_cents', q.total_cents) from public.cleanguys_quotes q where q.id = l.quote_id)) order by l.created_at desc), '[]'::jsonb)
      from (select * from app.sub_lead where fleet_id = f.id order by created_at desc limit 100) l));
end $$;

-- Save the site: brand, colour, address, prices. Every price is at or above CleanGuys' floor for its service.
create function app.wl_site_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  f public.cleanguys_fleets := app.sub_of(p); s app.sub_site; x jsonb; v_cents integer; v_service app.service;
  v_slug text := lower(btrim(coalesce(p ->> 'slug', ''))); v_domain text := nullif(lower(btrim(regexp_replace(coalesce(p ->> 'custom_domain', ''), '^(https?://)?(www\.)?|/.*$', '', 'g'))), '');
  v_color text := lower(btrim(coalesce(p ->> 'color', '')));
  v_missing text[] := '{}';
begin
  if not app.setting_bool('wl_on', true) then raise exception 'Partner sites are switched off right now.' using errcode = 'P0001'; end if;
  if f.status not in ('active', 'paused') then raise exception 'Your site opens once your onboarding is done.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'brand_name', ''))) < 2 then raise exception 'Write the name your clients know you by.' using errcode = 'P0001'; end if;
  if not app.wl_name_ok(p ->> 'brand_name') or not app.wl_name_ok(v_slug) or not app.wl_name_ok(v_domain) or not app.wl_name_ok(p ->> 'tagline') or not app.wl_name_ok(p ->> 'about') then
    raise exception 'Use your own company''s name: the platform''s name cannot appear on your site.' using errcode = 'P0001';
  end if;
  if v_slug !~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$' then raise exception 'Write the site name in small letters, numbers and dashes, like your-company.' using errcode = 'P0001'; end if;
  if v_slug in ('www', 'api', 'app', 'admin', 'mail', 'staff', 'sites', 'partner', 'partners', 'status', 'help', 'support', 'billing') then raise exception 'That site name is reserved. Choose another.' using errcode = 'P0001'; end if;
  if v_domain is not null and v_domain !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' then raise exception 'That domain does not look right. Write it like yourcompany.ca.' using errcode = 'P0001'; end if;
  if v_domain is not null and nullif(app.setting_text('wl_root_domain'), '') is not null and (v_domain = lower(app.setting_text('wl_root_domain')) or v_domain like '%.' || lower(app.setting_text('wl_root_domain'))) then
    raise exception 'Leave the domain empty to use the free address, or write a domain you own.' using errcode = 'P0001';
  end if;
  if v_color !~ '^#[0-9a-f]{6}$' then raise exception 'Choose the main colour.' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p ->> 'phone', '')), '') is not null and app.phone_e164(p ->> 'phone') is null then raise exception 'That phone number does not look right. Include the area code.' using errcode = 'P0001'; end if;
  if coalesce(lower(btrim(p ->> 'email')), '') !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'Write the email your clients write to. Their replies go there.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.sub_site where slug = v_slug and fleet_id <> f.id) then raise exception 'That site name is taken. Choose another.' using errcode = 'P0001'; end if;
  if v_domain is not null and exists (select 1 from app.sub_site where custom_domain = v_domain and fleet_id <> f.id) then raise exception 'That domain is used by another site.' using errcode = 'P0001'; end if;
  insert into app.sub_site (fleet_id, slug, custom_domain, brand_name, tagline, about, color, logo_key, phone, email)
  values (f.id, v_slug, v_domain, left(btrim(p ->> 'brand_name'), 60), nullif(left(btrim(p ->> 'tagline'), 120), ''), nullif(left(btrim(p ->> 'about'), 1500), ''), v_color,
          case when coalesce(p ->> 'logo_key', '') ~ ('^site-logos/' || f.id::text || '/[a-z0-9/-]+\.(jpg|png)$') then p ->> 'logo_key' end, app.phone_e164(p ->> 'phone'), lower(btrim(p ->> 'email')))
  on conflict (fleet_id) do update set slug = excluded.slug, custom_domain = excluded.custom_domain, brand_name = excluded.brand_name, tagline = excluded.tagline, about = excluded.about,
    color = excluded.color, logo_key = coalesce(excluded.logo_key, app.sub_site.logo_key), phone = excluded.phone, email = excluded.email, updated_at = now()
  returning * into s;
  delete from app.sub_price where fleet_id = f.id;
  for x in select * from jsonb_array_elements(coalesce(p -> 'prices', '[]'::jsonb)) loop
    continue when nullif(btrim(coalesce(x ->> 'from', '')), '') is null;
    select * into v_service from app.service where slug = x ->> 'service' and active and slug = any (coalesce(f.services, '{}'));
    if not found then raise exception 'You can only price the services on your profile.' using errcode = 'P0001'; end if;
    v_cents := app.cents(x ->> 'from');
    if v_cents is null or v_cents <= 0 then raise exception '%: write the price in dollars.', v_service.name using errcode = 'P0001'; end if;
    if v_service.wl_floor_cents is null then
      -- not sold until CleanGuys sets its minimum: the site still saves, the Admin gets a To-do, the company is told
      v_missing := v_missing || v_service.name;
      if not exists (select 1 from app.todo where kind = 'wl_floor' and done_at is null) then
        insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
        values ('Set the partner-site minimum prices', 'A company wants to sell ' || v_service.name || ' on its own site. Set the minimum price in Admin, Partner sites.', 2, 'partner_site', 'wl_floor', 'admin', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, '/admin/sites');
      end if;
      continue;
    end if;
    if v_cents < v_service.wl_floor_cents then raise exception '%: the lowest price allowed is %.', v_service.name, app.money(v_service.wl_floor_cents) using errcode = 'P0001'; end if;
    insert into app.sub_price (fleet_id, service_slug, from_cents) values (f.id, v_service.slug, v_cents);
  end loop;
  perform app.live_bump(array['sites', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'origin', app.wl_origin(s), 'missing', to_jsonb(v_missing));
end $$;

create function app.wl_site_publish(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); s app.sub_site;
begin
  select * into s from app.sub_site where fleet_id = f.id for update;
  if not found then raise exception 'Save your site first.' using errcode = 'P0001'; end if;
  if not coalesce((p ->> 'live')::boolean, false) then
    update app.sub_site set status = 'draft', updated_at = now() where fleet_id = f.id;
    perform app.live_bump(array['sites', 'sub:' || f.id::text]);
    return jsonb_build_object('ok', true, 'status', 'draft');
  end if;
  if s.status = 'paused' then raise exception 'Your site was paused by CleanGuys: %', coalesce(s.paused_reason, 'ask Dispatch why.') using errcode = 'P0001'; end if;
  if f.status <> 'active' then raise exception 'Your site can go live while your company is active.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.sub_price where fleet_id = f.id) then raise exception 'Price at least one service first.' using errcode = 'P0001'; end if;
  if s.custom_domain is null and nullif(app.setting_text('wl_root_domain'), '') is null then raise exception 'Add your own domain: free addresses are not open yet.' using errcode = 'P0001'; end if;
  if app.setting_text('wl_email_from_address') = '' then raise exception 'Partner sites open as soon as their email sender is ready. You are told by email when it is.' using errcode = 'P0001'; end if;
  update app.sub_site set status = 'live', live_at = coalesce(live_at, now()), updated_at = now() where fleet_id = f.id returning * into s;
  perform app.sub_tell(f.id, 'subcontractor_site_live', 'Your site is live at ' || app.wl_origin(s), '/site', jsonb_build_object('site_url', app.wl_origin(s), 'brand', s.brand_name), 'live:' || to_char(now(), 'YYYYMMDDHH24MI'));
  insert into app.activity (kind, summary, url) values ('partner_site', f.name || ' put its site live at ' || app.wl_origin(s), '/admin/sites');
  perform app.live_bump(array['sites', 'activity', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'status', 'live', 'origin', app.wl_origin(s));
end $$;

-- ------------------------------------------------------------------ the public partner site
create function app.wl_site_public(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select case when s.fleet_id is null then null else jsonb_build_object('id', s.fleet_id, 'brand_name', s.brand_name, 'tagline', s.tagline, 'about', s.about, 'color', s.color,
    'logo_key', s.logo_key, 'phone', s.phone, 'email', s.email, 'origin', app.wl_origin(s), 'slug', s.slug,
    'services', (select coalesce(jsonb_agg(jsonb_build_object('slug', v.slug, 'name', v.name, 'summary', v.summary, 'from_cents', x.from_cents, 'price_unit', v.price_unit) order by v.sort), '[]'::jsonb)
                 from app.sub_price x join app.service v on v.slug = x.service_slug where x.fleet_id = s.fleet_id and v.active and v.wl_floor_cents is not null and x.from_cents >= v.wl_floor_cents),
    'areas', (select coalesce(jsonb_agg(a.name order by a.sort), '[]'::jsonb) from app.service_area a join public.cleanguys_fleets f on f.id = s.fleet_id where a.slug = any (coalesce(f.service_areas, '{}'))),
    'tax_rate_bp', app.setting_int('tax_rate_bp', 1300)) end
  from (select * from app.wl_site_for_host(p ->> 'host')) s $$;
create function app.wl_tls_allowed(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ok', (app.wl_site_for_host(p ->> 'host')).fleet_id is not null) $$;
-- The live sites' host names, for the proxy's map (read once a minute).
create function app.wl_hosts(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(h), '[]'::jsonb) from (
    select coalesce(s.custom_domain, s.slug || '.' || lower(app.setting_text('wl_root_domain'))) h from app.sub_site s join public.cleanguys_fleets f on f.id = s.fleet_id
     where s.status = 'live' and f.status = 'active' and app.setting_bool('wl_on', true) and (s.custom_domain is not null or app.setting_text('wl_root_domain') <> '')) x $$;

-- A request from a partner site: the company's lead, its portal bell and email, and the client's receipt in its brand.
create function app.wl_request(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.sub_site := app.wl_site_for_host(p ->> 'host'); l app.sub_lead; v_email text := lower(nullif(btrim(p ->> 'email'), '')); v_pref date;
begin
  if s.fleet_id is null then raise exception 'This site is not taking requests right now.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'rate_key', '') is not null and not app.rate_limit('wl_request:' || (p ->> 'rate_key'), app.setting_int('visitor_write_per_hour', 10), interval '1 hour') then
    raise exception 'You have sent several requests in a short time. Call us and we will help right away.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from app.sub_price x join app.service v on v.slug = x.service_slug where x.fleet_id = s.fleet_id and x.service_slug = p ->> 'service' and v.active and v.wl_floor_cents is not null) then
    raise exception 'Choose a service so we know what to quote.' using errcode = 'P0001';
  end if;
  if length(btrim(coalesce(p ->> 'name', ''))) < 2 then raise exception 'Write your name.' using errcode = 'P0001'; end if;
  if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'That email address does not look right. Check it and try again.' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p ->> 'phone', '')), '') is not null and app.phone_e164(p ->> 'phone') is null then raise exception 'That phone number does not look right. Include the area code.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'address', ''))) < 3 then raise exception 'Write the address of the property.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'preferred_date', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_pref := (p ->> 'preferred_date')::date; end if;
  if v_pref is not null and v_pref < (now() at time zone 'America/Toronto')::date then raise exception 'Choose a preferred date from today on.' using errcode = 'P0001'; end if;
  insert into app.sub_lead (number, fleet_id, service_slug, name, email, phone, address, city, postal, preferred_date, notes)
  values ('R-' || nextval('app.wl_number'), s.fleet_id, p ->> 'service', left(btrim(p ->> 'name'), 120), v_email, app.phone_e164(p ->> 'phone'), left(btrim(p ->> 'address'), 200),
          nullif(left(btrim(p ->> 'city'), 80), ''), nullif(upper(left(btrim(p ->> 'postal'), 10)), ''), v_pref, nullif(left(btrim(p ->> 'notes'), 2000), ''))
  returning * into l;
  perform app.notify('client_request_received', v_email, jsonb_build_object('number', l.number, 'service', (select name from app.service where slug = l.service_slug),
    'first_name', split_part(l.name, ' ', 1), 'in_service_area', true, 'site', s.fleet_id), 'client_request_received:' || l.id);
  perform app.sub_tell(s.fleet_id, 'subcontractor_new_lead', 'New request from your site: ' || (select name from app.service where slug = l.service_slug) || coalesce(' in ' || l.city, ''), '/site/leads/' || l.id,
    jsonb_build_object('number', l.number, 'service', (select name from app.service where slug = l.service_slug), 'city', l.city), l.id::text);
  return jsonb_build_object('ok', true, 'number', l.number);
end $$;

-- ------------------------------------------------------------------ the company quotes its own lead
create function app.wl_lead_get(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); l app.sub_lead;
begin
  select * into l from app.sub_lead where id = (p ->> 'id')::uuid and fleet_id = f.id;
  if not found then return null; end if;
  return jsonb_build_object('id', l.id, 'number', l.number, 'name', l.name, 'email', l.email, 'phone', l.phone, 'address', l.address, 'city', l.city, 'postal', l.postal,
    'service_slug', l.service_slug, 'service', (select name from app.service where slug = l.service_slug), 'preferred_date', l.preferred_date, 'notes', l.notes, 'status', l.status, 'created_at', l.created_at,
    'from_cents', (select from_cents from app.sub_price where fleet_id = f.id and service_slug = l.service_slug),
    'floor_cents', (select wl_floor_cents from app.service where slug = l.service_slug),
    'quote', (select app.quote_row(q) - 'booked_by' - 'book_reason' - 'request_id' from public.cleanguys_quotes q where q.id = l.quote_id));
end $$;

-- p: id (the lead), lines [{label, quantity, unit (dollars)}], note. The first line is the service; the quote's price
-- before tax is never below the floor of the service. Sent at once in the company's branding.
create function app.wl_quote_send(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); l app.sub_lead; q public.cleanguys_quotes; x jsonb; i integer := 0; v_unit integer; v_qty numeric; v_floor integer;
begin
  select * into l from app.sub_lead where id = (p ->> 'id')::uuid and fleet_id = f.id for update;
  if not found then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  if f.status <> 'active' then raise exception 'Quotes are sent while your company is active.' using errcode = 'P0001'; end if;
  if l.quote_id is not null and exists (select 1 from public.cleanguys_quotes where id = l.quote_id and status in ('sent', 'accepted')) then raise exception 'This request already has an open quote.' using errcode = 'P0001'; end if;
  if jsonb_typeof(p -> 'lines') is distinct from 'array' or jsonb_array_length(p -> 'lines') = 0 then raise exception 'Add at least one line to the quote.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p -> 'lines') > 20 then raise exception 'A quote can have 20 lines at most.' using errcode = 'P0001'; end if;
  insert into public.cleanguys_quotes (customer_email, customer_name, phone, service_type, service_address, preferred_date, notes, status, number, customer_id, site_id, note)
  values (l.email, l.name, l.phone, replace(l.service_slug, '-', '_'), jsonb_build_object('line1', l.address, 'city', l.city, 'postal', l.postal), l.preferred_date, l.notes, 'pending',
          'Q-' || nextval('app.wl_number'), app.customer_for(l.email, l.name, l.phone, l.address, l.city), f.id, nullif(btrim(left(coalesce(p ->> 'note', ''), 1000)), ''))
  returning * into q;
  for x in select * from jsonb_array_elements(p -> 'lines') loop
    i := i + 1;
    v_unit := app.cents(x ->> 'unit');
    begin v_qty := coalesce(nullif(x ->> 'quantity', ''), '1')::numeric; exception when others then v_qty := null; end;
    if v_unit is null then raise exception 'Line %: enter the price in dollars.', i using errcode = 'P0001'; end if;
    if v_qty is null or v_qty <= 0 or v_qty > 10000 then raise exception 'Line %: enter a quantity above zero.', i using errcode = 'P0001'; end if;
    if length(btrim(coalesce(x ->> 'label', ''))) < 2 then raise exception 'Line %: say what the work is.', i using errcode = 'P0001'; end if;
    insert into app.quote_line (quote_id, position, kind, service_slug, label, quantity, unit_cents, total_cents)
    values (q.id, i, case when i = 1 then 'service' else 'addon' end, case when i = 1 then l.service_slug end, left(btrim(x ->> 'label'), 120), v_qty, v_unit, round(v_qty * v_unit)::integer);
  end loop;
  q := app.quote_recalc(q.id);
  select wl_floor_cents into v_floor from app.service where slug = l.service_slug;
  if v_floor is null then raise exception 'This service has no minimum price yet, so it cannot be quoted on your site.' using errcode = 'P0001'; end if;
  if q.total_cents - q.tax_cents < v_floor then raise exception 'The price before tax is below the lowest allowed for this service, %.', app.money(v_floor) using errcode = 'P0001'; end if;
  perform app.quote_send(jsonb_build_object('id', q.id));
  update app.sub_lead set status = 'quoted', quote_id = q.id where id = l.id;
  perform app.live_bump(array['sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'number', q.number);
end $$;

-- A partner-site quote booked: the job is the company's at once, for the client's date, with no offer round; the
-- company is told; CleanGuys staff are not given a scheduling To-do.
create function app.wl_booked(p_quote uuid, p_job uuid) returns void language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes; j public.cleanguys_jobs;
begin
  select * into q from public.cleanguys_quotes where id = p_quote;
  select * into j from public.cleanguys_jobs where id = p_job;
  update app.sub_lead set status = 'won' where quote_id = q.id;
  perform app.notify('client_booking_confirmed', q.customer_email, jsonb_build_object('first_name', split_part(coalesce(q.customer_name, ''), ' ', 1), 'job_number', j.job_number,
    'service', initcap(replace(j.service_type, '_', ' ')), 'total', app.money(q.total_cents), 'deposit', case when q.deposit_paid_at is not null then app.money(q.deposit_cents) end,
    'date', to_char(j.scheduled_date, 'FMDay, FMMonth FMDD')), 'client_booking_confirmed:' || q.id);
  perform app.sub_tell(q.site_id, 'subcontractor_site_booking', 'Booked from your site: job ' || j.job_number || ' on ' || to_char(j.scheduled_date, 'FMMonth FMDD'), '/jobs/' || j.id,
    jsonb_build_object('job_number', j.job_number, 'service', initcap(replace(j.service_type, '_', ' ')), 'date', to_char(j.scheduled_date, 'FMDay, FMMonth FMDD'), 'total', app.money(q.total_cents)), j.id::text);
  insert into app.activity (kind, summary, url) values ('partner_site', 'Partner site booking: job ' || j.job_number, '/staff/jobs/' || j.id);
end $$;
create function app.wl_job_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_site uuid;
begin
  if new.quote_id is null then return new; end if;
  select site_id into v_site from public.cleanguys_quotes where id = new.quote_id;
  if v_site is null then return new; end if;
  new.site_id := v_site;
  new.fleet_id := v_site;
  new.job_number := regexp_replace(coalesce(new.job_number, ''), '^CG-', '');
  new.scheduled_date := coalesce(new.scheduled_date, new.preferred_date);
  new.status := 'scheduled';
  new.sub_accepted_at := now();
  return new;
end $$;
create trigger wl_job_before before insert on public.cleanguys_jobs for each row execute function app.wl_job_before();
-- invoices of a partner job carry no platform prefix (runs after invoice_number_set: triggers fire by name)
create function app.wl_invoice_number() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.cleanguys_jobs where id = new.job_id and site_id is not null) then new.number := regexp_replace(new.number, '^CG-', ''); end if;
  return new;
end $$;
create trigger zz_wl_invoice_number before insert on public.cleanguys_invoices for each row execute function app.wl_invoice_number();

select pg_temp.patch_fn('app.quote_book(uuid)'::regprocedure, $old$  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
  values ('Schedule job '$old$, $new$  if q.site_id is not null then
    perform app.wl_booked(q.id, j.id);
    perform app.live_bump(array['quotes', 'jobs', 'activity', 'sub:' || q.site_id::text]);
    return j;
  end if;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
  values ('Schedule job '$new$);
select pg_temp.patch_fn('app.portal_request_notice()'::regprocedure, $old$if new.quote_request_id is not null then return new; end if;$old$,
  $new$if new.quote_request_id is not null or new.site_id is not null then return new; end if;$new$);
select pg_temp.patch_fn('app.deposit_begin(jsonb)'::regprocedure, $old$'description', 'CleanGuys deposit, quote ' || q.number$old$,
  $new$'description', coalesce((select s.brand_name from app.sub_site s where s.fleet_id = q.site_id), 'CleanGuys') || ' deposit, quote ' || q.number$new$);
select pg_temp.patch_fn('app.invoice_pay_begin(jsonb)'::regprocedure, $old$'description', 'CleanGuys invoice ' || i.number$old$,
  $new$'description', coalesce((select s.brand_name from app.sub_site s join public.cleanguys_jobs j on j.site_id = s.fleet_id where j.id = i.job_id), 'CleanGuys') || ' invoice ' || i.number$new$);
-- the partner client signs the partner agreement in the company's name
select pg_temp.patch_fn('app.quote_accept_begin(jsonb)'::regprocedure, $old$  return jsonb_build_object('quote_id', q.id, 'number', q.number,$old$,
  $new$  return jsonb_build_object('quote_id', q.id, 'number', q.number, 'site_id', q.site_id, 'company', (select brand_name from app.sub_site where fleet_id = q.site_id),$new$);
select pg_temp.patch_fn('app.quote_accept_begin(jsonb)'::regprocedure, $old$'fields', jsonb_build_object('client_name',$old$,
  $new$'fields', case when q.site_id is null then '{}'::jsonb else jsonb_build_object('company', (select brand_name from app.sub_site where fleet_id = q.site_id)) end || jsonb_build_object('client_name',$new$);
select pg_temp.patch_fn('app.quote_view(jsonb)'::regprocedure, $old$(select version from app.agreement_version where kind = 'service_agreement' order by version desc limit 1)$old$,
  $new$(select version from app.agreement_version where kind = case when q.site_id is null then 'service_agreement' else 'partner_service_agreement' end order by version desc limit 1)$new$);

-- ------------------------------------------------------------------ partner clients' emails in the partner's brand
-- Every client email about a partner quote, job or invoice is marked with its site; the sender reads the site's
-- brand for it. Its urgent texts are kept to "on the way" (the others point at pages that are the platform's).
create function app.wl_outbox_site() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.site_id is not null or coalesce(new.template, '') not like 'client\_%' then return new; end if;
  new.site_id := coalesce(
    case when coalesce(new.vars ->> 'site', '') ~ '^[0-9a-f-]{36}$' then (new.vars ->> 'site')::uuid end,
    (select site_id from public.cleanguys_jobs where job_number = new.vars ->> 'job_number' and site_id is not null limit 1),
    (select site_id from public.cleanguys_quotes where number = coalesce(new.vars ->> 'number', new.vars ->> 'reference') and site_id is not null limit 1),
    (select j.site_id from public.cleanguys_invoices i join public.cleanguys_jobs j on j.id = i.job_id where i.number = coalesce(new.vars ->> 'number', new.vars ->> 'reference') and j.site_id is not null limit 1));
  return new;
end $$;
create trigger wl_outbox_site before insert on app.notification_outbox for each row execute function app.wl_outbox_site();
select pg_temp.patch_fn('app.outbox_urgent_text()'::regprocedure, $old$  if not exists (select 1 from app.notification_catalogue where code = new.template and urgent) then return new; end if;$old$,
  $new$  if not exists (select 1 from app.notification_catalogue where code = new.template and urgent) then return new; end if;
  if new.site_id is not null and new.template <> 'client_job_en_route' then return new; end if;$new$);
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure, $old$returning o.id, o.to_address, o.subject, o.html, o.body_text, o.category, o.attempts, o.unsubscribe_url, o.template, o.vars, o.reply_to$old$,
  $new$returning o.id, o.to_address, o.subject, o.html, o.body_text, o.category, o.attempts, o.unsubscribe_url, o.template, o.vars, o.reply_to, o.site_id$new$);
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure, $old$    'rows', v,$old$,
  $new$    'rows', v,
    'sites', (select coalesce(jsonb_object_agg(s.fleet_id, jsonb_build_object('name', s.brand_name, 'color', s.color, 'origin', app.wl_origin(s), 'email', s.email, 'phone', coalesce(s.phone, ''),
                'legal_name', coalesce(f.legal_name, s.brand_name), 'address', concat_ws(', ', nullif(f.city, ''), 'Ontario'))), '{}'::jsonb)
              from app.sub_site s join public.cleanguys_fleets f on f.id = s.fleet_id where s.fleet_id in (select (r ->> 'site_id')::uuid from jsonb_array_elements(v) r where r ->> 'site_id' is not null)),
    'wl_from', app.setting_text('wl_email_from_address'),$new$);

-- ------------------------------------------------------------------ staff and Admin
create function app.wl_sites_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('fee_pct', app.setting_int('wl_platform_fee_pct', 10), 'root', app.setting_text('wl_root_domain'), 'sender', app.setting_text('wl_email_from_address'),
    'services', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name, 'floor_cents', wl_floor_cents) order by sort), '[]'::jsonb) from app.service where active),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('fleet_id', s.fleet_id, 'company', f.name, 'brand_name', s.brand_name, 'status', s.status, 'origin', app.wl_origin(s), 'fee_bps', app.wl_fee_bps(s.fleet_id),
        'own_fee', s.fee_bps is not null, 'paused_reason', s.paused_reason, 'live_at', s.live_at,
        'leads', (select count(*) from app.sub_lead l where l.fleet_id = s.fleet_id), 'jobs', (select count(*) from public.cleanguys_jobs j where j.site_id = s.fleet_id),
        'fees_cents', (select coalesce(sum(x.kept_cents), 0) from app.sub_payout x join public.cleanguys_jobs j on j.id = x.job_id where j.site_id = s.fleet_id and x.status = 'approved')) order by s.created_at desc), '[]'::jsonb)
      from app.sub_site s join public.cleanguys_fleets f on f.id = s.fleet_id)) $$;
create function app.wl_site_admin(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.sub_site;
begin
  select * into s from app.sub_site where fleet_id = (p ->> 'fleet_id')::uuid for update;
  if not found then raise exception 'That site was not found.' using errcode = 'P0001'; end if;
  if p ? 'fee_pct' then
    if nullif(btrim(p ->> 'fee_pct'), '') is null then update app.sub_site set fee_bps = null, updated_at = now() where fleet_id = s.fleet_id;
    elsif btrim(p ->> 'fee_pct') ~ '^[0-9]{1,2}(\.[0-9]{1,2})?$' and (p ->> 'fee_pct')::numeric <= 50 then update app.sub_site set fee_bps = round((p ->> 'fee_pct')::numeric * 100)::integer, updated_at = now() where fleet_id = s.fleet_id;
    else raise exception 'Write the fee as a percent from 0 to 50, or leave it empty for the standard fee.' using errcode = 'P0001'; end if;
  end if;
  if p ->> 'status' = 'paused' then
    if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then raise exception 'Write the reason. It goes to the company.' using errcode = 'P0001'; end if;
    update app.sub_site set status = 'paused', paused_reason = left(btrim(p ->> 'reason'), 300), updated_at = now() where fleet_id = s.fleet_id;
    perform app.sub_tell(s.fleet_id, 'subcontractor_site_paused', 'Your site was paused: ' || left(btrim(p ->> 'reason'), 200), '/site', jsonb_build_object('reason', left(btrim(p ->> 'reason'), 300)), 'paused:' || to_char(now(), 'YYYYMMDDHH24MI'));
  elsif p ->> 'status' = 'draft' then
    update app.sub_site set status = 'draft', paused_reason = null, updated_at = now() where fleet_id = s.fleet_id and status = 'paused';
  end if;
  perform app.live_bump(array['sites']);
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.service_save(jsonb)'::regprocedure, $old$    active = coalesce((p ->> 'active')::boolean, active), updated_at = now()$old$,
  $new$    wl_floor_cents = case when p ? 'wl_floor_cents' then nullif(p ->> 'wl_floor_cents', '')::integer else wl_floor_cents end,
    active = coalesce((p ->> 'active')::boolean, active), updated_at = now()$new$);
-- every floor set: the Admin To-do closes itself
select pg_temp.patch_fn('app.service_save(jsonb)'::regprocedure, $old$  return jsonb_build_object('slug', p ->> 'slug');$old$,
  $new$  if not exists (select 1 from app.service where active and wl_floor_cents is null) then update app.todo set done_at = now(), closed_by = 'rule' where kind = 'wl_floor' and done_at is null; end if;
  return jsonb_build_object('slug', p ->> 'slug');$new$);
-- the company list shows each company's site
select pg_temp.patch_fn('app.subs_list(jsonb)'::regprocedure, $old$'applied_at', coalesce(f.applied_at, f.created_at))$old$,
  $new$'applied_at', coalesce(f.applied_at, f.created_at), 'site', (select s.status from app.sub_site s where s.fleet_id = f.id))$new$);

insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('subcontractor_site_live', 'crew', 'transactional', 'Your site is live', 'A company puts its partner site live.', false),
  ('subcontractor_site_paused', 'crew', 'transactional', 'Your site was paused', 'An Admin pauses a partner site.', false),
  ('subcontractor_new_lead', 'crew', 'transactional', 'New request from your site', 'A client sends a request on a partner site.', false),
  ('subcontractor_site_booking', 'crew', 'transactional', 'Booked from your site', 'A partner-site client accepts a quote.', false);

-- ------------------------------------------------------------------ entries
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'admin_read:wl_sites' then return app.wl_sites_list(p);
    when 'admin_do:wl_site' then return app.wl_site_admin(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'live_poll' then return app.live_poll(p);$old$,
  $new$    when 'live_poll' then return app.live_poll(p);
    when 'wl_site_get' then return app.wl_site_get(p);
    when 'wl_site_save' then return app.wl_site_save(p);
    when 'wl_site_publish' then return app.wl_site_publish(p);
    when 'wl_site_public' then return app.wl_site_public(p);
    when 'wl_hosts' then return app.wl_hosts(p);
    when 'wl_tls_allowed' then return app.wl_tls_allowed(p);
    when 'wl_request' then return app.wl_request(p);
    when 'wl_lead_get' then return app.wl_lead_get(p);
    when 'wl_quote_send' then return app.wl_quote_send(p);
    when 'wl_token_site' then return app.wl_token_site(p);$new$);

-- Which partner site a private link belongs to (null: CleanGuys' own), so a page is shown only on its own site.
create function app.wl_token_site(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('site', case p ->> 'kind'
    when 'quote' then (select site_id from public.cleanguys_quotes where (p ->> 'token') ~ '^[0-9a-f-]{36}$' and view_token = (p ->> 'token')::uuid)
    when 'invoice' then (select j.site_id from public.cleanguys_invoices i join public.cleanguys_jobs j on j.id = i.job_id where (p ->> 'token') ~ '^[0-9a-f-]{36}$' and i.view_token = (p ->> 'token')::uuid)
    when 'pay' then (select coalesce(q.site_id, j.site_id) from app.payment_request r left join public.cleanguys_quotes q on q.number = r.reference
                       left join public.cleanguys_invoices i on i.number = r.reference left join public.cleanguys_jobs j on j.id = i.job_id where r.token_sha256 = p ->> 'token_sha256' limit 1)
    when 'sign' then (select q.site_id from app.sign_request r join public.cleanguys_quotes q on r.subject = 'quote:' || q.number where r.token_sha256 = p ->> 'token_sha256')
  end) $$;

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f'
             and p.oid::regprocedure::text not in ('app.gsc_token()', 'app.gsc_token_set(text)') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 38, applied_at = now();
