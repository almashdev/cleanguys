-- 0096 REQ-056: client rewards. The other brands' rewards, in the simplest form that fits quotes and jobs.
--   1. Tier (Member, Silver, Gold) from the last 12 months: paid jobs, or money paid after refunds, whichever gets there
--      first. It is worked out from the jobs and payments on file, so there is no points ledger to keep in step.
--   2. The tier takes a percent off every new quote. Birthday: a code of the client's own, one use, for a set number of
--      days. Both use the discount the quotes already have (0032): app.promo_code carries the birthday code, and a
--      holiday offer stays an ordinary dated promo code.
--   3. Never stacked: app.quote_recalc takes the larger of the code and the tier. Quotes only: an accepted or signed
--      quote, a job and an invoice never change. Partner-site quotes keep their own prices.
--   4. Every number is a setting an Admin edits (section rewards). Percents are held between 0 and 50 here.
-- Birthday: month and day only, optional, never in a log or an email.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('rewards_on', 'true', 'rewards', 'Client rewards', null, false),
  ('rewards_silver_jobs', '2', 'rewards', 'Silver: paid jobs in 12 months', '0 turns this way in off.', false),
  ('rewards_silver_spend_cents', '75000', 'rewards', 'Silver: or paid in 12 months (cents)', '75000 is $750. 0 turns this way in off.', false),
  ('rewards_silver_pct', '5', 'rewards', 'Silver: percent off every quote', '0 to 50.', false),
  ('rewards_gold_jobs', '5', 'rewards', 'Gold: paid jobs in 12 months', '0 turns this way in off.', false),
  ('rewards_gold_spend_cents', '200000', 'rewards', 'Gold: or paid in 12 months (cents)', '200000 is $2,000. 0 turns this way in off.', false),
  ('rewards_gold_pct', '8', 'rewards', 'Gold: percent off every quote', '0 to 50.', false),
  ('rewards_birthday_pct', '10', 'rewards', 'Birthday code: percent off', '0 to 50. 0 turns it off.', false),
  ('rewards_birthday_days', '30', 'rewards', 'Birthday code: days it is valid', null, false)
on conflict (key) do nothing;

alter table public.cleanguys_customers add column birthday text
  check (birthday ~ '^(0[13578]|1[02])-(0[1-9]|[12][0-9]|3[01])$' or birthday ~ '^(0[469]|11)-(0[1-9]|[12][0-9]|30)$' or birthday ~ '^02-(0[1-9]|1[0-9]|2[0-9])$');
create index cleanguys_customers_birthday on public.cleanguys_customers (birthday) where birthday is not null;

-- a code of one client's own (the birthday code); an ordinary promo code has no client
alter table app.promo_code add column customer_id uuid references public.cleanguys_customers (id) on delete cascade;
create index promo_code_customer on app.promo_code (customer_id, created_at desc);

alter table public.cleanguys_quotes
  add column tier_bps      integer not null default 0 check (tier_bps between 0 and 5000),   -- the tier's percent, kept from the day the quote is sent
  add column discount_kind text check (discount_kind in ('code', 'birthday', 'tier'));       -- which one discount was taken
update public.cleanguys_quotes set discount_kind = 'code' where discount_code is not null and discount_cents > 0;
-- one use, held by the database: a birthday code sits on one live quote at a time, and on an accepted one for good
create unique index cleanguys_quotes_birthday_once on public.cleanguys_quotes (discount_code) where discount_kind = 'birthday' and status in ('pending', 'sent', 'accepted');

insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('client_birthday_code', 'client', 'marketing', 'Your birthday discount', 'On the client''s birthday, with their own one-use code.', false);

-- ------------------------------------------------------------------ the tier
create function app.reward_pct_bps(p_key text) returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select least(greatest(app.setting_int(p_key, 0), 0), 50) * 100 $$;

