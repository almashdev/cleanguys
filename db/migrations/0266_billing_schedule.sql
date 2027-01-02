-- 0266_billing_schedule: a client who repeats has one billing schedule: an invoice after each visit, or one on a fixed day of the month for all its
-- finished visits. A saved card is charged on the due date only with the client's own yes and both switches on. See docs/changes/2027-01-02-0266_billing_schedule.md.
-- old and new text in pairs; every old text has to be there, so a change of another migration is never written over
create function pg_temp.patch_fn(p_sig regprocedure, variadic p_pairs text[]) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  for k in 1 .. cardinality(p_pairs) / 2 loop
    if position(p_pairs[2 * k - 1] in d) = 0 then
      raise exception 'the text to change was not found in %: %', p_sig, left(p_pairs[2 * k - 1], 120);
    end if;
    d := replace(d, p_pairs[2 * k - 1], p_pairs[2 * k]);
  end loop;
  execute d;
end $$;

insert into app.settings (key, value, section, label, hint) values
  ('billing_on', 'false', 'payments', 'Invoice repeat clients by itself', 'Off: nothing is invoiced by itself. On: each billing schedule on Invoices makes its invoice on time and emails it to the client.'),
  ('card_auto_on', 'false', 'payments', 'Charge saved cards for repeat clients', 'Off: no card is charged by itself and no client is asked. On: a client can agree on the invoice page, and the card is then charged on the due date. It needs the switch above too.'),
  ('card_auto_retry_days', '[2, 5]', 'payments', 'Try a declined card again after (days)', 'After the last try Finance gets a To do and the client pays with the link.');
insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('client_card_on', 'client', 'transactional', 'Your card pays your repeat visits', 'A client agrees that a saved card is charged for repeat visits'),
  ('client_card_off', 'client', 'transactional', 'Your card is not charged any more', 'The client or Finance turns the saved card off');

-- ------------------------------------------------------------------ 1. the tables
create table app.billing_schedule (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null unique references app.job_series(id) on delete cascade,
  bill text not null check (bill in ('visit', 'month')),
  month_day integer not null default 1 check (month_day between 1 and 28),
  due_days integer not null default 14 check (due_days between 0 and 60),
  auto_charge boolean not null default false,
  status text not null default 'active' check (status in ('active', 'paused', 'ended')),
  starts_on date not null,
  next_on date,
  created_by uuid references app.staff(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((bill = 'month') = (next_on is not null))
);
create index billing_schedule_by on app.billing_schedule (created_by);
comment on table app.billing_schedule is 'How a repeat (job_series) is invoiced: after each visit, or once a month for all finished visits. One per repeat.';

-- the visits on one monthly invoice. A cancelled invoice lets them go, so they come on the next one
create table app.billing_visit (
  invoice_id uuid not null references public.cleanguys_invoices(id) on delete cascade,
  job_id uuid not null references public.cleanguys_jobs(id) on delete cascade,
  cents integer not null check (cents > 0),
  released_at timestamptz,
  primary key (invoice_id, job_id)
);
create unique index billing_visit_once on app.billing_visit (job_id) where released_at is null;
create index billing_visit_job on app.billing_visit (job_id);

-- the client's own yes, in the words that were on the page, for one schedule and one card
create table app.card_consent (
  id uuid primary key default gen_random_uuid(),
  billing_id uuid not null references app.billing_schedule(id) on delete cascade,
  party_id uuid not null,
  email text not null,
  words text not null,
  status text not null default 'pending' check (status in ('pending', 'on', 'off')),
  payment_request_id uuid not null unique references app.payment_request(id) on delete cascade,
  customer_id text, method_id text, card_brand text, card_last4 text,
  given_at timestamptz, ended_at timestamptz, ended_by text,
  created_at timestamptz not null default now(),
  check (status <> 'on' or method_id is not null and customer_id is not null and given_at is not null)
);
create unique index card_consent_one on app.card_consent (billing_id) where status = 'on';
create index card_consent_billing on app.card_consent (billing_id);

create table app.auto_charge (
  invoice_id uuid primary key references public.cleanguys_invoices(id) on delete cascade,
  consent_id uuid not null references app.card_consent(id) on delete cascade,
  attempt integer not null default 1,
  status text not null default 'open' check (status in ('open', 'paid', 'stopped')),
  claimed_at timestamptz, next_try_at timestamptz, doubt_since timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
create index auto_charge_consent on app.auto_charge (consent_id);

alter table app.billing_schedule enable row level security;
alter table app.billing_visit enable row level security;
alter table app.card_consent enable row level security;
alter table app.auto_charge enable row level security;
revoke all on app.billing_schedule, app.billing_visit, app.card_consent, app.auto_charge from public, anon, authenticated, service_role;

alter table public.cleanguys_invoices add column billing_id uuid references app.billing_schedule(id) on delete set null;
create index cleanguys_invoices_billing on public.cleanguys_invoices (billing_id);

-- ------------------------------------------------------------------ 2. a visit that is on a monthly invoice
/* What an open monthly invoice already asks for this job. */
create function app.visit_on_invoice(p_job uuid) returns public.cleanguys_invoices language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select i from app.billing_visit v join public.cleanguys_invoices i on i.id = v.invoice_id where v.job_id = p_job and v.released_at is null and i.status <> 'void' limit 1 $$;
select pg_temp.patch_fn('app.job_to_invoice(uuid)'::regprocedure, $o$greatest((app.job_money(p_job) ->> 'balance_cents')::integer, 0) end$o$,
  $n$greatest((app.job_money(p_job) ->> 'balance_cents')::integer - coalesce((select v.cents from app.billing_visit v join public.cleanguys_invoices i on i.id = v.invoice_id where v.job_id = p_job and v.released_at is null and i.status not in ('paid', 'void')), 0), 0) end$n$);
select pg_temp.patch_fn('app.job_money(uuid)'::regprocedure, $o$  select jsonb_build_object('total_cents',$o$, $n$  select jsonb_build_object('on_invoice', (select jsonb_build_object('id', v.id, 'number', v.number, 'status', v.status, 'token', v.view_token) from app.visit_on_invoice(p_job) v where v.id is not null), 'total_cents',$n$);
select pg_temp.patch_fn('app.job_money_client(uuid)'::regprocedure, $o$(select 0 from public.cleanguys_jobs where id = p_job and status = 'paid'))$o$, $n$(select 0 from public.cleanguys_jobs where id = p_job and status = 'paid'), (select 0 from app.visit_on_invoice(p_job) v where v.id is not null))$n$);
select pg_temp.patch_fn('app.payment_manual(jsonb)'::regprocedure, $o$  v_ref := coalesce(i.number, j.job_number);$o$, $n$  if i.id is null and app.job_to_invoice(j.id) = 0 and (app.visit_on_invoice(j.id)).status not in ('paid', 'void') then
    raise exception 'Job % is on the monthly invoice %. Record the payment there.', j.job_number, (app.visit_on_invoice(j.id)).number using errcode = 'P0001'; end if;
  v_ref := coalesce(i.number, j.job_number);$n$);
select pg_temp.patch_fn('app.invoice_make(jsonb)'::regprocedure, $o$  if v_bal <= 0 then raise$o$, $n$  if v_bal <= 0 and (app.visit_on_invoice(j.id)).id is not null then raise exception 'This visit is on the monthly invoice %.', (app.visit_on_invoice(j.id)).number using errcode = 'P0001'; end if;
  if v_bal <= 0 then raise$n$,
  $o$(job_id, customer_email, amount_cad, status, due_date, kind)$o$, $n$(job_id, customer_email, amount_cad, status, due_date, kind, billing_id, note)$n$,
  $o$+ app.setting_int('invoice_due_days', 14),$o$, $n$+ coalesce((select b.due_days from app.billing_schedule b where b.id = nullif(current_setting('app.billing_id', true), '')::uuid), app.setting_int('invoice_due_days', 14)),$n$,
  $o$then 'extra' else 'final' end)$o$, $n$then 'extra' else 'final' end, nullif(current_setting('app.billing_id', true), '')::uuid, app.billing_note(nullif(current_setting('app.billing_id', true), '')::uuid))$n$);
