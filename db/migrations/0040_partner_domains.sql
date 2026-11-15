-- Partner sites, part 2: every partner site gets a free <name>.cleanguys.ca address at once (no neutral partner domain,
-- no separate sender domain), and a domain of its own is a paid monthly add-on. The company writes its domain, proves it
-- with a DNS record, and subscribes (the kit's payments, Stripe). The domain serves, and Caddy gets a certificate for it
-- (/internal/tls-allowed), only while the subscription is paid up: a failed payment keeps it on for the grace period, a
-- cancel keeps it to the end of the paid month, and after that the site is back on its free address with notices.
-- A partner page or email shows the company only; the free address is the one place the platform's domain appears.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ settings
-- the free addresses live under the platform's own domain; the separate sender address is gone (each site sends from no-reply@<name>.<root>)
update app.settings set value = '"cleanguys.ca"', label = 'Partner site address root',
  hint = 'Every partner site is free at <name>.<this domain>. Needs a wildcard DNS record and the Amazon SES domain identity. Empty: partner sites cannot go live.'
 where key = 'wl_root_domain' and value = '""'::jsonb;
update app.settings set label = 'Partner site address root',
  hint = 'Every partner site is free at <name>.<this domain>. Needs a wildcard DNS record and the Amazon SES domain identity. Empty: partner sites cannot go live.'
 where key = 'wl_root_domain';
delete from app.settings where key = 'wl_email_from_address';
insert into app.settings (key, value, section, label, hint, is_public) values
  ('wl_domain_price_cents', '1500', 'partner_sites', 'Own domain price per month (cents)', 'What a company pays each month to use its own domain on its partner site. Changes apply to new subscriptions.', false),
  ('wl_domain_grace_days', '7', 'partner_sites', 'Own domain grace after a failed payment (days)', 'The own domain stays on this long after a payment fails. Then the site goes back to its free address.', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ the add-on on the site
alter table app.sub_site
  add column domain_verified_at  timestamptz,
  add column domain_sub_status   text check (domain_sub_status is null or domain_sub_status in ('active', 'canceling', 'past_due', 'ended')),
  add column domain_sub_id       text unique,
  add column domain_customer_id  text,
  add column domain_period_end   timestamptz,
  add column domain_grace_until  timestamptz,
  add column domain_warned_at    timestamptz;

-- the own domain serves while it is proven and paid for
create function app.wl_domain_live(s app.sub_site) returns boolean language sql stable security definer set search_path = '' as $$
  select s.custom_domain is not null and s.domain_verified_at is not null and (
    s.domain_sub_status = 'active'
    or (s.domain_sub_status = 'canceling' and coalesce(s.domain_period_end, now() - interval '1 second') > now())
    or (s.domain_sub_status = 'past_due' and coalesce(s.domain_grace_until, now() - interval '1 second') > now())) $$;
create or replace function app.wl_origin(s app.sub_site) returns text language sql stable security definer set search_path = '' as $$
  select 'https://' || case when app.wl_domain_live(s) then s.custom_domain else s.slug || '.' || nullif(app.setting_text('wl_root_domain'), '') end $$;
-- The live site for a host name: its free address, or its own domain while that is paid for; the company must be active.
create or replace function app.wl_site_for_host(p_host text) returns app.sub_site language sql stable security definer set search_path = '' as $$
  select s.* from app.sub_site s join public.cleanguys_fleets f on f.id = s.fleet_id
   where s.status = 'live' and f.status = 'active' and app.setting_bool('wl_on', true)
     and ((nullif(app.setting_text('wl_root_domain'), '') is not null and lower(p_host) = s.slug || '.' || lower(app.setting_text('wl_root_domain')))
          or (s.custom_domain = lower(p_host) and app.wl_domain_live(s)))
   limit 1 $$;
create or replace function app.wl_hosts(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(h), '[]'::jsonb) from (
    select s.slug || '.' || lower(app.setting_text('wl_root_domain')) h from app.sub_site s join public.cleanguys_fleets f on f.id = s.fleet_id
     where s.status = 'live' and f.status = 'active' and app.setting_bool('wl_on', true) and app.setting_text('wl_root_domain') <> ''
    union all
    select s.custom_domain from app.sub_site s join public.cleanguys_fleets f on f.id = s.fleet_id
     where s.status = 'live' and f.status = 'active' and app.setting_bool('wl_on', true) and app.wl_domain_live(s)) x $$;

-- each partner email is sent from its own address on its free subdomain (the platform's verified domain covers subdomains)
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure, $old$'origin', app.wl_origin(s), 'email', s.email, 'phone', coalesce(s.phone, ''),$old$,
  $new$'origin', app.wl_origin(s), 'from', 'no-reply@' || s.slug || '.' || app.setting_text('wl_root_domain'), 'email', s.email, 'phone', coalesce(s.phone, ''),$new$);
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure, $old$'wl_from', app.setting_text('wl_email_from_address'),$old$, $new$$new$);

-- ------------------------------------------------------------------ the company's portal
create or replace function app.wl_site_get(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); s app.sub_site;
begin
  select * into s from app.sub_site where fleet_id = f.id;
  return jsonb_build_object('on', app.setting_bool('wl_on', true), 'company_status', f.status, 'root', nullif(app.setting_text('wl_root_domain'), ''), 'fee_pct', app.wl_fee_bps(f.id) / 100.0,
    'site', case when s.fleet_id is null then null else jsonb_build_object('slug', s.slug, 'brand_name', s.brand_name, 'tagline', s.tagline, 'about', s.about,
      'color', s.color, 'logo_key', s.logo_key, 'phone', s.phone, 'email', s.email, 'status', s.status, 'paused_reason', s.paused_reason, 'origin', app.wl_origin(s),
      'free_origin', 'https://' || s.slug || '.' || nullif(app.setting_text('wl_root_domain'), ''), 'live_at', s.live_at,
      'domain', jsonb_build_object('name', s.custom_domain, 'verified', s.domain_verified_at is not null, 'status', s.domain_sub_status, 'live', app.wl_domain_live(s),
        'period_end', s.domain_period_end, 'grace_until', s.domain_grace_until, 'target', s.slug || '.' || nullif(app.setting_text('wl_root_domain'), ''))) end,
    'domain_price_cents', app.setting_int('wl_domain_price_cents', 1500), 'domain_grace_days', app.setting_int('wl_domain_grace_days', 7),
    'services', (select coalesce(jsonb_agg(jsonb_build_object('slug', v.slug, 'name', v.name, 'floor_cents', v.wl_floor_cents,
        'from_cents', (select from_cents from app.sub_price x where x.fleet_id = f.id and x.service_slug = v.slug)) order by v.sort), '[]'::jsonb)
      from app.service v where v.active and v.slug = any (coalesce(f.services, '{}'))),
    'leads', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'number', l.number, 'name', l.name, 'service', (select name from app.service where slug = l.service_slug), 'city', l.city,
        'status', l.status, 'created_at', l.created_at, 'quote', (select jsonb_build_object('number', q.number, 'status', q.status, 'total_cents', q.total_cents) from public.cleanguys_quotes q where q.id = l.quote_id)) order by l.created_at desc), '[]'::jsonb)
      from (select * from app.sub_lead where fleet_id = f.id order by created_at desc limit 100) l));
