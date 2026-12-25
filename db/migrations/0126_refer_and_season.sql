-- 0126 REQ-068: refer a friend, and seasonal reminders.
-- Refer a friend
--   1. Every client has a link (/quote?friend=CODE). A quote request that came by it is a referral (app.referral). The
--      friend's quote opens with a one-use code of their own (percent off, first job only); the reward code of the client
--      is made when that first job is paid. Both are app.promo_code rows (0032, 0096), so app.quote_recalc still takes one
--      discount per quote: the largest.
--   2. No self-referral: the same email (dots and +tags ignored), phone or address is refused, when the request comes in
--      and again when the job is paid. A friend with an earlier job is not a first job. The visitor is never told why:
--      that would say who is a client. Staff see the reason on Promo codes.
--   3. A yearly limit per client, counted under a lock on the client's row.
-- Seasonal reminders (off by default)
--   4. app.season_who is the one list, for the daily job and for the Admin preview: clients whose last job of a service is
--      old enough, with marketing consent, no open request or job for it, and no reminder for that service this year.
--   5. The email links to a request with the service and address filled in, by a private token (no personal data in the URL).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('refer_on', 'true', 'referral', 'Refer a friend', 'Off stops new referrals. Codes already given keep working.', false),
  ('refer_friend_pct', '10', 'referral', 'The friend: percent off the first job', '0 to 50.', false),
  ('refer_client_cents', '2500', 'referral', 'The client: code after the friend''s job is paid (cents)', '2500 is $25.', false),
  ('refer_year_max', '10', 'referral', 'Rewards one client can earn in a year', null, false),
  ('refer_code_days', '365', 'referral', 'Days a code is valid', 'The friend''s code and the client''s code.', false),
  ('season_on', 'false', 'season', 'Seasonal reminders', 'Look at the preview on Promo codes first. Only clients who agreed to offers get one.', false),
  ('season_gap_days', '120', 'season', 'Days since the last job of that service', 'A client who had it more recently gets no reminder.', false),
  ('season_window_cleaning', '"5"', 'season', 'Window cleaning: months', 'Month numbers with commas, like 4, 10. Empty is never. One reminder per client per service in a year.', false),
  ('season_gutter_cleaning', '"4, 10"', 'season', 'Gutter cleaning: months', null, false),
  ('season_pressure_washing', '"5"', 'season', 'Pressure washing: months', null, false),
  ('season_driveway_sealing', '"6"', 'season', 'Driveway sealing: months', null, false),
  ('season_landscaping', '"4"', 'season', 'Landscaping: months', null, false),
  ('season_leaf_cleanup', '"10"', 'season', 'Leaf cleanup: months', null, false),
  ('season_spring_cleanup', '"3"', 'season', 'Spring cleanup: months', null, false),
  ('season_snow_removal', '"10"', 'season', 'Snow removal: months', null, false),
  ('season_junk_removal', '""', 'season', 'Junk removal: months', null, false)
on conflict (key) do nothing;

insert into app.notification_catalogue (code, audience, category, trigger, label) values
  ('client_referral_earned', 'client', 'transactional', 'app.referral_paid: the first job of a friend sent by the client is paid', 'Thank you for sending a friend'),
  ('client_season_reminder', 'client', 'marketing', 'app.job_season, daily at 10:00: once per service per year in the months set, off by default', 'Time for a yearly service')
on conflict (code) do nothing;

-- ------------------------------------------------------------------ refer a friend
-- what a code is: an ordinary promo, or a client's own code (birthday, a friend's first job, a thank-you for a friend)
alter table app.promo_code add column kind text not null default 'promo';
update app.promo_code set kind = 'birthday' where customer_id is not null;
alter table app.promo_code add constraint promo_code_kind check (kind in ('promo', 'birthday', 'friend', 'referral') and (kind = 'promo') = (customer_id is null));

alter table public.cleanguys_customers add column refer_code text unique check (refer_code ~ '^[A-Z0-9]{8}$');

