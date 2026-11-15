-- R2 payments on jobs: deposits and invoices paid by link (the portal's old card checkout moves onto the kit's pay
-- links and ledger), manual payments within each role's limit, refunds with the Finance limit and an Admin approval
-- above it (nobody approves their own), extra charges after the job, added hours and date changes asked by the
-- client, cancellations with fee tiers, the balance chase, urgent texts, the morning digest and the client's own pages.
-- from CarmaCars 0250 (refund limits and approvals), 0230 (notices per booking moment), 0300 (balance chase), 0410
-- (change requests and extensions), 0420 (cancellation tiers), 0096 (text alerts), 0466 (staff digests), 0390
-- (account deletion); CarmaCars nouns became client, job and added hours.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('balance_chase_days', '[1, 7, 14]', 'payments', 'Balance reminders (days after due)', 'The first two email the client (the second also texts); the last opens a Finance To-do.', false),
  ('digest_hour', '7', 'email', 'Morning digest hour', 'Toronto time. Each staff member gets the counts for their role.', false)
on conflict (key) do nothing;
-- what each role may record by hand at once (cash, e-transfer, cheque): Finance and Admin; Sales and Dispatch none
insert into app.manual_payment_limit (role, max_cents) values ('finance', 500000), ('admin', 5000000) on conflict (role) do nothing;

-- ------------------------------------------------------------------ invoices get a number and a pay link
create sequence app.invoice_number start 3001;
revoke all on sequence app.invoice_number from public, anon, authenticated;
alter table public.cleanguys_invoices
  add column number          text unique,
  add column view_token      uuid not null default gen_random_uuid() unique,
  add column kind            text not null default 'final' check (kind in ('final', 'extra')),
  add column note            text,
  add column reminder_count  integer not null default 0,
  add column last_reminded_at timestamptz;
update public.cleanguys_invoices set number = 'CG-I-' || nextval('app.invoice_number') where number is null;
create function app.invoice_number_set() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.number := coalesce(new.number, 'CG-I-' || nextval('app.invoice_number'));
  return new;
end $$;
create trigger invoice_number_set before insert on public.cleanguys_invoices for each row execute function app.invoice_number_set();

-- extra charges after the job and added hours, before tax; open until they are on an invoice
create table app.job_charge (
  id           uuid primary key default gen_random_uuid(),
  job_id       uuid not null references public.cleanguys_jobs (id) on delete cascade,
  kind         text not null check (kind in ('extra', 'added_hours')),
  label        text not null check (length(btrim(label)) between 2 and 120),
  amount_cents integer not null check (amount_cents > 0),
  tax_cents    integer not null check (tax_cents >= 0),
  invoice_id   uuid references public.cleanguys_invoices (id),
  added_by     uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index job_charge_job on app.job_charge (job_id, created_at desc);
create index job_charge_invoice on app.job_charge (invoice_id);
create index job_charge_added_by on app.job_charge (added_by);

-- what a client asks to change on a booked job: another date (same price) or added hours
create table app.job_change (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null references public.cleanguys_jobs (id) on delete cascade,
  kind        text not null check (kind in ('reschedule', 'add_hours')),
  new_date    date,
  hours       numeric(4, 1) check (hours > 0 and hours <= 12),
  note        text check (length(note) <= 500),
  status      text not null default 'waiting' check (status in ('waiting', 'approved', 'declined', 'withdrawn')),
  decided_by  uuid references app.staff (id) on delete set null,
  decided_at  timestamptz,
  answer      text check (length(answer) <= 500),
  created_at  timestamptz not null default now(),
  check (kind <> 'reschedule' or new_date is not null),
  check (kind <> 'add_hours' or hours is not null)
);
create index job_change_job on app.job_change (job_id, created_at desc);
create index job_change_decided_by on app.job_change (decided_by);
create unique index job_change_one_waiting on app.job_change (job_id, kind) where status = 'waiting';

create table app.refund_ask (
  id           uuid primary key default gen_random_uuid(),
  job_id       uuid not null references public.cleanguys_jobs (id),
  payment_id   uuid not null references app.payment (id),
  amount_cents integer not null check (amount_cents > 0),
  reason       text not null check (length(reason) between 3 and 500),
  asked_by     uuid references app.staff (id),          -- null: asked by the system for a client's cancellation
  status       text not null default 'waiting' check (status in ('waiting', 'approved', 'declined', 'done', 'failed')),
  decided_by   uuid references app.staff (id),
  decided_at   timestamptz,
  error        text,
  created_at   timestamptz not null default now()
);
create index refund_ask_job on app.refund_ask (job_id, created_at desc);
create index refund_ask_payment on app.refund_ask (payment_id);
create index refund_ask_asked_by on app.refund_ask (asked_by);
create index refund_ask_decided_by on app.refund_ask (decided_by);
create index refund_ask_waiting on app.refund_ask (created_at) where status = 'waiting';

-- urgent client texts wait here for the minute tick, which sends them through the hub's shared line
create table app.text_outbox (
  id         uuid primary key default gen_random_uuid(),
  to_phone   text not null check (to_phone ~ '^\+[0-9]{8,15}$'),
  template   text not null references app.notification_catalogue (code),
  vars       jsonb not null default '{}'::jsonb,
  outbox_id  uuid unique references app.notification_outbox (id) on delete cascade,
  status     text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempts   integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
create index text_outbox_due on app.text_outbox (created_at) where status = 'queued';
create index text_outbox_template on app.text_outbox (template);

do $$
declare t text;
begin
  foreach t in array array['job_charge', 'job_change', 'refund_ask', 'text_outbox'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ the money of a job
create function app.job_refs(p_job uuid) returns text[] language sql stable security definer set search_path = '' as $$
  select array_remove(array[(select job_number from public.cleanguys_jobs where id = p_job), (select q.number from public.cleanguys_quotes q join public.cleanguys_jobs j on j.quote_id = q.id where j.id = p_job)]
    || coalesce((select array_agg(number) from public.cleanguys_invoices where job_id = p_job), '{}'), null) $$;

create function app.job_money(p_job uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  with j as (select * from public.cleanguys_jobs where id = p_job),
  refs as (select app.job_refs(p_job) r),
  pay as (select y.* from app.payment y, refs where y.reference = any (refs.r) and y.kind in ('charge', 'manual')),
  quote as (select coalesce((select q.total_cents from public.cleanguys_quotes q where q.id = (select quote_id from j)), round(coalesce((select coalesce(final_amount_cad, quoted_amount_cad) from j), 0) * 100)::integer) c),
  extras as (select coalesce(sum(amount_cents + tax_cents), 0)::integer c from app.job_charge where job_id = p_job),
  paid as (select coalesce(sum(captured_cents - refunded_cents) filter (where status = 'succeeded'), 0)::integer c from pay)
  select jsonb_build_object('total_cents', (select c from quote) + (select c from extras), 'extras_cents', (select c from extras), 'paid_cents', (select c from paid),
    'balance_cents', (select c from quote) + (select c from extras) - (select c from paid),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'reference', y.reference, 'kind', y.kind, 'method', y.method, 'status', y.status, 'amount_cents', y.amount_cents,
        'captured_cents', y.captured_cents, 'refunded_cents', y.refunded_cents, 'card', nullif(concat_ws(' ', y.card_brand, y.card_last4), ''), 'error', y.error, 'note', y.note, 'created_at', y.created_at) order by y.created_at desc), '[]'::jsonb) from pay y),
    'charges', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'label', c.label, 'amount_cents', c.amount_cents, 'tax_cents', c.tax_cents, 'invoiced', c.invoice_id is not null, 'created_at', c.created_at) order by c.created_at desc), '[]'::jsonb) from app.job_charge c where c.job_id = p_job),
    'invoices', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'kind', i.kind, 'amount_cents', round(i.amount_cad * 100)::integer, 'status', i.status, 'due_date', i.due_date, 'paid_at', i.paid_at, 'token', i.view_token) order by i.created_at desc), '[]'::jsonb) from public.cleanguys_invoices i where i.job_id = p_job),
    'refunds', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'amount_cents', a.amount_cents, 'reason', a.reason, 'status', a.status, 'asked_by', coalesce((select name from app.staff where id = a.asked_by), 'Client cancellation'), 'error', a.error, 'created_at', a.created_at) order by a.created_at desc), '[]'::jsonb) from app.refund_ask a where a.job_id = p_job)) $$;