-- a job that is on an open monthly invoice: its price goes down only after that invoice is out of the way
create function app.visit_price_stays() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.amount_cents < 0 and (app.visit_on_invoice(new.job_id)).status not in ('paid', 'void') then
    raise exception 'This visit is on the monthly invoice %. Cancel that invoice first, then take the price down.', (app.visit_on_invoice(new.job_id)).number using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger visit_price_stays before insert on app.job_charge for each row execute function app.visit_price_stays();

/* A monthly invoice carries its visits: paid, they are paid; opened again, they are not; cancelled, they come on the next one. */
create function app.billing_invoice_moved() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.status = 'paid' then
    update public.cleanguys_jobs j set paid_outside_cents = paid_outside_cents + v.cents, status = case when j.status in ('completed', 'invoiced') and not exists (select 1 from public.cleanguys_invoices x where x.job_id = j.id and x.status not in ('paid', 'void')) then 'paid' else j.status end, updated_at = now()
      from app.billing_visit v where v.invoice_id = new.id and v.released_at is null and j.id = v.job_id;
  elsif old.status = 'paid' then
    update public.cleanguys_jobs j set paid_outside_cents = greatest(paid_outside_cents - v.cents, 0), status = case when j.status = 'paid' then 'invoiced' else j.status end, updated_at = now()
      from app.billing_visit v where v.invoice_id = new.id and v.released_at is null and j.id = v.job_id;
  end if;
  if new.status = 'void' then
    -- each visit waits to be billed again, also when its job was paid meanwhile through another invoice. An open invoice of its own goes first
    with x as (update app.billing_visit set released_at = now() where invoice_id = new.id and released_at is null returning job_id)
    update public.cleanguys_jobs j set status = 'completed', updated_at = now() from x where j.id = x.job_id and (j.status = 'invoiced' or j.status = 'paid' and (app.job_money(j.id) ->> 'balance_cents')::integer > 0)
      and not exists (select 1 from public.cleanguys_invoices y where y.job_id = j.id and y.status not in ('paid', 'void'));
  end if;
  if new.status in ('paid', 'void') then update app.auto_charge set status = case when new.status = 'paid' then 'paid' else 'stopped' end, claimed_at = null, doubt_since = null where invoice_id = new.id and status = 'open'; end if;
  return new;
end $$;
create trigger billing_invoice_moved after update of status on public.cleanguys_invoices for each row when (new.status is distinct from old.status and new.billing_id is not null) execute function app.billing_invoice_moved();

-- a visit whose monthly invoice was cancelled waits to be billed, also after an invoice of its own for something else is paid
select pg_temp.patch_fn('app.invoice_settle(text)'::regprocedure, $o$update public.cleanguys_jobs set status = 'paid', updated_at$o$, $n$update public.cleanguys_jobs set status = case when exists (select 1 from app.billing_visit v where v.job_id = i.job_id and v.released_at is not null) and app.job_to_invoice(i.job_id) > 0 then 'completed' else 'paid' end, updated_at$n$);
-- money given back on a monthly invoice counts for the commission of each of its visits, by its share of the invoice
select pg_temp.patch_fn('app.sub_commission_refunded()'::regprocedure, $o$and i.job_id is not null loop$o$, $n$and i.job_id is not null
    union select v.job_id from app.billing_visit v join public.cleanguys_invoices i on i.id = v.invoice_id where i.number = new.reference and v.released_at is null loop$n$);
select pg_temp.patch_fn('app.sub_commission_refund(uuid)'::regprocedure, $o$  if v_back <= 0 then return; end if;$o$, $n$  v_back := v_back + (select coalesce(sum(round(p.refunded_cents::numeric * v.cents / nullif(round(i.amount_cad * 100), 0))), 0) from app.billing_visit v join public.cleanguys_invoices i on i.id = v.invoice_id join app.payment p on p.reference = i.number
    where v.job_id = p_job and v.released_at is null and p.kind in ('charge', 'manual') and p.status = 'succeeded');
  if v_back <= 0 then return; end if;$n$);

