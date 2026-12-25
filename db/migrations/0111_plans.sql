-- 0111 Free and Pro for partner sites, and a partner's own domain proven by its own TXT record (almash REQ-115, REQ-041).
--   1 the kit's plans.sql.tmpl (0.52.0), filled for CleanGuys: the subject is the fleet id of app.sub_site, the family is site
--   2 what a plan opens on a partner site: the own domain, no "Powered by" line, every service, the logo in its emails
--   3 the own domain: a TXT record with the company's own token; one company never takes or blocks another's domain
--   4 plan money in the books, the emails, the agreement, the server and Admin entries
-- Sites made before this migration keep what they had on the free plan: every service and no "Powered by" line. A domain that is
-- proven or paid already keeps working by its present columns.
-- The site reaches app only through public.server and public.door, so the template's grants to service_role are left out.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('wl_pro_on', 'true', 'partner_sites', 'Pro plan on sale', 'Companies can buy Pro for their partner site. Off: nobody can start it; a running plan goes on.', false),
  ('wl_free_services', '5', 'partner_sites', 'Services on a free partner site', 'How many services a partner site shows on the free plan. Pro shows all of them.', false);
update app.settings set label = 'Pro plan price per month (cents)', hint = 'What a company pays each month for Pro: its own domain, no Powered by line, every service, its logo in emails. A new price is for new subscriptions.' where key = 'wl_domain_price_cents';
update app.settings set label = 'Pro grace after a failed payment (days)', hint = 'How long Pro stays on after a card payment fails.' where key = 'wl_domain_grace_days';