-- ------------------------------------------------------------------ invoices
-- The balance of a job as one invoice (Finance, Dispatch or Admin). Open extra charges go on it. A job with nothing
-- left to pay gets no invoice.
create function app.invoice_make(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; m jsonb; v_bal integer; i public.cleanguys_invoices;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.status = 'cancelled' then raise exception 'This job is cancelled.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.cleanguys_invoices where job_id = j.id and status not in ('paid', 'void')) then raise exception 'This job already has an invoice waiting to be paid.' using errcode = 'P0001'; end if;
  m := app.job_money(j.id);
  v_bal := (m ->> 'balance_cents')::integer;
  if v_bal <= 0 then raise exception 'Nothing is left to pay on this job.' using errcode = 'P0001'; end if;
  insert into public.cleanguys_invoices (job_id, customer_email, amount_cad, status, due_date, kind)
  values (j.id, j.customer_email, v_bal / 100.0, 'sent', (now() at time zone 'America/Toronto')::date + app.setting_int('invoice_due_days', 14),
          case when exists (select 1 from public.cleanguys_invoices where job_id = j.id) then 'extra' else 'final' end)
  returning * into i;
  update app.job_charge set invoice_id = i.id where job_id = j.id and invoice_id is null;
  update public.cleanguys_jobs set status = 'invoiced', final_amount_cad = (m ->> 'total_cents')::integer / 100.0, updated_at = now() where id = j.id and status = 'completed';
  insert into app.activity (kind, summary, url) values ('invoice', 'Invoice ' || i.number || ' for ' || app.money(v_bal) || ' on job ' || j.job_number, '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'activity']);
  return jsonb_build_object('id', i.id, 'number', i.number, 'amount_cents', v_bal);
end $$;

-- 0029's invoice emails carry the invoice's own pay link and number
select pg_temp.patch_fn('app.invoice_notice()'::regprocedure,
  $old$'due', to_char(new.due_date, 'FMMonth FMDD, YYYY')), 'client_invoice_ready:' || new.id);$old$,
  $new$'due', to_char(new.due_date, 'FMMonth FMDD, YYYY'), 'number', new.number, 'pay_url', app.setting_text('site_origin') || '/invoice/' || new.view_token,
      'first_name', (select split_part(coalesce(c.name, ''), ' ', 1) from public.cleanguys_customers c join public.cleanguys_jobs j on j.customer_id = c.id where j.id = new.job_id)), 'client_invoice_ready:' || new.id);$new$);

create function app.invoice_by_token(p_token text) returns public.cleanguys_invoices language sql stable security definer set search_path = '' as $$
  select * from public.cleanguys_invoices where p_token ~ '^[0-9a-f-]{36}$' and view_token = p_token::uuid $$;

create function app.invoice_view(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('number', i.number, 'status', i.status, 'kind', i.kind, 'amount_cents', round(i.amount_cad * 100)::integer, 'due_date', i.due_date, 'paid_at', i.paid_at,
    'job_number', j.job_number, 'service', initcap(replace(coalesce(j.service_type, ''), '_', ' ')), 'date', j.scheduled_date,
    'first_name', (select split_part(coalesce(c.name, ''), ' ', 1) from public.cleanguys_customers c where c.id = j.customer_id),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('label', x.description, 'quantity', x.quantity, 'total_cents', round(x.total_cad * 100)::integer)), '[]'::jsonb) from public.cleanguys_job_items x where x.job_id = j.id),
    'charges', (select coalesce(jsonb_agg(jsonb_build_object('label', c.label, 'amount_cents', c.amount_cents, 'tax_cents', c.tax_cents) order by c.created_at), '[]'::jsonb) from app.job_charge c where c.invoice_id = i.id),
    'money', app.job_money(j.id) - 'payments' - 'refunds')
  from public.cleanguys_invoices i left join public.cleanguys_jobs j on j.id = i.job_id
  where i.id = (app.invoice_by_token(p ->> 'token')).id $$;

create function app.invoice_pay_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare i public.cleanguys_invoices := app.invoice_by_token(p ->> 'token'); j public.cleanguys_jobs; v_id uuid; v_cents integer; v_paid integer;
begin
  if i.id is null then raise exception 'That invoice was not found.' using errcode = 'P0001'; end if;
  if i.status = 'paid' then raise exception 'This invoice is already paid. Thank you.' using errcode = 'P0001'; end if;
  if i.status = 'void' then raise exception 'This invoice was cancelled. Reply to the invoice email if you have a question.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  select * into j from public.cleanguys_jobs where id = i.job_id;
  select coalesce(sum(captured_cents - refunded_cents), 0) into v_paid from app.payment where reference = i.number and kind in ('charge', 'manual') and status = 'succeeded';
  v_cents := round(i.amount_cad * 100)::integer - v_paid;
  if v_cents <= 0 then raise exception 'This invoice is already paid. Thank you.' using errcode = 'P0001'; end if;
  update app.payment_request set status = 'canceled' where reference = i.number and status = 'open';
  insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, reason, expires_at)
  values (p ->> 'token_sha256', i.number, j.customer_id, 'charge', v_cents, 'Invoice ' || i.number, now() + interval '2 hours') returning id into v_id;
  return jsonb_build_object('payreq_id', v_id, 'reference', i.number, 'amount_cents', v_cents, 'currency', 'cad', 'description', 'CleanGuys invoice ' || i.number,
    'party', jsonb_build_object('id', j.customer_id, 'email', i.customer_email, 'name', coalesce((select name from public.cleanguys_customers where id = j.customer_id), '')),
    'customer_id', (select customer_id from app.payment_customer where party_id = j.customer_id));
end $$;

-- An invoice is paid when what came in for it covers it; the job is paid when all its invoices are.
create function app.invoice_settle(p_number text) returns void language plpgsql security definer set search_path = '' as $$
declare i public.cleanguys_invoices; v_paid integer;
begin
  select * into i from public.cleanguys_invoices where number = p_number for update;
  if i.id is null or i.status = 'paid' then return; end if;
  select coalesce(sum(captured_cents - refunded_cents), 0) into v_paid from app.payment where reference = i.number and kind in ('charge', 'manual') and status = 'succeeded';
  if v_paid >= round(i.amount_cad * 100) then
    update public.cleanguys_invoices set status = 'paid', paid_at = now() where id = i.id;
    update app.todo set done_at = now(), closed_by = 'rule' where job_id = i.job_id and kind = 'balance_chase' and done_at is null;
    update public.cleanguys_jobs set status = 'paid', updated_at = now() where id = i.job_id and status in ('invoiced', 'completed')
      and not exists (select 1 from public.cleanguys_invoices x where x.job_id = i.job_id and x.status not in ('paid', 'void'));
    perform app.live_bump(array['jobs']);
  end if;
end $$;