-- rewards count the visits paid on a monthly invoice
select pg_temp.patch_fn('app.reward_status(text)'::regprocedure, $o$select case when pay.n > 0 then pay.cents else inv.cents end as cents$o$,
  $n$select case when pay.n > 0 then pay.cents else inv.cents end + coalesce((select sum(v.cents) from app.billing_visit v join public.cleanguys_invoices vi on vi.id = v.invoice_id where v.job_id = j.id and vi.status = 'paid'), 0) as cents$n$);
create function app.billing_has(p_job uuid) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.setting_bool('billing_on', false) and exists (select 1 from public.cleanguys_jobs j join app.billing_schedule b on b.series_id = j.series_id where j.id = p_job and b.status = 'active' and coalesce(j.scheduled_date, j.occurrence_on) >= b.starts_on) $$;
-- the Finance agent leaves a visit alone that its schedule invoices
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, $o$where p_role = 'finance' and j.status = 'completed' and$o$, $n$where p_role = 'finance' and j.status = 'completed' and not app.billing_has(j.id) and$n$);

-- ------------------------------------------------------------------ 3. the schedule
create function app.month_day_after(p_day date, p_month_day integer) returns date language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when d > p_day then d else (d + interval '1 month')::date end from (select date_trunc('month', p_day)::date + p_month_day - 1 as d) x $$;
/* The line on an invoice whose card is charged by itself. */
create function app.billing_note(p_billing uuid) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select 'You do not need to do anything: your card ending ' || c.card_last4 || ' is charged on the due date.' from app.card_consent c join app.billing_schedule b on b.id = c.billing_id
   where c.billing_id = p_billing and c.status = 'on' and b.auto_charge and app.setting_bool('billing_on', false) and app.setting_bool('card_auto_on', false) $$;

create function app.billing_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.job_series; b app.billing_schedule; v_today date := (now() at time zone 'America/Toronto')::date; v_bill text := p ->> 'bill'; v_day integer; v_due integer; v_auto boolean := coalesce(p ->> 'auto_charge', '') in ('true', 'on', '1');
begin
  select * into s from app.job_series where id = nullif(p ->> 'series_id', '')::uuid for update;
  if s.id is null then raise exception 'That repeat was not found.' using errcode = 'P0001'; end if;
  if s.status = 'ended' then raise exception 'This repeat has ended.' using errcode = 'P0001'; end if;
  if coalesce(v_bill, '') not in ('visit', 'month') then raise exception 'Choose after each visit or once a month.' using errcode = 'P0001'; end if;
  begin v_day := coalesce(nullif(btrim(p ->> 'month_day'), '')::integer, 1); v_due := coalesce(nullif(btrim(p ->> 'due_days'), '')::integer, app.setting_int('invoice_due_days', 14)); exception when others then v_day := 0; end;
  if v_day not between 1 and 28 then raise exception 'Choose a day of the month from 1 to 28.' using errcode = 'P0001'; end if;
  if v_due not between 0 and 60 then raise exception 'Choose 0 to 60 days to pay.' using errcode = 'P0001'; end if;
  insert into app.billing_schedule (series_id, bill, month_day, due_days, auto_charge, starts_on, next_on, created_by)
  values (s.id, v_bill, v_day, v_due, v_auto, v_today, case when v_bill = 'month' then app.month_day_after(v_today, v_day) end, app.actor())
  on conflict (series_id) do update set bill = excluded.bill, month_day = excluded.month_day, due_days = excluded.due_days, auto_charge = excluded.auto_charge, updated_at = now(),
    status = case when app.billing_schedule.status = 'ended' then 'active' else app.billing_schedule.status end, starts_on = case when app.billing_schedule.status = 'ended' then excluded.starts_on else app.billing_schedule.starts_on end,
    next_on = case when excluded.bill = 'visit' then null when app.billing_schedule.bill = 'month' and app.billing_schedule.month_day = excluded.month_day and app.billing_schedule.status <> 'ended' then app.billing_schedule.next_on else excluded.next_on end
  returning * into b;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'billing.save', s.number, jsonb_build_object('billing_id', b.id, 'bill', b.bill, 'month_day', b.month_day, 'due_days', b.due_days, 'auto_charge', b.auto_charge));
  insert into app.activity (kind, summary, url) values ('invoice', 'Billing of ' || s.number || ': ' || case b.bill when 'visit' then 'an invoice after each visit' else 'one invoice on day ' || b.month_day || ' of the month' end, '/staff/invoices?view=repeat&on=' || s.id);
  perform app.live_bump(array['invoices', 'activity']);
  return jsonb_build_object('ok', true, 'id', b.id, 'next_on', b.next_on);
end $$;

create function app.billing_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare b app.billing_schedule; v_to text := p ->> 'status'; v_today date := (now() at time zone 'America/Toronto')::date; v_num text; c app.card_consent;
begin
  select * into b from app.billing_schedule where id = nullif(p ->> 'id', '')::uuid for update;
  if b.id is null then raise exception 'That billing schedule was not found.' using errcode = 'P0001'; end if;
  if coalesce(v_to, '') not in ('active', 'paused', 'ended') then raise exception 'Choose resume, pause or end.' using errcode = 'P0001'; end if;
  if b.status = 'ended' then raise exception 'This billing has ended. Save it again to start a new one.' using errcode = 'P0001'; end if;
  if b.status = v_to then raise exception 'It is % already.', case v_to when 'active' then 'on' else v_to end using errcode = 'P0001'; end if;
  select number into v_num from app.job_series where id = b.series_id;
  update app.billing_schedule set status = v_to, updated_at = now() where id = b.id;
  if v_to = 'ended' then for c in select * from app.card_consent where billing_id = b.id and status = 'on' loop perform app.card_end(c.id, app.actor()::text); end loop; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'billing.' || v_to, v_num, jsonb_build_object('billing_id', b.id));
  insert into app.activity (kind, summary, url) values ('invoice', 'Billing of ' || v_num || ' ' || case v_to when 'active' then 'is on again' when 'paused' then 'is paused' else 'has ended' end, '/staff/invoices?view=repeat&on=' || b.series_id);
  perform app.live_bump(array['invoices', 'activity']);
  return jsonb_build_object('ok', true, 'status', v_to);