create table app.referral (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.cleanguys_customers (id) on delete cascade,
  friend_key text not null,                                                          -- the friend's email, normalised; cleared when they delete their account
  quote_request_id uuid references app.quote_request (id) on delete set null,
  job_id uuid references public.cleanguys_jobs (id) on delete set null,
  friend_code text references app.promo_code (code) on delete set null,
  reward_code text references app.promo_code (code) on delete set null,
  status text not null default 'open' check (status in ('open', 'earned', 'capped', 'refused', 'reversed')),
  reason text,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index referral_friend_once on app.referral (friend_key) where status <> 'refused';   -- one friend, one referral, ever
create index referral_referrer on app.referral (referrer_id, decided_at);
create index referral_request on app.referral (quote_request_id);
create index referral_job on app.referral (job_id);
create index referral_friend_code on app.referral (friend_code);
create index referral_reward_code on app.referral (reward_code);
alter table app.referral enable row level security;
revoke all on app.referral from public, anon, authenticated, service_role;

create function app.email_key(p text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when d in ('gmail.com', 'googlemail.com') then replace(u, '.', '') || '@gmail.com' else u || '@' || d end
    from (select split_part(split_part(e, '@', 1), '+', 1) u, split_part(e, '@', 2) d from (select lower(btrim(p)) e) a) b where u <> '' and d <> '' $$;
-- one key for the ways to write an address: "123 Main Street, unit 5" and "5-123 Main St" are the same
create function app.address_key(p text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select nullif(string_agg(w, ' ' order by w), '') from regexp_split_to_table(lower(coalesce(p, '')), '[^a-z0-9]+') w
   where w <> '' and w not in ('street', 'st', 'avenue', 'ave', 'av', 'road', 'rd', 'drive', 'dr', 'crescent', 'cres', 'court', 'crt', 'ct', 'boulevard', 'blvd', 'lane', 'ln', 'place', 'pl', 'unit', 'apt', 'apartment', 'suite', 'ste',
                             'north', 'south', 'east', 'west', 'n', 's', 'e', 'w') $$;

create function app.refer_code(p_customer uuid) returns text language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v text;
begin
  select refer_code into v from public.cleanguys_customers where id = p_customer for update;
  while v is null loop
    begin
      update public.cleanguys_customers set refer_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)) where id = p_customer returning refer_code into v;
      if not found then return null; end if;
    exception when unique_violation then v := null;
    end;
  end loop;
  return v;
end $$;

-- why a referral does not count, or null. p_job is the friend's own first job, which is not an earlier one.
create function app.referral_why(p_referrer uuid, p_email text, p_phone text, p_address text, p_job uuid default null) returns text language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare k public.cleanguys_customers; v_phone text := app.phone_e164(p_phone); v_addr text := app.address_key(p_address); v_key text := app.email_key(p_email);
begin
  select * into k from public.cleanguys_customers where id = p_referrer;
  if k.id is null or k.refer_code is null then return 'The client closed their account'; end if;
  if v_key is null then return 'No email address'; end if;
  if v_key = app.email_key(k.email) then return 'Same email as the client'; end if;
  if v_phone is not null and exists (select 1 from public.cleanguys_customers c where lower(c.email) = lower(k.email) and app.phone_e164(c.phone) = v_phone) then return 'Same phone as the client'; end if;
  if v_addr is not null and (exists (select 1 from public.cleanguys_customers c where lower(c.email) = lower(k.email) and app.address_key(c.address) = v_addr)
      or exists (select 1 from public.cleanguys_jobs j where lower(j.customer_email) = lower(k.email) and app.address_key(j.service_address ->> 'line1') = v_addr)) then return 'Same address as the client'; end if;
  if exists (select 1 from public.cleanguys_jobs j left join public.cleanguys_customers c on c.id = j.customer_id
              where j.status <> 'cancelled' and j.id is distinct from p_job and (app.email_key(j.customer_email) = v_key or v_phone is not null and app.phone_e164(c.phone) = v_phone)) then return 'Not a first job'; end if;
  return null;
end $$;

-- a quote request that came by a client's link
create function app.referral_open(p_code text, r app.quote_request) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_ref uuid; v_why text;
begin
  if coalesce(p_code, '') !~ '^[A-Za-z0-9]{8}$' or r.email is null or not app.setting_bool('refer_on', true) then return; end if;
  select id into v_ref from public.cleanguys_customers where refer_code = upper(p_code);
  if v_ref is null then return; end if;
  v_why := app.referral_why(v_ref, r.email, r.phone, r.address_line);
  insert into app.referral (referrer_id, friend_key, quote_request_id, status, reason, decided_at)
  values (v_ref, app.email_key(r.email), r.id, case when v_why is null then 'open' else 'refused' end, v_why, case when v_why is not null then now() end)
  on conflict (friend_key) where status <> 'refused' do nothing;
end $$;

-- the friend's code goes on the draft quote, so the price they get already has it
create function app.referral_on_quote(p_quote uuid, r app.quote_request) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f app.referral; v_code text; v_pct integer := app.reward_pct_bps('refer_friend_pct'); v_today date := (now() at time zone 'America/Toronto')::date; v_customer uuid;
begin
  select * into f from app.referral where friend_key = app.email_key(r.email) and status = 'open' for update;
  if f.id is null or v_pct = 0 or app.referral_why(f.referrer_id, r.email, r.phone, r.address_line) is not null then return; end if;
  if f.friend_code is null then
    select customer_id into v_customer from public.cleanguys_quotes where id = p_quote;
    v_code := 'FRIEND' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    insert into app.promo_code (code, label, percent_bps, starts_on, ends_on, max_uses, customer_id, kind)
    values (v_code, 'Sent by a friend, ' || v_pct / 100 || '% off your first job', v_pct, v_today, v_today + least(greatest(app.setting_int('refer_code_days', 365), 1), 1095), 1, v_customer, 'friend');
    update app.referral set friend_code = v_code where id = f.id returning * into f;
  end if;
  if app.code_discount(f.friend_code, 100, p_quote) is not null then update public.cleanguys_quotes set discount_code = f.friend_code where id = p_quote; end if;
end $$;

-- the friend's first job is paid: the client's thank-you code, unless a rule says no
create function app.referral_paid() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f app.referral; k public.cleanguys_customers; c public.cleanguys_customers; v_why text; v_code text; v_cents integer := least(greatest(app.setting_int('refer_client_cents', 2500), 0), 100000);
  v_today date := (now() at time zone 'America/Toronto')::date; v_ends date := v_today + least(greatest(app.setting_int('refer_code_days', 365), 1), 1095);
begin
  select * into f from app.referral where friend_key = app.email_key(new.customer_email) and status = 'open' for update;
  if f.id is null then return new; end if;
  select * into c from public.cleanguys_customers where id = new.customer_id;
  select * into k from public.cleanguys_customers where id = f.referrer_id for update;   -- one at a time for one client: the yearly limit holds
  v_why := app.referral_why(f.referrer_id, new.customer_email, c.phone, coalesce(new.service_address ->> 'line1', c.address), new.id);
  if v_why is null and (app.job_money(new.id) ->> 'paid_cents')::integer <= 0 then v_why := 'Nothing was paid'; end if;
  if v_why is not null then update app.referral set status = 'refused', reason = v_why, job_id = new.id, decided_at = now() where id = f.id; return new; end if;
  if v_cents = 0 or (select count(*) from app.referral where referrer_id = k.id and status = 'earned' and (decided_at at time zone 'America/Toronto')::date >= date_trunc('year', v_today)::date) >= app.setting_int('refer_year_max', 10) then
    update app.referral set status = 'capped', reason = 'The limit for the year is reached', job_id = new.id, decided_at = now() where id = f.id;
    return new;
  end if;
  v_code := 'THANKS' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into app.promo_code (code, label, amount_cents, starts_on, ends_on, max_uses, customer_id, kind)
  values (v_code, 'Thank you for a friend, ' || app.money(v_cents) || ' off', v_cents, v_today, v_ends, 1, k.id, 'referral');
  update app.referral set status = 'earned', reward_code = v_code, job_id = new.id, decided_at = now() where id = f.id;
  perform app.notify('client_referral_earned', k.email, jsonb_build_object('first_name', split_part(coalesce(k.name, ''), ' ', 1), 'code', v_code, 'amount', app.money(v_cents), 'until', to_char(v_ends, 'FMMonth FMDD, YYYY')), 'client_referral_earned:' || f.id);
  return new;
end $$;
create trigger job_referral_paid after update of status on public.cleanguys_jobs for each row
  when (new.status = 'paid' and old.status is distinct from 'paid' and new.site_id is null and new.customer_email is not null) execute function app.referral_paid();

-- the friend's money all went back: an unused thank-you code stops
create function app.referral_refund() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f app.referral;
begin
  for f in select r.* from app.referral r where r.status = 'earned' and new.reference = any (app.job_refs(r.job_id)) and r.job_id in (
      select j.id from public.cleanguys_jobs j where j.job_number = new.reference union all select i.job_id from public.cleanguys_invoices i where i.number = new.reference
      union all select j2.id from public.cleanguys_quotes q join public.cleanguys_jobs j2 on j2.quote_id = q.id where q.number = new.reference) loop
    if (app.job_money(f.job_id) ->> 'paid_cents')::integer <= 0 then
      update app.promo_code set active = false where code = f.reward_code and uses = 0;
      if found then update app.referral set status = 'reversed', reason = 'The friend''s job was refunded', decided_at = now() where id = f.id; end if;
    end if;
  end loop;
  return new;
end $$;
create trigger payment_referral_refund after update of refunded_cents on app.payment for each row when (new.refunded_cents > old.refunded_cents) execute function app.referral_refund();

-- the client's own card on their account: the link, what it gives, and what it earned
create function app.client_refer(p_email text) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_id uuid; v_email text := lower(btrim(coalesce(p_email, ''))); v_year date := date_trunc('year', now() at time zone 'America/Toronto')::date;
begin
  if v_email = '' then return null; end if;
  v_id := app.customer_for(v_email);
  return jsonb_build_object('on', app.setting_bool('refer_on', true), 'url', app.setting_text('site_origin') || '/quote?friend=' || app.refer_code(v_id),
    'percent', app.reward_pct_bps('refer_friend_pct') / 100, 'amount_cents', app.setting_int('refer_client_cents', 2500), 'year_max', app.setting_int('refer_year_max', 10),
    'waiting', (select count(*) from app.referral where referrer_id = v_id and status = 'open'),
    'earned', (select count(*) from app.referral where referrer_id = v_id and status = 'earned' and (decided_at at time zone 'America/Toronto')::date >= v_year),
    'codes', (select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'label', c.label, 'ends_on', c.ends_on) order by c.ends_on), '[]'::jsonb) from app.promo_code c
       where c.customer_id = v_id and c.kind = 'referral' and c.active and c.uses < c.max_uses and c.ends_on >= (now() at time zone 'America/Toronto')::date
         and not exists (select 1 from public.cleanguys_quotes q where q.discount_code = c.code and q.discount_kind = 'birthday' and q.status in ('pending', 'sent', 'accepted'))));