-- ------------------------------------------------------------------ what a payment does, wherever it came from
-- A paid link: a deposit books its job (once signed); an invoice is settled. The client gets a receipt.
create function app.payreq_paid() returns trigger language plpgsql security definer set search_path = '' as $$
declare q public.cleanguys_quotes; v_email text; v_name text; v_job text;
begin
  if new.status = 'paid' and old.status is distinct from 'paid' and new.kind = 'charge' then
    select * into q from public.cleanguys_quotes where number = new.reference for update;
    if q.id is not null then
      update public.cleanguys_quotes set deposit_paid_at = coalesce(deposit_paid_at, now()) where id = q.id;
      v_email := q.customer_email; v_name := q.customer_name;
      if q.signed_at is not null and q.job_id is null then perform app.quote_book(q.id); end if;
      select job_number into v_job from public.cleanguys_jobs where quote_id = q.id;
      perform app.notify_staff('staff_payment_received', array['finance'], 'Deposit paid on quote ' || q.number, coalesce('/staff/jobs/' || (select id from public.cleanguys_jobs where quote_id = q.id), '/staff/quotes/' || q.id),
        jsonb_build_object('number', q.number, 'amount', app.money(new.amount_cents)), 'normal', 'staff_payment_received:' || new.id);
    else
      select i.customer_email, c.name, j.job_number into v_email, v_name, v_job
        from public.cleanguys_invoices i left join public.cleanguys_jobs j on j.id = i.job_id left join public.cleanguys_customers c on c.id = j.customer_id where i.number = new.reference;
      perform app.invoice_settle(new.reference);
    end if;
    if v_email is not null then
      perform app.notify('client_payment_receipt', v_email, jsonb_build_object('first_name', split_part(coalesce(v_name, ''), ' ', 1), 'amount', app.money(new.amount_cents),
        'reference', new.reference, 'job_number', v_job, 'card', (select nullif(concat_ws(' ', card_brand, card_last4), '') from app.payment where id = new.payment_id), 'what', coalesce(new.reason, 'Payment')),
        'client_payment_receipt:' || new.id);
    end if;
    insert into app.activity (kind, summary, url) values ('payment', app.money(new.amount_cents) || ' paid on ' || new.reference, '/staff/payments');
    perform app.live_bump(array['jobs', 'quotes', 'activity']);
  end if;
  return new;
end $$;
create trigger payment_request_paid after update of status on app.payment_request for each row execute function app.payreq_paid();

-- A card that did not go through, and money given back: the client hears at once (a failed card also by text).
create function app.payment_notice() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_email text; v_name text; v_url text;
begin
  select coalesce(q.customer_email, i.customer_email), coalesce(q.customer_name, c.name),
         case when q.id is not null then app.setting_text('site_origin') || '/q/' || q.view_token when i.id is not null then app.setting_text('site_origin') || '/invoice/' || i.view_token end
    into v_email, v_name, v_url
    from (select 1) x left join public.cleanguys_quotes q on q.number = new.reference left join public.cleanguys_invoices i on i.number = new.reference
      left join public.cleanguys_jobs j on j.id = i.job_id left join public.cleanguys_customers c on c.id = j.customer_id;
  if v_email is null then return new; end if;
  if new.kind = 'charge' and new.status = 'failed' and (tg_op = 'INSERT' or old.status is distinct from 'failed') then
    perform app.notify('client_payment_failed', v_email, jsonb_build_object('first_name', split_part(coalesce(v_name, ''), ' ', 1), 'amount', app.money(new.amount_cents), 'reference', new.reference,
      'pay_url', v_url, 'error', left(new.error, 200)), 'client_payment_failed:' || new.id);
    perform app.notify_staff('staff_payment_failed', array['finance'], 'A card did not go through on ' || new.reference, '/staff/payments', jsonb_build_object('reference', new.reference, 'amount', app.money(new.amount_cents)), 'normal', 'staff_payment_failed:' || new.id);
  end if;
  if tg_op = 'UPDATE' and new.kind in ('charge', 'manual') and new.refunded_cents > old.refunded_cents then
    perform app.notify('client_refund_issued', v_email, jsonb_build_object('first_name', split_part(coalesce(v_name, ''), ' ', 1), 'amount', app.money(new.refunded_cents - old.refunded_cents),
      'reference', new.reference, 'card', new.card_last4), 'client_refund_issued:' || new.id || ':' || new.refunded_cents);
    update app.refund_ask set status = 'done' where payment_id = new.id and status = 'approved';
  end if;
  return new;
end $$;
create trigger payment_notice after insert or update of status, refunded_cents on app.payment for each row execute function app.payment_notice();

-- ------------------------------------------------------------------ manual payments (cash, e-transfer, cheque)
create function app.payment_manual(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; i public.cleanguys_invoices; v_ref text; v_id uuid;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  select * into i from public.cleanguys_invoices where job_id = j.id and status not in ('paid', 'void') order by created_at desc limit 1;
  v_ref := coalesce(i.number, j.job_number);
  if app.cents(p ->> 'amount') is null or app.cents(p ->> 'amount') = 0 then raise exception 'Enter the amount received, in dollars.' using errcode = 'P0001'; end if;
  v_id := app.manual_payment_record(app.actor(), jsonb_build_object('reference', v_ref, 'party_id', j.customer_id, 'amount_cents', app.cents(p ->> 'amount'), 'method', p ->> 'method',
    'note', nullif(btrim(left(coalesce(p ->> 'note', ''), 500)), '')));
  if i.id is not null then perform app.invoice_settle(i.number); end if;
  perform app.notify('client_payment_receipt', j.customer_email, jsonb_build_object('first_name', (select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where id = j.customer_id),
    'amount', app.money(app.cents(p ->> 'amount')), 'reference', v_ref, 'job_number', j.job_number, 'what', 'Payment by ' || replace(p ->> 'method', 'etransfer', 'e-transfer')), 'client_payment_receipt:' || v_id);
  insert into app.activity (kind, summary, url) values ('payment', app.money(app.cents(p ->> 'amount')) || ' recorded by hand on ' || v_ref, '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'activity']);
  return jsonb_build_object('id', v_id, 'reference', v_ref);
end $$;

-- ------------------------------------------------------------------ refunds
create function app.refund_ready(a app.refund_ask) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ready', true, 'ask_id', a.id, 'intent_id', y.intent_id, 'charge_id', y.charge_id, 'amount_cents', a.amount_cents, 'reference', y.reference, 'key', 'refund:' || a.id)
  from app.payment y where y.id = a.payment_id $$;

create function app.refund_left(p_payment uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select y.captured_cents - y.refunded_cents - coalesce((select sum(amount_cents) from app.refund_ask where payment_id = y.id and status in ('waiting', 'approved')), 0)
  from app.payment y where y.id = p_payment $$;

-- Finance or an Admin asks for a refund of a card payment on a job. Within the Finance limit it goes at once; above it,
-- it waits for an Admin other than the person who asked.
create function app.refund_ask(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; y app.payment; a app.refund_ask; v_cents integer := app.cents(p ->> 'amount'); v_limit integer := app.setting_int('refund_finance_limit_cents', 25000);
  v_role text := current_setting('app.staff_role', true);
begin
  if v_role not in ('admin', 'finance') then raise exception 'Refunds are made by Finance or an Admin.' using errcode = '42501'; end if;
  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  select * into y from app.payment where id = (p ->> 'payment_id')::uuid and reference = any (app.job_refs(j.id)) for update;
  if y.id is null then raise exception 'Choose a payment of this job to refund.' using errcode = 'P0001'; end if;
  if y.kind <> 'charge' or y.status <> 'succeeded' then raise exception 'Only a card payment that went through can be refunded here. Give cash or e-transfer back by hand.' using errcode = 'P0001'; end if;
  if v_cents is null or v_cents <= 0 then raise exception 'Enter the amount to refund, in dollars.' using errcode = 'P0001'; end if;
  if v_cents > app.refund_left(y.id) then raise exception 'Refund up to %.', app.money(app.refund_left(y.id)) using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then raise exception 'Write why this refund is made.' using errcode = 'P0001'; end if;
  insert into app.refund_ask (job_id, payment_id, amount_cents, reason, asked_by, status, decided_by, decided_at)
  values (j.id, y.id, v_cents, btrim(left(p ->> 'reason', 500)), app.actor(), case when v_cents <= v_limit then 'approved' else 'waiting' end,
          case when v_cents <= v_limit then app.actor() end, case when v_cents <= v_limit then now() end)
  returning * into a;
  if a.status = 'waiting' then
    perform app.notify_staff('staff_approval_needed', array['admin'], 'Refund of ' || app.money(v_cents) || ' waits for approval', '/staff/approvals',
      jsonb_build_object('amount', app.money(v_cents), 'reason', a.reason, 'job_number', j.job_number), 'urgent', 'staff_approval_needed:' || a.id);
    perform app.live_bump(array['jobs', 'approvals']);
    return jsonb_build_object('ready', false, 'ask_id', a.id);
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'refund.approve', a.id::text, jsonb_build_object('amount_cents', v_cents, 'job', j.job_number));
  return app.refund_ready(a);
end $$;

-- Approve or decline a waiting refund. Finance may approve one within its limit; an Admin any. Nobody approves their own.
create function app.refund_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a app.refund_ask; v_approve boolean := coalesce((p ->> 'approve')::boolean, false); v_role text := current_setting('app.staff_role', true);
begin
  select * into a from app.refund_ask where id = (p ->> 'id')::uuid for update;
  if a.id is null or a.status <> 'waiting' then raise exception 'That refund is not waiting for a decision.' using errcode = 'P0001'; end if;
  if a.asked_by = app.actor() then raise exception 'You asked for this refund, so another person approves it.' using errcode = '42501'; end if;
  if v_role not in ('admin', 'finance') then raise exception 'Refunds are approved by Finance or an Admin.' using errcode = '42501'; end if;
  if v_approve and v_role = 'finance' and a.amount_cents > app.setting_int('refund_finance_limit_cents', 25000) then raise exception 'A refund this size needs an Admin.' using errcode = '42501'; end if;
  update app.refund_ask set status = case when v_approve then 'approved' else 'declined' end, decided_by = app.actor(), decided_at = now() where id = a.id returning * into a;
  update app.todo set done_at = now(), closed_by = 'rule' where job_id = a.job_id and kind = 'refund_send' and done_at is null;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, case when v_approve then 'refund.approve' else 'refund.decline' end, a.id::text, jsonb_build_object('amount_cents', a.amount_cents));
  perform app.live_bump(array['jobs', 'approvals']);
  if not v_approve then return jsonb_build_object('ready', false, 'declined', true); end if;
  return app.refund_ready(a);
end $$;

-- The processor's answer to a refund the server asked for (the webhook records the refund itself).
create function app.refund_result(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update app.refund_ask set status = case when (p ->> 'ok')::boolean then 'done' else 'failed' end, error = left(p ->> 'error', 300) where id = (p ->> 'id')::uuid and status = 'approved';
  if (p ->> 'ok')::boolean and p ? 'refund' then perform app.refund_event(p -> 'refund'); end if;
  perform app.live_bump(array['jobs', 'approvals']);
  return jsonb_build_object('ok', true);
end $$;

create function app.approvals_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'job_id', a.job_id, 'job_number', j.job_number, 'amount_cents', a.amount_cents, 'reason', a.reason, 'status', a.status,
      'asked_by', coalesce(s.name, 'Client cancellation'), 'mine', a.asked_by = app.actor(), 'decided_by', d.name, 'created_at', a.created_at, 'error', a.error) order by (a.status = 'waiting') desc, a.created_at desc), '[]'::jsonb)
  from (select * from app.refund_ask order by created_at desc limit 100) a join public.cleanguys_jobs j on j.id = a.job_id
    left join app.staff s on s.id = a.asked_by left join app.staff d on d.id = a.decided_by $$;