end $$;

/* The finished visits of a schedule that no invoice asks for yet. A visit with an open problem waits for its answer. */
create function app.billing_visits(p_billing uuid) returns table (job_id uuid, job_number text, day date, cents integer, own boolean) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select x.id, x.job_number, x.day, x.cents, x.own from (select j.id, j.job_number, coalesce(j.scheduled_date, j.occurrence_on) as day, app.job_to_invoice(j.id) as cents, j.quote_id is not null as own
    from app.billing_schedule b join public.cleanguys_jobs j on j.series_id = b.series_id
   where b.id = p_billing and j.status = 'completed' and coalesce(j.scheduled_date, j.occurrence_on) >= b.starts_on and not exists (select 1 from app.job_issue i where i.job_id = j.id and i.status = 'open')) x
   where x.cents > 0 order by x.day, x.job_number $$;

/* One invoice for the visits, each line before HST so that the lines, the HST and the total agree to the cent. */
create function app.billing_month_invoice(b app.billing_schedule) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.job_series; i public.cleanguys_invoices; v_rows jsonb; v_total bigint; v_net bigint; v_bp integer := app.setting_int('tax_rate_bp', 1300); v_service text; n integer;
begin
  select * into s from app.job_series where id = b.series_id;
  -- a visit with its own quote is invoiced by itself, with its deposit
  select jsonb_agg(jsonb_build_object('id', v.job_id, 'number', v.job_number, 'day', v.day, 'cents', v.cents, 'net', round(v.upto * 10000.0 / (10000 + v_bp)) - round((v.upto - v.cents) * 10000.0 / (10000 + v_bp))) order by v.day, v.job_number), sum(v.cents), count(*)
    into v_rows, v_total, n from (select x.*, sum(x.cents) over (order by x.day, x.job_number) as upto from app.billing_visits(b.id) x where not x.own) v;
  if v_rows is null then return null; end if;
  v_net := round(v_total * 10000.0 / (10000 + v_bp)); v_service := initcap(replace(s.service_type, '_', ' '));
  insert into public.cleanguys_invoices (job_id, customer_email, amount_cad, status, due_date, kind, note, customer_id, title, bill_name, net_cents, tax_cents, billing_id)
  values (null, s.customer_email, v_total / 100.0, 'sent', (now() at time zone 'America/Toronto')::date + b.due_days, 'repeat', app.billing_note(b.id), s.customer_id, v_service || ', ' || n || case when n = 1 then ' visit' else ' visits' end,
    (select nullif(c.name, '') from public.cleanguys_customers c where c.id = s.customer_id), v_net, v_total - v_net, b.id) returning * into i;
  insert into app.invoice_line (invoice_id, position, label, quantity, unit_cents, total_cents, taxed)
  select i.id, o::integer, 'Visit on ' || to_char((x ->> 'day')::date, 'FMMonth FMDD, YYYY') || ', job ' || (x ->> 'number'), 1, (x ->> 'net')::integer, (x ->> 'net')::integer, true from jsonb_array_elements(v_rows) with ordinality t(x, o);
  insert into app.billing_visit (invoice_id, job_id, cents) select i.id, (x ->> 'id')::uuid, (x ->> 'cents')::integer from jsonb_array_elements(v_rows) x;
  update public.cleanguys_jobs set status = 'invoiced', updated_at = now() where id in (select (x ->> 'id')::uuid from jsonb_array_elements(v_rows) x) and status = 'completed';
  insert into app.activity (kind, summary, url) values ('invoice', 'Monthly invoice ' || i.number || ' for ' || app.money(v_total) || ', ' || s.number, '/staff/invoices?on=' || i.id);
  return i.id;
end $$;

/* Every hour. Each schedule by itself: one that fails is a To do and the others go on. */
create function app.job_billing() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare b app.billing_schedule; s app.job_series; v record; n integer := 0; v_bad integer := 0; v_today date := (now() at time zone 'America/Toronto')::date; v_due boolean;
begin
  if not app.setting_bool('billing_on', false) then return jsonb_build_object('made', 0, 'failed', 0); end if;
  for b in select * from app.billing_schedule where status = 'active' order by id for update skip locked loop
    begin
      select * into s from app.job_series where id = b.series_id;
      v_due := b.bill = 'month' and b.next_on <= v_today;
      for v in select * from app.billing_visits(b.id) x where b.bill = 'visit' or v_due and x.own loop
        perform set_config('app.billing_id', b.id::text, true);
        perform app.invoice_make(jsonb_build_object('job_id', v.job_id));
        perform set_config('app.billing_id', '', true);
        n := n + 1;
      end loop;
      if v_due then
        if app.billing_month_invoice(b) is not null then n := n + 1; end if;
        update app.billing_schedule set next_on = app.month_day_after(v_today, month_day), updated_at = now() where id = b.id;
      end if;
      -- the repeat is over and nothing of it is left to do or to invoice
      if s.status = 'ended' and (b.bill = 'visit' or v_due) and not exists (select 1 from public.cleanguys_jobs j where j.series_id = s.id and j.status not in ('cancelled', 'paid', 'invoiced') and (j.status <> 'completed' or app.job_to_invoice(j.id) > 0)) then
        update app.billing_schedule set status = 'ended', updated_at = now() where id = b.id;
      end if;
    exception when others then
      v_bad := v_bad + 1; perform set_config('app.billing_id', '', true);
      if not exists (select 1 from app.todo where source = 'billing:' || b.id and done_at is null) then
        insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
        values ('The invoice of ' || s.number || ' could not be made: look at it', left(sqlerrm, 300), 1, 'billing:' || b.id, 'billing_failed', 'finance', now() + interval '1 day', v_today, '/staff/invoices?view=repeat&on=' || s.id);
      end if;
    end;
  end loop;
  if n > 0 then perform app.live_bump(array['invoices', 'jobs', 'todos', 'activity']); end if;
  return jsonb_build_object('made', n, 'failed', v_bad);
