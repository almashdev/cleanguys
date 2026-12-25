-- 0125 REQ-068 (parity P4): gift cards.
--   1. Bought on /gift-cards with the payment request and pay page every other payment uses, or issued free by Finance with
--      a reason. Off until an Admin turns gift_cards_on on. A card that was sold keeps working when the switch goes off.
--   2. The balance is integer cents on the card, moved only by app.gift_move_add: the card row is locked by the update, a
--      check keeps the balance between 0 and the amount, and every move has its own row.
--   3. Used on a signed quote or on an invoice, all or part. A use is a payment (method gift_card), so the job's balance,
--      the invoice, the rewards tier and the books follow by themselves. A refund of it goes back on the card.
--   4. No end date: in Ontario a gift card that was sold never expires (O. Reg. 17/05 s. 25.3).
--   5. Books: 2300 is what CleanGuys owes on cards. Sold: cash to 2300. Used: 2300 to revenue and HST. Given free: 5220 to 2300.
-- from CarmaCars 3600 (gift cards): the ledger of moves, the lock, refunds back to the card; gifted bookings are left out.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('gift_cards_on', 'false', 'gift_cards', 'Sell gift cards', 'Turn this on once cards can be paid for online. Cards already sold keep working when it is off.', false),
  ('gift_min_cents', '2500', 'gift_cards', 'Smallest gift card (cents)', '2500 is $25.', false),
  ('gift_max_cents', '50000', 'gift_cards', 'Largest gift card (cents)', '50000 is $500.', false),
  ('gift_free_max_cents', '10000', 'gift_cards', 'Largest free gift card Finance may give (cents)', '10000 is $100. An Admin may give one up to the largest gift card.', false),
  ('gift_free_month_cents', '50000', 'gift_cards', 'Free gift cards one Finance person may give in 30 days (cents)', '50000 is $500. An Admin has no limit.', false)
on conflict (key) do nothing;

insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('client_gift_card', 'client', 'transactional', 'A gift card for you', 'A gift card reaches the person it is for, on the day the buyer chose.', false),
  ('client_gift_card_bought', 'client', 'transactional', 'Your gift card order', 'A gift card is paid for: the receipt for the buyer.', false);

insert into app.ledger_account (code, name, type, cra_line, note, expense) values
  ('2300', 'Gift cards not used yet', 'liability', null, 'What clients can still spend with gift cards. HST is charged when a card is used, not when it is sold', false)
on conflict (code) do nothing;
alter table app.journal drop constraint journal_kind_check;
alter table app.journal add constraint journal_kind_check check (kind in ('payment', 'refund', 'sub_cost', 'payout', 'payout_reversal', 'tip_paid', 'dispute', 'expense', 'manual', 'reversal', 'gift_card'));