-- ------------------------------------------------------------------ extra charges and added hours
create function app.job_charge_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; v_cents integer := app.cents(p ->> 'amount'); c app.job_charge; v_inv jsonb;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.status = 'cancelled' then raise exception 'This job is cancelled.' using errcode = 'P0001'; end if;
  if v_cents is null or v_cents <= 0 then raise exception 'Enter the price in dollars, before tax.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'label', ''))) < 2 then raise exception 'Say what the charge is for.' using errcode = 'P0001'; end if;
  insert into app.job_charge (job_id, kind, label, amount_cents, tax_cents, added_by)
  values (j.id, case when p ->> 'kind' = 'added_hours' then 'added_hours' else 'extra' end, btrim(left(p ->> 'label', 120)), v_cents,
          round(v_cents * app.setting_int('tax_rate_bp', 1300) / 10000.0)::integer, app.actor()) returning * into c;
  perform app.notify('client_extra_charge', j.customer_email, jsonb_build_object('first_name', (select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where id = j.customer_id),
    'job_number', j.job_number, 'label', c.label, 'amount', app.money(c.amount_cents + c.tax_cents), 'later', j.status not in ('invoiced', 'paid')), 'client_extra_charge:' || c.id);
  -- after the invoice: the charge is its own invoice at once
  if j.status in ('invoiced', 'paid') and not exists (select 1 from public.cleanguys_invoices where job_id = j.id and status not in ('paid', 'void')) then
    v_inv := app.invoice_make(jsonb_build_object('job_id', j.id));
  end if;
  insert into app.activity (kind, summary, url) values ('job', 'Charge ' || app.money(c.amount_cents) || ' added to ' || j.job_number || ': ' || c.label, '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'activity']);
  return jsonb_build_object('id', c.id, 'invoice', v_inv);
end $$;

-- ------------------------------------------------------------------ the client's changes and cancellation
create function app.client_job_of(p_email text, p_job uuid) returns public.cleanguys_jobs language sql stable security definer set search_path = '' as $$
  select * from public.cleanguys_jobs where id = p_job and lower(customer_email) = lower(btrim(coalesce(p_email, ''))) $$;

create function app.job_change_ask(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs := app.client_job_of(p ->> 'email', (p ->> 'job_id')::uuid); c app.job_change; v_date date; v_hours numeric;
begin
  if j.id is null then raise exception 'That job was not found in your account.' using errcode = 'P0001'; end if;
  if j.status not in ('quote_accepted', 'scheduled', 'assigned') then raise exception 'This job can no longer be changed online. Call us and we will help.' using errcode = 'P0001'; end if;
  if p ->> 'kind' = 'reschedule' then
    if coalesce(p ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_date := (p ->> 'date')::date; end if;
    if v_date is null or v_date < (now() at time zone 'America/Toronto')::date + app.setting_int('quote_min_days_ahead', 2) then
      raise exception 'Choose a new date from % on.', to_char((now() at time zone 'America/Toronto')::date + app.setting_int('quote_min_days_ahead', 2), 'FMMonth FMDD') using errcode = 'P0001';
    end if;
  elsif p ->> 'kind' = 'add_hours' then
    begin v_hours := (p ->> 'hours')::numeric; exception when others then v_hours := null; end;
    if v_hours is null or v_hours <= 0 or v_hours > 12 then raise exception 'Choose how many hours to add, up to 12.' using errcode = 'P0001'; end if;
  else raise exception 'Choose what to change.' using errcode = 'P0001';
  end if;
  begin
    insert into app.job_change (job_id, kind, new_date, hours, note) values (j.id, p ->> 'kind', v_date, v_hours, nullif(btrim(left(coalesce(p ->> 'note', ''), 500)), '')) returning * into c;
  exception when unique_violation then raise exception 'You already asked for this change. We will answer it shortly.' using errcode = 'P0001';
  end;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
  values (case c.kind when 'reschedule' then 'New date asked on ' else 'Added hours asked on ' end || j.job_number,
          case c.kind when 'reschedule' then 'Client asks for ' || to_char(c.new_date, 'FMDay, FMMonth FMDD') else c.hours || ' more hours' end || coalesce(': ' || c.note, ''), 1, 'client', 'job_change', 'dispatch',
          now() + interval '4 hours', (now() at time zone 'America/Toronto')::date, j.id, '/staff/jobs/' || j.id);
  perform app.notify('client_change_received', j.customer_email, jsonb_build_object('job_number', j.job_number, 'kind', c.kind, 'date', to_char(c.new_date, 'FMDay, FMMonth FMDD'), 'hours', c.hours), 'client_change_received:' || c.id);
  perform app.notify_staff('staff_change_request', array['dispatch'], case c.kind when 'reschedule' then 'New date asked on ' else 'Added hours asked on ' end || j.job_number, '/staff/jobs/' || j.id,
    jsonb_build_object('job_number', j.job_number, 'kind', c.kind, 'date', to_char(c.new_date, 'FMDay, FMMonth FMDD'), 'hours', c.hours, 'note', c.note), 'normal', 'staff_change_request:' || c.id);
  perform app.live_bump(array['jobs', 'todos']);
  return jsonb_build_object('id', c.id, 'status', c.status);
end $$;

-- Dispatch answers. A new date moves the job (the client's booked email follows); added hours become a charge.
create function app.job_change_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c app.job_change; j public.cleanguys_jobs; v_approve boolean := coalesce((p ->> 'approve')::boolean, false); v_answer text := nullif(btrim(left(coalesce(p ->> 'answer', ''), 500)), '');
begin
  select * into c from app.job_change where id = (p ->> 'id')::uuid for update;
  if c.id is null or c.status <> 'waiting' then raise exception 'That change is not waiting for an answer.' using errcode = 'P0001'; end if;
  if not v_approve and v_answer is null then raise exception 'Write a short reason for the client.' using errcode = 'P0001'; end if;
  select * into j from public.cleanguys_jobs where id = c.job_id for update;
  update app.job_change set status = case when v_approve then 'approved' else 'declined' end, decided_by = app.actor(), decided_at = now(), answer = v_answer where id = c.id;
  if v_approve and c.kind = 'reschedule' then
    update public.cleanguys_jobs set preferred_date = c.new_date, scheduled_date = case when scheduled_date is not null then c.new_date end, updated_at = now() where id = j.id;
  elsif v_approve then
    perform app.job_charge_add(jsonb_build_object('job_id', j.id, 'kind', 'added_hours', 'label', c.hours || ' added hours',
      'amount', (round(c.hours * app.setting_int('added_hour_cents', 7500)) / 100.0)::text));
  end if;
  update app.todo set done_at = now(), closed_by = 'rule' where job_id = j.id and kind = 'job_change' and done_at is null
    and not exists (select 1 from app.job_change x where x.job_id = j.id and x.status = 'waiting');
  perform app.notify(case when v_approve then 'client_change_approved' else 'client_change_declined' end, j.customer_email,
    jsonb_build_object('job_number', j.job_number, 'kind', c.kind, 'date', to_char(c.new_date, 'FMDay, FMMonth FMDD'), 'hours', c.hours, 'answer', v_answer,
      'amount', case when c.kind = 'add_hours' then app.money(round(c.hours * app.setting_int('added_hour_cents', 7500) * (1 + app.setting_int('tax_rate_bp', 1300) / 10000.0))::bigint) end),
    'client_change_answer:' || c.id);
  perform app.live_bump(array['jobs', 'todos']);
  return jsonb_build_object('id', c.id, 'status', case when v_approve then 'approved' else 'declined' end);
end $$;

-- The fee tier for a cancellation now: by the hours left before the visit (an unscheduled job uses the date asked;
-- no date at all is free). The fee is a percent of the total, never more than the deposit paid.
create function app.cancel_terms(p_job uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare j public.cleanguys_jobs; v_day date; v_hours numeric; v_pct integer := 0; v_total integer; v_paid integer; v_fee integer; m jsonb;
begin
  select * into j from public.cleanguys_jobs where id = p_job;
  v_day := coalesce(j.scheduled_date, j.preferred_date);
  if v_day is not null then
    v_hours := extract(epoch from (((v_day + coalesce(j.scheduled_time_start, time '08:00')) at time zone 'America/Toronto') - now())) / 3600;
    v_pct := case when v_hours >= app.setting_int('cancel_free_hours', 48) then 0 when v_hours >= app.setting_int('cancel_late_hours', 24) then app.setting_int('cancel_mid_fee_pct', 25) else app.setting_int('cancel_late_fee_pct', 50) end;
  end if;
  m := app.job_money(p_job);
  v_total := (m ->> 'total_cents')::integer; v_paid := greatest((m ->> 'paid_cents')::integer, 0);
  v_fee := least(round(v_total * v_pct / 100.0)::integer, v_paid);
  return jsonb_build_object('hours_left', round(v_hours), 'fee_pct', v_pct, 'fee_cents', v_fee, 'paid_cents', v_paid, 'refund_cents', v_paid - v_fee);
end $$;

-- Cancel a job and give back what is owed: one refund ask per card payment (newest first) for Finance to send.
create function app.job_cancel_do(j public.cleanguys_jobs, p_by text, p_reason text, p_refund integer) returns void language plpgsql security definer set search_path = '' as $$
declare y app.payment; v_left integer := p_refund; v_take integer;
begin
  update public.cleanguys_jobs set status = 'cancelled', cancelled_at = now(), cancelled_by = p_by, cancel_reason = p_reason, updated_at = now() where id = j.id;
  update public.cleanguys_invoices set status = 'void' where job_id = j.id and status not in ('paid', 'void');
  update app.todo set done_at = now(), closed_by = 'rule' where job_id = j.id and done_at is null and kind in ('job_schedule', 'job_change', 'balance_chase');
  update app.job_change set status = 'withdrawn' where job_id = j.id and status = 'waiting';
  for y in select * from app.payment where reference = any (app.job_refs(j.id)) and kind = 'charge' and status = 'succeeded' and captured_cents > refunded_cents order by created_at desc loop
    exit when v_left <= 0;
    v_take := least(v_left, app.refund_left(y.id));
    continue when v_take <= 0;
    insert into app.refund_ask (job_id, payment_id, amount_cents, reason, asked_by) values (j.id, y.id, v_take, 'Cancelled by ' || case p_by when 'client' then 'the client' else 'CleanGuys' end || coalesce(': ' || p_reason, ''), case when p_by = 'staff' then app.actor() end);
    v_left := v_left - v_take;
  end loop;
  if p_refund > 0 then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
    values ('Send refund of ' || app.money(p_refund) || ' for cancelled job ' || j.job_number, 'Approve it on the Approvals page.', 1, 'cancel', 'refund_send', 'finance', now() + interval '1 day',
            (now() at time zone 'America/Toronto')::date, j.id, '/staff/approvals');
    perform app.notify_staff('staff_approval_needed', array['finance'], 'Refund of ' || app.money(p_refund) || ' to send for ' || j.job_number, '/staff/approvals',
      jsonb_build_object('amount', app.money(p_refund), 'reason', 'Cancellation', 'job_number', j.job_number), 'normal', 'staff_approval_cancel:' || j.id);
  end if;
  perform app.live_bump(array['jobs', 'todos', 'approvals']);
end $$;

create function app.job_cancel_client(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs := app.client_job_of(p ->> 'email', (p ->> 'job_id')::uuid); t jsonb;
begin
  if j.id is null then raise exception 'That job was not found in your account.' using errcode = 'P0001'; end if;
  if j.status not in ('quote_accepted', 'scheduled', 'assigned') then raise exception 'This job can no longer be cancelled online. Call us and we will help.' using errcode = 'P0001'; end if;
  t := app.cancel_terms(j.id);
  if coalesce((p ->> 'confirm_fee_cents')::integer, -1) <> (t ->> 'fee_cents')::integer then raise exception 'The cancellation terms changed. Read them again and confirm.' using errcode = 'P0001'; end if;
  perform app.job_cancel_do(j, 'client', nullif(btrim(left(coalesce(p ->> 'reason', ''), 300)), ''), (t ->> 'refund_cents')::integer);
  perform app.notify('client_job_cancelled', j.customer_email, jsonb_build_object('job_number', j.job_number, 'service', initcap(replace(j.service_type, '_', ' ')),
    'fee', case when (t ->> 'fee_cents')::integer > 0 then app.money((t ->> 'fee_cents')::integer) end, 'refund', case when (t ->> 'refund_cents')::integer > 0 then app.money((t ->> 'refund_cents')::integer) end), 'client_job_cancelled:' || j.id);
  perform app.notify_staff('staff_cancellation_received', array['dispatch', 'finance'], 'Job ' || j.job_number || ' cancelled by the client', '/staff/jobs/' || j.id,
    jsonb_build_object('job_number', j.job_number, 'fee', app.money((t ->> 'fee_cents')::integer), 'refund', app.money((t ->> 'refund_cents')::integer)), 'normal', 'staff_cancellation_received:' || j.id);
  insert into app.activity (kind, summary, url) values ('job', 'Job ' || j.job_number || ' cancelled by the client', '/staff/jobs/' || j.id);
  return t;
end $$;

create function app.job_cancel_staff(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; v_paid integer;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.status in ('completed', 'invoiced', 'paid', 'cancelled') then raise exception 'This job is % and cannot be cancelled.', j.status using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then raise exception 'Write the reason the client will read.' using errcode = 'P0001'; end if;
  v_paid := greatest((app.job_money(j.id) ->> 'paid_cents')::integer, 0);
  perform app.job_cancel_do(j, 'staff', btrim(left(p ->> 'reason', 300)), v_paid);
  perform app.notify('client_job_cancelled_by_us', j.customer_email, jsonb_build_object('job_number', j.job_number, 'service', initcap(replace(j.service_type, '_', ' ')),
    'reason', btrim(left(p ->> 'reason', 300)), 'refund', case when v_paid > 0 then app.money(v_paid) end), 'client_job_cancelled_by_us:' || j.id);
  insert into app.activity (kind, summary, url) values ('job', 'Job ' || j.job_number || ' cancelled by staff', '/staff/jobs/' || j.id);
  return jsonb_build_object('ok', true, 'refund_cents', v_paid);
end $$;

-- ------------------------------------------------------------------ the balance chase (daily)
create function app.job_balance_chase() returns jsonb language plpgsql security definer set search_path = '' as $$
declare i record; v_days integer[] := (select array_agg(x::integer) from jsonb_array_elements_text(coalesce((select value from app.settings where key = 'balance_chase_days'), '[1,7,14]'::jsonb)) x);
  v_today date := (now() at time zone 'America/Toronto')::date; n integer := 0; v_late integer;
begin
  for i in select inv.*, j.job_number, j.customer_id from public.cleanguys_invoices inv join public.cleanguys_jobs j on j.id = inv.job_id
            where inv.status in ('sent', 'pending', 'overdue') and inv.due_date is not null and inv.due_date < v_today and inv.reminder_count < coalesce(array_length(v_days, 1), 0) loop
    v_late := v_today - i.due_date;
    continue when v_late < v_days[i.reminder_count + 1];
    if i.reminder_count + 1 < coalesce(array_length(v_days, 1), 0) then
      perform app.notify(case when i.reminder_count = 0 then 'client_balance_overdue' else 'client_balance_final' end, i.customer_email,
        jsonb_build_object('first_name', (select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where id = i.customer_id), 'number', i.number, 'job_number', i.job_number,
          'amount', app.money(round(i.amount_cad * 100)::bigint), 'due', to_char(i.due_date, 'FMMonth FMDD'), 'pay_url', app.setting_text('site_origin') || '/invoice/' || i.view_token),
        'client_balance:' || i.id || ':' || i.reminder_count);
    else
      insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
      values ('Call about unpaid invoice ' || i.number, app.money(round(i.amount_cad * 100)::bigint) || ', ' || v_late || ' days late', 1, 'invoice', 'balance_chase', 'finance', now(), v_today, i.job_id, '/staff/jobs/' || i.job_id);
    end if;
    update public.cleanguys_invoices set reminder_count = reminder_count + 1, last_reminded_at = now(), status = 'overdue' where id = i.id;
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['jobs', 'todos']); end if;
  return jsonb_build_object('n', n);
end $$;

-- ------------------------------------------------------------------ urgent texts: email always, a text as well
alter table app.notification_catalogue add column urgent boolean not null default false;
create function app.phone_e164(p text) returns text language sql immutable set search_path = '' as $$
  select case when d ~ '^[2-9][0-9]{9}$' then '+1' || d when d ~ '^1[2-9][0-9]{9}$' then '+' || d when btrim(coalesce(p, '')) ~ '^\+[0-9]{8,15}$' then btrim(p) end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') d) x $$;
create function app.outbox_urgent_text() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_phone text;
begin
  if new.category <> 'transactional' or not app.setting_bool('texts_urgent_on', true) then return new; end if;
  if not exists (select 1 from app.notification_catalogue where code = new.template and urgent) then return new; end if;
  select app.phone_e164(phone) into v_phone from public.cleanguys_customers where lower(email) = new.to_address and phone is not null order by created_at limit 1;
  if v_phone is null then select app.phone_e164(phone) into v_phone from app.lead where email = new.to_address and phone is not null order by created_at desc limit 1; end if;
  if v_phone is null then return new; end if;
  insert into app.text_outbox (to_phone, template, vars, outbox_id) values (v_phone, new.template, new.vars, new.id) on conflict (outbox_id) do nothing;
  return new;
end $$;
create trigger outbox_urgent_text after insert on app.notification_outbox for each row execute function app.outbox_urgent_text();

create function app.text_claim(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  with due as (select id from app.text_outbox where status = 'queued' and attempts < 5 and created_at > now() - interval '1 day' order by created_at limit 20 for update skip locked),
  held as (update app.text_outbox t set attempts = t.attempts + 1 from due where t.id = due.id returning t.id, t.to_phone, t.template, t.vars)
  select coalesce(jsonb_agg(to_jsonb(held)), '[]'::jsonb) into v from held;
  -- older than a day is no longer urgent: never sent late
  update app.text_outbox set status = 'failed', last_error = 'too late to send' where status = 'queued' and created_at <= now() - interval '1 day';
  return v;
end $$;
create function app.text_result(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  for r in select * from jsonb_array_elements(coalesce(p -> 'outcomes', '[]'::jsonb)) loop
    update app.text_outbox set status = case r ->> 'status' when 'sent' then 'sent' when 'failed' then 'failed' else 'queued' end,
      sent_at = case when r ->> 'status' = 'sent' then now() end, last_error = left(r ->> 'error', 300) where id = (r ->> 'id')::uuid;
  end loop;
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ the morning digest (one per staff member, their role's counts)
create function app.job_staff_digest() returns jsonb language plpgsql security definer set search_path = '' as $$
declare s record; v jsonb; n integer := 0; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  if extract(hour from now() at time zone 'America/Toronto') < app.setting_int('digest_hour', 7) then return jsonb_build_object('n', 0); end if;
  for s in select id, email, name, case when owner then 'admin' else role end as role from app.staff where active loop
    v := jsonb_build_object('role', s.role, 'first_name', split_part(coalesce(s.name, ''), ' ', 1), 'date', to_char(v_today, 'FMDay, FMMonth FMDD'),
      'todos', (select count(*) from app.todo where done_at is null and (assignee = s.id or assignee is null and (role = s.role or s.role = 'admin'))),
      'new_leads', (select count(*) from app.lead where status = 'new'),
      'quotes_open', (select count(*) from public.cleanguys_quotes where status = 'sent'),
      'quotes_ending', (select count(*) from public.cleanguys_quotes where status = 'sent' and expires_at < now() + interval '2 days'),
      'unscheduled', (select count(*) from public.cleanguys_jobs where status = 'quote_accepted'),
      'jobs_today', (select count(*) from public.cleanguys_jobs where scheduled_date = v_today and status <> 'cancelled'),
      'changes', (select count(*) from app.job_change where status = 'waiting'),
      'refunds', (select count(*) from app.refund_ask where status = 'waiting'),
      'overdue', (select count(*) from public.cleanguys_invoices where status = 'overdue'));
    if app.notify('staff_digest_morning', s.email, v, 'staff_digest_morning:' || s.id || ':' || v_today) is not null then n := n + 1; end if;
  end loop;
  return jsonb_build_object('n', n);
end $$;

-- ------------------------------------------------------------------ the client's own pages (signed in with their email)
-- The emails a client was sent, as updates on their pages (newest first), for one quote or job number or all.
create function app.client_updates(p_email text, p_number text default null) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('label', c.label, 'at', o.created_at, 'number', coalesce(o.vars ->> 'number', o.vars ->> 'job_number')) order by o.created_at desc), '[]'::jsonb)
  from (select * from app.notification_outbox where to_address = lower(btrim(coalesce(p_email, ''))) and category = 'transactional' and status in ('queued', 'sent') and send_after <= now()
          and (p_number is null or vars ->> 'number' = p_number or vars ->> 'job_number' = p_number or vars ->> 'reference' = p_number)
        order by created_at desc limit 30) o join app.notification_catalogue c on c.code = o.template $$;

create function app.client_account(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select lower(btrim(coalesce(p ->> 'email', ''))) e)
  select jsonb_build_object(
    'customer', (select jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'address', c.address, 'city', c.city, 'is_commercial', c.is_commercial, 'company_name', c.company_name)
                   from public.cleanguys_customers c, me where lower(c.email) = me.e order by c.created_at limit 1),
    'quotes', (select coalesce(jsonb_agg(jsonb_build_object('number', q.number, 'status', q.status, 'token', q.view_token, 'service', initcap(replace(coalesce(q.service_type, ''), '_', ' ')),
        'total_cents', q.total_cents, 'expires_at', q.expires_at, 'created_at', q.created_at, 'open', q.status = 'sent' and q.expires_at > now()) order by q.created_at desc), '[]'::jsonb)
        from public.cleanguys_quotes q, me where lower(q.customer_email) = me.e and q.status <> 'pending'),
    'requests', (select coalesce(jsonb_agg(jsonb_build_object('number', r.number, 'status', r.status, 'service', s.name, 'created_at', r.created_at) order by r.created_at desc), '[]'::jsonb)
        from app.quote_request r join app.service s on s.slug = r.service_slug, me where r.email = me.e and r.status = 'requested'),
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'job_number', j.job_number, 'status', j.status, 'service', initcap(replace(j.service_type, '_', ' ')),
        'date', j.scheduled_date, 'preferred_date', j.preferred_date, 'total_cents', round(coalesce(j.final_amount_cad, j.quoted_amount_cad, 0) * 100)::integer) order by j.created_at desc), '[]'::jsonb)
        from public.cleanguys_jobs j, me where lower(j.customer_email) = me.e),
    'invoices', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'status', i.status, 'token', i.view_token, 'amount_cents', round(i.amount_cad * 100)::integer, 'due_date', i.due_date,
        'paid_at', i.paid_at, 'job_number', (select job_number from public.cleanguys_jobs where id = i.job_id)) order by i.created_at desc), '[]'::jsonb)
        from public.cleanguys_invoices i, me where lower(i.customer_email) = me.e),
    'documents', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'subject', d.subject, 'created_at', d.created_at) order by d.created_at desc), '[]'::jsonb)
        from app.document d where d.party_id in (select c.id from public.cleanguys_customers c, me where lower(c.email) = me.e)),
    'updates', (select app.client_updates(me.e) from me)) $$;