end $$;

-- ------------------------------------------------------------------ 4. the client's yes for the card
create function app.card_words(p_billing uuid) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select 'Keep this card and charge it for my repeat visits (' || s.number || '). I get each invoice first, and the card is charged on its due date for the amount on it. I can turn this off in my account at any time.'
    from app.billing_schedule b join app.job_series s on s.id = b.series_id where b.id = p_billing $$;
/* Is the client asked on this invoice? Only for a schedule Finance set to charge, with both switches on and no yes yet. */
create function app.card_offer(i public.cleanguys_invoices) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.card_words(b.id) from app.billing_schedule b where b.id = i.billing_id and b.auto_charge and b.status <> 'ended' and i.status not in ('paid', 'void') and app.setting_bool('billing_on', false) and app.setting_bool('card_auto_on', false)
    and not exists (select 1 from app.card_consent c where c.billing_id = b.id and c.status = 'on') $$;
/* The payment went through: the yes counts from now, for the card that paid. With no card kept there is no yes. */
create function app.card_landed(r app.payment_request) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c app.card_consent; k app.payment_customer; s app.job_series;
begin
  select * into c from app.card_consent where payment_request_id = r.id and status = 'pending' for update;
  if c.id is null then return; end if;
  select * into k from app.payment_customer where party_id = c.party_id and method_id is not null;
  if k.party_id is null or exists (select 1 from app.card_consent where billing_id = c.billing_id and status = 'on') then
    update app.card_consent set status = 'off', ended_at = now(), ended_by = 'system' where id = c.id; return; end if;
  update app.card_consent set status = 'on', given_at = now(), customer_id = k.customer_id, method_id = k.method_id, card_brand = k.card_brand, card_last4 = k.card_last4 where id = c.id;
  select x.* into s from app.job_series x join app.billing_schedule b on b.series_id = x.id where b.id = c.billing_id;
  perform app.notify('client_card_on', c.email, jsonb_build_object('first_name', (select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where id = s.customer_id), 'number', s.number, 'card', nullif(concat_ws(' ', k.card_brand, k.card_last4), ''), 'words', c.words), 'client_card_on:' || c.id);
  insert into app.audit_log (actor, action, subject, detail) values ('client', 'card.on', s.number, jsonb_build_object('consent_id', c.id));
  insert into app.activity (kind, summary, url) values ('payment', 'The client of ' || s.number || ' agreed to card payments on the due date', '/staff/invoices?view=repeat&on=' || s.id);
  perform app.live_bump(array['invoices', 'activity']);
end $$;
create function app.card_end(p_id uuid, p_by text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c app.card_consent; s app.job_series;
begin
  update app.card_consent set status = 'off', ended_at = now(), ended_by = p_by where id = p_id and status = 'on' returning * into c;
  if c.id is null then return; end if;
  select x.* into s from app.job_series x join app.billing_schedule b on b.series_id = x.id where b.id = c.billing_id;
  perform app.notify('client_card_off', c.email, jsonb_build_object('first_name', (select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where id = s.customer_id), 'number', s.number, 'card', nullif(concat_ws(' ', c.card_brand, c.card_last4), '')), 'client_card_off:' || c.id);
  insert into app.audit_log (actor, action, subject, detail) values (p_by, 'card.off', s.number, jsonb_build_object('consent_id', c.id));
  insert into app.activity (kind, summary, url) values ('payment', 'Card payments of ' || s.number || ' are off', '/staff/invoices?view=repeat&on=' || s.id);
  perform app.live_bump(array['invoices', 'activity']);
end $$;
/* Turned off by the client, signed in, or by Finance. A charge that is on its way to the card company ends first. */
create function app.client_card_off(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c app.card_consent;
begin
  select * into c from app.card_consent where id = nullif(p ->> 'id', '')::uuid and email = lower(btrim(coalesce(p ->> 'email', ''))) for update;
  if c.id is null then raise exception 'That card was not found in your account.' using errcode = 'P0001'; end if;
  perform app.card_end(c.id, 'client');
  return jsonb_build_object('ok', true);
end $$;
create function app.staff_card_off(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not exists (select 1 from app.card_consent where id = nullif(p ->> 'id', '')::uuid and status = 'on') then raise exception 'That card is off already.' using errcode = 'P0001'; end if;
  perform app.card_end((p ->> 'id')::uuid, app.actor()::text);
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.payreq_paid()'::regprocedure, $o$      perform app.invoice_settle(new.reference);$o$, $n$      perform app.invoice_settle(new.reference);
      perform app.card_landed(new);$n$);
select pg_temp.patch_fn('app.client_delete(jsonb)'::regprocedure, $o$  delete from app.season_notice where email = v_email;$o$, $n$  delete from app.card_consent where email = v_email;
  delete from app.season_notice where email = v_email;$n$);

-- ------------------------------------------------------------------ 5. the charge
/* The card company is being asked now, or gave no clear answer: nobody else may take this money meanwhile. */
create function app.card_busy(p_invoice uuid) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from app.auto_charge where invoice_id = p_invoice and status = 'open' and (claimed_at > now() - interval '10 minutes' or doubt_since is not null)) $$;
select pg_temp.patch_fn('app.invoice_pay_begin(jsonb)'::regprocedure, $o$  select * into j from public.cleanguys_jobs where id = i.job_id;$o$, $n$  if app.card_busy(i.id) then raise exception 'Your saved card is being charged for this right now. Look again in a few minutes.' using errcode = 'P0001'; end if;
  select * into j from public.cleanguys_jobs where id = i.job_id;$n$,
  $o$  if v_tip is not null then insert into app.tip$o$, $n$  if coalesce(p ->> 'save_card', '') in ('true', 'on', '1') then
    if app.card_offer(i) is null then raise exception 'Saving a card is not offered on this invoice. Load the page again.' using errcode = 'P0001'; end if;
    insert into app.card_consent (billing_id, party_id, email, words, payment_request_id) values (i.billing_id, coalesce(j.customer_id, i.customer_id, i.id), lower(i.customer_email), app.card_offer(i), v_id);
  end if;
  if v_tip is not null then insert into app.tip$n$);
select pg_temp.patch_fn('app.payment_hand_check(jsonb, text, text, text[], integer)'::regprocedure, $o$  if coalesce(p ->> 'anyway', '') in ('true', 'on') then return; end if;$o$, $n$  if p_item like 'invoice:%' and app.card_busy(substr(p_item, 9)::uuid) then raise exception 'The saved card is being charged for % right now. Look again in a few minutes.', p_number using errcode = 'P0001'; end if;
  if coalesce(p ->> 'anyway', '') in ('true', 'on') then return; end if;$n$);
-- every place that waits while a client pays also waits while the saved card is charged
select pg_temp.patch_fn('app.being_paid(text[])'::regprocedure, $o$interval '2 minutes')$o$, $n$interval '2 minutes')
    or exists (select 1 from public.cleanguys_invoices i join app.auto_charge a on a.invoice_id = i.id where i.number = any (p_refs) and app.card_busy(i.id))$n$);