end $$;
-- what a visitor with a friend's link sees: the percent, never whose link it is
create function app.refer_offer(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('percent', app.reward_pct_bps('refer_friend_pct') / 100) where app.setting_bool('refer_on', true) and app.reward_pct_bps('refer_friend_pct') > 0
     and coalesce(p ->> 'code', '') ~ '^[A-Za-z0-9]{8}$' and exists (select 1 from public.cleanguys_customers where refer_code = upper(p ->> 'code')) $$;
create function app.refer_list(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'client', coalesce(x.name, x.email), 'request', x.number, 'lead_id', x.lead_id, 'job_id', x.job_id, 'job_number', x.job_number, 'status', x.status, 'reason', x.reason, 'reward_code', x.reward_code, 'created_at', x.created_at)
      order by x.created_at desc), '[]'::jsonb)
  from (select r.id, k.name, k.email, q.number, q.lead_id, r.job_id, j.job_number, r.status, r.reason, r.reward_code, r.created_at from app.referral r join public.cleanguys_customers k on k.id = r.referrer_id
          left join app.quote_request q on q.id = r.quote_request_id left join public.cleanguys_jobs j on j.id = r.job_id order by r.created_at desc limit 100) x $$;

select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $old$  select name into v_area_name from app.service_area where slug = v_q.area_slug;$old$,
  $new$  perform app.referral_open(p ->> 'friend', v_q);
  select name into v_area_name from app.service_area where slug = v_q.area_slug;$new$);