create function app.client_job(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', j.id, 'job_number', j.job_number, 'status', j.status, 'service', initcap(replace(j.service_type, '_', ' ')), 'address', j.service_address,
    'date', j.scheduled_date, 'start', j.scheduled_time_start, 'end', j.scheduled_time_end, 'preferred_date', j.preferred_date, 'notes', j.notes, 'cancel_reason', j.cancel_reason,
    'crew', (select name from public.cleanguys_fleets where id = j.fleet_id),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('label', x.description, 'quantity', x.quantity, 'total_cents', round(x.total_cad * 100)::integer)), '[]'::jsonb) from public.cleanguys_job_items x where x.job_id = j.id),
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', ph.id, 'type', ph.photo_type, 'url', ph.url, 'storage_key', ph.storage_key, 'at', ph.uploaded_at) order by ph.uploaded_at), '[]'::jsonb) from public.cleanguys_job_photos ph where ph.job_id = j.id),
    'changes', (select coalesce(jsonb_agg(jsonb_build_object('kind', c.kind, 'new_date', c.new_date, 'hours', c.hours, 'status', c.status, 'answer', c.answer, 'created_at', c.created_at) order by c.created_at desc), '[]'::jsonb) from app.job_change c where c.job_id = j.id),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'from', m.sender_type, 'body', m.message, 'at', m.created_at) order by m.created_at), '[]'::jsonb) from public.cleanguys_messages m where m.job_id = j.id),
    'money', app.job_money(j.id) - 'refunds', 'cancel', app.cancel_terms(j.id), 'added_hour_cents', app.setting_int('added_hour_cents', 7500),
    'can_change', j.status in ('quote_accepted', 'scheduled', 'assigned'), 'updates', app.client_updates(j.customer_email, j.job_number))
  from public.cleanguys_jobs j where j.id = (app.client_job_of(p ->> 'email', (p ->> 'id')::uuid)).id $$;