select pg_temp.patch_fn('app.gift_use(jsonb)'::regprocedure, $o$    if i.kind = 'free' then raise$o$, $n$    if app.card_busy(i.id) then raise exception 'Your saved card is being charged for this right now. Look again in a few minutes.' using errcode = 'P0001'; end if;
    if i.kind = 'free' then raise$n$);
select pg_temp.patch_fn('app.desk_invoice_void(jsonb)'::regprocedure, $o$  if i.status = 'paid' then$o$, $n$  if app.card_busy(i.id) then raise exception 'The saved card is being charged for this right now. Look again in a few minutes.' using errcode = 'P0001'; end if;
  if i.status = 'paid' then$n$);
-- a declined saved card is told by card_charge_result, once, with the day of the next try
select pg_temp.patch_fn('app.payment_notice()'::regprocedure, $o$new.status = 'failed' and (tg_op$o$, $n$new.status = 'failed' and not new.off_session and (tg_op$n$);
-- no reminder while a next try is planned
select pg_temp.patch_fn('app.job_balance_chase()'::regprocedure, $o$or app.etransfer_told_lately(array[i.number]);$o$, $n$or app.etransfer_told_lately(array[i.number]) or exists (select 1 from app.auto_charge a where a.invoice_id = i.id and a.status = 'open');$n$);

/* The money is here: settle it and send the receipt once. Also for an answer that was lost and came later by the processor's own message. */
create function app.card_charge_settle(p_invoice uuid) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i public.cleanguys_invoices; y app.payment;
begin
  select * into i from public.cleanguys_invoices where id = p_invoice for update;
  select * into y from app.payment where reference = i.number and kind = 'charge' and off_session and status = 'succeeded' order by created_at desc limit 1;
  if app.invoice_left(i) > 0 or i.status = 'void' then return false; end if;
  perform app.invoice_settle(i.number);
  if y.id is null then return true; end if;
  update app.auto_charge set status = case when status = 'open' then 'paid' else status end, claimed_at = null, doubt_since = null where invoice_id = i.id;
  if app.notify('client_payment_receipt', i.customer_email, jsonb_strip_nulls(jsonb_build_object('first_name', split_part(coalesce((select name from public.cleanguys_customers where id = y.party_id), i.bill_name, ''), ' ', 1), 'amount', app.money(y.captured_cents), 'reference', i.number,
      'job_number', (select job_number from public.cleanguys_jobs where id = i.job_id), 'card', nullif(concat_ws(' ', y.card_brand, y.card_last4), ''), 'what', 'Invoice ' || i.number)), 'client_payment_receipt:' || y.id) is not null then
    insert into app.activity (kind, summary, url) values ('payment', app.money(y.captured_cents) || ' charged to the saved card for ' || i.number, coalesce('/staff/jobs/' || i.job_id, '/staff/invoices?on=' || i.id));
    perform app.live_bump(array['invoices', 'jobs', 'activity']);
  end if;
  return true;
end $$;

/* May a saved card be charged for this schedule now? With a consent: still that one. */
create function app.card_may(p_billing uuid, p_consent uuid) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.setting_bool('billing_on', false) and app.setting_bool('card_auto_on', false)
     and exists (select 1 from app.billing_schedule b join app.card_consent k on k.billing_id = b.id where b.id = p_billing and b.status = 'active' and b.auto_charge and k.status = 'on' and k.id = coalesce(p_consent, k.id)) $$;

/* The next charge, one at a time, with a lease of ten minutes. The same attempt keeps its key, so a lost answer never charges twice. */
create function app.card_charge_claim() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i public.cleanguys_invoices; c app.card_consent; a app.auto_charge; v_id uuid; v_stop uuid; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  loop
    -- every try, also one that began, needs the yes, both switches and a schedule that runs. A try that lost one of them stops, and Finance looks at the card company
    select w.invoice_id into v_stop from app.auto_charge w join public.cleanguys_invoices x on x.id = w.invoice_id
     where w.status = 'open' and (w.claimed_at is null or w.claimed_at < now() - interval '10 minutes') and (w.next_try_at is null or w.next_try_at <= now()) and not app.card_may(x.billing_id, case when w.claimed_at is not null or w.doubt_since is not null then w.consent_id end)
     order by w.invoice_id limit 1;
    if v_stop is not null then
      if not app.card_charge_settle(v_stop) then
        select * into a from app.auto_charge where invoice_id = v_stop for update;
        perform app.card_charge_stop(v_stop, 'The saved card may not be charged any more: the yes of the client, a switch or the schedule is off.', a.claimed_at is not null or a.doubt_since is not null); end if;
      continue; end if;
    select x.id into v_id from public.cleanguys_invoices x join app.billing_schedule b on b.id = x.billing_id left join app.auto_charge w on w.invoice_id = x.id
     where x.status not in ('paid', 'void') and (w.invoice_id is null or w.status = 'open') and (w.claimed_at is null or w.claimed_at < now() - interval '10 minutes') and (w.next_try_at is null or w.next_try_at <= now())
       and x.due_date <= v_today and app.card_may(b.id, case when w.claimed_at is not null or w.doubt_since is not null then w.consent_id end)
       and not exists (select 1 from app.payment_request r where r.reference = x.number and r.status = 'open' and r.taking_at > clock_timestamp() - interval '2 minutes') and not app.etransfer_told(array[x.number])
     order by x.due_date, x.id limit 1;
    if v_id is null then return null; end if;
    perform app.payreq_lock((select number from public.cleanguys_invoices where id = v_id));
    select * into i from public.cleanguys_invoices where id = v_id for update;
    select * into a from app.auto_charge where invoice_id = i.id for update;
    if a.invoice_id is null then
      insert into app.auto_charge (invoice_id, consent_id) select i.id, k.id from app.card_consent k where k.billing_id = i.billing_id and k.status = 'on' on conflict do nothing returning * into a;
      if a.invoice_id is null then return null; end if;
    end if;
    if app.card_charge_settle(i.id) then continue; end if;
    if a.doubt_since < now() - interval '1 day' then
      perform app.card_charge_stop(i.id, 'The card company gave no clear answer for a day.', true); continue; end if;
    -- a new try goes to the card of today's yes; a try that began stays with its card
    if a.claimed_at is null and a.doubt_since is null then
      update app.auto_charge set consent_id = coalesce((select k.id from app.card_consent k where k.billing_id = i.billing_id and k.status = 'on'), consent_id) where invoice_id = i.id returning * into a; end if;
    select * into c from app.card_consent where id = a.consent_id for share;
    if not app.card_may(i.billing_id, a.consent_id) then continue; end if; -- turned off this very moment
    perform app.payreq_close(array[i.number]);
    update app.auto_charge set claimed_at = now() where invoice_id = i.id;
    return jsonb_build_object('invoice_id', i.id, 'attempt', a.attempt, 'charge_key', 'bill:' || i.id || ':' || a.attempt, 'reference', i.number, 'amount_cents', app.invoice_left(i), 'party_id', c.party_id, 'customer_id', c.customer_id, 'method_id', c.method_id, 'title', 'CleanGuys invoice ' || i.number);
  end loop;
end $$;

create function app.card_charge_stop(p_invoice uuid, p_why text, p_doubt boolean default false) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i public.cleanguys_invoices;
begin
  update app.auto_charge set status = 'stopped', claimed_at = null, doubt_since = null, next_try_at = null, last_error = left(p_why, 300) where invoice_id = p_invoice;
  select * into i from public.cleanguys_invoices where id = p_invoice;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
  select case when p_doubt then 'Check at the card company if ' || i.number || ' was charged' else 'The saved card did not pay ' || i.number end, app.money(app.invoice_left(i)) || '. ' || left(p_why, 200) || case when p_doubt then ' Do this before the client pays another way.' else ' The client has the link to pay. Call when it stays open.' end,
    1, 'auto_charge:' || i.id, 'auto_charge', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, i.job_id, coalesce('/staff/jobs/' || i.job_id, '/staff/invoices?on=' || i.id)
   where not exists (select 1 from app.todo where source = 'auto_charge:' || i.id and done_at is null);
  perform app.live_bump(array['invoices', 'todos']);
end $$;

create function app.card_charge_result(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i public.cleanguys_invoices; a app.auto_charge; v_days integer[] := (select array_agg(x::integer order by o) from jsonb_array_elements_text(coalesce(app.setting('card_auto_retry_days'), '[2, 5]'::jsonb)) with ordinality t(x, o) where x ~ '^\d{1,2}$'); v_why text := coalesce(nullif(p ->> 'error', ''), 'The card was declined.'); v_next date; v_reason text := coalesce(p ->> 'reason', '');
begin
  select * into i from public.cleanguys_invoices where id = (p ->> 'invoice_id')::uuid for update;
  select * into a from app.auto_charge where invoice_id = i.id for update;
  if a.invoice_id is null then raise exception 'There is no such charge.' using errcode = 'P0002'; end if;
  if app.card_charge_settle(i.id) then
    update app.todo set done_at = now(), closed_by = 'rule' where source = 'auto_charge:' || i.id and done_at is null;
    return jsonb_build_object('result', 'paid'); end if;
  if a.status <> 'open' or a.attempt <> (p ->> 'attempt')::integer or a.claimed_at is null then return jsonb_build_object('result', 'stale'); end if;
  if v_reason in ('authentication_required', 'card_declined', 'declined', 'expired_card', 'insufficient_funds', 'incorrect_cvc', 'no_saved_card')
     or exists (select 1 from app.payment y where y.reference = i.number and y.off_session and y.status in ('failed', 'canceled') and y.updated_at >= a.claimed_at) then
    if v_reason not in ('authentication_required', 'expired_card', 'no_saved_card') and a.attempt <= coalesce(array_length(v_days, 1), 0) then
      v_next := (now() at time zone 'America/Toronto')::date + greatest(v_days[a.attempt], 1);
      update app.auto_charge set attempt = attempt + 1, claimed_at = null, doubt_since = null, next_try_at = (v_next + time '10:00') at time zone 'America/Toronto', last_error = left(v_why, 300) where invoice_id = i.id;
    else perform app.card_charge_stop(i.id, v_why); end if;
    perform app.notify('client_payment_failed', i.customer_email, jsonb_strip_nulls(jsonb_build_object('first_name', split_part(coalesce((select name from public.cleanguys_customers where id = (select party_id from app.card_consent where id = a.consent_id)), i.bill_name, ''), ' ', 1), 'amount', app.money(app.invoice_left(i)), 'reference', i.number,
      'pay_url', app.setting_text('site_origin') || '/invoice/' || i.view_token, 'error', left(v_why, 200), 'saved', true, 'again', to_char(v_next, 'FMMonth FMDD'))), 'client_payment_failed:bill:' || i.id || ':' || a.attempt);
    perform app.live_bump(array['invoices']);
    return jsonb_build_object('result', 'refused', 'again', v_next);
  end if;
  -- no clear answer: the lease runs out and the same try is asked again with the same key
  update app.auto_charge set doubt_since = coalesce(doubt_since, now()), last_error = left(p ->> 'error', 300) where invoice_id = i.id;
  return jsonb_build_object('result', 'unknown');
end $$;

-- ------------------------------------------------------------------ 6. what people see
create function app.billing_list(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('on', app.setting_bool('billing_on', false), 'card_on', app.setting_bool('card_auto_on', false), 'due_days', app.setting_int('invoice_due_days', 14), 'series', coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'number', s.number, 'job_id', s.source_job_id, 'client', c.name, 'email', s.customer_email, 'service', initcap(replace(s.service_type, '_', ' ')), 'every_weeks', s.every_weeks, 'status', s.status, 'next_visit', s.next_on, 'total_cents', s.total_cents,
      'billing', case when b.id is not null then jsonb_build_object('id', b.id, 'bill', b.bill, 'month_day', b.month_day, 'due_days', b.due_days, 'auto_charge', b.auto_charge, 'status', b.status, 'next_on', b.next_on, 'starts_on', b.starts_on,
        'waiting', (select jsonb_build_object('n', count(*), 'cents', coalesce(sum(v.cents), 0)) from app.billing_visits(b.id) v), 'held', (select count(*) from public.cleanguys_jobs j where j.series_id = s.id and j.status = 'completed' and exists (select 1 from app.job_issue x where x.job_id = j.id and x.status = 'open')),
        'card', (select jsonb_build_object('id', k.id, 'brand', k.card_brand, 'last4', k.card_last4, 'given_at', k.given_at) from app.card_consent k where k.billing_id = b.id and k.status = 'on'),
        'invoices', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'number', x.number, 'job_id', x.job_id, 'status', x.status, 'amount_cents', round(x.amount_cad * 100)::integer, 'due_date', x.due_date, 'token', x.view_token,
            'card', (select jsonb_build_object('status', w.status, 'next_try_at', w.next_try_at, 'error', w.last_error) from app.auto_charge w where w.invoice_id = x.id)) order by x.created_at desc), '[]'::jsonb) from (select * from public.cleanguys_invoices y where y.billing_id = b.id order by y.created_at desc limit 6) x)) end)
    order by (b.id is null), s.status, s.created_at desc), '[]'::jsonb))
  from app.job_series s left join app.billing_schedule b on b.series_id = s.id left join public.cleanguys_customers c on c.id = s.customer_id where s.status <> 'ended' or b.id is not null $$;