end $$;

-- Save the site: brand, colour, free address, prices. Its own domain is a separate step (wl_domain_set). Every price is at or above the floor.
create or replace function app.wl_site_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  f public.cleanguys_fleets := app.sub_of(p); s app.sub_site; x jsonb; v_cents integer; v_service app.service;
  v_slug text := lower(btrim(coalesce(p ->> 'slug', '')));
  v_color text := lower(btrim(coalesce(p ->> 'color', '')));
  v_missing text[] := '{}';
begin
  if not app.setting_bool('wl_on', true) then raise exception 'Partner sites are switched off right now.' using errcode = 'P0001'; end if;
  if f.status not in ('active', 'paused') then raise exception 'Your site opens once your onboarding is done.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'brand_name', ''))) < 2 then raise exception 'Write the name your clients know you by.' using errcode = 'P0001'; end if;
  if not app.wl_name_ok(p ->> 'brand_name') or not app.wl_name_ok(v_slug) or not app.wl_name_ok(p ->> 'tagline') or not app.wl_name_ok(p ->> 'about') then
    raise exception 'Use your own company''s name: the platform''s name cannot appear on your site.' using errcode = 'P0001';
  end if;
  if v_slug !~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$' then raise exception 'Write the site name in small letters, numbers and dashes, like your-company.' using errcode = 'P0001'; end if;
  if v_slug in ('www', 'api', 'app', 'admin', 'mail', 'email', 'smtp', 'staff', 'sites', 'site', 'partner', 'partners', 'status', 'help', 'support', 'billing', 'hub', 'auth', 'sso', 'cdn', 'static',
                'assets', 'dev', 'test', 'staging', 'blog', 'careers', 'ftp', 'ns1', 'ns2', 'autodiscover', 'secure', 'login', 'account', 'fleet', 'subcontractor') then
    raise exception 'That site name is reserved. Choose another.' using errcode = 'P0001';
  end if;
  if v_color !~ '^#[0-9a-f]{6}$' then raise exception 'Choose the main colour.' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p ->> 'phone', '')), '') is not null and app.phone_e164(p ->> 'phone') is null then raise exception 'That phone number does not look right. Include the area code.' using errcode = 'P0001'; end if;
  if coalesce(lower(btrim(p ->> 'email')), '') !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'Write the email your clients write to. Their replies go there.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.sub_site where slug = v_slug and fleet_id <> f.id) then raise exception 'That site name is taken. Choose another.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.sub_site where fleet_id = f.id and slug <> v_slug and status = 'live') then raise exception 'Take the site offline before you change its site name: clients use the old address.' using errcode = 'P0001'; end if;
  insert into app.sub_site (fleet_id, slug, brand_name, tagline, about, color, logo_key, phone, email)
  values (f.id, v_slug, left(btrim(p ->> 'brand_name'), 60), nullif(left(btrim(p ->> 'tagline'), 120), ''), nullif(left(btrim(p ->> 'about'), 1500), ''), v_color,
          case when coalesce(p ->> 'logo_key', '') ~ ('^site-logos/' || f.id::text || '/[a-z0-9/-]+\.(jpg|png)$') then p ->> 'logo_key' end, app.phone_e164(p ->> 'phone'), lower(btrim(p ->> 'email')))
  on conflict (fleet_id) do update set slug = excluded.slug, brand_name = excluded.brand_name, tagline = excluded.tagline, about = excluded.about,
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