create function app.client_document(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('storage_key', d.storage_key, 'content_type', d.content_type, 'filename', coalesce(d.filename, 'cleanguys-agreement.pdf'))
  from app.document d join public.cleanguys_customers c on c.id = d.party_id
  where d.id = (p ->> 'id')::uuid and lower(c.email) = lower(btrim(coalesce(p ->> 'email', ''))) $$;

create function app.client_profile_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := app.customer_for(p ->> 'email'); v_phone text := nullif(btrim(coalesce(p ->> 'phone', '')), '');
begin
  if v_id is null then raise exception 'Sign in again.' using errcode = 'P0001'; end if;
  if v_phone is not null and app.phone_e164(v_phone) is null then raise exception 'That phone number does not look right. Include the area code.' using errcode = 'P0001'; end if;
  update public.cleanguys_customers set name = nullif(btrim(left(coalesce(p ->> 'name', ''), 120)), ''), phone = app.phone_e164(v_phone),
    address = nullif(btrim(left(coalesce(p ->> 'address', ''), 200)), ''), city = nullif(btrim(left(coalesce(p ->> 'city', ''), 80)), '') where id = v_id;
  return jsonb_build_object('ok', true);
end $$;

-- Delete my account: refused while a job is open or money is owed (said in plain words); otherwise the personal
-- details are cleared now. Job and payment records stay for tax law, with the email only.
create function app.client_delete(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(btrim(coalesce(p ->> 'email', '')));
begin
  if v_email = '' then raise exception 'Sign in again.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.cleanguys_jobs where lower(customer_email) = v_email and status in ('requested', 'quoted', 'quote_accepted', 'scheduled', 'assigned', 'en_route', 'in_progress')) then
    raise exception 'You have a job booked. Cancel it first, or call us, and then delete your account.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.cleanguys_invoices where lower(customer_email) = v_email and status in ('sent', 'pending', 'overdue')) then
    raise exception 'An invoice is still open on your account. Pay it or call us, and then delete your account.' using errcode = 'P0001';
  end if;
  update public.cleanguys_customers set name = null, phone = null, address = null, city = null, company_name = null, auth_user_id = null where lower(email) = v_email;
  update public.cleanguys_quotes set status = 'withdrawn', customer_name = null, phone = null where lower(customer_email) = v_email and status in ('pending', 'sent');
  update app.lead set name = null, phone = null, message = null, updated_at = now() where email = v_email;
  update app.notification_outbox set status = 'suppressed' where to_address = v_email and status = 'queued';
  insert into app.contact_consent (email, brand_id, channel, status, basis) values (v_email, 'cleanguys', 'email', 'withdrawn', 'express');
  insert into app.audit_log (actor, action, subject) values ('client', 'account.delete', md5(v_email));
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ staff: the Dispatch list and a job
create function app.jobs_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'job_number', j.job_number, 'status', j.status, 'service', initcap(replace(j.service_type, '_', ' ')),
      'client', (select name from public.cleanguys_customers where id = j.customer_id), 'city', j.service_address ->> 'city', 'date', j.scheduled_date, 'preferred_date', j.preferred_date,
      'crew', (select name from public.cleanguys_fleets where id = j.fleet_id), 'total_cents', round(coalesce(j.final_amount_cad, j.quoted_amount_cad, 0) * 100)::integer,
      'waiting_changes', (select count(*) from app.job_change c where c.job_id = j.id and c.status = 'waiting'), 'created_at', j.created_at) order by j.created_at desc), '[]'::jsonb)
  from (select * from public.cleanguys_jobs j
         where case coalesce(p ->> 'filter', 'open')
                 when 'unscheduled' then j.status = 'quote_accepted' or j.status in ('requested', 'scheduled', 'assigned') and (j.scheduled_date is null or j.fleet_id is null)
                 when 'open' then j.status not in ('paid', 'cancelled')
                 when 'done' then j.status in ('completed', 'invoiced', 'paid')
                 when 'cancelled' then j.status = 'cancelled'
                 else true end
         order by j.created_at desc limit 300) j $$;