create sequence app.gift_number start 1001;
revoke all on sequence app.gift_number from public, anon, authenticated;
create table app.gift_card (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique default 'CG-G-' || nextval('app.gift_number'),
  code          text not null unique check (code ~ '^[0-9A-F]{16}$'),
  source        text not null check (source in ('sold', 'free')),
  -- waiting: not paid yet. active: can be used. held: its payment is in a dispute. void: closed by staff or refunded
  status        text not null default 'waiting' check (status in ('waiting', 'active', 'held', 'void')),
  amount_cents  integer not null check (amount_cents > 0),
  balance_cents integer not null default 0,
  buyer_name    text check (length(buyer_name) <= 120),
  buyer_email   text,
  to_name       text check (length(to_name) <= 120),
  to_email      text not null,
  message       text check (length(message) <= 300),
  send_on       date,
  payment_id    uuid references app.payment (id),
  issued_by     uuid references app.staff (id) on delete set null,
  reason        text check (length(reason) <= 300),
  voided_by     uuid references app.staff (id) on delete set null,
  voided_at     timestamptz,
  void_reason   text check (length(void_reason) <= 300),
  created_at    timestamptz not null default now(),
  constraint gift_card_balance check (balance_cents between 0 and amount_cents),
  check (source = 'free' or buyer_email is not null),
  check (source = 'sold' or reason is not null)
);
create index gift_card_payment on app.gift_card (payment_id);
create index gift_card_issued_by on app.gift_card (issued_by);
create index gift_card_voided_by on app.gift_card (voided_by);
create index gift_card_to on app.gift_card (to_email, created_at desc);
create index gift_card_created on app.gift_card (created_at desc);
create table app.gift_move (
  id            bigint generated always as identity primary key,
  card_id       uuid not null references app.gift_card (id),
  kind          text not null check (kind in ('issue', 'use', 'return', 'void', 'refund')),
  cents         integer not null check (cents <> 0),
  balance_after integer not null check (balance_after >= 0),
  reference     text,
  payment_id    uuid references app.payment (id),
  staff_id      uuid references app.staff (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index gift_move_card on app.gift_move (card_id, id desc);
create index gift_move_payment on app.gift_move (payment_id);
create index gift_move_staff on app.gift_move (staff_id);
alter table app.gift_card enable row level security;
alter table app.gift_move enable row level security;
revoke all on app.gift_card, app.gift_move from public, anon, authenticated, service_role;

-- a gift card pays like a payment by hand, but nobody has to record it
alter table app.payment drop constraint payment_method_check;
alter table app.payment add constraint payment_method_check check (method in ('card', 'cash', 'etransfer', 'cheque', 'bank', 'other', 'gift_card'));
do $$
declare c text;
begin
  select conname into c from pg_constraint where conrelid = 'app.payment'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%recorded_by IS NOT NULL%';
  execute format('alter table app.payment drop constraint %I', c);
end $$;
alter table app.payment add constraint payment_manual_by check (kind <> 'manual' or method = 'gift_card' or (recorded_by is not null and method <> 'card'));

-- ------------------------------------------------------------------ the balance: the only door to it
create function app.gift_move_add(p_card uuid, p_kind text, p_cents integer, p_reference text default null, p_payment uuid default null) returns app.gift_card
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare g app.gift_card;
begin
  update app.gift_card set balance_cents = balance_cents + p_cents where id = p_card returning * into g;
  insert into app.gift_move (card_id, kind, cents, balance_after, reference, payment_id, staff_id) values (g.id, p_kind, p_cents, g.balance_cents, p_reference, p_payment, app.actor());
  perform app.live_bump(array['gift_cards']);
  return g;
exception when check_violation then raise exception 'That is more than the gift card holds.' using errcode = 'P0001';
end $$;

create function app.gift_code_text(p_code text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select 'GC-' || substr(p_code, 1, 4) || '-' || substr(p_code, 5, 4) || '-' || substr(p_code, 9, 4) || '-' || substr(p_code, 13, 4) $$;
create function app.gift_new_code() returns text language sql volatile set search_path = pg_catalog, pg_temp as $$
  select upper(left(encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'), 16)) $$;
-- the code as typed, with or without GC, spaces and dashes; null when no usable card has it
create function app.gift_by_code(p_code text) returns uuid language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select id from app.gift_card where status = 'active' and code = regexp_replace(regexp_replace(upper(coalesce(p_code, '')), '^\s*GC', ''), '[^0-9A-F]', '', 'g') $$;

-- shown where a client may have a card: the switch is on, or a card is out there
create function app.gift_shown() returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.setting_bool('gift_cards_on', false) or exists (select 1 from app.gift_card where status = 'active' and balance_cents > 0) $$;

-- the email to the person it is for, on the day chosen at 9 in the morning Toronto time; Finance hears when it cannot go
create function app.gift_send(g app.gift_card, p_key text) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if app.notify('client_gift_card', g.to_email, jsonb_build_object('first_name', split_part(coalesce(g.to_name, ''), ' ', 1), 'from', g.buyer_name, 'amount', app.money(g.balance_cents),
      'code', app.gift_code_text(g.code), 'message', g.message), 'client_gift_card:' || g.id || ':' || p_key,
      case when g.send_on > (now() at time zone 'America/Toronto')::date then (g.send_on + time '09:00') at time zone 'America/Toronto' end) is null
     and not exists (select 1 from app.notification_outbox where dedupe_key = 'client_gift_card:' || g.id || ':' || p_key) then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
    values ('Gift card ' || g.number || ' could not be emailed', 'Check the email address and send it again.', 1, 'gift_card', 'gift_not_sent', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, '/staff/gift-cards');
  end if;
end $$;

create function app.gift_check(p jsonb) returns void language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_today date := (now() at time zone 'America/Toronto')::date;
begin
  if lower(btrim(coalesce(p ->> 'to_email', ''))) !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'Add the email address of the person it is for.' using errcode = 'P0001'; end if;
  if length(coalesce(p ->> 'message', '')) > 300 then raise exception 'Keep the message under 300 letters.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'send_on', '') is not null then
    if p ->> 'send_on' !~ '^\d{4}-\d{2}-\d{2}$' or (p ->> 'send_on')::date < v_today or (p ->> 'send_on')::date > v_today + 365 then raise exception 'Choose a day from today to a year from now.' using errcode = 'P0001'; end if;
  end if;
end $$;

-- ------------------------------------------------------------------ buying one
create function app.gift_shop() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('on', app.setting_bool('gift_cards_on', false), 'shown', app.gift_shown(), 'min_cents', app.setting_int('gift_min_cents', 2500), 'max_cents', app.setting_int('gift_max_cents', 50000)) $$;

-- The card waits with nothing on it until its pay link is paid. The buyer is not tied to a client record, so a typed
-- email never changes the card on file of the client who owns that address.
create function app.gift_buy_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare g app.gift_card; v_cents integer := app.cents(p ->> 'amount'); v_min integer := app.setting_int('gift_min_cents', 2500); v_max integer := app.setting_int('gift_max_cents', 50000); v_id uuid; v_email text := lower(btrim(coalesce(p ->> 'buyer_email', '')));
begin
  if not app.setting_bool('gift_cards_on', false) then raise exception 'Gift cards are not on sale right now.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  if v_cents is null or v_cents < v_min or v_cents > v_max then raise exception 'Choose an amount from % to %.', app.money(v_min), app.money(v_max) using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'buyer_name', ''))) < 2 then raise exception 'Add your name, so they know who it is from.' using errcode = 'P0001'; end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'Add your email address for the receipt.' using errcode = 'P0001'; end if;
  perform app.gift_check(p);
  insert into app.gift_card (code, source, amount_cents, buyer_name, buyer_email, to_name, to_email, message, send_on)
  values (app.gift_new_code(), 'sold', v_cents, left(btrim(p ->> 'buyer_name'), 120), v_email, nullif(left(btrim(coalesce(p ->> 'to_name', '')), 120), ''), lower(btrim(p ->> 'to_email')),
          nullif(btrim(coalesce(p ->> 'message', '')), ''), nullif(p ->> 'send_on', '')::date) returning * into g;
  insert into app.payment_request (token_sha256, reference, kind, amount_cents, reason, expires_at)
  values (p ->> 'token_sha256', g.number, 'charge', v_cents, 'Gift card ' || g.number, now() + interval '2 hours') returning id into v_id;
  return jsonb_build_object('payreq_id', v_id, 'reference', g.number, 'amount_cents', v_cents, 'currency', 'cad', 'description', 'CleanGuys gift card ' || g.number,
    'party', jsonb_build_object('id', g.id, 'email', g.buyer_email, 'name', g.buyer_name), 'customer_id', null);
end $$;

-- paid: the money goes on the card once, the buyer gets a receipt and the card goes to the person it is for
create function app.gift_paid(p_number text, p_payment uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare g app.gift_card;
begin
  update app.gift_card set status = 'active', payment_id = p_payment where number = p_number and status = 'waiting' returning * into g;
  if g.id is null then return; end if;
  g := app.gift_move_add(g.id, 'issue', g.amount_cents, g.number, p_payment);
  perform app.notify('client_gift_card_bought', g.buyer_email, jsonb_build_object('first_name', split_part(g.buyer_name, ' ', 1), 'amount', app.money(g.amount_cents), 'to', coalesce(g.to_name, g.to_email), 'number', g.number,
    'on', to_char(greatest(g.send_on, (now() at time zone 'America/Toronto')::date), 'FMMonth FMDD, YYYY')), 'client_gift_card_bought:' || g.id);
  perform app.gift_send(g, 'first');
  perform app.notify_staff('staff_payment_received', array['finance'], 'Gift card ' || g.number || ' sold', '/staff/gift-cards', jsonb_build_object('number', g.number, 'amount', app.money(g.amount_cents)), 'normal', 'staff_payment_received:' || g.id);
end $$;
create function app.gift_payreq() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' and new.reference like 'CG-G-%' then perform app.gift_paid(new.reference, new.payment_id); end if;
  return new;
end $$;
create trigger payment_request_gift after update of status on app.payment_request for each row execute function app.gift_payreq();

-- the card payment behind a gift card is refunded or disputed: what is left on the card goes with it
create function app.gift_payment_back() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare g app.gift_card; v_take integer; v_back integer;
begin
  if new.reference not like 'CG-G-%' or new.kind not in ('charge', 'manual') then return new; end if;
  select * into g from app.gift_card where number = new.reference for update;
  if g.id is null then return new; end if;
  v_back := (new.refunded_cents - old.refunded_cents)::integer;
  if v_back > 0 then
    v_take := least(v_back, g.balance_cents);
    if v_take > 0 then g := app.gift_move_add(g.id, 'refund', -v_take, g.number, new.id); end if;
    if new.refunded_cents >= new.captured_cents then update app.gift_card set status = 'void', voided_at = coalesce(voided_at, now()), void_reason = coalesce(void_reason, 'The payment was refunded') where id = g.id; end if;
    perform app.notify('client_refund_issued', g.buyer_email, jsonb_build_object('first_name', split_part(g.buyer_name, ' ', 1), 'amount', app.money(v_back), 'reference', g.number, 'card', new.card_last4), 'client_refund_issued:' || new.id || ':' || new.refunded_cents);
    if v_take < v_back then
      insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
      values ('Gift card ' || g.number || ' was refunded for more than it still held', app.money(v_back - v_take) || ' of it was already spent. Decide how to get it back.', 1, 'gift_card', 'gift_over_refund', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, '/staff/gift-cards');
    end if;
  end if;
  if new.disputed and not old.disputed then update app.gift_card set status = 'held' where id = g.id and status = 'active';
  elsif old.disputed and not new.disputed then update app.gift_card set status = 'active' where id = g.id and status = 'held'; end if;
  return new;
end $$;
create trigger payment_gift_back after update of refunded_cents, disputed on app.payment for each row execute function app.gift_payment_back();

-- ------------------------------------------------------------------ using one
create function app.gift_on(p_reference text) returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(sum(captured_cents - refunded_cents), 0)::integer from app.payment where reference = p_reference and method = 'gift_card' and kind = 'manual' and status = 'succeeded' $$;

create function app.gift_balance(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare g app.gift_card;
begin
  select * into g from app.gift_card where id = app.gift_by_code(p ->> 'code');
  if g.id is null then raise exception 'That gift card was not found. Check the code in the email.' using errcode = 'P0001'; end if;
  return jsonb_build_object('balance_cents', g.balance_cents);
end $$;

-- p: token (the quote's or the invoice's own link), code, amount (optional, dollars; without it as much as fits).
-- The quote or invoice row is locked first, then the card, always in that order. Two uses at once wait for each other.
create function app.gift_use(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i public.cleanguys_invoices; q public.cleanguys_quotes; j public.cleanguys_jobs; g app.gift_card; v_ref text; v_due integer; v_take integer; v_pay uuid; v_name text;
begin
  if coalesce(p ->> 'token', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That page was not found.' using errcode = 'P0001'; end if;
  -- the locks in the order a card payment takes them (app.payreq_lock): the job first
  perform app.payreq_lock(coalesce(case when p ->> 'on' = 'invoice' then (select number from public.cleanguys_invoices where view_token = (p ->> 'token')::uuid) else (select number from public.cleanguys_quotes where view_token = (p ->> 'token')::uuid) end, ''));
  if p ->> 'on' = 'invoice' then
    select * into i from public.cleanguys_invoices where view_token = (p ->> 'token')::uuid for update;
    if i.id is null then raise exception 'That invoice was not found.' using errcode = 'P0001'; end if;
    if i.status in ('paid', 'void') then raise exception 'Nothing is left to pay on this invoice.' using errcode = 'P0001'; end if;
    select * into j from public.cleanguys_jobs where id = i.job_id;
    v_ref := i.number;
    v_due := round(i.amount_cad * 100)::integer - (select coalesce(sum(greatest(captured_cents - refunded_cents - app.payment_tip_cents(id), 0)), 0) from app.payment where reference = i.number and kind in ('charge', 'manual') and status = 'succeeded');
  else
    select * into q from public.cleanguys_quotes where view_token = (p ->> 'token')::uuid for update;
    if q.id is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
    if q.signed_at is null and q.status <> 'accepted' then raise exception 'Sign the agreement first. Your gift card is used after that.' using errcode = 'P0001'; end if;
    if q.status = 'sent' and q.expires_at <= now() or q.status not in ('sent', 'accepted') then raise exception 'This quote is not open any more. Reply to the quote email and we send a fresh one.' using errcode = 'P0001'; end if;
    v_ref := q.number;
    if q.job_id is not null then
      select * into j from public.cleanguys_jobs where id = q.job_id for update;
      if j.status = 'cancelled' then raise exception 'This job is cancelled.' using errcode = 'P0001'; end if;
      if exists (select 1 from public.cleanguys_invoices where job_id = j.id and status not in ('paid', 'void')) then raise exception 'This job has an invoice. Use your gift card on the invoice.' using errcode = 'P0001'; end if;
      v_due := (app.job_money(j.id) ->> 'balance_cents')::integer;
    else v_due := q.total_cents - app.gift_on(q.number); end if;
  end if;
  if coalesce(q.site_id, j.site_id) is not null then raise exception 'CleanGuys gift cards work on CleanGuys jobs only.' using errcode = 'P0001'; end if;
  if v_due <= 0 then raise exception 'Nothing is left to pay.' using errcode = 'P0001'; end if;
  select * into g from app.gift_card where id = app.gift_by_code(p ->> 'code') for update;
  if g.id is null or g.status <> 'active' then raise exception 'That gift card was not found. Check the code in the email.' using errcode = 'P0001'; end if;
  if g.balance_cents = 0 then raise exception 'This gift card is used up.' using errcode = 'P0001'; end if;
  v_take := least(g.balance_cents, v_due);
  if nullif(btrim(coalesce(p ->> 'amount', '')), '') is not null then
    if app.cents(p ->> 'amount') is null or app.cents(p ->> 'amount') <= 0 then raise exception 'Enter the amount in dollars, like 50.' using errcode = 'P0001'; end if;
    if app.cents(p ->> 'amount') > v_take then raise exception 'You can use up to % here.', app.money(v_take) using errcode = 'P0001'; end if;
    v_take := app.cents(p ->> 'amount');
  end if;
  -- an open card link was made for the old amount
  update app.payment_request set status = 'canceled' where reference = v_ref and status = 'open';
  insert into app.payment (reference, party_id, kind, method, status, amount_cents, captured_cents, note)
  values (v_ref, coalesce(q.customer_id, j.customer_id), 'manual', 'gift_card', 'succeeded', v_take, v_take, 'Gift card ' || g.number) returning id into v_pay;
  g := app.gift_move_add(g.id, 'use', -v_take, v_ref, v_pay);
  if i.id is not null then perform app.invoice_settle(i.number);
  elsif q.job_id is null and app.gift_on(q.number) >= q.deposit_cents then
    update public.cleanguys_quotes set deposit_paid_at = now() where id = q.id;
    perform app.quote_book(q.id);
  end if;
  perform app.gift_job_paid(coalesce(j.id, (select job_id from public.cleanguys_quotes where id = q.id)));
  select name into v_name from public.cleanguys_customers where id = coalesce(q.customer_id, j.customer_id);
  perform app.notify('client_payment_receipt', coalesce(q.customer_email, i.customer_email), jsonb_build_object('first_name', split_part(coalesce(v_name, ''), ' ', 1), 'amount', app.money(v_take), 'reference', v_ref,
    'job_number', j.job_number, 'what', 'Gift card ' || g.number || ', ' || app.money(g.balance_cents) || ' left on it'), 'client_payment_receipt:' || v_pay);
  insert into app.activity (kind, summary, url) values ('payment', app.money(v_take) || ' paid by gift card on ' || v_ref, '/staff/gift-cards');
  perform app.live_bump(array['jobs', 'quotes', 'activity']);
  return jsonb_build_object('used_cents', v_take, 'left_cents', g.balance_cents);
end $$;

-- a finished job that gift cards have paid in full needs no invoice: it is paid
create function app.gift_job_paid(p_job uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if exists (select 1 from app.payment where reference = any (app.job_refs(p_job)) and method = 'gift_card' and kind = 'manual') and (app.job_money(p_job) ->> 'balance_cents')::integer <= 0 then
    update public.cleanguys_jobs set status = 'paid', updated_at = now() where id = p_job and status = 'completed' and not exists (select 1 from public.cleanguys_invoices where job_id = p_job and status not in ('paid', 'void'));
  end if;
end $$;
create function app.gift_job_done() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin perform app.gift_job_paid(new.id); return new; end $$;
create trigger job_gift_done after update of status on public.cleanguys_jobs for each row when (new.status = 'completed' and old.status is distinct from 'completed') execute function app.gift_job_done();

-- ------------------------------------------------------------------ giving it back
create function app.gift_return(p_payment uuid, p_cents integer, p_key text) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare y app.payment; v_card uuid; g app.gift_card;
begin
  if p_cents <= 0 or exists (select 1 from app.payment where refund_id = p_key) then return; end if;
  select * into y from app.payment where id = p_payment and method = 'gift_card' and kind = 'manual' for update;
  select card_id into v_card from app.gift_move where payment_id = y.id and kind = 'use';
  if y.id is null or v_card is null or p_cents > y.captured_cents - y.refunded_cents then raise exception 'The refunds of a payment cannot be more than what was taken.' using errcode = 'P0001'; end if;
  insert into app.payment (reference, party_id, kind, method, status, amount_cents, refund_id, parent_id) values (y.reference, y.party_id, 'refund', 'gift_card', 'succeeded', p_cents, p_key, y.id);
  g := app.gift_move_add(v_card, 'return', p_cents, y.reference, y.id);
  if g.status = 'void' then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
    values ('Give back ' || app.money(p_cents) || ' that went back on voided gift card ' || g.number, 'The card cannot be used any more. Give the client a new card, or their money.', 1, 'gift_card', 'gift_give_back', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, '/staff/gift-cards');
  end if;
  update app.payment set refunded_cents = refunded_cents + p_cents, updated_at = now() where id = y.id;
end $$;

-- a quote that ends before it is booked gives its gift card money back
create function app.gift_quote_end() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare y app.payment;
begin
  for y in select * from app.payment where reference = new.number and method = 'gift_card' and kind = 'manual' and captured_cents > refunded_cents loop
    perform app.gift_return(y.id, (y.captured_cents - y.refunded_cents)::integer, 'gift-end:' || y.id || ':' || y.refunded_cents);
  end loop;
  return new;
end $$;
create trigger quote_gift_end after update of status on public.cleanguys_quotes for each row when (new.status in ('expired', 'declined', 'withdrawn') and old.status is distinct from new.status) execute function app.gift_quote_end();

-- a refund that is approved: a gift card payment goes back on the card here and now, a card payment goes to the processor
create function app.refund_go(a app.refund_ask) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if (select method from app.payment where id = a.payment_id) <> 'gift_card' then return app.refund_ready(a); end if;
  perform app.gift_return(a.payment_id, a.amount_cents, 'gift-refund:' || a.id);
  perform app.live_bump(array['jobs', 'approvals']);
  return jsonb_build_object('ready', false, 'returned', true, 'ask_id', a.id);
end $$;
select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $old$return app.refund_ready(a);$old$, $new$return app.refund_go(a);$new$);
select pg_temp.patch_fn('app.refund_decide(jsonb)'::regprocedure, $old$return app.refund_ready(a);$old$, $new$return app.refund_go(a);$new$);
select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $old$if y.kind <> 'charge' or y.status <> 'succeeded' then$old$, $new$if (y.kind <> 'charge' and y.method <> 'gift_card') or y.status <> 'succeeded' then$new$);
select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $old$Only a card payment that went through$old$, $new$Only a card or gift card payment that went through$new$);
select pg_temp.patch_fn('app.job_cancel_do(public.cleanguys_jobs, text, text, integer)'::regprocedure, $old$and kind = 'charge' and status = 'succeeded'$old$, $new$and (kind = 'charge' or kind = 'manual' and method = 'gift_card') and status = 'succeeded'$new$);
select pg_temp.patch_fn('app.payment_notice()'::regprocedure, $old$'reference', new.reference, 'card', new.card_last4)$old$, $new$'reference', new.reference, 'card', new.card_last4, 'gift', new.method = 'gift_card')$new$);

-- ------------------------------------------------------------------ the pages that show it
-- a quote priced again after a gift card was used on it can need no more deposit: signing it books it
select pg_temp.patch_fn('app.quote_signed()'::regprocedure, $old$    perform app.notify('client_agreement_signed',$old$, $new$    if q.deposit_cents > 0 and q.deposit_paid_at is null and app.gift_on(q.number) >= q.deposit_cents then
      update public.cleanguys_quotes set deposit_paid_at = now() where id = q.id returning * into q;
    end if;
    perform app.notify('client_agreement_signed',$new$);
select pg_temp.patch_fn('app.deposit_begin(jsonb)'::regprocedure, $old$  if coalesce(p ->> 'token_sha256', '')$old$,
  $new$  if app.gift_on(q.number) >= q.deposit_cents then raise exception 'Your gift card covers the deposit. Call or email us and we book your day.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'token_sha256', '')$new$);
select pg_temp.patch_fn('app.deposit_begin(jsonb)'::regprocedure, $old$'charge', q.deposit_cents, 'Deposit for quote '$old$, $new$'charge', q.deposit_cents - app.gift_on(q.number), 'Deposit for quote '$new$);
select pg_temp.patch_fn('app.deposit_begin(jsonb)'::regprocedure, $old$'amount_cents', q.deposit_cents, 'currency'$old$, $new$'amount_cents', q.deposit_cents - app.gift_on(q.number), 'currency'$new$);
select pg_temp.patch_fn('app.quote_view(jsonb)'::regprocedure, $old$    'updates', app.client_updates(q.customer_email, q.number));$old$,
  $new$    'gift_cents', app.gift_on(q.number), 'gift_ok', q.site_id is null and app.gift_shown() and case when q.job_id is null then q.status = 'sent' and q.signed_at is not null
      else not exists (select 1 from public.cleanguys_jobs gj where gj.id = q.job_id and gj.status = 'cancelled') and not exists (select 1 from public.cleanguys_invoices gi where gi.job_id = q.job_id and gi.status not in ('paid', 'void')) and (app.job_money(q.job_id) ->> 'balance_cents')::integer > 0 end,
    'updates', app.client_updates(q.customer_email, q.number));$new$);
select pg_temp.patch_fn('app.invoice_view(jsonb)'::regprocedure, $old$'tip', app.tip_options(j))$old$,
  $new$'tip', app.tip_options(j), 'gift_cents', app.gift_on(i.number), 'gift_ok', j.site_id is null and i.status not in ('paid', 'void') and app.gift_shown())$new$);
select pg_temp.patch_fn('app.pay_view(jsonb)'::regprocedure, $old$when r.reference like 'CG-T-%' then 'tip' end,$old$, $new$when r.reference like 'CG-T-%' then 'tip' when r.reference like 'CG-G-%' then 'gift' end,$new$);
select pg_temp.patch_fn('app.pay_view(jsonb)'::regprocedure, $old$when r.reference like 'CG-T-%' then '/tip/'$old$, $new$when r.reference like 'CG-G-%' then '/gift-cards' when r.reference like 'CG-T-%' then '/tip/'$new$);
-- money in counts a gift card once, when it is sold
select pg_temp.patch_fn('app.kpis_read(jsonb)'::regprocedure, $old$from app.payment where status = 'succeeded' and created_at >= s)$old$, $new$from app.payment where status = 'succeeded' and method <> 'gift_card' and created_at >= s)$new$);

-- ------------------------------------------------------------------ the books
select pg_temp.patch_fn('app.ledger_payment(app.payment)'::regprocedure, $old$case when x.kind <> 'manual' then '1000'$old$, $new$case when x.method = 'gift_card' then '2300' when x.kind <> 'manual' then '1000'$new$);
select pg_temp.patch_fn('app.ledger_payment(app.payment)'::regprocedure, $old$when x.kind = 'manual' then 'Payment by hand ('$old$, $new$when x.method = 'gift_card' then 'Gift card used on ' when x.kind = 'manual' then 'Payment by hand ('$new$);
select pg_temp.patch_fn('app.ledger_parts_of(app.payment, bigint)'::regprocedure, $old$  select * into t from app.tip where number = x.reference;$old$,
  $new$  if exists (select 1 from app.gift_card where number = x.reference) then return jsonb_build_array(jsonb_build_object('a', '2300', 'cents', -p_amount)); end if;
  select * into t from app.tip where number = x.reference;$new$);
-- (v_cash was always empty: the lines are filtered to credits, so every refund left from 1000)
select pg_temp.patch_fn('app.ledger_refund(app.payment)'::regprocedure, $old$'a', coalesce(v_cash, '1000')$old$,
  $new$'a', coalesce((select max(l.account_code) from app.journal j join app.journal_line l on l.journal_id = j.id where j.source_key = 'pay:' || x.parent_id and l.debit_cents > 0 and l.account_code in ('1000', '1010', '1020', '2300')), '1000')$new$);
-- a free card is a marketing cost the day it is given; what is left on one that is voided comes back
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $old$    order by 2 limit v_lim$old$,
  $new$    union all select 'gift:' || m.id, 10, m.id::text from app.gift_move m join app.gift_card g on g.id = m.card_id where g.source = 'free' and m.kind in ('issue', 'void') and not exists (select 1 from app.journal j where j.source_key = 'gift:' || m.id)
    order by 2 limit v_lim$new$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $old$        else perform app.ledger_post(r.k, 'expense'$old$,
  $new$        when 10 then perform app.ledger_post(r.k, 'gift_card', (m.created_at at time zone 'America/Toronto')::date, g.number, case m.kind when 'issue' then 'Free gift card ' else 'Free gift card voided ' end || g.number,
            jsonb_build_array(jsonb_build_object('a', '5220', 'cents', m.cents), jsonb_build_object('a', '2300', 'cents', -m.cents)))
          from app.gift_move m join app.gift_card g on g.id = m.card_id where m.id = r.i::bigint;
        else perform app.ledger_post(r.k, 'expense'$new$);

-- ------------------------------------------------------------------ the staff desk
create function app.gift_row(g app.gift_card) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('id', g.id, 'number', g.number, 'last4', right(g.code, 4), 'source', g.source, 'status', g.status, 'amount_cents', g.amount_cents, 'balance_cents', g.balance_cents, 'buyer', g.buyer_name, 'buyer_email', g.buyer_email,
    'to_name', g.to_name, 'to_email', g.to_email, 'send_on', g.send_on, 'reason', g.reason, 'void_reason', g.void_reason, 'created_at', g.created_at, 'issued_by', (select name from app.staff where id = g.issued_by),
    'moves', (select coalesce(jsonb_agg(jsonb_build_object('kind', m.kind, 'cents', m.cents, 'after', m.balance_after, 'reference', m.reference, 'at', m.created_at) order by m.id desc), '[]'::jsonb) from app.gift_move m where m.card_id = g.id)) $$;
-- q: a code, a number, a name or an email
create function app.gift_list(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare t text := lower(btrim(left(coalesce(p ->> 'q', ''), 80))); v_code text := regexp_replace(regexp_replace(upper(t), '^\s*GC', ''), '[^0-9A-F]', '', 'g');
begin
  return jsonb_build_object('on', app.setting_bool('gift_cards_on', false), 'min_cents', app.setting_int('gift_min_cents', 2500), 'free_max_cents', app.setting_int(case when current_setting('app.staff_role', true) = 'admin' then 'gift_max_cents' else 'gift_free_max_cents' end),
    'owed_cents', (select coalesce(sum(balance_cents), 0) from app.gift_card), 'sold_cents', (select coalesce(sum(amount_cents), 0) from app.gift_card where source = 'sold' and status <> 'waiting'),
    'used_cents', (select coalesce(-sum(cents), 0) from app.gift_move where kind in ('use', 'return')),
    'rows', (select coalesce(jsonb_agg(app.gift_row(g) order by g.created_at desc), '[]'::jsonb) from (select * from app.gift_card c
      where t = '' or c.code = v_code or lower(c.number) = t or position(t in lower(concat_ws(' ', c.buyer_name, c.buyer_email, c.to_name, c.to_email))) > 0 order by c.created_at desc limit 100) g));
end $$;

create function app.gift_free(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare g app.gift_card; v_cents integer := app.cents(p ->> 'amount'); v_max integer := app.setting_int(case when current_setting('app.staff_role', true) = 'admin' then 'gift_max_cents' else 'gift_free_max_cents' end);
begin
  if coalesce(v_cents, 0) <= 0 then raise exception 'Enter the amount in dollars, like 50.' using errcode = 'P0001'; end if;
  if v_cents > v_max then raise exception 'You can give a card of up to %.', app.money(v_max) using errcode = '42501'; end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then raise exception 'Write why this card is given.' using errcode = 'P0001'; end if;
  if current_setting('app.staff_role', true) is distinct from 'admin' then
    perform pg_advisory_xact_lock(hashtextextended('gift_free:' || app.actor()::text, 0));   -- two at once count each other
    if v_cents + (select coalesce(sum(amount_cents), 0) from app.gift_card where source = 'free' and status <> 'void' and issued_by = app.actor() and created_at > now() - interval '30 days')
       > app.setting_int('gift_free_month_cents', 50000) then
      raise exception 'That is more than the % you may give in 30 days. Ask an Admin.', app.money(app.setting_int('gift_free_month_cents', 50000)) using errcode = '42501';
    end if;
  end if;
  perform app.gift_check(p);
  insert into app.gift_card (code, source, status, amount_cents, buyer_name, to_name, to_email, message, send_on, issued_by, reason)
  values (app.gift_new_code(), 'free', 'active', v_cents, 'CleanGuys', nullif(left(btrim(coalesce(p ->> 'to_name', '')), 120), ''), lower(btrim(p ->> 'to_email')), nullif(btrim(coalesce(p ->> 'message', '')), ''),
          nullif(p ->> 'send_on', '')::date, app.actor(), left(btrim(p ->> 'reason'), 300)) returning * into g;
  g := app.gift_move_add(g.id, 'issue', v_cents, g.number);
  perform app.gift_send(g, 'first');
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'gift_card.free', g.id::text, jsonb_build_object('number', g.number, 'amount_cents', v_cents, 'reason', g.reason));
  return app.gift_row(g);
end $$;

-- a card ordered on the site and paid by e-transfer: Finance record the money, within their limit
create function app.gift_mark_paid(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare g app.gift_card; v_pay uuid;
begin
  select * into g from app.gift_card where id = (p ->> 'id')::uuid for update;
  if g.id is null or g.status <> 'waiting' then raise exception 'This gift card is not waiting to be paid.' using errcode = 'P0001'; end if;
  v_pay := app.manual_payment_record(app.actor(), jsonb_build_object('reference', g.number, 'amount_cents', g.amount_cents, 'method', p ->> 'method', 'note', left(p ->> 'note', 500)));
  update app.payment_request set status = 'canceled' where reference = g.number and status = 'open';
  perform app.gift_paid(g.number, v_pay);
  return jsonb_build_object('ok', true);
end $$;

-- send it again, to a corrected address when one is given; it goes at once
create function app.gift_resend(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare g app.gift_card; v_to text := lower(nullif(btrim(coalesce(p ->> 'to_email', '')), ''));
begin
  select * into g from app.gift_card where id = (p ->> 'id')::uuid for update;
  if g.id is null or g.status <> 'active' then raise exception 'Only a card that can be used can be sent.' using errcode = 'P0001'; end if;
  if v_to is not null then perform app.gift_check(jsonb_build_object('to_email', v_to)); end if;
  update app.notification_outbox set status = 'suppressed' where template = 'client_gift_card' and status = 'queued' and dedupe_key like 'client_gift_card:' || g.id || ':%';
  update app.gift_card set to_email = coalesce(v_to, to_email), send_on = null where id = g.id returning * into g;
  update app.todo set done_at = now(), closed_by = 'rule' where kind = 'gift_not_sent' and done_at is null and title like '%' || g.number || ' %';
  perform app.gift_send(g, to_char(clock_timestamp(), 'YYYYMMDDHH24MISSUS'));
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'gift_card.resend', g.id::text, jsonb_build_object('number', g.number, 'new_address', v_to is not null));
  return jsonb_build_object('ok', true);
end $$;

-- Void: it cannot be used from now on. What is left on a free card comes off the books; what is left on a card that was
-- sold is still the buyer's money, so it stays owed until Finance have given it back (the refund takes it off the card).
create function app.gift_void(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare g app.gift_card; v_left integer;
begin
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then raise exception 'Write why this card is voided.' using errcode = 'P0001'; end if;
  select * into g from app.gift_card where id = (p ->> 'id')::uuid for update;
  if g.id is null or g.status = 'void' then raise exception 'This gift card is already void.' using errcode = 'P0001'; end if;
  v_left := g.balance_cents;
  if g.source = 'free' and v_left > 0 then perform app.gift_move_add(g.id, 'void', -v_left, g.number); end if;
  update app.gift_card set status = 'void', voided_by = app.actor(), voided_at = now(), void_reason = left(btrim(p ->> 'reason'), 300) where id = g.id;
  update app.notification_outbox set status = 'suppressed' where template = 'client_gift_card' and status = 'queued' and dedupe_key like 'client_gift_card:' || g.id || ':%';
  update app.payment_request set status = 'canceled' where reference = g.number and status = 'open';
  if g.source = 'sold' and v_left > 0 then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
    values ('Give back ' || app.money(v_left) || ' for voided gift card ' || g.number, 'Press Give the money back on the card. A card payment goes back to the buyer''s card; for an e-transfer, send the money first.', 1, 'gift_card', 'gift_give_back', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, '/staff/gift-cards');
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'gift_card.void', g.id::text, jsonb_build_object('number', g.number, 'left_cents', v_left, 'reason', left(btrim(p ->> 'reason'), 300)));
  return jsonb_build_object('ok', true, 'left_cents', v_left);
end $$;

-- The money left on a voided card that was sold, back to its buyer: Finance up to their refund limit, an Admin above it.
-- A card payment goes back through the processor (ready, like every refund). Money that came by hand was sent back by hand.
create function app.gift_give_back(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare g app.gift_card; y app.payment; v_cents integer;
begin
  select * into y from app.payment where id = (select payment_id from app.gift_card where id = (p ->> 'id')::uuid) for update;
  select * into g from app.gift_card where id = (p ->> 'id')::uuid for update;
  if g.id is null or g.source <> 'sold' or g.status <> 'void' then raise exception 'Void the card first.' using errcode = 'P0001'; end if;
  v_cents := least(g.balance_cents, y.captured_cents - y.refunded_cents);
  if coalesce(v_cents, 0) <= 0 then raise exception 'Nothing is left to give back.' using errcode = 'P0001'; end if;
  if current_setting('app.staff_role', true) <> 'admin' and v_cents > app.setting_int('refund_finance_limit_cents', 25000) then raise exception 'A refund this size needs an Admin.' using errcode = '42501'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'gift_card.give_back', g.id::text, jsonb_build_object('number', g.number, 'amount_cents', v_cents));
  if y.kind = 'charge' then return jsonb_build_object('ready', true, 'intent_id', y.intent_id, 'charge_id', y.charge_id, 'amount_cents', v_cents, 'reference', g.number, 'key', 'gift-give-back:' || g.id || ':' || y.refunded_cents); end if;
  insert into app.payment (reference, kind, method, status, amount_cents, refund_id, parent_id) values (g.number, 'refund', y.method, 'succeeded', v_cents, 'gift-give-back:' || g.id || ':' || y.refunded_cents, y.id);
  update app.payment set refunded_cents = refunded_cents + v_cents, updated_at = now() where id = y.id;
  return jsonb_build_object('ready', false);
end $$;
-- the to-do closes when the money is off the card
create function app.gift_todo_close() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.todo set done_at = now(), closed_by = 'rule' where kind = 'gift_give_back' and done_at is null and title like 'Give back % for voided gift card ' || new.number;
  return new;
end $$;
create trigger gift_card_given_back after update of balance_cents on app.gift_card for each row when (new.status = 'void' and new.balance_cents = 0) execute function app.gift_todo_close();

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_reviews' then$old$,
  $new$    when 'gift_shop' then return app.gift_shop();
    when 'gift_buy_begin' then return app.gift_buy_begin(p);
    when 'gift_balance' then return app.gift_balance(p);
    when 'gift_use' then return app.gift_use(p);
    when 'job_reviews' then$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_read:gift_cards' then perform app.require_role('finance', 'sales'); return app.gift_list(p);
    when 'staff_do:gift_free' then perform app.require_role('finance'); return app.gift_free(p);
    when 'staff_do:gift_mark_paid' then perform app.require_role('finance'); return app.gift_mark_paid(p);
    when 'staff_do:gift_resend' then perform app.require_role('finance'); return app.gift_resend(p);
    when 'staff_do:gift_give_back' then perform app.require_role('finance'); return app.gift_give_back(p);
    when 'staff_do:gift_void' then perform app.require_role('finance'); return app.gift_void(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and (p.proname like 'gift\_%' or p.proname = 'refund_go') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

update app.schema_marker set version = 125, applied_at = now();