-- Null: rewards are off, or there is no email. Paid jobs of the last 12 months; what was refunded does not count, nor do tips.
create function app.reward_status(p_email text) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_jobs integer; v_paid bigint; t record; v_tier text := 'Member'; v_bps integer := 0; v_next jsonb;
begin
  if v_email = '' or not app.setting_bool('rewards_on', true) then return null; end if;
  select count(*), coalesce(sum(x.cents), 0) into v_jobs, v_paid from (
    select case when pay.n > 0 then pay.cents else inv.cents end as cents
      from public.cleanguys_jobs j
      cross join lateral (select max(i.paid_at) as paid_at, coalesce(sum(round(i.amount_cad * 100)), 0)::bigint as cents from public.cleanguys_invoices i where i.job_id = j.id and i.status = 'paid') inv
      cross join lateral (select count(*) as n, coalesce(sum(greatest(y.captured_cents - y.refunded_cents - app.payment_tip_cents(y.id), 0)) filter (where y.status = 'succeeded'), 0)::bigint as cents
                            from app.payment y where y.reference = any (app.job_refs(j.id)) and y.kind in ('charge', 'manual')) pay
     where lower(j.customer_email) = v_email and j.status = 'paid' and j.site_id is null
       and coalesce(inv.paid_at, j.scheduled_date::timestamptz, j.created_at) > now() - interval '12 months') x
   where x.cents > 0;
  for t in select * from (values (1, 'Silver', 'rewards_silver'), (2, 'Gold', 'rewards_gold')) v(n, name, key) order by n loop
    if (app.setting_int(t.key || '_jobs') > 0 and v_jobs >= app.setting_int(t.key || '_jobs')) or (app.setting_int(t.key || '_spend_cents') > 0 and v_paid >= app.setting_int(t.key || '_spend_cents')) then
      v_tier := t.name; v_bps := app.reward_pct_bps(t.key || '_pct'); v_next := null;
    elsif v_next is null and (app.setting_int(t.key || '_jobs') > 0 or app.setting_int(t.key || '_spend_cents') > 0) then
      v_next := jsonb_build_object('tier', t.name, 'percent', app.reward_pct_bps(t.key || '_pct') / 100,
        'jobs', nullif(greatest(app.setting_int(t.key || '_jobs') - v_jobs, 0), 0), 'cents', nullif(greatest(app.setting_int(t.key || '_spend_cents') - v_paid, 0), 0));
    end if;
  end loop;
  return jsonb_build_object('tier', v_tier, 'percent', v_bps / 100, 'jobs', v_jobs, 'paid_cents', v_paid, 'next', v_next);
end $$;

-- What the client sees: the tier, the way to the next one, and a birthday code that still works.
create function app.client_rewards(p_email text) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select r || jsonb_build_object('birthday_percent', app.reward_pct_bps('rewards_birthday_pct') / 100, 'codes', (select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'label', c.label, 'ends_on', c.ends_on) order by c.ends_on), '[]'::jsonb)
      from app.promo_code c join public.cleanguys_customers k on k.id = c.customer_id
     where lower(k.email) = lower(btrim(p_email)) and c.active and c.uses < c.max_uses and c.ends_on >= (now() at time zone 'America/Toronto')::date
       and not exists (select 1 from public.cleanguys_quotes q where q.discount_code = c.code and q.discount_kind = 'birthday' and q.status in ('pending', 'sent', 'accepted'))))
    from app.reward_status(p_email) r where r is not null $$;