create function app.job_get(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', j.id, 'job_number', j.job_number, 'status', j.status, 'service', initcap(replace(j.service_type, '_', ' ')), 'address', j.service_address,
    'date', j.scheduled_date, 'start', j.scheduled_time_start, 'end', j.scheduled_time_end, 'preferred_date', j.preferred_date, 'notes', j.notes, 'internal_notes', j.internal_notes,
    'cancelled_by', j.cancelled_by, 'cancel_reason', j.cancel_reason, 'created_at', j.created_at,
    'client', (select jsonb_build_object('name', c.name, 'email', c.email, 'phone', c.phone) from public.cleanguys_customers c where c.id = j.customer_id),
    'crew', (select name from public.cleanguys_fleets where id = j.fleet_id),
    'quote', (select jsonb_build_object('id', q.id, 'number', q.number, 'signed_at', q.signed_at, 'deposit_cents', q.deposit_cents, 'deposit_paid_at', q.deposit_paid_at, 'booked_by', (select name from app.staff where id = q.booked_by), 'book_reason', q.book_reason)
              from public.cleanguys_quotes q where q.id = j.quote_id),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('label', x.description, 'quantity', x.quantity, 'total_cents', round(x.total_cad * 100)::integer)), '[]'::jsonb) from public.cleanguys_job_items x where x.job_id = j.id),
    'changes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'new_date', c.new_date, 'hours', c.hours, 'note', c.note, 'status', c.status, 'answer', c.answer, 'created_at', c.created_at) order by c.created_at desc), '[]'::jsonb) from app.job_change c where c.job_id = j.id),
    'todos', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'done_at', t.done_at) order by t.created_at desc), '[]'::jsonb) from app.todo t where t.job_id = j.id),
    'start', j.scheduled_time_start, 'end', j.scheduled_time_end, 'fleet_id', j.fleet_id,
    'crews', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by f.is_cleanguys desc, f.name), '[]'::jsonb) from public.cleanguys_fleets f where f.status = 'active'),
    'money', app.job_money(j.id), 'cancel', app.cancel_terms(j.id), 'refund_limit_cents', app.setting_int('refund_finance_limit_cents', 25000),
    'manual_limit_cents', (select max_cents from app.manual_payment_limit where role = current_setting('app.staff_role', true)))
  from public.cleanguys_jobs j where j.id = (p ->> 'id')::uuid $$;