-- ================================================================ 1 the kit's plans
-- alerts.sql.tmpl and payments.sql.tmpl. Grown from Ajar 0036 (monthly plans renewed from the card on file).
--
-- Who has a plan is a `subject` (the store, the company site, the owner, the staff member: the business's own uuid). Who pays is a
-- `party_id` of app.payment_customer. No row means the free plan. Every price, limit, grace day and retry is in ONE settings row,
-- app.plan_setting; a subject may hold one live plan per `family` (most brands use the one family `site`).
--
-- One period is never charged twice:
--   app.plan_charge holds one row per subscription and period (unique), with the amount fixed when it is made.
--   The provider's idempotency key is the charge row and its attempt. The attempt moves on ONLY after a refusal the payment ledger
--   (app.payment) shows or the bank names; an answer nobody saw (a crash, a time-out) is asked again with the SAME key.
--   A tick claims a subscription under a row lock with a 10 minute lease; before it charges, the ledger is read: money already
--   taken for that period settles it. A pay link open for the period is closed first.
--   A claim older than the lease holds nobody up: the owner can still stop the plan, and money that comes in after that goes back.
--   Money that arrives for a period that is already paid, or for a plan that ended, opens one staff To do to refund it.
--
-- CleanGuys' own: app.plan_config() (the price, the grace, the free limit and the switch are in Admin, Settings) and app.plan_tell(jsonb).

create table app.plan_setting (
  one        boolean primary key default true check (one),
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into app.plan_setting (value) values ($j${
  "on": true, "currency": "cad", "grace_days": 7, "retry_hours": [24, 72, 120], "warn_days": 2,
  "plans": [
    {"key": "free", "family": "site", "name": "Free", "blurb": "Your booking site on our address.", "price_cents": 0, "period": "month", "active": true,
     "features": [], "limits": {"services": 5}},
    {"key": "pro", "family": "site", "name": "Pro", "blurb": "Your booking site on your own address.", "price_cents": 1500, "period": "month", "active": true,
     "features": ["own_domain", "no_badge", "own_email_logo"], "limits": {"services": null}}
  ]
}$j$);
create sequence app.plan_charge_number start 1001;
revoke all on sequence app.plan_charge_number from public, anon, authenticated;

create table app.plan_subscription (
  id          uuid primary key default gen_random_uuid(),
  subject     uuid not null,
  family      text not null check (family ~ '^[a-z][a-z0-9_]{1,30}$'),
  plan        text not null check (plan ~ '^[a-z][a-z0-9_]{1,30}$'),
  source      text not null check (source in ('card', 'granted')),
  -- pending: the first payment is not in. active, past_due (a renewal failed, inside the grace). ended: back on free.
  status      text not null check (status in ('pending', 'active', 'past_due', 'ended')),
  party_id    uuid,
  email       text,
  name        text,
  price_cents bigint not null check (price_cents >= 0),
  currency    text not null default 'cad' check (currency ~ '^[a-z]{3}$'),
  period      text not null default 'month' check (period in ('month', 'year')),
  -- a period ends at anchor + (its number - anchor_no) months, so the 31st stays the 31st
  anchor      timestamptz,
  anchor_no   integer not null default 0,
  periods     integer not null default 0 check (periods >= 0),
  period_end  timestamptz,
  cancel_at_period_end boolean not null default false,
  failed_at   timestamptz,
  grace_until timestamptz,
  next_try_at timestamptz,
  claimed_at  timestamptz,
  granted_by  uuid,
  note        text check (length(note) <= 300),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  ended_at    timestamptz,
  end_reason  text check (end_reason in ('cancelled', 'unpaid', 'replaced', 'abandoned', 'grant_over', 'grant_removed', 'closed')),
  check (source <> 'card' or (party_id is not null and price_cents > 0)),
  check (status not in ('active', 'past_due') or source = 'granted' or (anchor is not null and period_end is not null)),
  check ((status = 'ended') = (ended_at is not null))
);
create unique index plan_subscription_live on app.plan_subscription (subject, family) where status in ('active', 'past_due');
create unique index plan_subscription_pending on app.plan_subscription (subject, family) where status = 'pending';
create index plan_subscription_due on app.plan_subscription (period_end) where status in ('active', 'past_due');
create index plan_subscription_subject on app.plan_subscription (subject, created_at desc);

create table app.plan_charge (
  id              uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references app.plan_subscription (id) on delete cascade,
  period_no       integer not null check (period_no >= 1),
  -- the receipt number, and the `reference` of the payment ledger
  number          text not null unique default 'PLAN-' || nextval('app.plan_charge_number'),
  amount_cents    bigint not null check (amount_cents > 0),
  status          text not null default 'open' check (status in ('open', 'paid', 'void')),
  attempt         integer not null default 1 check (attempt >= 1),
  period_start    timestamptz,
  period_end      timestamptz,
  payment_id      uuid unique references app.payment (id),
  paid_at         timestamptz,
  link_until      timestamptz,
  doubt_since     timestamptz,
  last_error      text,
  created_at      timestamptz not null default now(),
  unique (subscription_id, period_no),
  check ((status = 'paid') = (payment_id is not null))
);

-- What happened, once each (the dedupe key): the receipts, notices and staff To dos are sent from here in the same transaction.
create table app.plan_event (
  id              bigint generated always as identity primary key,
  at              timestamptz not null default now(),
  subscription_id uuid not null references app.plan_subscription (id) on delete cascade,
  kind            text not null,
  dedupe          text not null unique,
  data            jsonb not null default '{}'::jsonb
);
create index plan_event_subscription on app.plan_event (subscription_id, at desc);

-- ---------------------------------------------------------------- the settings row
-- The price, the grace days, the free limit and the switch come from Admin, Settings (section partner_sites); the row holds the rest.
create function app.plan_config() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select value || jsonb_build_object('on', app.setting_bool('wl_on', true) and app.setting_bool('wl_pro_on', true), 'grace_days', least(greatest(app.setting_int('wl_domain_grace_days', 7), 0), 99),
    'plans', (select jsonb_agg(case x ->> 'key'
        when 'pro' then x || jsonb_build_object('price_cents', greatest(app.setting_int('wl_domain_price_cents', 1500), 100))
        when 'free' then jsonb_set(x, '{limits,services}', to_jsonb(greatest(app.setting_int('wl_free_services', 5), 1))) else x end order by n)
      from jsonb_array_elements(value -> 'plans') with ordinality y (x, n)))
    from app.plan_setting where one $$;
create function app.plan_row(p_key text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select x from jsonb_array_elements(app.plan_config() -> 'plans') x where x ->> 'key' = p_key $$;
create function app.plan_free(p_family text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select x from jsonb_array_elements(app.plan_config() -> 'plans') x where x ->> 'family' = p_family and (x ->> 'price_cents')::bigint = 0 limit 1 $$;

-- Refuses a settings row the rules below could not run on, in plain words.
create function app.plan_config_check(v jsonb) returns void language plpgsql stable set search_path = app, pg_temp as $$
declare x jsonb; f text; keys text[]; n integer;
begin
  if jsonb_typeof(v -> 'on') is distinct from 'boolean' or coalesce(v ->> 'currency', '') <> 'cad' then raise exception 'Say if plans are on. The currency is cad: the card charge knows no other yet.' using errcode = '22023'; end if;
  if coalesce(v ->> 'grace_days', '') !~ '^[0-9]{1,2}$' or coalesce(v ->> 'warn_days', '') !~ '^[0-9]{1,2}$' then raise exception 'The grace days and the reminder days are whole numbers from 0 to 99.' using errcode = '22023'; end if;
  if jsonb_typeof(v -> 'retry_hours') is distinct from 'array' or jsonb_array_length(v -> 'retry_hours') > 10
     or exists (select 1 from jsonb_array_elements_text(v -> 'retry_hours') h where h !~ '^[1-9][0-9]{0,2}$') then raise exception 'The retry hours are a list of whole hours, like 24, 72, 120.' using errcode = '22023'; end if;
  if jsonb_typeof(v -> 'plans') is distinct from 'array' then raise exception 'Add at least one free plan.' using errcode = '22023'; end if;
  for x in select * from jsonb_array_elements(v -> 'plans') loop
    if coalesce(x ->> 'key', '') !~ '^[a-z][a-z0-9_]{1,30}$' or coalesce(x ->> 'family', '') !~ '^[a-z][a-z0-9_]{1,30}$' then raise exception 'A plan needs a key and a family in small letters.' using errcode = '22023'; end if;
    if length(coalesce(x ->> 'name', '')) not between 1 and 40 or length(coalesce(x ->> 'blurb', '')) > 200 then raise exception 'A plan name is 1 to 40 letters and its line at most 200.' using errcode = '22023'; end if;
    if coalesce(x ->> 'price_cents', '') !~ '^[0-9]{1,8}$' or coalesce(x ->> 'period', '') not in ('month', 'year') then raise exception '%: the price is whole cents, for a month or a year.', x ->> 'name' using errcode = '22023'; end if;
    if jsonb_typeof(x -> 'active') is distinct from 'boolean' or jsonb_typeof(x -> 'features') is distinct from 'array' or jsonb_typeof(x -> 'limits') is distinct from 'object' then
      raise exception '%: say if it is on sale, its features and its limits.', x ->> 'name' using errcode = '22023'; end if;
    if exists (select 1 from jsonb_each_text(x -> 'limits') l where l.value is not null and l.value !~ '^[0-9]{1,7}$') then raise exception '%: a limit is a whole number, or empty for no limit.', x ->> 'name' using errcode = '22023'; end if;
  end loop;
  if (select count(distinct y ->> 'key') from jsonb_array_elements(v -> 'plans') y) <> jsonb_array_length(v -> 'plans') then raise exception 'Two plans have the same key.' using errcode = '22023'; end if;
  if jsonb_array_length(v -> 'plans') = 0 then raise exception 'Add at least one free plan.' using errcode = '22023'; end if;
  for f in select distinct y ->> 'family' from jsonb_array_elements(v -> 'plans') y loop
    select count(*) into n from jsonb_array_elements(v -> 'plans') y where y ->> 'family' = f and (y ->> 'price_cents')::bigint = 0;
    if n <> 1 then raise exception 'Each family of plans has exactly one free plan (%).', f using errcode = '22023'; end if;
    -- a limit left out of one plan would read as "no limit" by accident
    select array_agg(distinct k) into keys from jsonb_array_elements(v -> 'plans') y, jsonb_object_keys(y -> 'limits') k where y ->> 'family' = f;
    if exists (select 1 from jsonb_array_elements(v -> 'plans') y where y ->> 'family' = f and not (y -> 'limits') ?& coalesce(keys, '{}')) then
      raise exception 'Every plan of a family names the same limits (empty for no limit).' using errcode = '22023'; end if;
  end loop;
end $$;

create function app.plan_need_admin(p_staff uuid) returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff s where s.id = p_staff and s.active and s.suspended_at is null and coalesce((s.role = 'admin' or s.owner), false)) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
end $$;

-- Admin saves the settings row. A new price is for new subscriptions; a running one keeps the price it was bought at.
create function app.plan_settings_set(p_staff uuid, p_value jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_gone text;
begin
  perform app.plan_need_admin(p_staff);
  perform app.plan_config_check(p_value);
  select string_agg(distinct s.plan, ', ') into v_gone from app.plan_subscription s where s.status <> 'ended'
    and not exists (select 1 from jsonb_array_elements(p_value -> 'plans') y where y ->> 'key' = s.plan and y ->> 'family' = s.family and (y ->> 'price_cents')::bigint > 0);
  if v_gone is not null then raise exception 'People are on this plan (%). Take it off sale instead of removing it.', v_gone using errcode = '22023'; end if;
  update app.plan_setting set value = p_value, updated_at = now(), updated_by = p_staff where one;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'plans.settings', 'plans', p_value);
  perform app.live_bump(array['plans']);
  return p_value;
end $$;

-- ---------------------------------------------------------------- what a subject has now
-- A renewal the tick has not reached yet keeps the plan on, but never longer than the grace days.
create function app.plan_is_live(s app.plan_subscription) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(case s.status
    when 'active' then s.period_end is null or s.period_end > now()
      or (s.source = 'card' and not s.cancel_at_period_end and s.period_end > now() - make_interval(days => (app.plan_config() ->> 'grace_days')::integer))
    when 'past_due' then s.grace_until > now() end, false) $$;
create function app.plan_of(p_subject uuid, p_family text default 'site') returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select app.plan_row(s.plan) from app.plan_subscription s where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due') and app.plan_is_live(s)), app.plan_free(p_family)) $$;

-- Does this subject's plan include the feature? A feature no plan names is a typing mistake, so it raises and never answers.
create function app.plan_allows(p_subject uuid, p_feature text) returns boolean language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from jsonb_array_elements(app.plan_config() -> 'plans') x where x -> 'features' ? p_feature) then raise exception 'No plan has the feature %.', p_feature using errcode = '22023'; end if;
  return exists (select 1 from (select distinct x ->> 'family' as f from jsonb_array_elements(app.plan_config() -> 'plans') x) fam where app.plan_of(p_subject, fam.f) -> 'features' ? p_feature);
end $$;
-- The number this subject's plan allows; null means no limit.
create function app.plan_limit(p_subject uuid, p_key text) returns integer language plpgsql stable security definer set search_path = app, pg_temp as $$
declare f text;
begin
  select x ->> 'family' into f from jsonb_array_elements(app.plan_config() -> 'plans') x where x -> 'limits' ? p_key order by 1 limit 1;
  if f is null then raise exception 'No plan has the limit %.', p_key using errcode = '22023'; end if;
  return (app.plan_of(p_subject, f) -> 'limits' ->> p_key)::integer;
end $$;

-- ---------------------------------------------------------------- receipts and notices
-- The company is told in its portal and by email (app.sub_tell); money to give back or to look up is a Finance To do.
-- p: kind, subscription_id, subject, plan, plan_name, email, name, amount_cents, currency, period_end, and what the kind adds
-- (number, period_start, resumed, error, grace_until, reason, payment_id).
create function app.plan_tell(p jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare
  d text := 'FMMonth FMDD, YYYY'; k text := p ->> 'kind'; v_fleet uuid := (p ->> 'subject')::uuid; v_money text := app.money((p ->> 'amount_cents')::bigint); v_plan text := p ->> 'plan_name'; v_key text := p ->> 'dedupe'; x app.sub_site;
  v_end text := to_char((p ->> 'period_end')::timestamptz at time zone 'America/Toronto', d); v_grace text := to_char((p ->> 'grace_until')::timestamptz at time zone 'America/Toronto', d);
  v jsonb;
begin
  if k in ('refund_due', 'in_doubt') then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
    values (case when k = 'refund_due' then 'Refund ' || v_money || ': ' || (p ->> 'number') || ' was paid for a plan month that needed no payment' else 'Check ' || (p ->> 'number') || ' (' || v_money || ') at the card processor' end,
      case when k = 'refund_due' then 'A partner site company paid twice, or paid after its plan had ended. Refund it on the Payments page.' else 'The card processor gave no answer about this plan payment. Look it up there. If it was taken, it shows on the Payments page by itself; if not, close this.' end,
      1, 'plan:' || v_key, 'plan_payment', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, '/staff/payments');
    perform app.live_bump(array['todos']);
    return;
  end if;
  select * into x from app.sub_site where fleet_id = v_fleet;
  v := jsonb_strip_nulls(jsonb_build_object('plan', v_plan, 'amount', v_money, 'number', p ->> 'number', 'date', v_end, 'grace', v_grace, 'reason', p ->> 'error', 'included', case when k = 'granted' then 'yes' end,
    'last_days', case when k = 'last_days' then 'yes' end, 'domain', x.custom_domain, 'site_url', 'https://' || x.slug || '.' || app.setting_text('wl_root_domain')));
  if k in ('started', 'resumed', 'granted') then perform app.sub_tell(v_fleet, 'subcontractor_plan_on', case k when 'started' then v_plan || ' is on. Receipt ' || (p ->> 'number') when 'resumed' then v_plan || ' stays on' else v_plan || ' is included for you' end, '/site', v, v_key);
  elsif k = 'renewed' then perform app.sub_tell(v_fleet, 'subcontractor_plan_receipt', v_plan || ' renewed. Receipt ' || (p ->> 'number'), '/site', v, v_key);
  elsif k in ('payment_failed', 'last_days') then perform app.sub_tell(v_fleet, 'subcontractor_plan_payment_failed', case k when 'last_days' then 'Last days of ' || v_plan || ': pay by ' || v_grace else 'Your ' || v_plan || ' payment did not go through' end, '/site', v, v_key);
  elsif k = 'canceling' then perform app.sub_tell(v_fleet, 'subcontractor_plan_ending', v_plan || ' ends on ' || v_end, '/site', v, v_key);
  elsif k = 'ended' then perform app.sub_tell(v_fleet, 'subcontractor_plan_ended', 'Your site is on the free plan', '/site', v, v_key);
  else return; end if;
  insert into app.activity (kind, summary, url) values ('partner_site', v_plan || ' plan, ' || replace(k, '_', ' ') || ': ' || coalesce(x.brand_name, 'a company'), '/admin/sites');
  perform app.live_bump(array['sites', 'activity', 'sub:' || v_fleet::text]);
end $$;

create function app.plan_log(s app.plan_subscription, p_kind text, p_dedupe text, p_data jsonb default '{}'::jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  v := jsonb_build_object('kind', p_kind, 'dedupe', p_dedupe, 'subscription_id', s.id, 'subject', s.subject, 'plan', s.plan, 'plan_name', coalesce(app.plan_row(s.plan) ->> 'name', s.plan), 'email', s.email, 'name', s.name,
    'amount_cents', s.price_cents, 'currency', s.currency, 'period_end', s.period_end, 'grace_until', s.grace_until) || p_data;
  insert into app.plan_event (subscription_id, kind, dedupe, data) values (s.id, p_kind, p_dedupe, v) on conflict (dedupe) do nothing;
  if found then perform app.plan_tell(v); end if;
  perform app.live_bump(array['plans']);
end $$;

-- ---------------------------------------------------------------- the money
create function app.plan_end(p_id uuid, p_reason text) returns app.plan_subscription language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; v_open app.plan_charge;
begin
  select * into s from app.plan_subscription where id = p_id;
  -- a charge whose answer nobody saw: staff look it up with the provider, because no tick asks again
  for v_open in select * from app.plan_charge where subscription_id = p_id and status = 'open' and (doubt_since is not null or s.claimed_at is not null) loop
    perform app.plan_log(s, 'in_doubt', 'doubt:' || v_open.id, jsonb_build_object('number', v_open.number));
  end loop;
  update app.payment_request r set status = 'canceled' from app.plan_charge c where c.subscription_id = p_id and c.status = 'open' and r.reference = c.number and r.status = 'open';
  update app.plan_charge set status = 'void' where subscription_id = p_id and status = 'open';
  update app.plan_subscription set status = 'ended', ended_at = now(), end_reason = p_reason, claimed_at = null, next_try_at = null, updated_at = now() where id = p_id and status <> 'ended' returning * into s;
  return s;
end $$;

-- Settle a charge from the payment ledger: the one place that turns money into a paid period. Safe to call again.
-- Returns {paid, repeat, refund}. Lock order everywhere: the subscription, then its charge.
create function app.plan_settle(p_number text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; c app.plan_charge; y app.payment; o app.plan_subscription; x app.payment; v_first boolean; v_step interval;
begin
  select u.* into s from app.plan_subscription u join app.plan_charge k on k.subscription_id = u.id where k.number = p_number;
  if not found then return jsonb_build_object('paid', false, 'reason', 'unknown'); end if;
  -- a first payment can end another plan of the same owner: one at a time per owner, as in plan_start
  if s.periods = 0 then perform pg_advisory_xact_lock(hashtextextended('plan:' || s.subject || ':' || s.family, 0)); end if;
  select * into s from app.plan_subscription where id = s.id for update;
  select * into c from app.plan_charge where number = p_number for update;
  -- every payment beyond the one that paid the period goes back
  for x in select * from app.payment where reference = p_number and kind = 'charge' and status = 'succeeded' and refunded_cents = 0 and c.status = 'paid' and id <> c.payment_id loop
    perform app.plan_log(s, 'refund_due', 'refund:' || x.id, jsonb_build_object('number', c.number, 'payment_id', x.id, 'amount_cents', x.captured_cents));
  end loop;
  if c.status = 'paid' then return jsonb_build_object('paid', true, 'repeat', true); end if;
  select * into y from app.payment where reference = p_number and kind = 'charge' and status = 'succeeded' and refunded_cents = 0 and captured_cents >= c.amount_cents and currency = s.currency order by created_at limit 1;
  if y.id is null then return jsonb_build_object('paid', false, 'reason', 'not_paid'); end if;
  v_first := s.periods = 0;
  select * into o from app.plan_subscription where subject = s.subject and family = s.family and status in ('active', 'past_due') and id <> s.id for update;
  if s.status = 'ended' and (not v_first or o.id is not null or s.end_reason = 'closed') then
    -- the plan was over, or another one had taken its place, when this money came in
    perform app.plan_log(s, 'refund_due', 'refund:' || y.id, jsonb_build_object('number', c.number, 'payment_id', y.id, 'amount_cents', y.captured_cents));
    return jsonb_build_object('paid', false, 'reason', 'over', 'refund', true);
  end if;
  v_step := case s.period when 'year' then interval '1 year' else interval '1 month' end;
  if v_first then
    if o.id is not null then perform app.plan_end(o.id, 'replaced'); end if;
    update app.plan_subscription set status = 'active', ended_at = null, end_reason = null, anchor = now(), anchor_no = 0, periods = 1, period_end = now() + v_step, updated_at = now() where id = s.id returning * into s;
    update app.plan_charge set status = 'paid', payment_id = y.id, paid_at = now(), period_start = s.anchor, period_end = s.period_end, link_until = null where id = c.id returning * into c;
    perform app.plan_log(s, 'started', 'paid:' || c.id, jsonb_build_object('number', c.number, 'amount_cents', c.amount_cents, 'period_start', c.period_start));
  else
    -- a late payment pays the period that fell due: the days of grace were days of service
    update app.plan_charge set status = 'paid', payment_id = y.id, paid_at = now(), link_until = null, doubt_since = null where id = c.id returning * into c;
    update app.plan_subscription set status = 'active', periods = c.period_no, period_end = c.period_end, failed_at = null, grace_until = null, next_try_at = null, claimed_at = null, updated_at = now() where id = s.id returning * into s;
    perform app.plan_log(s, 'renewed', 'paid:' || c.id, jsonb_build_object('number', c.number, 'amount_cents', c.amount_cents, 'period_start', c.period_start, 'resumed', c.attempt > 1));
  end if;
  update app.payment_request set status = 'canceled' where reference = c.number and status = 'open';
  return jsonb_build_object('paid', true, 'plan', s.plan, 'period_end', s.period_end);
end $$;

-- Start a paid plan, or pay an overdue month with another card. p: subject, plan, party_id, email, name, token_sha256 (a pay link's).
-- The caller has checked that this person may buy for the subject. Answers what the pay link needs (kit/plans startPlanPurchase).
create function app.plan_start(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_plan jsonb := app.plan_row(p ->> 'plan'); v_subject uuid := (p ->> 'subject')::uuid; v_party uuid := (p ->> 'party_id')::uuid; v_email text := lower(nullif(btrim(p ->> 'email'), ''));
  s app.plan_subscription; n app.plan_subscription; c app.plan_charge; v_req uuid; v_until timestamptz := now() + interval '30 minutes';
begin
  if v_subject is null or v_party is null or coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'A plan needs its owner, its payer and a pay link.' using errcode = '22023'; end if;
  if v_plan is null or (v_plan ->> 'price_cents')::bigint = 0 then raise exception 'Choose a paid plan.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plan:' || v_subject || ':' || (v_plan ->> 'family'), 0));
  select * into s from app.plan_subscription where subject = v_subject and family = v_plan ->> 'family' and status in ('active', 'past_due') for update;
  if s.claimed_at > now() - interval '10 minutes' then raise exception 'A payment for your plan is being taken right now. Try again in a few minutes.' using errcode = 'P0001'; end if;
  if s.status = 'past_due' and s.plan = v_plan ->> 'key' then
    select * into c from app.plan_charge where subscription_id = s.id and status = 'open' for update;
    update app.plan_subscription set party_id = v_party, email = coalesce(v_email, email), name = coalesce(nullif(btrim(p ->> 'name'), ''), name), updated_at = now() where id = s.id;
  else
    if s.plan = v_plan ->> 'key' and (s.source = 'card' or app.plan_is_live(s)) then raise exception 'You are on this plan already.' using errcode = 'P0001'; end if;
    if not (app.plan_config() ->> 'on')::boolean or not (v_plan ->> 'active')::boolean then raise exception 'This plan is not on sale right now.' using errcode = 'P0001'; end if;
    select * into n from app.plan_subscription where subject = v_subject and family = v_plan ->> 'family' and status = 'pending' for update;
    if n.id is not null then
      select * into c from app.plan_charge where subscription_id = n.id;
      -- paid a moment ago, and only the answer was lost
      if (app.plan_settle(c.number) ->> 'paid')::boolean then return jsonb_build_object('paid', true); end if;
      if n.plan <> v_plan ->> 'key' or n.price_cents <> (v_plan ->> 'price_cents')::bigint or n.party_id <> v_party then perform app.plan_end(n.id, 'abandoned'); n := null; end if;
    end if;
    if n.id is null then
      insert into app.plan_subscription (subject, family, plan, source, status, party_id, email, name, price_cents, currency, period)
      values (v_subject, v_plan ->> 'family', v_plan ->> 'key', 'card', 'pending', v_party, v_email, nullif(btrim(p ->> 'name'), ''), (v_plan ->> 'price_cents')::bigint, app.plan_config() ->> 'currency', v_plan ->> 'period') returning * into n;
      insert into app.plan_charge (subscription_id, period_no, amount_cents) values (n.id, 1, n.price_cents) returning * into c;
    end if;
    s := n;
  end if;
  update app.payment_request set status = 'canceled' where reference = c.number and status = 'open';
  insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, reason, expires_at)
  values (p ->> 'token_sha256', c.number, v_party, 'charge', c.amount_cents, (v_plan ->> 'name') || ' plan, one ' || s.period, v_until) returning id into v_req;
  update app.plan_charge set link_until = v_until where id = c.id;
  return jsonb_build_object('paid', false, 'payreq_id', v_req, 'reference', c.number, 'amount_cents', c.amount_cents, 'currency', s.currency, 'title', (v_plan ->> 'name') || ' plan, one ' || s.period,
    'party', jsonb_build_object('id', v_party, 'email', v_email, 'name', p ->> 'name'), 'customer_id', (select customer_id from app.payment_customer where party_id = v_party));
end $$;

-- A refused renewal: past due inside the grace days, tried again on the schedule, told once.
create function app.plan_refused(p_charge uuid, p_error text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; c app.plan_charge; v_hours text;
begin
  update app.plan_charge set attempt = attempt + 1, doubt_since = null, last_error = left(p_error, 300) where id = p_charge and status = 'open' returning * into c;
  if c.id is null then return; end if;
  v_hours := app.plan_config() -> 'retry_hours' ->> (c.attempt - 2);
  update app.plan_subscription set status = 'past_due', failed_at = coalesce(failed_at, now()), claimed_at = null, updated_at = now(),
      grace_until = coalesce(grace_until, now() + make_interval(days => (app.plan_config() ->> 'grace_days')::integer)),
      next_try_at = case when v_hours is null then 'infinity'::timestamptz else coalesce(failed_at, now()) + make_interval(hours => v_hours::integer) end
    where id = c.subscription_id returning * into s;
  perform app.plan_log(s, 'payment_failed', 'failed:' || c.id, jsonb_build_object('number', c.number, 'amount_cents', c.amount_cents, 'error', left(p_error, 200)));
end $$;

-- The renewals to charge now, claimed for this caller (10 minutes). Two ticks at once never get the same one.
create function app.plan_renew_claim(p_limit integer default 50) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; c app.plan_charge; k app.payment_customer; v jsonb := '[]'::jsonb;
begin
  -- one row at a time until enough are claimed: a row that settles or is refused here moves on and never ends the run for the ones behind it
  while jsonb_array_length(v) < greatest(1, least(coalesce(p_limit, 50), 500)) loop
    select * into s from app.plan_subscription u where status in ('active', 'past_due') and source = 'card' and not cancel_at_period_end and period_end <= now()
             and (next_try_at is null or next_try_at <= now()) and (claimed_at is null or claimed_at < now() - interval '10 minutes')
             -- not while the person is paying this period on a link
             and not exists (select 1 from app.plan_charge pc where pc.subscription_id = u.id and pc.status = 'open' and pc.link_until > now())
           order by period_end limit 1 for update skip locked;
    exit when not found;
    -- the tick was away for longer than the grace days, so the plan was off: the new period starts today, missed months are never charged
    if s.status = 'active' and not app.plan_is_live(s) and not exists (select 1 from app.plan_charge where subscription_id = s.id and period_no = s.periods + 1) then
      update app.plan_subscription set anchor = now(), anchor_no = periods, period_end = now() where id = s.id returning * into s;
    end if;
    insert into app.plan_charge (subscription_id, period_no, amount_cents, period_start, period_end)
    values (s.id, s.periods + 1, s.price_cents, s.period_end, s.anchor + (s.periods + 1 - s.anchor_no) * case s.period when 'year' then interval '1 year' else interval '1 month' end)
    on conflict (subscription_id, period_no) do nothing;
    select * into c from app.plan_charge where subscription_id = s.id and period_no = s.periods + 1 for update;
    continue when (app.plan_settle(c.number) ->> 'paid')::boolean;
    update app.payment_request set status = 'canceled' where reference = c.number and status = 'open';
    select * into k from app.payment_customer where party_id = s.party_id and method_id is not null;
    if k.party_id is null then perform app.plan_refused(c.id, 'There is no card on file.'); continue; end if;
    update app.plan_subscription set claimed_at = now(), updated_at = now() where id = s.id;
    v := v || jsonb_build_object('charge_id', c.id, 'attempt', c.attempt, 'charge_key', 'plan:' || c.id || ':' || c.attempt, 'reference', c.number, 'amount_cents', c.amount_cents, 'currency', s.currency, 'party_id', s.party_id,
      'customer_id', k.customer_id, 'method_id', k.method_id, 'title', coalesce(app.plan_row(s.plan) ->> 'name', s.plan) || ' plan, one ' || s.period);
  end loop;
  return v;
end $$;

-- What the charge came to. p: charge_id, attempt, reason, error. The ledger decides, not the caller: money there pays the period;
-- a refusal the ledger shows (or a reason only a bank gives) is a refusal; anything else is unknown and is asked again with the same key.
create function app.plan_renew_result(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; c app.plan_charge; v jsonb;
begin
  select u.* into s from app.plan_subscription u join app.plan_charge k on k.subscription_id = u.id where k.id = (p ->> 'charge_id')::uuid for update of u;
  select * into c from app.plan_charge where id = (p ->> 'charge_id')::uuid for update;
  if c.id is null then raise exception 'There is no such plan payment.' using errcode = 'P0002'; end if;
  v := app.plan_settle(c.number);
  if (v ->> 'paid')::boolean or (v ->> 'refund')::boolean then return v || jsonb_build_object('result', case when (v ->> 'paid')::boolean then 'paid' else 'refund' end); end if;
  if c.status <> 'open' or c.attempt <> (p ->> 'attempt')::integer or s.claimed_at is null then return jsonb_build_object('result', 'stale'); end if;
  if coalesce(p ->> 'reason', '') in ('authentication_required', 'card_declined', 'expired_card', 'insufficient_funds', 'incorrect_cvc', 'no_saved_card')
     or exists (select 1 from app.payment y where y.reference = c.number and y.status in ('failed', 'canceled') and y.updated_at >= s.claimed_at) then
    perform app.plan_refused(c.id, coalesce(nullif(p ->> 'error', ''), 'The card was declined.'));
    return jsonb_build_object('result', 'refused');
  end if;
  update app.plan_charge set doubt_since = coalesce(doubt_since, now()), last_error = left(p ->> 'error', 300) where id = c.id;
  return jsonb_build_object('result', 'unknown');
end $$;

-- The tick, before the renewals: first payments whose answer was lost, plans that end, reminders, money to give back.
create function app.plan_sweep() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; r record; v_ended integer := 0; v_settled integer := 0;
begin
  for r in select distinct c.number from app.plan_charge c join app.payment y on y.reference = c.number and y.kind = 'charge' and y.status = 'succeeded' and y.refunded_cents = 0
            where c.created_at > now() - interval '90 days' and y.id is distinct from c.payment_id and not exists (select 1 from app.plan_event e where e.dedupe = 'refund:' || y.id) order by c.number loop
    if (app.plan_settle(r.number) ->> 'paid')::boolean then v_settled := v_settled + 1; end if;
  end loop;
  for s in select * from app.plan_subscription where status = 'past_due' and (claimed_at is null or claimed_at < now() - interval '10 minutes') and grace_until > now() and grace_until <= now() + make_interval(days => (app.plan_config() ->> 'warn_days')::integer) for update skip locked loop
    perform app.plan_log(s, 'last_days', 'last:' || s.id || ':' || s.periods);
  end loop;
  for s in select * from app.plan_subscription u where (claimed_at is null or claimed_at < now() - interval '10 minutes')
             and ((status = 'active' and period_end <= now() and (cancel_at_period_end or source = 'granted')) or (status = 'past_due' and grace_until <= now())
               -- the provider never answered about this charge in all the grace days: it is not asked again
               or (status = 'active' and source = 'card' and not app.plan_is_live(u) and exists (select 1 from app.plan_charge pc where pc.subscription_id = u.id and pc.status = 'open' and pc.doubt_since < now() - interval '1 day'))) for update skip locked loop
    -- somebody is on the pay page for the overdue month: they get an hour, however often the page is opened
    continue when s.grace_until > now() - interval '1 hour' and exists (select 1 from app.plan_charge where subscription_id = s.id and status = 'open' and link_until > now());
    s := app.plan_end(s.id, case when s.source = 'granted' then 'grant_over' when s.status = 'past_due' or not s.cancel_at_period_end then 'unpaid' else 'cancelled' end);
    perform app.plan_log(s, 'ended', 'ended:' || s.id, jsonb_build_object('reason', s.end_reason));
    v_ended := v_ended + 1;
  end loop;
  for s in select * from app.plan_subscription where status = 'pending' and updated_at < now() - interval '3 days' for update skip locked loop perform app.plan_end(s.id, 'abandoned'); end loop;
  for r in select u as sub, c.number, c.id from app.plan_charge c join app.plan_subscription u on u.id = c.subscription_id where c.status = 'open' and c.doubt_since < now() - interval '1 day' loop
    perform app.plan_log(r.sub, 'in_doubt', 'doubt:' || r.id, jsonb_build_object('number', r.number));
  end loop;
  return jsonb_build_object('ended', v_ended, 'settled', v_settled);
end $$;

-- ---------------------------------------------------------------- the owner of the plan
-- Stop at the end of the paid period; an overdue plan, or p_now (the account closes), stops at once.
create function app.plan_cancel(p_subject uuid, p_family text default 'site', p_now boolean default false) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription;
begin
  perform pg_advisory_xact_lock(hashtextextended('plan:' || p_subject || ':' || p_family, 0));
  if p_now then perform app.plan_end(u.id, 'closed') from app.plan_subscription u where u.subject = p_subject and u.family = p_family and u.status = 'pending'; end if;
  select * into s from app.plan_subscription where subject = p_subject and family = p_family and status in ('active', 'past_due') for update;
  if s.id is null and p_now then return jsonb_build_object('ok', true, 'status', 'ended'); end if;
  if s.id is null then raise exception 'There is no paid plan to stop.' using errcode = 'P0001'; end if;
  if s.claimed_at > now() - interval '10 minutes' then raise exception 'A payment for your plan is being taken right now. Try again in a few minutes.' using errcode = 'P0001'; end if;
  if s.source = 'granted' and not p_now then raise exception 'This plan was included for you, so there is nothing to stop.' using errcode = 'P0001'; end if;
  if s.status = 'past_due' or p_now then
    s := app.plan_end(s.id, case when p_now then 'closed' else 'cancelled' end);
    perform app.plan_log(s, 'ended', 'ended:' || s.id, jsonb_build_object('reason', s.end_reason));
  elsif not s.cancel_at_period_end then
    update app.plan_subscription set cancel_at_period_end = true, updated_at = now() where id = s.id returning * into s;
    perform app.plan_log(s, 'canceling', 'canceling:' || s.id || ':' || extract(epoch from now()));
  end if;
  return jsonb_build_object('ok', true, 'status', s.status, 'period_end', s.period_end);
end $$;
create function app.plan_resume(p_subject uuid, p_family text default 'site') returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription;
begin
  update app.plan_subscription set cancel_at_period_end = false, updated_at = now()
   where subject = p_subject and family = p_family and status = 'active' and source = 'card' and cancel_at_period_end and period_end > now() returning * into s;
  if s.id is null then raise exception 'That plan is over. Choose it again to turn it back on.' using errcode = 'P0001'; end if;
  perform app.plan_log(s, 'resumed', 'resumed:' || s.id || ':' || extract(epoch from now()));
  return jsonb_build_object('ok', true, 'period_end', s.period_end);
end $$;

-- ---------------------------------------------------------------- Admin: include a plan at no charge, or take it back
-- p: subject, plan, until (a date, empty: no end), email, name, note
create function app.plan_grant(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_plan jsonb := app.plan_row(p ->> 'plan'); v_subject uuid := (p ->> 'subject')::uuid; v_until timestamptz; s app.plan_subscription; n app.plan_subscription;
begin
  perform app.plan_need_admin(p_staff);
  if v_subject is null or v_plan is null or (v_plan ->> 'price_cents')::bigint = 0 then raise exception 'Choose who gets it and a paid plan.' using errcode = '22023'; end if;
  if nullif(p ->> 'until', '') is not null then v_until := ((p ->> 'until')::date + 1)::timestamp at time zone 'America/Toronto'; end if;
  if v_until <= now() then raise exception 'Choose an end date from today on, or leave it empty.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plan:' || v_subject || ':' || (v_plan ->> 'family'), 0));
  select * into s from app.plan_subscription where subject = v_subject and family = v_plan ->> 'family' and status in ('active', 'past_due') for update;
  if s.claimed_at > now() - interval '10 minutes' then raise exception 'A payment for this plan is being taken right now. Try again in a few minutes.' using errcode = '22023'; end if;
  -- a pay link still open for this owner closes: paid after all, the money goes back
  perform app.plan_end(u.id, 'replaced') from app.plan_subscription u where u.subject = v_subject and u.family = v_plan ->> 'family' and u.status = 'pending';
  if s.id is not null then perform app.plan_end(s.id, 'replaced'); end if;
  insert into app.plan_subscription (subject, family, plan, source, status, email, name, price_cents, currency, period, anchor, period_end, granted_by, note)
  values (v_subject, v_plan ->> 'family', v_plan ->> 'key', 'granted', 'active', coalesce(lower(nullif(btrim(p ->> 'email'), '')), s.email), coalesce(nullif(btrim(p ->> 'name'), ''), s.name), 0, app.plan_config() ->> 'currency', v_plan ->> 'period',
    now(), v_until, p_staff, left(p ->> 'note', 300)) returning * into n;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'plan.grant', v_subject::text, jsonb_build_object('plan', n.plan, 'until', v_until, 'replaced', s.id));
  perform app.plan_log(n, 'granted', 'granted:' || n.id);
  return jsonb_build_object('ok', true, 'id', n.id, 'until', v_until);
end $$;
create function app.plan_grant_end(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription;
begin
  perform app.plan_need_admin(p_staff);
  select * into s from app.plan_subscription where subject = (p ->> 'subject')::uuid and family = coalesce(nullif(p ->> 'family', ''), 'site') and status = 'active' and source = 'granted' for update;
  if s.id is null then raise exception 'No included plan was found.' using errcode = '22023'; end if;
  s := app.plan_end(s.id, 'grant_removed');
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'plan.grant_end', s.subject::text, jsonb_build_object('plan', s.plan));
  perform app.plan_log(s, 'ended', 'ended:' || s.id, jsonb_build_object('reason', s.end_reason));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- what the screens read
create function app.plan_view(p_subject uuid, p_family text default 'site') returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('on', (app.plan_config() ->> 'on')::boolean, 'currency', app.plan_config() ->> 'currency', 'grace_days', (app.plan_config() ->> 'grace_days')::integer,
    'plans', (select coalesce(jsonb_agg(x order by (x ->> 'price_cents')::bigint), '[]'::jsonb) from jsonb_array_elements(app.plan_config() -> 'plans') x
               where x ->> 'family' = p_family and ((x ->> 'active')::boolean or x ->> 'key' = (select s.plan from app.plan_subscription s where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due')))),
    'current', app.plan_of(p_subject, p_family) ->> 'key',
    'subscription', (select jsonb_build_object('plan', plan, 'status', status, 'source', source, 'price_cents', price_cents, 'period', period, 'period_end', period_end, 'cancel_at_period_end', cancel_at_period_end,
        'grace_until', grace_until, 'paying', coalesce(claimed_at > now() - interval '10 minutes', false), 'live', app.plan_is_live(s)) from app.plan_subscription s where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due')),
    'card', (select jsonb_build_object('brand', k.card_brand, 'last4', k.card_last4) from app.plan_subscription s join app.payment_customer k on k.party_id = s.party_id
              where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due') and k.method_id is not null),
    'receipts', (select coalesce(jsonb_agg(jsonb_build_object('number', q.number, 'amount_cents', q.amount_cents, 'paid_at', q.paid_at, 'period_start', q.period_start, 'period_end', q.period_end) order by q.paid_at desc), '[]'::jsonb)
                   from (select c.* from app.plan_charge c join app.plan_subscription u on u.id = c.subscription_id where u.subject = p_subject and u.family = p_family and c.status = 'paid' order by c.paid_at desc limit 24) q)) $$;
-- Staff: everyone on a paid or included plan, newest first, and the monthly income.
create function app.plan_list(p jsonb default '{}'::jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('settings', app.plan_config(),
    'mrr_cents', (select coalesce(sum(case period when 'year' then price_cents / 12 else price_cents end), 0) from app.plan_subscription where status = 'active' and source = 'card' and not cancel_at_period_end),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'subject', q.subject, 'family', q.family, 'plan', q.plan, 'status', q.status, 'source', q.source, 'name', q.name, 'email', q.email, 'price_cents', q.price_cents, 'period', q.period,
        'period_end', q.period_end, 'cancel_at_period_end', q.cancel_at_period_end, 'grace_until', q.grace_until, 'note', q.note, 'created_at', q.created_at) order by q.created_at desc), '[]'::jsonb)
      from (select * from app.plan_subscription where status in ('active', 'past_due') order by created_at desc limit 500) q)) $$;

do $$
declare t text;
begin
  foreach t in array array['plan_setting', 'plan_subscription', 'plan_charge', 'plan_event'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

-- ================================================================ 2 what a plan opens on a partner site
alter table app.sub_site add column before_plans boolean not null default false,
  add column domain_token text not null default 'cleanguys-site-' || replace(gen_random_uuid()::text, '-', '');
comment on column app.sub_site.before_plans is 'The site keeps every service and no Powered by line on the free plan: it was made before 0111, or its company signed an agreement that promised them.';
update app.sub_site set before_plans = true where true;

-- the monthly own domain of 0040: a site that still has one keeps it until it ends
create function app.wl_old_plan_on(s app.sub_site) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(s.domain_sub_status = 'active'
    or (s.domain_sub_status = 'canceling' and s.domain_period_end > now())
    or (s.domain_sub_status = 'past_due' and s.domain_grace_until > now()), false) $$;
-- the one place that says if a site has a paid part: own_domain, no_badge, own_email_logo
create function app.wl_has(s app.sub_site, p_feature text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.wl_old_plan_on(s) or (p_feature = 'no_badge' and s.before_plans) or app.plan_allows(s.fleet_id, p_feature) $$;
-- how many services the site shows; null means all
create function app.wl_service_limit(s app.sub_site) returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when s.before_plans or app.wl_old_plan_on(s) then null else app.plan_limit(s.fleet_id, 'services') end $$;
-- the services the site shows and takes requests for, in the site's order: after a plan ends the first ones stay, the prices are kept
create function app.wl_services_shown(s app.sub_site) returns setof text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select v.slug from app.sub_price x join app.service v on v.slug = x.service_slug
   where x.fleet_id = s.fleet_id and v.active and v.wl_floor_cents is not null and x.from_cents >= v.wl_floor_cents
   order by v.sort, v.slug limit app.wl_service_limit(s) $$;

create or replace function app.wl_domain_live(s app.sub_site) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select s.custom_domain is not null and s.domain_verified_at is not null and app.wl_has(s, 'own_domain') $$;

select pg_temp.patch_fn('app.wl_site_public(jsonb)'::regprocedure, $old$from app.sub_price x join app.service v on v.slug = x.service_slug where x.fleet_id = s.fleet_id and v.active and v.wl_floor_cents is not null and x.from_cents >= v.wl_floor_cents)$old$,
  $new$from app.sub_price x join app.service v on v.slug = x.service_slug where x.fleet_id = s.fleet_id and v.slug in (select app.wl_services_shown(s))), 'badge', not app.wl_has(s, 'no_badge')$new$);
select pg_temp.patch_fn('app.wl_request(jsonb)'::regprocedure, $old$if not exists (select 1 from app.sub_price x join app.service v on v.slug = x.service_slug where x.fleet_id = s.fleet_id and x.service_slug = p ->> 'service' and v.active and v.wl_floor_cents is not null) then$old$,
  $new$if not exists (select 1 from app.wl_services_shown(s) x where x = p ->> 'service') then$new$);
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure, $old$'phone', coalesce(s.phone, ''),$old$, $new$'phone', coalesce(s.phone, ''), 'logo', s.logo_key is not null and app.wl_has(s, 'own_email_logo'),$new$);

-- saving: the free plan takes its number of services; a company that had more (its plan ended) may keep what it has, never add
select pg_temp.patch_fn('app.wl_site_save(jsonb)'::regprocedure, $old$  v_missing text[] := '{}';$old$, $new$  v_missing text[] := '{}'; v_had integer; v_now integer;$new$);
select pg_temp.patch_fn('app.wl_site_save(jsonb)'::regprocedure, $old$insert into app.sub_site (fleet_id, slug, brand_name, tagline, about, color, logo_key, phone, email)$old$,
  $new$insert into app.sub_site (before_plans, fleet_id, slug, brand_name, tagline, about, color, logo_key, phone, email)$new$);
select pg_temp.patch_fn('app.wl_site_save(jsonb)'::regprocedure, $old$  values (f.id, v_slug,$old$,
  $new$  -- an agreement before version 3 promised a site with the company's name only
  values (exists (select 1 from app.sign_request q join app.agreement_version a on a.id = q.agreement_version_id where q.id = f.agreement_request_id and a.kind = 'subcontractor_agreement' and a.version < 3), f.id, v_slug,$new$);
select pg_temp.patch_fn('app.wl_site_save(jsonb)'::regprocedure, $old$  delete from app.sub_price where fleet_id = f.id;$old$, $new$  select count(*) into v_had from app.sub_price where fleet_id = f.id;
  delete from app.sub_price where fleet_id = f.id;$new$);
select pg_temp.patch_fn('app.wl_site_save(jsonb)'::regprocedure, $old$  end loop;
  perform app.live_bump(array['sites', 'sub:' || f.id::text]);$old$, $new$  end loop;
  select count(*) into v_now from app.sub_price where fleet_id = f.id;
  if app.wl_service_limit(s) is not null and v_now > greatest(app.wl_service_limit(s), v_had) then raise exception 'The free plan has % services on your site. Leave the other prices empty, or choose Pro for all of them.', app.wl_service_limit(s) using errcode = 'P0001'; end if;
  perform app.live_bump(array['sites', 'sub:' || f.id::text]);$new$);

-- ================================================================ 3 the own domain, proven by the company's own TXT record
-- A name somebody only wrote down blocks nobody; a proven one belongs to one site.
alter table app.sub_site drop constraint sub_site_custom_domain_key;
create unique index sub_site_custom_domain_proven on app.sub_site (custom_domain) where domain_verified_at is not null;
select pg_temp.patch_fn('app.wl_domain_set(jsonb)'::regprocedure, $old$where custom_domain = v_domain and fleet_id <> f.id)$old$, $new$where custom_domain = v_domain and fleet_id <> f.id and domain_verified_at is not null)$new$);
create or replace function app.wl_domain_verified(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f public.cleanguys_fleets := app.sub_of(p); s app.sub_site;
begin
  select * into s from app.sub_site where fleet_id = f.id for update;
  if s.custom_domain is null or s.custom_domain is distinct from lower(p ->> 'domain') then raise exception 'Write your domain first, then check it.' using errcode = 'P0001'; end if;
  -- the token read from the domain's TXT record must be this company's own
  if coalesce(p ->> 'token', '') <> s.domain_token then raise exception 'We do not see your TXT record yet. Add it at your domain provider, then check again.' using errcode = 'P0001'; end if;
  begin
    update app.sub_site set domain_verified_at = coalesce(domain_verified_at, now()), updated_at = now() where fleet_id = f.id;
  exception when unique_violation then raise exception 'That domain is used by another site.' using errcode = 'P0001';
  end;
  perform app.live_bump(array['sites', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true);
end $$;
create or replace function app.wl_domain_context(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f public.cleanguys_fleets := app.sub_of(p); s app.sub_site;
begin
  select * into s from app.sub_site where fleet_id = f.id;
  if not found then raise exception 'Save your site first.' using errcode = 'P0001'; end if;
  return jsonb_build_object('fleet_id', f.id, 'domain', s.custom_domain, 'token', s.domain_token, 'target', 'sites.' || nullif(app.setting_text('wl_root_domain'), ''), 'pro', app.wl_has(s, 'own_domain'), 'old_plan', app.wl_old_plan_on(s));
end $$;

-- ================================================================ 4 buying, stopping, and what the screens read
-- what the server needs to start a pay link (kit startPlanPurchase); the session decides the company, never the caller
create function app.wl_plan_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f public.cleanguys_fleets := app.sub_of(p); s app.sub_site;
begin
  select * into s from app.sub_site where fleet_id = f.id;
  if not found then raise exception 'Save your site first.' using errcode = 'P0001'; end if;
  if f.status <> 'active' then raise exception 'You can choose Pro while your company is active.' using errcode = 'P0001'; end if;
  -- the monthly own domain of 0040 already gives all of Pro: never pay twice
  if app.wl_old_plan_on(s) then raise exception 'Your own domain is already paid, and it includes all of Pro.' using errcode = 'P0001'; end if;
  return jsonb_build_object('subject', f.id, 'party', jsonb_build_object('id', f.id, 'email', f.owner_email, 'name', f.name));
end $$;
create function app.wl_plan_change(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f public.cleanguys_fleets := app.sub_of(p);
begin
  if p ->> 'do' = 'resume' then
    if f.status <> 'active' then raise exception 'You can choose Pro while your company is active.' using errcode = 'P0001'; end if;
    return app.plan_resume(f.id);
  end if;
  return app.plan_cancel(f.id);
end $$;
-- Admin: include Pro at no charge, or take it back. p: fleet_id, do (grant or end), until, note
create function app.wl_plan_admin(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.sub_site;
begin
  select * into s from app.sub_site where fleet_id = (p ->> 'fleet_id')::uuid;
  if not found then raise exception 'That site was not found.' using errcode = 'P0001'; end if;
  if p ->> 'do' = 'end' then return app.plan_grant_end(p_staff, jsonb_build_object('subject', s.fleet_id)); end if;
  if coalesce(p ->> 'until', '') !~ '^(\d{4}-\d{2}-\d{2})?$' then raise exception 'Choose an end date from today on, or leave it empty.' using errcode = 'P0001'; end if;
  return app.plan_grant(p_staff, jsonb_build_object('subject', s.fleet_id, 'plan', 'pro', 'until', p ->> 'until', 'note', p ->> 'note'));
end $$;

-- A company that is declined or suspended has no site, so its card is not charged again. It can choose Pro again later.
create function app.wl_plan_stop() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if exists (select 1 from app.plan_subscription where subject = new.id and status = 'past_due') then
    begin perform app.plan_cancel(new.id); exception when raise_exception then null; end;
  end if;
  update app.plan_subscription set cancel_at_period_end = true, updated_at = now() where subject = new.id and source = 'card' and status in ('active', 'past_due') and not cancel_at_period_end;
  return new;
end $$;
create trigger fleet_plan_stop after update of status on public.cleanguys_fleets for each row
  when (new.status in ('declined', 'suspended') and old.status is distinct from new.status) execute function app.wl_plan_stop();

select pg_temp.patch_fn('app.wl_site_get(jsonb)'::regprocedure, $old$declare f public.cleanguys_fleets := app.sub_of(p); s app.sub_site;$old$, $new$declare f public.cleanguys_fleets := app.sub_of(p); s app.sub_site; k jsonb := app.plan_view(f.id); b jsonb; v_old boolean;$new$);
select pg_temp.patch_fn('app.wl_site_get(jsonb)'::regprocedure, $old$  return jsonb_build_object('on', app.setting_bool('wl_on', true),$old$, $new$  b := k -> 'subscription'; v_old := app.wl_old_plan_on(s);
  return jsonb_build_object('on', app.setting_bool('wl_on', true), 'plan', k, 'old_plan', coalesce(v_old, false), 'before_plans', coalesce(s.before_plans, false), 'service_limit', case when s.fleet_id is null then app.plan_limit(f.id, 'services') else app.wl_service_limit(s) end,$new$);
select pg_temp.patch_fn('app.wl_site_get(jsonb)'::regprocedure, $old$'status', s.domain_sub_status, 'live', app.wl_domain_live(s),
        'period_end', s.domain_period_end, 'grace_until', s.domain_grace_until, 'target', s.slug || '.' || nullif(app.setting_text('wl_root_domain'), '')))$old$,
  $new$'live', app.wl_domain_live(s),
        -- one status for the installed phone app, whichever plan pays for the domain
        'status', case when v_old or b is null or jsonb_typeof(b) = 'null' then s.domain_sub_status when (b ->> 'cancel_at_period_end')::boolean then 'canceling' else b ->> 'status' end,
        'period_end', case when v_old then s.domain_period_end else (b ->> 'period_end')::timestamptz end, 'grace_until', case when v_old then s.domain_grace_until else (b ->> 'grace_until')::timestamptz end,
        'target', 'sites.' || nullif(app.setting_text('wl_root_domain'), ''), 'txt_name', '_cleanguys.' || s.custom_domain, 'token', s.domain_token))$new$);
select pg_temp.patch_fn('app.wl_sites_list(jsonb)'::regprocedure, $old$'domain_status', s.domain_sub_status, 'domain_live', app.wl_domain_live(s), 'domain_grace_until', s.domain_grace_until,$old$,
  $new$'domain_status', s.domain_sub_status, 'domain_live', app.wl_domain_live(s), 'domain_verified', s.domain_verified_at is not null, 'domain_grace_until', s.domain_grace_until, 'before_plans', s.before_plans,
        'plan', (select jsonb_build_object('status', case when u.cancel_at_period_end then 'canceling' else u.status end, 'source', u.source, 'price_cents', u.price_cents, 'period_end', u.period_end, 'grace_until', u.grace_until, 'note', u.note)
                   from app.plan_subscription u where u.subject = s.fleet_id and u.family = 'site' and u.status in ('active', 'past_due')),$new$);

-- the pay page of a plan
select pg_temp.patch_fn('app.pay_view(jsonb)'::regprocedure, $old$when r.reference like 'CG-G-%' then 'gift' end,$old$, $new$when r.reference like 'CG-G-%' then 'gift' when r.reference like 'PLAN-%' then 'plan' end,$new$);
select pg_temp.patch_fn('app.pay_view(jsonb)'::regprocedure, $old$'back', case when q.id is not null$old$, $new$'back', case when r.reference like 'PLAN-%' then '/subcontractor/site' when q.id is not null$new$);

-- the books: a plan payment is income of its own, not an unallocated payment
insert into app.ledger_account (code, name, type, cra_line, note) values ('4040', 'Partner-site plans', 'revenue', '101', 'What companies pay for Pro on their own site');
select pg_temp.patch_fn('app.ledger_parts_of(app.payment, bigint)'::regprocedure, $old$  select * into t from app.tip where number = x.reference;$old$,
  $new$  if exists (select 1 from app.plan_charge where number = x.reference) then return jsonb_build_array(jsonb_build_object('a', '4040', 'cents', -p_amount)); end if;
  select * into t from app.tip where number = x.reference;$new$);
select pg_temp.patch_fn('app.ledger_refund(app.payment)'::regprocedure, $old$('4000', '4010', '4030')$old$, $new$('4000', '4010', '4030', '4040')$new$);

insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('subcontractor_plan_on', 'crew', 'transactional', 'Pro is on for your site', 'A company pays for Pro (the receipt of its first month), an Admin includes it, or a cancelled plan is kept.', false),
  ('subcontractor_plan_receipt', 'crew', 'transactional', 'Pro renewed: receipt', 'The monthly Pro payment is taken from the card on file.', false),
  ('subcontractor_plan_payment_failed', 'crew', 'transactional', 'Pro payment failed', 'The monthly Pro payment is refused, and again two days before the grace ends.', false),
  ('subcontractor_plan_ending', 'crew', 'transactional', 'Pro ends soon', 'A company stops Pro: it stays on to the end of the paid month.', false),
  ('subcontractor_plan_ended', 'crew', 'transactional', 'Your site is on the free plan', 'Pro ended: stopped, not paid within the grace, or no longer included.', false);

-- agreement version 3: the partner site clause says what the free plan shows and what Pro is. A company that signed an earlier version is not asked again.
insert into app.agreement_version (kind, version, title, body, body_sha256)
select kind, 3, title, b, app.sha256_hex(b) from (
  select kind, title, regexp_replace(body, '## Partner site and own domain\n[^\n]*\n', $b$## Partner site, own domain and Pro
The Subcontractor may run its own booking site in its own name. The site is free at its own address, a name under CleanGuys' domain. A free site shows a limited number of services and a small line at its foot that says it is powered by CleanGuys. The Subcontractor may choose the Pro plan for a monthly fee, which is charged to its card and shown before it subscribes. Pro takes away the limit and the line, and lets the site use a domain the Subcontractor owns. Pro stays on while it is paid. If a payment fails, it stays on for a grace period, then the site goes back to the free plan and its free address. Cancelling keeps Pro to the end of the paid month. Fees already paid are not refunded. The Subcontractor owns its domain and keeps it; CleanGuys never takes it over. Clients of the site are the Subcontractor's clients.
$b$) as b from app.agreement_version where kind = 'subcontractor_agreement' and version = 2) x;
do $$ begin
  if not exists (select 1 from app.agreement_version where kind = 'subcontractor_agreement' and version = 3 and body like '%own domain and Pro%') then raise exception 'agreement version 3 was not made'; end if;
end $$;

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'wl_request' then return app.wl_request(p);$old$, $new$    when 'wl_plan_begin' then return app.wl_plan_begin(p);
    when 'wl_plan_change' then return app.wl_plan_change(p);
    when 'kit_payment_record' then return to_jsonb(app.payment_record(p -> 'p'));
    when 'kit_plan_start' then return app.plan_start(p -> 'p');
    when 'kit_plan_settle' then return app.plan_settle(p ->> 'p_number');
    when 'kit_plan_sweep' then return app.plan_sweep();
    when 'kit_plan_renew_claim' then return app.plan_renew_claim(coalesce((p ->> 'p_limit')::integer, 50));
    when 'kit_plan_renew_result' then return app.plan_renew_result(p -> 'p');
    when 'wl_request' then return app.wl_request(p);$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'admin_do:wl_site' then$old$, $new$    when 'admin_do:wl_plan' then return app.wl_plan_admin(p_staff, p);
    when 'admin_do:wl_site' then$new$);

-- every function made here stays off the browser roles and the service role (the three entries only)
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like 'plan\_%' or p.proname like 'wl\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 111, applied_at = now();