-- ------------------------------------------------------------------ the discount: one door for every code, now with the quote it is for
drop function app.code_discount(text, integer);
create function app.code_discount(p_code text, p_subtotal integer, p_quote uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare c text := upper(btrim(coalesce(p_code, ''))); pr app.promo_code; z app.game_prize; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  if c = '' then return null; end if;
  select * into pr from app.promo_code where code = c and active and (starts_on is null or starts_on <= v_today) and (ends_on is null or ends_on >= v_today) and (max_uses is null or uses < max_uses);
  if found then
    -- a client's own code: their quote with CleanGuys only, and never on two quotes at once
    if pr.customer_id is not null and (not exists (select 1 from public.cleanguys_quotes q join public.cleanguys_customers k on lower(k.email) = lower(q.customer_email) where q.id = p_quote and k.id = pr.customer_id and q.site_id is null)
        or exists (select 1 from public.cleanguys_quotes o where o.discount_code = c and o.discount_kind = 'birthday' and o.status in ('pending', 'sent', 'accepted') and o.id <> p_quote)) then return null; end if;
    return jsonb_build_object('code', c, 'label', pr.label, 'source', case when pr.customer_id is null then 'promo' else 'birthday' end, 'cents', least(p_subtotal, coalesce(pr.amount_cents, round(p_subtotal::bigint * pr.percent_bps / 10000.0)::integer)));
  end if;
  select z2.* into z from app.game_claim g join app.game_prize z2 on z2.key = g.prize_key where g.code = c and g.used_at is null and g.expires_at > now();
  if found and not z.replay then
    return jsonb_build_object('code', c, 'label', z.label, 'source', 'game', 'cents', least(p_subtotal, coalesce(z.amount_cents, round(p_subtotal::bigint * z.percent_bps / 10000.0)::integer)));
  end if;
  return null;
end $$;

-- the larger of the tier and the code; the tier is read while the quote is a draft and kept once it is sent, and a hand-set price has neither
select pg_temp.patch_fn('app.quote_recalc(uuid)'::regprocedure, $old$ v_dep integer := 0; d jsonb;$old$, $new$ v_dep integer := 0; d jsonb; v_tier integer := 0; v_kind text;$new$);
select pg_temp.patch_fn('app.quote_recalc(uuid)'::regprocedure,
  $old$  if q.discount_code is not null then d := app.code_discount(q.discount_code, v_sub + v_rush); v_disc := coalesce((d ->> 'cents')::integer, 0); end if;$old$,
  $new$  if q.status = 'pending' then q.tier_bps := case when q.site_id is null then coalesce((app.reward_status(q.customer_email) ->> 'percent')::integer, 0) * 100 else 0 end; end if;
  if q.override_cents is null then v_tier := round((v_sub + v_rush)::bigint * q.tier_bps / 10000.0)::integer; end if;
  if q.discount_code is not null and q.override_cents is null then d := app.code_discount(q.discount_code, v_sub + v_rush, q.id); v_disc := coalesce((d ->> 'cents')::integer, 0); end if;
  if v_tier > 0 and v_tier >= v_disc then v_disc := v_tier; v_kind := 'tier';
  elsif v_disc > 0 then v_kind := case when d ->> 'source' = 'birthday' then 'birthday' else 'code' end; end if;$new$);
select pg_temp.patch_fn('app.quote_recalc(uuid)'::regprocedure, $old$  update public.cleanguys_quotes set subtotal_cents = v_sub, rush_cents = v_rush, discount_cents = v_disc, tax_cents = v_tax, total_cents = v_total, deposit_cents = v_dep,
    quoted_amount_cad = case when v_total > 0 then v_total / 100.0 end, updated_at = now()
  where id = p_id returning * into q;$old$,
  $new$  begin
    update public.cleanguys_quotes set subtotal_cents = v_sub, rush_cents = v_rush, discount_cents = v_disc, discount_kind = v_kind, tier_bps = q.tier_bps, tax_cents = v_tax, total_cents = v_total, deposit_cents = v_dep,
      quoted_amount_cad = case when v_total > 0 then v_total / 100.0 end, updated_at = now()
    where id = p_id returning * into q;
  exception when unique_violation then raise exception 'That birthday code is already on another quote.' using errcode = 'P0001';
  end;$new$);
-- a draft is priced again as it is sent, so the tier and the code are those of that day
select pg_temp.patch_fn('app.quote_send(jsonb)'::regprocedure, $old$  if q.total_cents <= 0 then raise$old$,
  $new$  if q.status = 'pending' and exists (select 1 from app.quote_line where quote_id = q.id) then q := app.quote_recalc(q.id); end if;
  if q.total_cents <= 0 then raise$new$);
-- a deposit that lands after the quote expired still books at the price that was signed, also when the birthday code has moved to another quote
select pg_temp.patch_fn('app.quote_book(uuid)'::regprocedure, $old$  insert into public.cleanguys_jobs (job_number$old$,
  $new$  if q.discount_kind = 'birthday' and exists (select 1 from public.cleanguys_quotes o where o.discount_code = q.discount_code and o.discount_kind = 'birthday' and o.status in ('pending', 'sent', 'accepted') and o.id <> q.id) then
    update public.cleanguys_quotes set discount_kind = 'code' where id = q.id;
  end if;
  insert into public.cleanguys_jobs (job_number$new$);

select pg_temp.patch_fn('app.quote_row(public.cleanguys_quotes)'::regprocedure, $old$'discount_cents', q.discount_cents,$old$,
  $new$'discount_cents', q.discount_cents, 'discount_label', case when q.discount_cents = 0 then null when q.discount_kind = 'tier' then 'Rewards, ' || q.tier_bps / 100 || '% off' else 'Code ' || q.discount_code end,$new$);

select pg_temp.patch_fn('app.quote_save(jsonb)'::regprocedure, $old$app.code_discount(v_code, 1000000) is null$old$, $new$app.code_discount(v_code, 1000000, q.id) is null$new$);
select pg_temp.patch_fn('app.quote_code(jsonb)'::regprocedure, $old$app.code_discount(p ->> 'code', q.subtotal_cents + q.rush_cents);$old$, $new$app.code_discount(p ->> 'code', q.subtotal_cents + q.rush_cents, q.id);$new$);
select pg_temp.patch_fn('app.quote_code(jsonb)'::regprocedure, $old$  update public.cleanguys_quotes set discount_code$old$,
  $new$  if (d ->> 'cents')::integer <= round((q.subtotal_cents + q.rush_cents)::bigint * q.tier_bps / 10000.0) then raise exception 'Your rewards discount already takes as much off. Keep this code for another quote.' using errcode = 'P0001'; end if;
  update public.cleanguys_quotes set discount_code$new$);
-- a code counts as used only when it was the discount taken
select pg_temp.patch_fn('app.quote_code_used()'::regprocedure, $old$new.discount_code is not null and new.discount_cents > 0$old$, $new$new.discount_code is not null and new.discount_kind in ('code', 'birthday')$new$);
-- a reopened quote is priced again: its old code may be used or ended by now
select pg_temp.patch_fn('app.quote_reopen(jsonb)'::regprocedure, $old$set status = 'pending', declined_at$old$, $new$set status = 'pending', discount_kind = null, declined_at$new$);
select pg_temp.patch_fn('app.quote_reopen(jsonb)'::regprocedure, $old$can be reopened.' using errcode = 'P0001'; end if;$old$,
  $new$can be reopened.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.quote_line where quote_id = q.id) then q := app.quote_recalc(q.id); end if;$new$);
-- a birthday code is for one visit: the visits that repeat after it are priced without it (the tier stays)
select pg_temp.patch_fn('app.series_make(jsonb)'::regprocedure, $old$  if v_total <= 0 then raise$old$,
  $new$  if v_total > 0 then
    v_total := v_total + coalesce((select round((q.discount_cents - round(b * q.tier_bps / 10000.0)) * (1 + app.setting_int('tax_rate_bp', 1300) / 10000.0))::integer
      from public.cleanguys_quotes q cross join lateral (select (q.subtotal_cents + q.rush_cents)::bigint as b) x where q.id = j.quote_id and q.discount_kind in ('code', 'birthday') and exists (select 1 from app.promo_code c where c.code = q.discount_code and c.customer_id is not null)), 0);
  end if;
  if v_total <= 0 then raise$new$);
-- the Admin's list of seasonal codes leaves clients' own codes out
select pg_temp.patch_fn('app.promo_list(jsonb)'::regprocedure, $old$from app.promo_code c$old$, $new$from app.promo_code c where c.customer_id is null$new$);

-- ------------------------------------------------------------------ the birthday
-- Marketing consent for CleanGuys email: the latest word is yes, and it is express, or implied by an enquiry in the last
-- 6 months or a paid invoice in the last 24.
create function app.marketing_consent(p_email text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select c.status = 'granted' and (c.basis = 'express' or c.at > now() - interval '6 months'
      or exists (select 1 from public.cleanguys_invoices i where lower(i.customer_email) = lower(btrim(p_email)) and i.paid_at > now() - interval '24 months'))
    from app.contact_consent c where c.brand_id = 'cleanguys' and c.channel = 'email' and c.email = lower(btrim(p_email)) order by c.at desc limit 1), false) $$;

-- Daily: one code per client a year (a changed birthday gives no second one). A run missed for up to 6 days catches up.
create function app.job_birthdays() returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare k record; v_code text; v_today date := (now() at time zone 'America/Toronto')::date; v_pct integer := app.reward_pct_bps('rewards_birthday_pct') / 100;
  v_ends date := v_today + least(greatest(app.setting_int('rewards_birthday_days', 30), 1), 365); n integer := 0;
begin
  if v_pct = 0 or not app.setting_bool('rewards_on', true) then return jsonb_build_object('n', 0); end if;
  perform pg_advisory_xact_lock(hashtext('job_birthdays'));
  for k in
    select distinct on (lower(c.email)) c.id, lower(c.email) as email, split_part(coalesce(c.name, ''), ' ', 1) as first_name
      from public.cleanguys_customers c
     -- born on February 29: March 1 in a year without one
     where exists (select 1 from generate_series(0, 6) g where c.birthday = to_char(v_today - g, 'MM-DD') or (c.birthday = '02-29' and to_char(v_today - g, 'MM-DD') = '03-01'))
       and not exists (select 1 from app.promo_code o join public.cleanguys_customers ok on ok.id = o.customer_id where lower(ok.email) = lower(c.email) and o.created_at > now() - interval '330 days')
     order by lower(c.email), c.created_at
  loop
    v_code := 'BDAY' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    insert into app.promo_code (code, label, percent_bps, starts_on, ends_on, max_uses, customer_id) values (v_code, 'Birthday, ' || v_pct || '% off', v_pct * 100, v_today, v_ends, 1, k.id);
    if app.marketing_consent(k.email) then
      perform app.notify('client_birthday_code', k.email, jsonb_build_object('first_name', k.first_name, 'code', v_code, 'percent', v_pct, 'until', to_char(v_ends, 'FMMonth FMDD, YYYY')), 'client_birthday_code:' || v_code);
    end if;
    n := n + 1;
  end loop;
  return jsonb_build_object('n', n);
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_reviews' then$old$, $new$    when 'job_birthdays' then return app.job_birthdays();
    when 'job_reviews' then$new$);