create or replace function app.wl_site_publish(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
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
  if nullif(app.setting_text('wl_root_domain'), '') is null then raise exception 'Free site addresses are not open yet. You are told by email when they are.' using errcode = 'P0001'; end if;
  update app.sub_site set status = 'live', live_at = coalesce(live_at, now()), updated_at = now() where fleet_id = f.id returning * into s;
  perform app.sub_tell(f.id, 'subcontractor_site_live', 'Your site is live at ' || app.wl_origin(s), '/site', jsonb_build_object('site_url', app.wl_origin(s), 'brand', s.brand_name), 'live:' || to_char(now(), 'YYYYMMDDHH24MI'));
  insert into app.activity (kind, summary, url) values ('partner_site', f.name || ' put its site live at ' || app.wl_origin(s), '/admin/sites');
  perform app.live_bump(array['sites', 'activity', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'status', 'live', 'origin', app.wl_origin(s));
end $$;

-- ------------------------------------------------------------------ the own domain
-- Write (or clear) the domain. A changed domain must be proven again; the old one stops serving at once.
create function app.wl_domain_set(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); s app.sub_site; v_root text := lower(nullif(app.setting_text('wl_root_domain'), ''));
  v_domain text := nullif(lower(btrim(regexp_replace(coalesce(p ->> 'domain', ''), '^(https?://)?(www\.)?|/.*$', '', 'g'))), '');
begin
  select * into s from app.sub_site where fleet_id = f.id for update;
  if not found then raise exception 'Save your site first.' using errcode = 'P0001'; end if;
  if v_domain is not null then
    if v_domain !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' then raise exception 'That domain does not look right. Write it like yourcompany.ca.' using errcode = 'P0001'; end if;
    if not app.wl_name_ok(v_domain) then raise exception 'Use a domain of your own company: the platform''s name cannot appear on your site.' using errcode = 'P0001'; end if;
    if v_root is not null and (v_domain = v_root or v_domain like '%.' || v_root) then raise exception 'Your free address already works. Write a domain you own.' using errcode = 'P0001'; end if;
    if exists (select 1 from app.sub_site where custom_domain = v_domain and fleet_id <> f.id) then raise exception 'That domain is used by another site.' using errcode = 'P0001'; end if;
  end if;
  if v_domain is not distinct from s.custom_domain then return jsonb_build_object('ok', true, 'changed', false); end if;
  update app.sub_site set custom_domain = v_domain, domain_verified_at = null, updated_at = now() where fleet_id = f.id;
  perform app.live_bump(array['sites', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'changed', true);
end $$;

-- The server checked the domain's DNS record: it points at the site's free address.
create function app.wl_domain_verified(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p);
begin
  update app.sub_site set domain_verified_at = now(), updated_at = now() where fleet_id = f.id and custom_domain is not null and custom_domain = lower(p ->> 'domain');
  if not found then raise exception 'Write your domain first, then check it.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['sites', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true);
end $$;

-- What the server needs to start a subscription, or to cancel one.
create function app.wl_domain_context(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); s app.sub_site;
begin
  select * into s from app.sub_site where fleet_id = f.id;
  if not found then raise exception 'Save your site first.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'for', '') = 'subscribe' then
    if f.status <> 'active' then raise exception 'Your own domain can be added while your company is active.' using errcode = 'P0001'; end if;
    if s.custom_domain is null then raise exception 'Write your domain first.' using errcode = 'P0001'; end if;
    if s.domain_verified_at is null then raise exception 'Add the DNS record and check your domain first. You pay once it works.' using errcode = 'P0001'; end if;
    if s.domain_sub_status in ('active', 'canceling', 'past_due') then raise exception 'Your own domain is already on.' using errcode = 'P0001'; end if;
  end if;
  return jsonb_build_object('fleet_id', f.id, 'company', f.name, 'email', f.owner_email, 'slug', s.slug, 'domain', s.custom_domain, 'customer_id', s.domain_customer_id,
    'sub_id', s.domain_sub_id, 'status', s.domain_sub_status, 'price_cents', app.setting_int('wl_domain_price_cents', 1500));
end $$;
create function app.wl_domain_customer_set(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update app.sub_site set domain_customer_id = p ->> 'customer_id', updated_at = now() where fleet_id = (p ->> 'fleet_id')::uuid and domain_customer_id is null;
  return jsonb_build_object('ok', true);
end $$;

-- A subscription event from the payment provider (signature already verified): one row of state, with notices on a change.
create function app.wl_domain_event(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s app.sub_site; v_sub text := nullif(p ->> 'sub_id', ''); v_stripe text := lower(coalesce(p ->> 'status', '')); v_old text; v_new text;
  v_end timestamptz := nullif(p ->> 'period_end', '')::timestamptz; v_grace_days integer := greatest(app.setting_int('wl_domain_grace_days', 7), 0);
  v_deleted boolean := coalesce((p ->> 'deleted')::boolean, false); v_until timestamptz; v_free text;
  d text := 'FMMonth FMDD, YYYY';
begin
  if v_sub is null then return jsonb_build_object('ok', true, 'ignored', true); end if;
  select * into s from app.sub_site where domain_sub_id = v_sub for update;
  if not found and coalesce(p ->> 'fleet_id', '') ~ '^[0-9a-f-]{36}$' then
    select * into s from app.sub_site where fleet_id = (p ->> 'fleet_id')::uuid for update;
    -- a second subscription for a company that already has a live one is not ours to apply
    if found and s.domain_sub_id is not null and s.domain_sub_id <> v_sub and s.domain_sub_status in ('active', 'canceling', 'past_due') then return jsonb_build_object('ok', true, 'ignored', true); end if;
  end if;
  if not found then return jsonb_build_object('ok', true, 'ignored', true); end if;
  v_old := s.domain_sub_status;
  -- an ended subscription stays ended: a late event about it changes nothing
  if v_old = 'ended' and s.domain_sub_id = v_sub then return jsonb_build_object('ok', true, 'ignored', true); end if;
  v_new := case when v_deleted or v_stripe = 'canceled' then 'ended'
                when v_stripe in ('past_due', 'unpaid') then 'past_due'
                when v_stripe in ('active', 'trialing') then case when coalesce((p ->> 'cancel_at_period_end')::boolean, false) then 'canceling' else 'active' end
                else null end;
  if v_new is null then return jsonb_build_object('ok', true, 'ignored', true); end if;
  v_until := case when v_new = 'past_due' then coalesce(case when v_old = 'past_due' then s.domain_grace_until end, now() + make_interval(days => v_grace_days)) end;
  update app.sub_site set domain_sub_status = v_new, domain_sub_id = v_sub, domain_customer_id = coalesce(nullif(p ->> 'customer', ''), domain_customer_id),
    domain_period_end = coalesce(v_end, domain_period_end), domain_grace_until = v_until, domain_warned_at = case when v_new = 'past_due' then domain_warned_at end, updated_at = now()
   where fleet_id = s.fleet_id returning * into s;
  v_free := 'https://' || s.slug || '.' || app.setting_text('wl_root_domain');
  if v_new = 'active' and v_old is distinct from 'active' then
    perform app.sub_tell(s.fleet_id, 'subcontractor_domain_on', case when v_old = 'past_due' then 'Payment received: your own domain stays on' else 'Your own domain is on: ' || s.custom_domain end, '/site',
      jsonb_build_object('domain', s.custom_domain, 'site_url', app.wl_origin(s), 'resumed', v_old = 'past_due'), 'on:' || v_sub || ':' || to_char(now(), 'YYYYMMDDHH24MISS'));
  elsif v_new = 'canceling' and v_old is distinct from 'canceling' then
    perform app.sub_tell(s.fleet_id, 'subcontractor_domain_ending', 'Your own domain stays on until ' || to_char(s.domain_period_end at time zone 'America/Toronto', d), '/site',
      jsonb_build_object('domain', s.custom_domain, 'date', to_char(s.domain_period_end at time zone 'America/Toronto', d), 'site_url', v_free), 'ending:' || v_sub);
  elsif v_new = 'past_due' and v_old is distinct from 'past_due' then
    perform app.sub_tell(s.fleet_id, 'subcontractor_domain_payment_failed', 'Your own domain payment failed: update your card by ' || to_char(v_until at time zone 'America/Toronto', d), '/site',
      jsonb_build_object('domain', s.custom_domain, 'date', to_char(v_until at time zone 'America/Toronto', d), 'site_url', v_free), 'failed:' || v_sub || ':' || to_char(v_until, 'YYYYMMDD'));
  elsif v_new = 'ended' and v_old is distinct from 'ended' then
    perform app.sub_tell(s.fleet_id, 'subcontractor_domain_ended', 'Your site is back on its free address ' || replace(v_free, 'https://', ''), '/site',
      jsonb_build_object('domain', s.custom_domain, 'site_url', v_free), 'ended:' || v_sub);
    insert into app.activity (kind, summary, url) values ('partner_site', 'Own domain ended for ' || s.brand_name || ': back on its free address', '/admin/sites');
  end if;
  perform app.live_bump(array['sites', 'activity', 'sub:' || s.fleet_id::text]);
  return jsonb_build_object('ok', true, 'status', v_new);
end $$;

-- The minute tick: a failed payment past its grace, or a cancelled month that ran out, ends the add-on. A reminder goes
-- out two days before the grace ends. The answer lists the provider subscriptions still to be cancelled (a failed payment).
create function app.job_wl_domains() returns jsonb language plpgsql security definer set search_path = '' as $$
declare r app.sub_site; v_cancel jsonb := '[]'::jsonb; v_ended integer := 0; v_free text; d text := 'FMMonth FMDD, YYYY';
begin
  for r in select * from app.sub_site where domain_sub_status = 'past_due' and domain_grace_until <= now() + interval '2 days' and domain_grace_until > now() and domain_warned_at is null for update loop
    update app.sub_site set domain_warned_at = now() where fleet_id = r.fleet_id;
    perform app.sub_tell(r.fleet_id, 'subcontractor_domain_payment_failed', 'Last days for your own domain: update your card by ' || to_char(r.domain_grace_until at time zone 'America/Toronto', d), '/site',
      jsonb_build_object('domain', r.custom_domain, 'date', to_char(r.domain_grace_until at time zone 'America/Toronto', d), 'site_url', 'https://' || r.slug || '.' || app.setting_text('wl_root_domain')), 'warn:' || r.domain_sub_id);
  end loop;
  for r in select * from app.sub_site where (domain_sub_status = 'past_due' and domain_grace_until <= now()) or (domain_sub_status = 'canceling' and domain_period_end <= now()) for update loop
    v_free := 'https://' || r.slug || '.' || app.setting_text('wl_root_domain');
    update app.sub_site set domain_sub_status = 'ended', updated_at = now() where fleet_id = r.fleet_id;
    if r.domain_sub_status = 'past_due' then v_cancel := v_cancel || to_jsonb(r.domain_sub_id); end if;
    perform app.sub_tell(r.fleet_id, 'subcontractor_domain_ended', 'Your site is back on its free address ' || replace(v_free, 'https://', ''), '/site',
      jsonb_build_object('domain', r.custom_domain, 'site_url', v_free), 'ended:' || r.domain_sub_id);
    insert into app.activity (kind, summary, url) values ('partner_site', 'Own domain ended for ' || r.brand_name || ': back on its free address', '/admin/sites');
    perform app.live_bump(array['sites', 'activity', 'sub:' || r.fleet_id::text]);
    v_ended := v_ended + 1;
  end loop;
  return jsonb_build_object('ended', v_ended, 'cancel', v_cancel);
end $$;

-- ------------------------------------------------------------------ Admin list
select pg_temp.patch_fn('app.wl_sites_list(jsonb)'::regprocedure, $old$'root', app.setting_text('wl_root_domain'), 'sender', app.setting_text('wl_email_from_address'),$old$,
  $new$'root', app.setting_text('wl_root_domain'), 'domain_price_cents', app.setting_int('wl_domain_price_cents', 1500), 'grace_days', app.setting_int('wl_domain_grace_days', 7),$new$);
select pg_temp.patch_fn('app.wl_sites_list(jsonb)'::regprocedure, $old$'origin', app.wl_origin(s), 'fee_bps', app.wl_fee_bps(s.fleet_id),$old$,
  $new$'origin', app.wl_origin(s), 'domain', s.custom_domain, 'domain_status', s.domain_sub_status, 'domain_live', app.wl_domain_live(s), 'domain_grace_until', s.domain_grace_until, 'fee_bps', app.wl_fee_bps(s.fleet_id),$new$);

-- ------------------------------------------------------------------ notices
insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('subcontractor_domain_on', 'crew', 'transactional', 'Your own domain is on', 'A company''s own-domain subscription starts, or a failed payment is put right.', false),
  ('subcontractor_domain_payment_failed', 'crew', 'transactional', 'Your own domain payment failed', 'The monthly own-domain payment fails, and again two days before the grace ends.', false),
  ('subcontractor_domain_ending', 'crew', 'transactional', 'Your own domain ends soon', 'A company cancels its own-domain subscription: it stays on to the end of the paid month.', false),
  ('subcontractor_domain_ended', 'crew', 'transactional', 'Your site is back on its free address', 'The own-domain subscription ended or its grace ran out.', false);

-- ------------------------------------------------------------------ entries
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'wl_tls_allowed' then return app.wl_tls_allowed(p);$old$,
  $new$    when 'wl_tls_allowed' then return app.wl_tls_allowed(p);
    when 'wl_domain_set' then return app.wl_domain_set(p);
    when 'wl_domain_verified' then return app.wl_domain_verified(p);
    when 'wl_domain_context' then return app.wl_domain_context(p);
    when 'wl_domain_customer_set' then return app.wl_domain_customer_set(p);
    when 'wl_domain_event' then return app.wl_domain_event(p);
    when 'job_wl_domains' then return app.job_wl_domains();$new$);

-- agreement version 2: the own-domain add-on (a company that signed version 1 is not asked again; the add-on's terms are shown where it is bought)
insert into app.agreement_version (kind, version, title, body, body_sha256) select 'subcontractor_agreement', 2, 'CleanGuys Subcontractor Agreement', b, app.sha256_hex(b) from (select
$body$# CleanGuys Subcontractor Agreement

## The parties
This agreement is between CleanGuys and {{company}} ("the Subcontractor"), represented by {{signer}}. The Subcontractor is an independent business, not an employee or agent of CleanGuys.

## The work
CleanGuys offers jobs through the subcontractor portal. The Subcontractor chooses which offers to accept. An accepted job is done on the agreed date, to the job details and the checklist, with before and after photos of every work area.

## Standards
- Arrive in the agreed window, or tell CleanGuys through the portal before it starts.
- Treat clients and their property with care. Report damage, access problems and extra work through the portal the same day.
- Never quote, invoice or take payment from a CleanGuys client directly, and never ask a client to book outside CleanGuys.

## Insurance and safety
The Subcontractor keeps commercial general liability insurance and a WSIB clearance (or a WSIB exemption where the law allows) for as long as it takes jobs, and uploads proof of each with its expiry date. When a document expires, offers stop until a new one is approved. The Subcontractor is responsible for the safety, training and equipment of its own workers.

## Payment
For each completed job, CleanGuys pays the payout shown on the offer, or for jobs from the Subcontractor's own partner site, the price before tax less the platform fee. Payouts are approved by CleanGuys and sent to the Subcontractor's payout account {{hold_days}} days after approval. A payout can be held while a client complaint about that job is open. The Subcontractor looks after its own taxes, including HST where it is registered.

## Partner site and own domain
The Subcontractor may run its own booking site in its own name. The site is free at its own address, a name under CleanGuys' domain. The Subcontractor may instead use a domain it owns for a monthly fee, which is charged to its card and shown before it subscribes. The domain works while the subscription is paid. If a payment fails, the domain stays on for a grace period, then the site goes back to its free address. Cancelling keeps the domain to the end of the paid month. Fees already paid are not refunded. The Subcontractor owns its domain and keeps it; CleanGuys never takes it over. Clients of the site are the Subcontractor's clients, and the site shows only the Subcontractor's name.

## Quality
CleanGuys may rate each job and record quality concerns. Repeated concerns can pause offers. A job not done to the checklist is put right by the Subcontractor at no charge.

## Ending the agreement
Either party may end this agreement with 14 days notice in writing. Accepted jobs are still completed or handed back in good time. Clauses on client contact, confidentiality and payment of completed jobs survive the end of the agreement.

## Privacy
Client details are used only to do the job and are never kept, shared or used for marketing.
$body$ as b) x;

-- every function made here stays off the browser roles and the service role (the three entries only)
do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f'
             and p.oid::regprocedure::text not in ('app.gsc_token()', 'app.gsc_token_set(text)') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 40, applied_at = now();
