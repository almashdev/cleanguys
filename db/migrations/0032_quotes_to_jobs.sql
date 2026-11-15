-- R2 quotes to booked jobs. One quote per request, built from lines (services, add-ons), HST, rush pricing, a
-- discount code and a hand-set total; sent with an expiry, one reminder, and a way back to Sales when it lapses. The
-- client accepts from the private quote link: picks a date, signs the service agreement, pays the deposit on a large
-- job, and the job lands on the Dispatch list unscheduled with a To-do. Staff can book it at once with a reason.
-- from CarmaCars 0129_offers_and_rentals (one offer per request, expiry, reminders), 0019_booking_app (sign and pay on
-- one page), 2810 (totals follow every line change; a hand-set total), 0016 (request to book); offer became quote.
-- The quotes, jobs and invoices stay in the tables the portals already use (0008): live rows are kept and extended,
-- never rewritten. Rules held here: a quote is accepted once and books one job; an expired quote cannot be accepted;
-- a deposit is asked only on large jobs; a quote changed after it was sent goes back to draft.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('tax_rate_bp', '1300', 'quotes', 'Sales tax (HST)', 'In hundredths of a percent: 1300 is 13 percent, Ontario HST.', true),
  ('quote_valid_days', '14', 'quotes', 'Days a quote stays open', 'After this the quote expires and the request goes back to Sales.', false),
  ('quote_reminder_days', '3', 'quotes', 'Reminder before a quote expires', 'Days before the end when the client gets one reminder.', false),
  ('quote_rush_pct', '25', 'quotes', 'Rush surcharge (percent)', 'Added to the price before tax when a quote is marked rush.', true),
  ('quote_min_days_ahead', '2', 'quotes', 'Earliest date a client can pick', 'Days from today. Staff can still book sooner.', true),
  ('deposit_min_total_cents', '50000', 'payments', 'Deposit on jobs from (cents)', 'Jobs with a total at or above this ask a deposit when accepted. 50000 is $500.', true),
  ('deposit_pct', '25', 'payments', 'Deposit (percent of the total)', null, true),
  ('refund_finance_limit_cents', '25000', 'payments', 'Finance refund limit (cents)', 'Finance can send refunds up to this. Larger refunds need an Admin who did not ask for it.', false),
  ('invoice_due_days', '14', 'payments', 'Days to pay an invoice', null, true),
  ('cancel_free_hours', '48', 'payments', 'Free cancellation until (hours before)', 'Cancelled earlier than this: the deposit comes back in full.', true),
  ('cancel_late_hours', '24', 'payments', 'Late cancellation from (hours before)', null, true),
  ('cancel_mid_fee_pct', '25', 'payments', 'Fee between the two (percent of the total)', 'Kept from the deposit, never more than the deposit.', true),
  ('cancel_late_fee_pct', '50', 'payments', 'Late cancellation fee (percent of the total)', 'Kept from the deposit, never more than the deposit.', true),
  ('added_hour_cents', '7500', 'payments', 'Price of an added hour (cents)', 'Before tax. Used when a client asks for more time on a job.', true),
  ('texts_urgent_on', 'true', 'email', 'Text clients when it is urgent', 'A failed payment, a crew on the way, a job done. Email is always sent; texts go on the shared line.', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ the quote, on the portal's own table
create sequence app.job_number start 5001;
revoke all on sequence app.job_number from public, anon, authenticated;
alter table public.cleanguys_quotes
  add column number            text unique,
  add column view_token        uuid not null default gen_random_uuid() unique,
  add column quote_request_id  uuid unique references app.quote_request (id) on delete set null,
  add column customer_id       uuid references public.cleanguys_customers (id),
  add column phone             text,
  add column subtotal_cents    integer not null default 0 check (subtotal_cents >= 0),
  add column rush              boolean not null default false,
  add column rush_cents        integer not null default 0 check (rush_cents >= 0),
  add column discount_code     text,
  add column discount_cents    integer not null default 0 check (discount_cents >= 0),
  add column override_cents    integer check (override_cents > 0),
  add column tax_cents         integer not null default 0 check (tax_cents >= 0),
  add column total_cents       integer not null default 0 check (total_cents >= 0),
  add column deposit_cents     integer not null default 0 check (deposit_cents >= 0),
  add column note              text check (length(note) <= 1000),
  add column sent_at           timestamptz,
  add column expires_at        timestamptz,
  add column reminded_at       timestamptz,
  add column chosen_date       date,
  add column sign_request_id   uuid references app.sign_request (id),
  add column signed_at         timestamptz,
  add column deposit_paid_at   timestamptz,
  add column accepted_at       timestamptz,
  add column declined_at       timestamptz,
  add column decline_reason    text check (length(decline_reason) <= 500),
  add column job_id            uuid references public.cleanguys_jobs (id),
  add column booked_by         uuid references app.staff (id) on delete set null,
  add column book_reason       text,
  add column updated_at        timestamptz not null default now();
create index cleanguys_quotes_customer_id on public.cleanguys_quotes (customer_id);
create index cleanguys_quotes_sign_request on public.cleanguys_quotes (sign_request_id);
create index cleanguys_quotes_job on public.cleanguys_quotes (job_id);
create index cleanguys_quotes_booked_by on public.cleanguys_quotes (booked_by);
create index cleanguys_quotes_open on public.cleanguys_quotes (expires_at) where status = 'sent';
-- the older rows get a number, so every quote can be found by one
update public.cleanguys_quotes set number = 'CG-Q-' || nextval('app.quote_request_number') where number is null;

alter table public.cleanguys_jobs
  add column quote_id       uuid references public.cleanguys_quotes (id),
  add column preferred_date date,
  add column cancelled_at   timestamptz,
  add column cancel_reason  text,
  add column cancelled_by   text check (cancelled_by in ('client', 'staff'));
create index cleanguys_jobs_quote on public.cleanguys_jobs (quote_id);

create table app.quote_line (
  id           uuid primary key default gen_random_uuid(),
  quote_id     uuid not null references public.cleanguys_quotes (id) on delete cascade,
  position     integer not null default 1,
  kind         text not null default 'service' check (kind in ('service', 'addon')),
  service_slug text references app.service (slug),
  label        text not null check (length(btrim(label)) between 2 and 120),
  quantity     numeric(10, 2) not null default 1 check (quantity > 0 and quantity <= 10000),
  unit_cents   integer not null check (unit_cents >= 0 and unit_cents <= 10000000),
  total_cents  integer not null check (total_cents >= 0)
);
create index quote_line_quote on app.quote_line (quote_id, position);
create index quote_line_service on app.quote_line (service_slug);

-- Seasonal promo codes an Admin makes (the prize game codes of 0024 work on quotes too).
create table app.promo_code (
  code         text primary key check (code ~ '^[A-Z0-9]{3,20}$'),
  label        text not null check (length(label) between 2 and 60),
  percent_bps  integer check (percent_bps between 1 and 5000),
  amount_cents integer check (amount_cents between 1 and 100000),
  starts_on    date,
  ends_on      date,
  max_uses     integer check (max_uses > 0),
  uses         integer not null default 0,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  check ((percent_bps is null) <> (amount_cents is null))
);

alter table app.todo add column job_id uuid references public.cleanguys_jobs (id) on delete cascade;
create index todo_job on app.todo (job_id);

do $$
declare t text;
begin
  foreach t in array array['quote_line', 'promo_code'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- a quote that lapses or is declined can be quoted again
insert into app.status_flow (kind, from_status, to_status) values ('quote', 'expired', 'requested'), ('quote', 'declined', 'requested'), ('quote', 'quoted', 'requested')
on conflict do nothing;

-- ------------------------------------------------------------------ helpers
create function app.money(p_cents bigint) returns text language sql immutable set search_path = '' as $$
  select to_char(coalesce(p_cents, 0) / 100.0, 'FM$999,999,990.00') $$;
create function app.cents(p text) returns integer language plpgsql immutable set search_path = '' as $$
declare v numeric;
begin
  begin v := replace(replace(btrim(coalesce(p, '')), '$', ''), ',', '')::numeric; exception when others then return null; end;
  if v is null or v < 0 or v > 1000000 then return null; end if;
  return round(v * 100)::integer;
end $$;

-- The client record for an email (the portal's customer table), made when it is new.
create function app.customer_for(p_email text, p_name text default null, p_phone text default null, p_address text default null, p_city text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_email = '' then return null; end if;
  select id into v_id from public.cleanguys_customers where lower(email) = v_email order by created_at limit 1;
  if v_id is null then
    insert into public.cleanguys_customers (email, name, phone, address, city) values (v_email, nullif(btrim(p_name), ''), nullif(btrim(p_phone), ''), nullif(btrim(p_address), ''), nullif(btrim(p_city), ''))
    returning id into v_id;
  else
    update public.cleanguys_customers set name = coalesce(name, nullif(btrim(p_name), '')), phone = coalesce(phone, nullif(btrim(p_phone), '')),
      address = coalesce(address, nullif(btrim(p_address), '')), city = coalesce(city, nullif(btrim(p_city), '')) where id = v_id;
  end if;
  return v_id;
end $$;

-- A discount for a code: a seasonal promo code, or an unused prize game code. Null: not a valid code.
create function app.code_discount(p_code text, p_subtotal integer) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c text := upper(btrim(coalesce(p_code, ''))); pr app.promo_code; z app.game_prize; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  if c = '' then return null; end if;
  select * into pr from app.promo_code where code = c and active and (starts_on is null or starts_on <= v_today) and (ends_on is null or ends_on >= v_today) and (max_uses is null or uses < max_uses);
  if found then
    return jsonb_build_object('code', c, 'label', pr.label, 'source', 'promo', 'cents', least(p_subtotal, coalesce(pr.amount_cents, round(p_subtotal * pr.percent_bps / 10000.0)::integer)));
  end if;
  select z2.* into z from app.game_claim g join app.game_prize z2 on z2.key = g.prize_key where g.code = c and g.used_at is null and g.expires_at > now();
  if found and not z.replay then
    return jsonb_build_object('code', c, 'label', z.label, 'source', 'game', 'cents', least(p_subtotal, coalesce(z.amount_cents, round(p_subtotal * z.percent_bps / 10000.0)::integer)));
  end if;
  return null;
end $$;

-- Totals follow every change: lines, rush, a code or a hand-set price. The hand-set price replaces the price before
-- tax; tax is always worked out. The portal's dollar columns are kept in step so the older screens read the same.
create function app.quote_recalc(p_id uuid) returns public.cleanguys_quotes language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes; v_sub integer; v_rush integer; v_disc integer := 0; v_net integer; v_tax integer; v_total integer; v_dep integer := 0; d jsonb;
begin
  select * into q from public.cleanguys_quotes where id = p_id for update;
  select coalesce(sum(total_cents), 0) into v_sub from app.quote_line where quote_id = p_id;
  v_rush := case when q.rush then round(v_sub * app.setting_int('quote_rush_pct', 25) / 100.0)::integer else 0 end;
  if q.discount_code is not null then d := app.code_discount(q.discount_code, v_sub + v_rush); v_disc := coalesce((d ->> 'cents')::integer, 0); end if;
  v_net := coalesce(q.override_cents, greatest(v_sub + v_rush - v_disc, 0));
  v_tax := round(v_net * app.setting_int('tax_rate_bp', 1300) / 10000.0)::integer;
  v_total := v_net + v_tax;
  if v_total >= app.setting_int('deposit_min_total_cents', 50000) then v_dep := round(v_total * app.setting_int('deposit_pct', 25) / 100.0)::integer; end if;
  update public.cleanguys_quotes set subtotal_cents = v_sub, rush_cents = v_rush, discount_cents = v_disc, tax_cents = v_tax, total_cents = v_total, deposit_cents = v_dep,
    quoted_amount_cad = case when v_total > 0 then v_total / 100.0 end, updated_at = now()
  where id = p_id returning * into q;
  return q;
end $$;

create function app.quote_row(q public.cleanguys_quotes) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', q.id, 'number', q.number, 'status', q.status, 'token', q.view_token, 'name', q.customer_name, 'email', q.customer_email, 'phone', q.phone,
    'service', initcap(replace(coalesce(q.service_type, ''), '_', ' ')), 'address', q.service_address, 'preferred_date', q.preferred_date, 'chosen_date', q.chosen_date,
    'subtotal_cents', q.subtotal_cents, 'rush', q.rush, 'rush_cents', q.rush_cents, 'discount_code', q.discount_code, 'discount_cents', q.discount_cents, 'override_cents', q.override_cents,
    'tax_cents', q.tax_cents, 'total_cents', q.total_cents, 'deposit_cents', q.deposit_cents, 'note', q.note, 'sent_at', q.sent_at, 'expires_at', q.expires_at,
    'signed_at', q.signed_at, 'deposit_paid_at', q.deposit_paid_at, 'accepted_at', q.accepted_at, 'declined_at', q.declined_at, 'decline_reason', q.decline_reason,
    'job_id', q.job_id, 'job_number', (select job_number from public.cleanguys_jobs where id = q.job_id), 'booked_by', (select name from app.staff where id = q.booked_by), 'book_reason', q.book_reason,
    'request_id', q.quote_request_id, 'created_at', q.created_at,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'service_slug', l.service_slug, 'label', l.label, 'quantity', l.quantity, 'unit_cents', l.unit_cents, 'total_cents', l.total_cents) order by l.position), '[]'::jsonb)
                from app.quote_line l where l.quote_id = q.id)) $$;