select pg_temp.patch_fn('app.quote_draft(jsonb)'::regprocedure, $old$  q := app.quote_recalc(q.id);$old$, $new$  perform app.referral_on_quote(q.id, r);
  q := app.quote_recalc(q.id);$new$);
select pg_temp.patch_fn('app.quote_recalc(uuid)'::regprocedure, $old$That birthday code is already on another quote.$old$, $new$That code is already on another quote.$new$);
-- a friend's code is for a first job only
select pg_temp.patch_fn('app.code_discount(text, integer, uuid)'::regprocedure, $old$o.status in ('pending', 'sent', 'accepted') and o.id <> p_quote)) then return null; end if;$old$,
  $new$o.status in ('pending', 'sent', 'accepted') and o.id <> p_quote)
        or pr.kind = 'friend' and exists (select 1 from public.cleanguys_quotes q join public.cleanguys_jobs j on lower(j.customer_email) = lower(q.customer_email) where q.id = p_quote and j.status <> 'cancelled' and j.quote_id is distinct from q.id)) then return null; end if;$new$);
-- a smaller code never takes the place of a larger one
select pg_temp.patch_fn('app.quote_code(jsonb)'::regprocedure, $old$  update public.cleanguys_quotes set discount_code$old$,
  $new$  if q.discount_code is distinct from (d ->> 'code') and q.discount_kind in ('code', 'birthday') and (d ->> 'cents')::integer <= q.discount_cents then raise exception 'The discount on this quote already takes as much off. Keep this code for another quote.' using errcode = 'P0001'; end if;
  update public.cleanguys_quotes set discount_code$new$);