select pg_temp.patch_fn('app.client_account(jsonb)'::regprocedure, $o$'next_on', s.next_on, 'until_on', s.until_on, 'status', s.status, 'total_cents', s.total_cents)$o$, $n$'next_on', s.next_on, 'until_on', s.until_on, 'status', s.status, 'total_cents', s.total_cents,
        'billing', (select jsonb_build_object('bill', b.bill, 'next_on', b.next_on, 'status', b.status, 'card', (select jsonb_build_object('id', k.id, 'brand', k.card_brand, 'last4', k.card_last4) from app.card_consent k where k.billing_id = b.id and k.status = 'on')) from app.billing_schedule b where b.series_id = s.id and b.status <> 'ended'))$n$);
select pg_temp.patch_fn('app.invoice_view(jsonb)'::regprocedure, $o$'net_cents', i.net_cents,$o$, $n$'card_offer', app.card_offer(i), 'card_note', case when i.status not in ('paid', 'void') and not exists (select 1 from app.auto_charge a where a.invoice_id = i.id and a.status = 'stopped') then app.billing_note(i.billing_id) end, 'net_cents', i.net_cents,$n$,
  $o$'note', case when i.job_id is null then i.note end,$o$, $n$'note', case when i.kind = 'free' then i.note end,$n$);