-- ------------------------------------------------------------------ staff: build and send
-- The quote for a website request: one per request, made the first time staff open the quote panel.
create function app.quote_draft(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r app.quote_request; q public.cleanguys_quotes; s app.service; v_customer uuid;
begin
  select * into r from app.quote_request where id = (p ->> 'request_id')::uuid;
  if not found then raise exception 'That quote request was not found.' using errcode = 'P0001'; end if;
  if not app.lead_seen((select owner_id from app.lead where id = r.lead_id)) then raise exception 'This lead belongs to someone else.' using errcode = '42501'; end if;
  select * into q from public.cleanguys_quotes where quote_request_id = r.id;
  if found then return app.quote_row(q); end if;
  if r.email is null then raise exception 'Add the client''s email to the lead first: the quote is sent by email.' using errcode = 'P0001'; end if;
  select * into s from app.service where slug = r.service_slug;
  v_customer := app.customer_for(r.email, r.name, r.phone, r.address_line, r.city);
  insert into public.cleanguys_quotes (customer_email, customer_name, phone, service_type, service_address, preferred_date, notes, status, number, quote_request_id, customer_id)
  values (r.email, r.name, r.phone, replace(r.service_slug, '-', '_'), jsonb_build_object('line1', r.address_line, 'city', r.city, 'postal', r.postal, 'property_type', r.property_type),
          r.preferred_date, r.notes, 'pending', r.number, r.id, v_customer)
  returning * into q;
  insert into app.quote_line (quote_id, position, kind, service_slug, label, quantity, unit_cents, total_cents)
  values (q.id, 1, 'service', s.slug, s.name, 1, coalesce(s.from_price_cents, 0), coalesce(s.from_price_cents, 0));
  q := app.quote_recalc(q.id);
  perform app.live_bump(array['leads', 'quotes']);
  return app.quote_row(q);
end $$;

-- Staff save the lines. A sent quote that changes goes back to draft (its open pay link closes) until sent again.
-- p: id, lines [{label, service_slug, kind, quantity, unit (dollars)}], rush, code, total (hand-set, dollars, before tax), note
create function app.quote_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes; l jsonb; i integer := 0; v_unit integer; v_qty numeric; v_code text := nullif(upper(btrim(coalesce(p ->> 'code', ''))), '');
begin
  select * into q from public.cleanguys_quotes where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  if q.status not in ('pending', 'sent') then raise exception 'This quote is % and cannot be changed. Reopen it first.', q.status using errcode = 'P0001'; end if;
  if jsonb_typeof(p -> 'lines') is distinct from 'array' or jsonb_array_length(p -> 'lines') = 0 then raise exception 'Add at least one line to the quote.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p -> 'lines') > 30 then raise exception 'A quote can have 30 lines at most.' using errcode = 'P0001'; end if;
  if v_code is not null and app.code_discount(v_code, 1000000) is null then raise exception 'That code is not valid, already used or ended.' using errcode = 'P0001'; end if;
  delete from app.quote_line where quote_id = q.id;
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    i := i + 1;
    v_unit := app.cents(l ->> 'unit');
    begin v_qty := coalesce(nullif(l ->> 'quantity', ''), '1')::numeric; exception when others then v_qty := null; end;
    if v_unit is null then raise exception 'Line %: enter the price in dollars.', i using errcode = 'P0001'; end if;
    if v_qty is null or v_qty <= 0 or v_qty > 10000 then raise exception 'Line %: enter a quantity above zero.', i using errcode = 'P0001'; end if;
    if length(btrim(coalesce(l ->> 'label', ''))) < 2 then raise exception 'Line %: say what the work is.', i using errcode = 'P0001'; end if;
    insert into app.quote_line (quote_id, position, kind, service_slug, label, quantity, unit_cents, total_cents)
    values (q.id, i, case when l ->> 'kind' = 'addon' then 'addon' else 'service' end, (select slug from app.service where slug = l ->> 'service_slug'),
            left(btrim(l ->> 'label'), 120), v_qty, v_unit, round(v_qty * v_unit)::integer);
  end loop;
  update public.cleanguys_quotes set rush = coalesce((p ->> 'rush')::boolean, false), discount_code = v_code,
    override_cents = case when nullif(btrim(coalesce(p ->> 'total', '')), '') is null then null else app.cents(p ->> 'total') end,
    note = nullif(btrim(left(coalesce(p ->> 'note', ''), 1000)), ''), status = 'pending', updated_at = now()
  where id = q.id;
  if nullif(btrim(coalesce(p ->> 'total', '')), '') is not null and app.cents(p ->> 'total') is null then raise exception 'Enter the hand-set price in dollars, or leave it empty.' using errcode = 'P0001'; end if;
  update app.payment_request set status = 'canceled' where reference = q.number and status = 'open';
  q := app.quote_recalc(q.id);
  perform app.live_bump(array['quotes', 'leads']);
  return app.quote_row(q);
end $$;

create function app.quote_send(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes; v_req app.quote_request;
begin
  select * into q from public.cleanguys_quotes where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  if q.status not in ('pending', 'sent') then raise exception 'This quote is % and cannot be sent. Reopen it first.', q.status using errcode = 'P0001'; end if;
  if q.total_cents <= 0 then raise exception 'Add the price before sending the quote.' using errcode = 'P0001'; end if;
  update public.cleanguys_quotes set status = 'sent', sent_at = now(), reminded_at = null, valid_until = ((now() + make_interval(days => app.setting_int('quote_valid_days', 14))) at time zone 'America/Toronto')::date,
    expires_at = now() + make_interval(days => app.setting_int('quote_valid_days', 14)), updated_at = now()
  where id = q.id returning * into q;
  if q.quote_request_id is not null then
    select * into v_req from app.quote_request where id = q.quote_request_id for update;
    if v_req.status <> 'quoted' then
      perform app.assert_flow('quote', v_req.status, 'quoted');
      update app.quote_request set status = 'quoted', updated_at = now() where id = v_req.id;
      insert into app.status_history (kind, subject_id, from_status, to_status, staff_id) values ('quote', v_req.id, v_req.status, 'quoted', app.actor());
    end if;
    update app.lead set status = 'quoted', updated_at = now(), last_contact_at = now(), owner_id = coalesce(owner_id, app.actor())
     where id = v_req.lead_id and status in ('new', 'contacted', 'qualified');
  end if;
  insert into app.activity (kind, summary, url) values ('quote', 'Quote ' || q.number || ' sent for ' || app.money(q.total_cents), '/staff/quotes/' || q.id);
  perform app.live_bump(array['quotes', 'leads', 'activity']);
  return app.quote_row(q);
end $$;

-- Withdraw a sent quote (the client is told), or reopen a closed one as a draft.
create function app.quote_withdraw(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes;
begin
  update public.cleanguys_quotes set status = 'withdrawn', updated_at = now() where id = (p ->> 'id')::uuid and status = 'sent' returning * into q;
  if not found then raise exception 'Only a sent quote can be withdrawn.' using errcode = 'P0001'; end if;
  update app.payment_request set status = 'canceled' where reference = q.number and status = 'open';
  perform app.notify('client_quote_withdrawn', q.customer_email, jsonb_build_object('first_name', split_part(coalesce(q.customer_name, ''), ' ', 1), 'number', q.number,
    'service', initcap(replace(coalesce(q.service_type, ''), '_', ' ')), 'reason', nullif(btrim(left(coalesce(p ->> 'reason', ''), 300)), '')), 'client_quote_withdrawn:' || q.id || ':' || q.sent_at);
  insert into app.activity (kind, summary, url) values ('quote', 'Quote ' || q.number || ' withdrawn', '/staff/quotes/' || q.id);
  perform app.live_bump(array['quotes', 'activity']);
  return app.quote_row(q);
end $$;

create function app.quote_reopen(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes; v_req app.quote_request;
begin
  update public.cleanguys_quotes set status = 'pending', declined_at = null, decline_reason = null, sign_request_id = null, signed_at = null, chosen_date = null, updated_at = now()
   where id = (p ->> 'id')::uuid and status in ('expired', 'declined', 'withdrawn') returning * into q;
  if not found then raise exception 'Only an expired, declined or withdrawn quote can be reopened.' using errcode = 'P0001'; end if;
  if q.quote_request_id is not null then
    select * into v_req from app.quote_request where id = q.quote_request_id for update;
    if v_req.status in ('expired', 'declined', 'quoted') then
      update app.quote_request set status = 'requested', updated_at = now() where id = v_req.id;
      insert into app.status_history (kind, subject_id, from_status, to_status, staff_id) values ('quote', v_req.id, v_req.status, 'requested', app.actor());
    end if;
  end if;
  perform app.live_bump(array['quotes', 'leads']);
  return app.quote_row(q);
end $$;

-- ------------------------------------------------------------------ booking: the quote becomes a job
-- Once: the job is made unscheduled for Dispatch, with its lines, a To-do and the emails. Called when the client has
-- signed and (on a large job) paid the deposit, or when staff book it at once.
create function app.quote_book(p_id uuid) returns public.cleanguys_jobs language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes; j public.cleanguys_jobs; v_req app.quote_request;
begin
  select * into q from public.cleanguys_quotes where id = p_id for update;
  if q.job_id is not null then select * into j from public.cleanguys_jobs where id = q.job_id; return j; end if;
  insert into public.cleanguys_jobs (job_number, customer_id, customer_email, service_type, service_address, status, quoted_amount_cad, preferred_date, notes, quote_id)
  values ('CG-J-' || nextval('app.job_number'), coalesce(q.customer_id, app.customer_for(q.customer_email, q.customer_name, q.phone)), q.customer_email,
          coalesce(q.service_type, 'exterior_cleaning'), coalesce(q.service_address, '{}'::jsonb), 'quote_accepted', q.total_cents / 100.0,
          coalesce(q.chosen_date, q.preferred_date), q.notes, q.id)
  returning * into j;
  insert into public.cleanguys_job_items (job_id, description, quantity, unit_price_cad, total_cad)
  select j.id, l.label, l.quantity, l.unit_cents / 100.0, l.total_cents / 100.0 from app.quote_line l where l.quote_id = q.id order by l.position;
  update public.cleanguys_quotes set status = 'accepted', accepted_at = coalesce(accepted_at, now()), job_id = j.id, updated_at = now() where id = q.id;
  if q.quote_request_id is not null then
    select * into v_req from app.quote_request where id = q.quote_request_id for update;
    if v_req.status <> 'accepted' then
      if v_req.status = 'requested' then update app.quote_request set status = 'quoted' where id = v_req.id; v_req.status := 'quoted'; end if;
      update app.quote_request set status = 'accepted', updated_at = now() where id = v_req.id;
      insert into app.status_history (kind, subject_id, from_status, to_status, staff_id) values ('quote', v_req.id, v_req.status, 'accepted', app.actor());
    end if;
    update app.lead set status = 'won', updated_at = now() where id = v_req.lead_id and status in ('new', 'contacted', 'qualified', 'quoted');
  end if;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
  values ('Schedule job ' || j.job_number, initcap(replace(j.service_type, '_', ' ')) || coalesce(', client asks for ' || to_char(j.preferred_date, 'FMMonth FMDD'), ''), 1, 'quote', 'job_schedule', 'dispatch',
          now() + interval '4 hours', (now() at time zone 'America/Toronto')::date, j.id, '/staff/jobs/' || j.id);
  perform app.notify('client_booking_confirmed', q.customer_email, jsonb_build_object('first_name', split_part(coalesce(q.customer_name, ''), ' ', 1), 'job_number', j.job_number,
    'service', initcap(replace(j.service_type, '_', ' ')), 'total', app.money(q.total_cents), 'deposit', case when q.deposit_paid_at is not null then app.money(q.deposit_cents) end,
    'date', to_char(j.preferred_date, 'FMDay, FMMonth FMDD')), 'client_booking_confirmed:' || q.id);
  perform app.notify_staff('staff_quote_accepted', array['sales', 'dispatch'], 'Quote ' || q.number || ' accepted: schedule ' || j.job_number, '/staff/jobs/' || j.id,
    jsonb_build_object('number', q.number, 'job_number', j.job_number, 'total', app.money(q.total_cents), 'booked_by_staff', q.booked_by is not null), 'normal', 'staff_quote_accepted:' || q.id);
  insert into app.activity (kind, summary, url) values ('job', 'Quote ' || q.number || ' booked as job ' || j.job_number, '/staff/jobs/' || j.id);
  perform app.live_bump(array['quotes', 'jobs', 'todos', 'leads', 'activity']);
  return j;
end $$;

-- Staff "book it now": the client said yes on the phone. No signature or deposit is asked; the reason is kept.
create function app.quote_book_now(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes; j public.cleanguys_jobs; v_date date;
begin
  select * into q from public.cleanguys_quotes where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  if q.status not in ('pending', 'sent') then raise exception 'This quote is % and cannot be booked.', q.status using errcode = 'P0001'; end if;
  if q.total_cents <= 0 then raise exception 'Add the price before booking.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then raise exception 'Write why it is booked without the client''s signature (for example: agreed on the phone).' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_date := (p ->> 'date')::date; end if;
  if v_date is not null and v_date < (now() at time zone 'America/Toronto')::date then raise exception 'Choose a date from today on.' using errcode = 'P0001'; end if;
  update public.cleanguys_quotes set booked_by = app.actor(), book_reason = btrim(left(p ->> 'reason', 300)), chosen_date = coalesce(v_date, chosen_date) where id = q.id;
  j := app.quote_book(q.id);
  return jsonb_build_object('ok', true, 'job_id', j.id, 'job_number', j.job_number);
end $$;

-- ------------------------------------------------------------------ client: the private quote link
create function app.quote_by_token(p_token text) returns public.cleanguys_quotes language sql stable security definer set search_path = '' as $$
  select * from public.cleanguys_quotes where p_token ~ '^[0-9a-f-]{36}$' and view_token = p_token::uuid $$;

create function app.quote_view(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes := app.quote_by_token(p ->> 'token'); v_pay app.payment_request;
begin
  if q.id is null then return null; end if;
  -- a quote past its time reads as expired at once, even before the hourly job runs
  if q.status = 'sent' and q.expires_at <= now() and q.deposit_paid_at is null then q := app.quote_expire(q.id); end if;
  select * into v_pay from app.payment_request where reference = q.number and status = 'open' and expires_at > now() order by created_at desc limit 1;
  return app.quote_row(q) - 'booked_by' - 'book_reason' - 'request_id' || jsonb_build_object(
    'open', q.status = 'sent' and q.expires_at > now(),
    'min_date', ((now() at time zone 'America/Toronto')::date + app.setting_int('quote_min_days_ahead', 2)),
    'tax_rate_bp', app.setting_int('tax_rate_bp', 1300), 'rush_pct', app.setting_int('quote_rush_pct', 25),
    'needs_deposit', q.deposit_cents > 0 and q.deposit_paid_at is null,
    'cancel', jsonb_build_object('free_hours', app.setting_int('cancel_free_hours', 48), 'late_hours', app.setting_int('cancel_late_hours', 24),
      'mid_pct', app.setting_int('cancel_mid_fee_pct', 25), 'late_pct', app.setting_int('cancel_late_fee_pct', 50)),
    'agreement_version', (select version from app.agreement_version where kind = 'service_agreement' order by version desc limit 1),
    'updates', app.client_updates(q.customer_email, q.number));
end $$;

-- The client applies a code from the quote page (rate checked by the server first).
create function app.quote_code(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes := app.quote_by_token(p ->> 'token'); d jsonb;
begin
  if q.id is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  if q.status <> 'sent' or q.expires_at <= now() then raise exception 'This quote is not open, so a code cannot be added.' using errcode = 'P0001'; end if;
  if q.signed_at is not null then raise exception 'The agreement is already signed at this price.' using errcode = 'P0001'; end if;
  if q.override_cents is not null then raise exception 'This quote has a set price. Reply to the quote email and we will apply your code.' using errcode = 'P0001'; end if;
  d := app.code_discount(p ->> 'code', q.subtotal_cents + q.rush_cents);
  if d is null then raise exception 'That code is not valid, already used or ended.' using errcode = 'P0001'; end if;
  update public.cleanguys_quotes set discount_code = d ->> 'code' where id = q.id;
  q := app.quote_recalc(q.id);
  return app.quote_row(q) - 'booked_by' - 'book_reason' - 'request_id';
end $$;

-- Accept, step 1: the date and the facts the service agreement is filled with. The server then makes the sign link
-- (kit esign) and stores it with quote_sign_link.
create function app.quote_accept_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes := app.quote_by_token(p ->> 'token'); v_date date; v_min date := (now() at time zone 'America/Toronto')::date + app.setting_int('quote_min_days_ahead', 2);
begin
  if q.id is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  if q.status = 'accepted' then raise exception 'This quote is already accepted. Your job is booked.' using errcode = 'P0001'; end if;
  if q.status <> 'sent' then raise exception 'This quote is not open any more. Reply to the quote email and we send a fresh one.' using errcode = 'P0001'; end if;
  if q.expires_at <= now() then raise exception 'This quote has expired. Reply to the quote email and we send a fresh one.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_date := (p ->> 'date')::date; end if;
  if v_date is null then raise exception 'Choose the date you would like us to come.' using errcode = 'P0001'; end if;
  if v_date < v_min then raise exception 'Choose a date from % on. For something sooner, call us.', to_char(v_min, 'FMMonth FMDD') using errcode = 'P0001'; end if;
  if v_date > (now() at time zone 'America/Toronto')::date + 365 then raise exception 'Choose a date within the next year.' using errcode = 'P0001'; end if;
  if not coalesce((p ->> 'terms')::boolean, false) then raise exception 'Tick the box to accept the service terms.' using errcode = 'P0001'; end if;
  update public.cleanguys_quotes set chosen_date = v_date, updated_at = now() where id = q.id;
  return jsonb_build_object('quote_id', q.id, 'number', q.number, 'party_id', coalesce(q.customer_id, app.customer_for(q.customer_email, q.customer_name, q.phone)),
    'signer_name', coalesce(nullif(btrim(q.customer_name), ''), split_part(q.customer_email, '@', 1)), 'signer_email', q.customer_email,
    'fields', jsonb_build_object('client_name', coalesce(nullif(btrim(q.customer_name), ''), q.customer_email), 'quote_number', q.number,
      'service', initcap(replace(coalesce(q.service_type, ''), '_', ' ')),
      'address', coalesce(nullif(concat_ws(', ', nullif(q.service_address ->> 'line1', ''), nullif(q.service_address ->> 'city', ''), nullif(q.service_address ->> 'postal', '')), ''), 'The address on the quote'),
      'date', to_char(v_date, 'FMDay, FMMonth FMDD, YYYY'), 'total', app.money(q.total_cents), 'deposit', case when q.deposit_cents > 0 then app.money(q.deposit_cents) else 'No deposit' end,
      'free_hours', app.setting_int('cancel_free_hours', 48), 'late_hours', app.setting_int('cancel_late_hours', 24),
      'mid_pct', app.setting_int('cancel_mid_fee_pct', 25), 'late_pct', app.setting_int('cancel_late_fee_pct', 50), 'due_days', app.setting_int('invoice_due_days', 14)));
end $$;

create function app.quote_sign_link(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes := app.quote_by_token(p ->> 'token');
begin
  if q.id is null or q.status <> 'sent' then raise exception 'This quote is not open any more.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.sign_request where id = (p ->> 'sign_request_id')::uuid and subject = 'quote:' || q.number and status = 'open') then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  update public.cleanguys_quotes set sign_request_id = (p ->> 'sign_request_id')::uuid where id = q.id;
  return jsonb_build_object('ok', true);
end $$;

-- A signature on a quote's agreement: the quote is signed, and with no deposit to pay the job is booked at once.
create function app.quote_signed() returns trigger language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes;
begin
  if new.status = 'signed' and old.status is distinct from 'signed' and new.subject like 'quote:%' then
    select * into q from public.cleanguys_quotes where sign_request_id = new.id for update;
    if q.id is null or q.status <> 'sent' then return new; end if;
    update public.cleanguys_quotes set signed_at = now(), terms_version = 'service_agreement v' || (select version from app.agreement_version where id = new.agreement_version_id) where id = q.id;
    perform app.notify('client_agreement_signed', q.customer_email, jsonb_build_object('first_name', split_part(coalesce(q.customer_name, ''), ' ', 1), 'number', q.number,
      'quote_url', app.setting_text('site_origin') || '/q/' || q.view_token, 'deposit', case when q.deposit_cents > 0 and q.deposit_paid_at is null then app.money(q.deposit_cents) end),
      'client_agreement_signed:' || new.id);
    if q.deposit_cents = 0 or q.deposit_paid_at is not null then perform app.quote_book(q.id); end if;
  end if;
  return new;
end $$;
alter table public.cleanguys_quotes add column terms_version text;
create trigger sign_request_quote_signed after update of status on app.sign_request for each row execute function app.quote_signed();

-- The client declines, with an optional reason. Sales are told and the lead stays open for them.
create function app.quote_decline(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes := app.quote_by_token(p ->> 'token'); v_req app.quote_request;
begin
  if q.id is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  if q.status <> 'sent' then raise exception 'This quote is not open any more.' using errcode = 'P0001'; end if;
  update public.cleanguys_quotes set status = 'declined', declined_at = now(), decline_reason = nullif(btrim(left(coalesce(p ->> 'reason', ''), 500)), ''), updated_at = now() where id = q.id returning * into q;
  update app.payment_request set status = 'canceled' where reference = q.number and status = 'open';
  if q.quote_request_id is not null then
    select * into v_req from app.quote_request where id = q.quote_request_id for update;
    if v_req.status = 'quoted' then
      update app.quote_request set status = 'declined', updated_at = now() where id = v_req.id;
      insert into app.status_history (kind, subject_id, from_status, to_status) values ('quote', v_req.id, 'quoted', 'declined');
    end if;
  end if;
  perform app.notify_staff('staff_quote_declined', array['sales'], 'Quote ' || q.number || ' declined', '/staff/quotes/' || q.id,
    jsonb_build_object('number', q.number, 'reason', q.decline_reason, 'total', app.money(q.total_cents)), 'normal', 'staff_quote_declined:' || q.id || ':' || q.sent_at);
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
  values ('Call about declined quote ' || q.number, coalesce(q.decline_reason, 'No reason given'), 2, 'quote', 'quote_declined', 'sales', now() + interval '1 day', (now() at time zone 'America/Toronto')::date + 1, '/staff/quotes/' || q.id);
  perform app.live_bump(array['quotes', 'todos', 'leads']);
  return jsonb_build_object('ok', true);
end $$;

-- An expired quote: closed, the request goes back to Sales as a lead to follow up, the client is told once.
create function app.quote_expire(p_id uuid) returns public.cleanguys_quotes language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes; v_req app.quote_request;
begin
  update public.cleanguys_quotes set status = 'expired', updated_at = now() where id = p_id and status = 'sent' and expires_at <= now() and deposit_paid_at is null returning * into q;
  if not found then select * into q from public.cleanguys_quotes where id = p_id; return q; end if;
  update app.payment_request set status = 'canceled' where reference = q.number and status = 'open';
  update app.sign_request set status = 'void', closed_at = now(), closed_reason = 'quote expired' where id = q.sign_request_id and status = 'open';
  if q.quote_request_id is not null then
    select * into v_req from app.quote_request where id = q.quote_request_id for update;
    if v_req.status = 'quoted' then
      update app.quote_request set status = 'expired', updated_at = now() where id = v_req.id;
      insert into app.status_history (kind, subject_id, from_status, to_status) values ('quote', v_req.id, 'quoted', 'expired');
    end if;
    update app.lead set status = 'contacted', next_step = 'Quote ' || q.number || ' expired: call and requote', updated_at = now() where id = v_req.lead_id and status = 'quoted';
  end if;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, lead_id, url)
  values ('Quote ' || q.number || ' expired: follow up', app.money(q.total_cents) || ' for ' || initcap(replace(coalesce(q.service_type, ''), '_', ' ')), 2, 'quote', 'quote_expired', 'sales',
          now() + interval '1 day', (now() at time zone 'America/Toronto')::date + 1, v_req.lead_id, coalesce('/staff/leads/' || v_req.lead_id, '/staff/quotes/' || q.id));
  perform app.notify('client_quote_expired', q.customer_email, jsonb_build_object('first_name', split_part(coalesce(q.customer_name, ''), ' ', 1), 'number', q.number,
    'service', initcap(replace(coalesce(q.service_type, ''), '_', ' '))), 'client_quote_expired:' || q.id || ':' || q.sent_at);
  perform app.notify_staff('staff_quote_expired', array['sales'], 'Quote ' || q.number || ' expired', coalesce('/staff/leads/' || v_req.lead_id, '/staff/quotes/' || q.id),
    jsonb_build_object('number', q.number, 'total', app.money(q.total_cents)), 'normal', 'staff_quote_expired:' || q.id || ':' || q.sent_at);
  perform app.live_bump(array['quotes', 'leads', 'todos']);
  return q;
end $$;

-- Hourly: one reminder before a quote ends, then quotes past their time expire.
create function app.job_quote_followups() returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes; n_rem integer := 0; n_exp integer := 0;
begin
  for q in select * from public.cleanguys_quotes where status = 'sent' and reminded_at is null and expires_at > now() and signed_at is null
             and expires_at <= now() + make_interval(days => app.setting_int('quote_reminder_days', 3)) for update skip locked loop
    perform app.notify('client_quote_reminder', q.customer_email, jsonb_build_object('first_name', split_part(coalesce(q.customer_name, ''), ' ', 1), 'number', q.number,
      'service', initcap(replace(coalesce(q.service_type, ''), '_', ' ')), 'amount', app.money(q.total_cents), 'quote_url', app.setting_text('site_origin') || '/q/' || q.view_token,
      'valid_until', to_char(q.expires_at at time zone 'America/Toronto', 'FMMonth FMDD')), 'client_quote_reminder:' || q.id || ':' || q.sent_at);
    update public.cleanguys_quotes set reminded_at = now() where id = q.id;
    n_rem := n_rem + 1;
  end loop;
  for q in select * from public.cleanguys_quotes where status = 'sent' and expires_at <= now() and deposit_paid_at is null for update skip locked loop
    perform app.quote_expire(q.id);
    n_exp := n_exp + 1;
  end loop;
  return jsonb_build_object('reminders', n_rem, 'expired', n_exp);
end $$;

-- ------------------------------------------------------------------ the deposit
-- The client starts paying the deposit from the quote link, after signing. One open pay link per quote; the server
-- made the link's token and passes only its hash.
create function app.deposit_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes := app.quote_by_token(p ->> 'token'); v_id uuid; v_party uuid;
begin
  if q.id is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  if q.deposit_paid_at is not null then raise exception 'The deposit is already paid. Your job is booked.' using errcode = 'P0001'; end if;
  if q.status <> 'sent' or q.expires_at <= now() then raise exception 'This quote is not open any more. Reply to the quote email and we send a fresh one.' using errcode = 'P0001'; end if;
  if q.signed_at is null then raise exception 'Sign the service agreement first.' using errcode = 'P0001'; end if;
  if q.deposit_cents <= 0 then raise exception 'This job needs no deposit.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  v_party := coalesce(q.customer_id, app.customer_for(q.customer_email, q.customer_name, q.phone));
  update app.payment_request set status = 'canceled' where reference = q.number and status = 'open';
  insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, reason, expires_at)
  values (p ->> 'token_sha256', q.number, v_party, 'charge', q.deposit_cents, 'Deposit for quote ' || q.number, now() + interval '2 hours') returning id into v_id;
  return jsonb_build_object('payreq_id', v_id, 'reference', q.number, 'amount_cents', q.deposit_cents, 'currency', 'cad', 'description', 'CleanGuys deposit, quote ' || q.number,
    'party', jsonb_build_object('id', v_party, 'email', q.customer_email, 'name', coalesce(q.customer_name, '')),
    'customer_id', (select customer_id from app.payment_customer where party_id = v_party));
end $$;

-- ------------------------------------------------------------------ the existing triggers learn about quotes
-- 0029's quote email gets the quote link and the deposit; a quote staff make from a website request is not a new
-- request (the client already had the receipt), and a job booked from a quote has its own confirmation.
select pg_temp.patch_fn('app.quote_notice()'::regprocedure,
  $old$'valid_until', to_char(new.valid_until, 'FMMonth FMDD, YYYY')), 'client_quote_ready:' || new.id || ':' || new.quoted_amount_cad);$old$,
  $new$'valid_until', to_char(new.valid_until, 'FMMonth FMDD, YYYY'), 'number', new.number, 'quote_url', app.setting_text('site_origin') || '/q/' || new.view_token,
      'deposit', case when new.deposit_cents > 0 then app.money(new.deposit_cents) end, 'rush', new.rush), 'client_quote_ready:' || new.id || ':' || new.quoted_amount_cad || ':' || coalesce(new.sent_at::text, ''));$new$);
select pg_temp.patch_fn('app.portal_request_notice()'::regprocedure, $old$begin
  perform app.notify($old$, $new$begin
  if new.quote_request_id is not null then return new; end if;
  perform app.notify($new$);
select pg_temp.patch_fn('app.job_request_notice()'::regprocedure, $old$if new.fleet_id is null then$old$, $new$if new.fleet_id is null and new.quote_id is null then$new$);

-- A job that gets its crew and date closes its scheduling To-do.
create function app.job_todo_autoclose() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.scheduled_date is not null and new.fleet_id is not null and (old.scheduled_date is null or old.fleet_id is null) or new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    update app.todo set done_at = now(), closed_by = 'rule' where job_id = new.id and kind = 'job_schedule' and done_at is null;
    perform app.live_bump(array['todos', 'jobs']);
  end if;
  return new;
end $$;
create trigger job_todo_autoclose after update on public.cleanguys_jobs for each row execute function app.job_todo_autoclose();

-- ------------------------------------------------------------------ the service agreement, version 1
insert into app.agreement_version (kind, version, title, body, body_sha256) select 'service_agreement', 1, 'CleanGuys Service Agreement', b, app.sha256_hex(b) from (select
$body$# CleanGuys Service Agreement

## The work
CleanGuys will carry out {{service}} at {{address}} for {{client_name}}, as listed in quote {{quote_number}}. The total is {{total}}, including HST. Deposit: {{deposit}}.

## The date
The requested date is {{date}}. We confirm the crew and the arrival window by email before the day. Weather or safety can move the date; if it does, we offer the next free date at the same price.

## Access and preparation
- Leave gates unlocked and outdoor taps working where the work needs water.
- Move cars, furniture, planters and anything fragile away from the areas we clean.
- Tell us before the day about pets, alarms, delicate surfaces or anything we should know.

## Payment
Any deposit is paid when the quote is accepted and counts toward the total. The balance is invoiced when the job is done and is due within {{due_days}} days. Extra work you ask for on the day, or added hours, is quoted to you first and added to the invoice only with your yes.

## Changes and cancellation
You can move the date for free up to {{free_hours}} hours before the visit. Cancel more than {{free_hours}} hours before and the deposit comes back in full. Cancel between {{free_hours}} and {{late_hours}} hours before and we keep {{mid_pct}} percent of the total. Cancel less than {{late_hours}} hours before and we keep {{late_pct}} percent of the total. A fee is only ever taken from a deposit you paid and is never more than it. If we cancel, everything you paid comes back.

## Our promise
Our crews are trained and insured. If something is missed, tell us within 7 days and we come back to make it right at no charge. We take care of your property; if we damage something, we repair or pay for it.

## Privacy
We use your details only to quote, book, carry out and invoice this work, and to look after your account. Our privacy policy at cleanguys.ca/privacy explains more.
$body$ as b) x;

-- ------------------------------------------------------------------ notices for these moments
insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('client_quote_reminder', 'client', 'transactional', 'Your quote ends soon', 'Days before a sent quote expires, once.'),
  ('client_quote_expired', 'client', 'transactional', 'Your quote has ended', 'A sent quote expires unanswered.'),
  ('client_quote_withdrawn', 'client', 'transactional', 'Your quote was withdrawn', 'Staff withdraw a sent quote.'),
  ('client_agreement_signed', 'client', 'transactional', 'Your service agreement is signed', 'The client signs the agreement of a quote.'),
  ('client_booking_confirmed', 'client', 'transactional', 'Your job is booked', 'A quote is accepted and becomes a job.'),
  ('staff_quote_accepted', 'staff', 'staff', 'A quote was accepted', 'A quote becomes a job.'),
  ('staff_quote_declined', 'staff', 'staff', 'A quote was declined', 'The client declines a quote.'),
  ('staff_quote_expired', 'staff', 'staff', 'A quote expired', 'A sent quote expires unanswered.');

-- ------------------------------------------------------------------ staff reads
create function app.quotes_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app.quote_row(q) - 'lines' order by q.created_at desc), '[]'::jsonb) from (
    select * from public.cleanguys_quotes q
     where coalesce(p ->> 'status', 'open') = 'all' or coalesce(p ->> 'status', 'open') = 'open' and q.status in ('pending', 'sent') or q.status = p ->> 'status'
     order by q.created_at desc limit 300) q $$;
create function app.quote_get(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select app.quote_row(q) || jsonb_build_object('lead_id', (select r.lead_id from app.quote_request r where r.id = q.quote_request_id),
    'services', (select coalesce(jsonb_agg(jsonb_build_object('slug', s.slug, 'name', s.name, 'from_cents', s.from_price_cents) order by s.sort), '[]'::jsonb) from app.service s where s.active),
    'sign_status', (select status from app.sign_request where id = q.sign_request_id),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('summary', a.summary, 'at', a.at) order by a.id desc), '[]'::jsonb) from app.activity a where a.url = '/staff/quotes/' || q.id))
  from public.cleanguys_quotes q where q.id = (p ->> 'id')::uuid $$;
create function app.quote_for_request(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select app.quote_row(q) from public.cleanguys_quotes q where q.quote_request_id = (p ->> 'request_id')::uuid $$;

create function app.promo_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at desc), '[]'::jsonb) from app.promo_code c $$;
create function app.promo_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_code text := upper(btrim(coalesce(p ->> 'code', ''))); v_pct numeric; v_amt integer;
begin
  if v_code !~ '^[A-Z0-9]{3,20}$' then raise exception 'A code is 3 to 20 letters or digits.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'label', ''))) < 2 then raise exception 'Give the code a name clients see, like 10%% off spring cleaning.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'percent', '') is not null then begin v_pct := (p ->> 'percent')::numeric; exception when others then v_pct := null; end; end if;
  v_amt := app.cents(nullif(p ->> 'amount', ''));
  if (v_pct is null) = (v_amt is null) then raise exception 'Enter a percent or a dollar amount off, one of the two.' using errcode = 'P0001'; end if;
  if v_pct is not null and (v_pct <= 0 or v_pct > 50) then raise exception 'A percent off is between 1 and 50.' using errcode = 'P0001'; end if;
  insert into app.promo_code (code, label, percent_bps, amount_cents, starts_on, ends_on, max_uses, active)
  values (v_code, btrim(left(p ->> 'label', 60)), round(v_pct * 100)::integer, v_amt, nullif(p ->> 'starts_on', '')::date, nullif(p ->> 'ends_on', '')::date, nullif(p ->> 'max_uses', '')::integer, coalesce((p ->> 'active')::boolean, true))
  on conflict (code) do update set label = excluded.label, percent_bps = excluded.percent_bps, amount_cents = excluded.amount_cents, starts_on = excluded.starts_on, ends_on = excluded.ends_on,
    max_uses = excluded.max_uses, active = excluded.active;
  return jsonb_build_object('code', v_code);
end $$;

-- a code counts as used when its quote is booked
create function app.quote_code_used() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'accepted' and old.status is distinct from 'accepted' and new.discount_code is not null and new.discount_cents > 0 then
    update app.promo_code set uses = uses + 1 where code = new.discount_code;
    update app.game_claim set used_at = now() where code = new.discount_code and used_at is null;
  end if;
  return new;
end $$;
create trigger quote_code_used after update of status on public.cleanguys_quotes for each row execute function app.quote_code_used();

update app.schema_marker set version = 32, applied_at = now();