select pg_temp.patch_fn('app.job_birthdays()'::regprocedure, $old$where lower(ok.email) = lower(c.email) and o.created_at$old$, $new$where lower(ok.email) = lower(c.email) and o.kind = 'birthday' and o.created_at$new$);
select pg_temp.patch_fn('app.job_birthdays()'::regprocedure, $old$ends_on, max_uses, customer_id) values (v_code, 'Birthday, ' || v_pct || '% off', v_pct * 100, v_today, v_ends, 1, k.id);$old$,
  $new$ends_on, max_uses, customer_id, kind) values (v_code, 'Birthday, ' || v_pct || '% off', v_pct * 100, v_today, v_ends, 1, k.id, 'birthday');$new$);
-- a thank-you code shows with the referral link, not twice
select pg_temp.patch_fn('app.client_rewards(text)'::regprocedure, $old$and c.active and c.uses < c.max_uses$old$, $new$and c.kind <> 'referral' and c.active and c.uses < c.max_uses$new$);
select pg_temp.patch_fn('app.client_delete(jsonb)'::regprocedure, $old$set birthday = null, name = null,$old$, $new$set birthday = null, refer_code = null, name = null,$new$);
select pg_temp.patch_fn('app.client_delete(jsonb)'::regprocedure, $old$  update app.lead set name = null,$old$, $new$  update app.referral set friend_key = 'deleted:' || id where friend_key = app.email_key(v_email);
  delete from app.season_notice where email = v_email;
  update app.lead set name = null,$new$);