select pg_temp.patch_fn('app.client_paper(jsonb)'::regprocedure, $o$'note', i.note, 'service', i.title,$o$, $n$'note', case when i.kind = 'free' then i.note end, 'service', i.title,$n$);
select pg_temp.patch_fn('app.invoice_notice()'::regprocedure, $o$'note', case when new.job_id is null then new.note end,$o$, $n$'note', case when new.job_id is null or new.billing_id is not null then new.note end, 'auto', case when new.billing_id is not null and new.note is not null then true end,$n$);

-- ------------------------------------------------------------------ 7. the door, the server and the rights
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_read:invoices_any' then$old$, $new$    when 'staff_read:billing' then perform app.require_role('finance'); return app.billing_list(p);
    when 'staff_do:billing_save' then perform app.require_role('finance'); return app.billing_save(p);
    when 'staff_do:billing_set' then perform app.require_role('finance'); return app.billing_set(p);
    when 'staff_do:card_off' then perform app.require_role('finance'); return app.staff_card_off(p);
    when 'staff_read:invoices_any' then$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'invoice_paper' then$old$, $new$    when 'job_billing' then return app.job_billing();
    when 'card_charge_claim' then return app.card_charge_claim();
    when 'card_charge_result' then return app.card_charge_result(p);
    when 'client_card_off' then return app.client_card_off(p);
    when 'invoice_paper' then$new$);
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like 'billing\_%' or p.proname like 'card\_charge\_%' or p.proname in ('visit_on_invoice', 'visit_price_stays', 'month_day_after', 'card_words', 'card_offer', 'card_landed', 'card_end', 'client_card_off', 'staff_card_off', 'card_busy', 'card_may', 'job_billing')) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

-- two accounts that become one (0247): this moves too
select pg_temp.patch_fn('app._merge_columns()'::regprocedure, $old$('app.sign_doc_signer', $old$, $new$('app.card_consent', 'id', 'email', 'email', null, null), ('app.card_consent', 'id', 'party_id', 'id', null, null), ('app.sign_doc_signer', $new$);
update app.schema_marker set version = 266, applied_at = now();