-- the client's own page: rewards, and the birthday they gave (an older app that does not send one changes nothing)
select pg_temp.patch_fn('app.client_account(jsonb)'::regprocedure, $old$'texts_on', c.texts_on)$old$, $new$'texts_on', c.texts_on, 'birthday', c.birthday)$new$);
select pg_temp.patch_fn('app.client_account(jsonb)'::regprocedure, $old$    'updates', (select$old$, $new$    'rewards', (select app.client_rewards(me.e) from me),
    'updates', (select$new$);
select pg_temp.patch_fn('app.client_profile_save(jsonb)'::regprocedure, $old$  update public.cleanguys_customers set name$old$,
  $new$  if nullif(btrim(p ->> 'birthday'), '') is not null and (p ->> 'birthday' !~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' or p ->> 'birthday' in ('02-30', '02-31', '04-31', '06-31', '09-31', '11-31')) then
    raise exception 'Give your birthday as a month and a day.' using errcode = 'P0001';
  end if;
  update public.cleanguys_customers set birthday = case when p ? 'birthday' then nullif(btrim(p ->> 'birthday'), '') else birthday end, name$new$);
select pg_temp.patch_fn('app.client_delete(jsonb)'::regprocedure, $old$  update public.cleanguys_customers set name = null,$old$,
  $new$  update app.promo_code set active = false where uses = 0 and customer_id in (select id from public.cleanguys_customers where lower(email) = v_email);
  update public.cleanguys_customers set birthday = null, name = null,$new$);

-- ------------------------------------------------------------------ staff: the tier on the client's lead, quote and job (Sales, Finance, Admin)
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$return app.lead_get(p);$old$,
  $new$return (select x || jsonb_build_object('rewards', app.reward_status(x ->> 'email')) from app.lead_get(p) x);$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$return app.quote_get(p);$old$,
  $new$return (select x || jsonb_build_object('rewards', app.reward_status(x ->> 'email')) from app.quote_get(p) x);$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$return app.job_get(p);$old$,
  $new$return (select x || jsonb_build_object('rewards', case when v_role <> 'dispatch' and not (x ->> 'site')::boolean then app.reward_status(x #>> '{client,email}') end) from app.job_get(p) x);$new$);

revoke all on function app.reward_pct_bps(text), app.reward_status(text), app.client_rewards(text), app.code_discount(text, integer, uuid), app.marketing_consent(text), app.job_birthdays() from public, anon, authenticated;

update app.schema_marker set version = 96, applied_at = now();