-- Dispatch set the crew, the date and the arrival window (the client's booked email and the evening-before reminder
-- follow from 0029; the scheduling To-do closes itself). Full scheduling with free slots comes with crews in R3.
create function app.job_schedule(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; v_date date; v_start time; v_end time;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.status not in ('requested', 'quote_accepted', 'scheduled', 'assigned') then raise exception 'This job is % and cannot be scheduled again.', replace(j.status, '_', ' ') using errcode = 'P0001'; end if;
  if coalesce(p ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_date := (p ->> 'date')::date; end if;
  if v_date is null or v_date < (now() at time zone 'America/Toronto')::date then raise exception 'Choose a date from today on.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.cleanguys_fleets where id = (p ->> 'fleet_id')::uuid and status = 'active') then raise exception 'Choose an active crew.' using errcode = 'P0001'; end if;
  begin v_start := nullif(p ->> 'start', '')::time; v_end := nullif(p ->> 'end', '')::time; exception when others then raise exception 'Write the arrival window as times, like 09:00 and 11:00.' using errcode = 'P0001'; end;
  if v_start is not null and v_end is not null and v_end <= v_start then raise exception 'The window must end after it starts.' using errcode = 'P0001'; end if;
  update public.cleanguys_jobs set fleet_id = (p ->> 'fleet_id')::uuid, scheduled_date = v_date, scheduled_time_start = v_start, scheduled_time_end = v_end,
    status = case when status in ('requested', 'quote_accepted') then 'scheduled' else status end, updated_at = now() where id = j.id;
  insert into app.activity (kind, summary, url) values ('job', 'Job ' || j.job_number || ' scheduled for ' || to_char(v_date, 'FMMonth FMDD'), '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

create function app.payments_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'reference', y.reference, 'kind', y.kind, 'method', y.method, 'status', y.status, 'amount_cents', y.amount_cents,
        'refunded_cents', y.refunded_cents, 'card', nullif(concat_ws(' ', y.card_brand, y.card_last4), ''), 'error', y.error, 'created_at', y.created_at,
        'job_id', coalesce((select j.id from public.cleanguys_jobs j where j.job_number = y.reference), (select i.job_id from public.cleanguys_invoices i where i.number = y.reference),
                           (select q.job_id from public.cleanguys_quotes q where q.number = y.reference))) order by y.created_at desc), '[]'::jsonb)
        from (select * from app.payment where kind <> 'refund' order by created_at desc limit 200) y),
    'unlinked', app.payment_unlinked_list(),
    'overdue', (select coalesce(jsonb_agg(jsonb_build_object('number', i.number, 'job_id', i.job_id, 'amount_cents', round(i.amount_cad * 100)::integer, 'due_date', i.due_date, 'reminders', i.reminder_count) order by i.due_date), '[]'::jsonb)
        from public.cleanguys_invoices i where i.status = 'overdue')) $$;

-- ------------------------------------------------------------------ notices for these moments
insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('client_payment_receipt', 'client', 'transactional', 'Payment received', 'A deposit, an invoice or a payment by hand is received.', false),
  ('client_payment_failed', 'client', 'transactional', 'Your card did not go through', 'A card payment fails.', true),
  ('client_refund_issued', 'client', 'transactional', 'Your refund is on its way', 'A refund is sent to the card.', false),
  ('client_extra_charge', 'client', 'transactional', 'A charge was added to your job', 'Staff add an extra charge or added hours.', false),
  ('client_change_received', 'client', 'transactional', 'We got your change request', 'The client asks for a new date or added hours.', false),
  ('client_change_approved', 'client', 'transactional', 'Your change is approved', 'Dispatch approve a change.', false),
  ('client_change_declined', 'client', 'transactional', 'About your change request', 'Dispatch decline a change.', false),
  ('client_job_cancelled', 'client', 'transactional', 'Your job is cancelled', 'The client cancels a job.', false),
  ('client_job_cancelled_by_us', 'client', 'transactional', 'We had to cancel your job', 'Staff cancel a job.', true),
  ('client_balance_overdue', 'client', 'transactional', 'Your invoice is past due', 'The first reminder after an invoice is due.', false),
  ('client_balance_final', 'client', 'transactional', 'Second reminder: your invoice', 'The second reminder after an invoice is due.', true),
  ('staff_payment_received', 'staff', 'staff', 'A payment came in', 'A deposit is paid.', false),
  ('staff_payment_failed', 'staff', 'staff', 'A card did not go through', 'A client''s card payment fails.', false),
  ('staff_approval_needed', 'staff', 'staff', 'A refund waits for approval', 'A refund above the Finance limit, or one owed after a cancellation.', false),
  ('staff_change_request', 'staff', 'staff', 'A client asks for a change', 'A client asks for a new date or added hours.', false),
  ('staff_cancellation_received', 'staff', 'staff', 'A client cancelled a job', 'A client cancels a job.', false),
  ('staff_digest_morning', 'staff', 'staff', 'Your morning digest', 'Every morning at the digest hour.', false);
-- the booking-moment texts: crew on the way, job done
update app.notification_catalogue set urgent = true where code in ('client_job_en_route', 'client_job_completed');

update app.schema_marker set version = 33, applied_at = now();