-- ------------------------------------------------------------------ seasonal reminders
create table app.season_notice (
  id bigint generated always as identity primary key,
  email text not null,
  service_slug text not null references app.service (slug),
  year integer not null,
  job_id uuid references public.cleanguys_jobs (id) on delete set null,      -- the last job of that service: its address fills the request
  token uuid not null default gen_random_uuid() unique,
  sent_at timestamptz not null default now(),
  unique (email, service_slug, year)
);
create index season_notice_service on app.season_notice (service_slug);
create index season_notice_job on app.season_notice (job_id);
alter table app.season_notice enable row level security;
revoke all on app.season_notice from public, anon, authenticated, service_role;

create function app.season_months(p_slug text) returns integer[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(array_agg(distinct m::integer order by m::integer), '{}') from regexp_split_to_table(coalesce((select value #>> '{}' from app.settings where key = 'season_' || replace(p_slug, '-', '_')), ''), '[^0-9]+') m
   where m ~ '^[0-9]{1,2}$' and m::integer between 1 and 12 $$;

-- who gets a reminder for a service if it went out on that day
create function app.season_who(p_slug text, p_on date) returns table (email text, first_name text, job_id uuid, last_on date) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select x.email, x.first_name, x.job_id, x.last_on from (
    select distinct on (lower(j.customer_email)) lower(j.customer_email) as email, split_part(coalesce(c.name, ''), ' ', 1) as first_name, j.id as job_id, coalesce(j.scheduled_date, (j.updated_at at time zone 'America/Toronto')::date) as last_on
      from public.cleanguys_jobs j left join public.cleanguys_customers c on c.id = j.customer_id
     where j.service_type = replace(p_slug, '-', '_') and j.status in ('completed', 'invoiced', 'paid') and j.site_id is null and j.customer_email is not null
     order by lower(j.customer_email), coalesce(j.scheduled_date, (j.updated_at at time zone 'America/Toronto')::date) desc) x
   where x.last_on <= p_on - greatest(app.setting_int('season_gap_days', 120), 0)
     and app.marketing_consent(x.email) and app.email_may_send(x.email, 'marketing')
     and not exists (select 1 from app.season_notice n where n.email = x.email and n.service_slug = p_slug and n.year = extract(year from p_on)::integer)
     and not exists (select 1 from public.cleanguys_jobs o where lower(o.customer_email) = x.email and o.service_type = replace(p_slug, '-', '_') and o.status in ('requested', 'quoted', 'quote_accepted', 'scheduled', 'assigned', 'en_route', 'in_progress'))
     and not exists (select 1 from app.quote_request r where r.email = x.email and r.service_slug = p_slug and r.status in ('requested', 'quoted') and r.created_at > now() - interval '60 days')
     and not exists (select 1 from app.job_series s where lower(s.customer_email) = x.email and s.service_type = replace(p_slug, '-', '_') and s.status = 'active') $$;

create function app.job_season() returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_today date := (now() at time zone 'America/Toronto')::date; s app.service; w record; v_token uuid; v_note bigint; n integer := 0;
begin
  if not app.setting_bool('season_on', false) then return jsonb_build_object('n', 0); end if;
  perform pg_advisory_xact_lock(hashtext('job_season'));
  for s in select * from app.service where active and extract(month from v_today)::integer = any (app.season_months(slug)) order by slug loop
    for w in select * from app.season_who(s.slug, v_today) limit 300 loop
      insert into app.season_notice (email, service_slug, year, job_id) values (w.email, s.slug, extract(year from v_today)::integer, w.job_id) returning id, token into v_note, v_token;
      if app.notify('client_season_reminder', w.email, jsonb_build_object('first_name', w.first_name, 'service', s.name, 'last', to_char(w.last_on, 'FMMonth YYYY'), 'url', '/quote?again=' || v_token), 'client_season_reminder:' || v_note) is null then
        delete from app.season_notice where id = v_note;   -- nothing was sent (no mailing address yet, or not allowed)
      else n := n + 1; end if;
    end loop;
  end loop;
  return jsonb_build_object('n', n);
end $$;

-- the Admin preview: the next month of every service, and who would get one then
create function app.season_preview(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with t as (select (now() at time zone 'America/Toronto')::date d),
  next as (select s.slug, s.name, app.season_months(s.slug) months,
      (select min(x) from (select greatest((date_trunc('month', t.d) + make_interval(months => g))::date, t.d) x from generate_series(0, 11) g where extract(month from date_trunc('month', t.d) + make_interval(months => g))::integer = any (app.season_months(s.slug))) y) on_day
    from app.service s, t where s.active)
  select jsonb_build_object('on', app.setting_bool('season_on', false), 'ready', app.setting_text('mailing_address') <> '',
    'sent_year', (select count(*) from app.season_notice, t where year = extract(year from t.d)::integer),
    'services', (select coalesce(jsonb_agg(jsonb_build_object('slug', n.slug, 'name', n.name, 'months', n.months, 'on_day', n.on_day, 'count', coalesce(w.n, 0), 'who', coalesce(w.who, '[]'::jsonb)) order by n.on_day nulls last, n.name), '[]'::jsonb)
       from next n left join lateral (select count(*) n, (jsonb_agg(jsonb_build_object('name', q.first_name, 'email', q.email, 'last_on', q.last_on) order by q.last_on)) who from app.season_who(n.slug, n.on_day) q where n.on_day is not null) w on true)) $$;

-- a request filled in from a reminder: the service and the address. The email and phone stay here; the form may leave them empty.
create function app.again_prefill(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('service', n.service_slug, 'name', coalesce(c.name, ''), 'address', coalesce(j.service_address ->> 'line1', c.address, ''), 'city', coalesce(j.service_address ->> 'city', c.city, ''), 'postal', coalesce(j.service_address ->> 'postal', ''),
      'property_type', coalesce(j.service_address ->> 'property_type', 'house'))
    from app.season_notice n left join public.cleanguys_jobs j on j.id = n.job_id left join public.cleanguys_customers c on c.id = j.customer_id
   where p ->> 'token' ~ '^[0-9a-f-]{36}$' and n.token = (p ->> 'token')::uuid and n.sent_at > now() - interval '90 days' $$;
-- The form came back without an email or phone: the server (src/server/capture.ts) adds the ones on file. Never sent to the page.
create function app.again_contact(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_strip_nulls(jsonb_build_object('email', n.email, 'phone', app.phone_e164(c.phone)))
    from app.season_notice n left join public.cleanguys_jobs j on j.id = n.job_id left join public.cleanguys_customers c on c.id = j.customer_id
   where p ->> 'token' ~ '^[0-9a-f-]{36}$' and n.token = (p ->> 'token')::uuid and n.sent_at > now() - interval '90 days' $$;

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_reviews' then$old$,
  $new$    when 'client_refer' then return app.client_refer(p ->> 'email');
    when 'refer_offer' then return app.refer_offer(p);
    when 'again_prefill' then return app.again_prefill(p);
    when 'again_contact' then return app.again_contact(p);
    when 'job_season' then return app.job_season();
    when 'job_reviews' then$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_do:todo_close' then return app.todo_close(p);
    when 'admin_read:refer_list' then return app.refer_list(p);
    when 'admin_read:season_preview' then return app.season_preview(p);$new$);

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.proname in ('email_key', 'address_key', 'refer_code', 'referral_why', 'referral_open', 'referral_on_quote', 'referral_paid', 'referral_refund', 'client_refer', 'refer_offer', 'refer_list',
              'season_months', 'season_who', 'job_season', 'season_preview', 'again_prefill', 'again_contact') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
update app.schema_marker set version = 126, applied_at = now();
