-- 0265_invoice_anyone: Finance writes an invoice to any person or company, with lines, HST and a due date, a pay link, reminders, void, refund and a
-- receipt, in the books. A payment by hand can also be split over two numbers. See docs/changes/2027-01-02-0265_invoice_anyone.md.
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

-- ------------------------------------------------------------------ 1. the invoice and its lines
-- An invoice without a job carries who it is for and what for. kind free: written by Finance.
alter table public.cleanguys_invoices drop constraint cleanguys_invoices_kind_check;
alter table public.cleanguys_invoices
  add constraint cleanguys_invoices_kind_check check (kind in ('final', 'extra', 'free', 'repeat')),
  add column customer_id uuid references public.cleanguys_customers(id) on delete set null,
  add column title text, add column bill_name text, add column bill_company text, add column bill_address text,
  add column net_cents integer, add column tax_cents integer,
  add column made_by uuid references app.staff(id) on delete set null,
  add column request_key uuid,
  add column void_reason text, add column voided_at timestamptz, add column voided_by uuid references app.staff(id) on delete set null,
  add constraint cleanguys_invoices_no_job check (kind not in ('free', 'repeat') or job_id is null and title is not null and net_cents is not null and tax_cents is not null and round(amount_cad * 100) = net_cents + tax_cents);
create unique index cleanguys_invoices_request_key on public.cleanguys_invoices (request_key) where request_key is not null;
create index cleanguys_invoices_customer on public.cleanguys_invoices (customer_id);
create index cleanguys_invoices_made_by on public.cleanguys_invoices (made_by);
create index cleanguys_invoices_voided_by on public.cleanguys_invoices (voided_by);

create table app.invoice_line (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.cleanguys_invoices(id) on delete cascade,
  position integer not null,
  label text not null check (length(label) between 2 and 200),
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_cents integer not null check (unit_cents <> 0),
  total_cents integer not null,
  taxed boolean not null default true,
  unique (invoice_id, position)
);
alter table app.invoice_line enable row level security;
revoke all on app.invoice_line from public, anon, authenticated, service_role;
comment on table app.invoice_line is 'The lines of an invoice that has no job. HST is worked out once, on the sum of the taxed lines.';

alter table app.refund_ask alter column job_id drop not null;
alter table app.payment_fix drop constraint payment_fix_kind_check;
alter table app.payment_fix add constraint payment_fix_kind_check check (kind in ('take_back', 'gave_back', 'amount', 'move', 'split'));

insert into app.settings (key, value, section, label, hint) values
  ('invoice_any_reminders_on', 'false', 'payments', 'Remind about invoices written by Finance', 'Off: a past due invoice that is not for a job becomes a To do for Finance. On: the client also gets the same reminder emails as for a job.');
insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('client_invoice_cancelled', 'client', 'transactional', 'Your invoice is cancelled', 'Finance cancels an invoice that is not for a job');

/* Write one. The form sends one key: pressed twice it is the same invoice. Nothing is saved before the total is shown on the form. */
create function app.invoice_write(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i public.cleanguys_invoices; l jsonb; n integer := 0; v_key uuid; v_email text := lower(btrim(coalesce(p ->> 'email', ''))); v_name text := btrim(regexp_replace(coalesce(p ->> 'name', ''), '\s+', ' ', 'g')); v_company text := btrim(regexp_replace(coalesce(p ->> 'company', ''), '\s+', ' ', 'g'));
  v_title text := btrim(regexp_replace(coalesce(p ->> 'title', ''), '\s+', ' ', 'g')); v_due date; v_today date := (now() at time zone 'America/Toronto')::date; v_qty numeric; v_unit bigint; v_label text; v_taxed boolean; v_total bigint; v_net bigint := 0; v_base bigint := 0; v_tax bigint; v_rows jsonb := '[]';
begin
  if coalesce(p ->> 'request_key', '') !~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then raise exception 'Load the page again before you send.' using errcode = 'P0001'; end if;
  v_key := (p ->> 'request_key')::uuid;
  perform pg_advisory_xact_lock(hashtextextended('invoice_write:' || v_key, 0));
  select * into i from public.cleanguys_invoices where request_key = v_key;
  if i.id is not null then return jsonb_build_object('id', i.id, 'number', i.number, 'amount_cents', i.net_cents + i.tax_cents, 'again', true); end if;
  if v_name = '' and v_company = '' then raise exception 'Write the name of the person or the company.' using errcode = 'P0001'; end if;
  if length(v_name) > 120 or length(v_company) > 120 then raise exception 'Keep a name under 120 letters.' using errcode = 'P0001'; end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(v_email) > 200 then raise exception 'Write the email address the invoice goes to.' using errcode = 'P0001'; end if;
  if length(v_title) < 3 then raise exception 'Write what the invoice is for.' using errcode = 'P0001'; end if;
  if length(v_title) > 160 then raise exception 'Keep what it is for under 160 letters.' using errcode = 'P0001'; end if;
  if coalesce(btrim(p ->> 'due_date'), '') = '' then v_due := v_today + app.setting_int('invoice_due_days', 14);
  else begin v_due := (p ->> 'due_date')::date; exception when others then raise exception 'Write the due date as a date.' using errcode = 'P0001'; end; end if;
  if v_due < v_today then raise exception 'The due date is in the past.' using errcode = 'P0001'; end if;
  if v_due > v_today + 366 then raise exception 'The due date is more than a year away.' using errcode = 'P0001'; end if;
  if jsonb_typeof(p -> 'lines') is distinct from 'array' or jsonb_array_length(p -> 'lines') = 0 then raise exception 'Add at least one line.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p -> 'lines') > 30 then raise exception 'Keep it to 30 lines.' using errcode = 'P0001'; end if;
  for l in select x from jsonb_array_elements(p -> 'lines') x loop
    n := n + 1;
    v_label := btrim(regexp_replace(coalesce(l ->> 'label', ''), '\s+', ' ', 'g'));
    if length(v_label) < 2 then raise exception 'Line %: write what it is.', n using errcode = 'P0001'; end if;
    if length(v_label) > 200 then raise exception 'Line %: keep it under 200 letters.', n using errcode = 'P0001'; end if;
    begin v_qty := coalesce(nullif(btrim(replace(l ->> 'quantity', ',', '.')), ''), '1')::numeric; exception when others then v_qty := null; end;
    if v_qty is null or v_qty::text = 'NaN' or v_qty <= 0 or v_qty > 100000 or v_qty <> round(v_qty, 2) then raise exception 'Line %: write how many, like 1 or 2.5.', n using errcode = 'P0001'; end if;
    -- a discount is a line with a minus in front
    v_unit := case when btrim(coalesce(l ->> 'unit', '')) ~ '^[$ ]*-' then -app.cents(regexp_replace(l ->> 'unit', '-', '')) else app.cents(l ->> 'unit') end;
    if coalesce(v_unit, 0) = 0 or abs(v_unit) > 100000000 then raise exception 'Line %: write the price in dollars. A discount gets a minus in front.', n using errcode = 'P0001'; end if;
    v_total := round(v_qty * v_unit);
    if v_total = 0 then raise exception 'Line %: this comes to nothing.', n using errcode = 'P0001'; end if;
    v_taxed := coalesce(l ->> 'taxed', 'true') in ('true', 'on', '1');
    v_net := v_net + v_total; if v_taxed then v_base := v_base + v_total; end if;
    v_rows := v_rows || jsonb_build_array(jsonb_build_object('position', n, 'label', v_label, 'quantity', v_qty, 'unit_cents', v_unit, 'total_cents', v_total, 'taxed', v_taxed));
  end loop;
  if v_base < 0 then raise exception 'The discount is more than the lines with HST.' using errcode = 'P0001'; end if;
  v_tax := round(v_base * app.setting_int('tax_rate_bp', 1300) / 10000.0);
  if v_net + v_tax <= 0 then raise exception 'The total has to be more than zero.' using errcode = 'P0001'; end if;
  if v_net + v_tax > 100000000 then raise exception 'An invoice goes up to %.', app.money(100000000) using errcode = 'P0001'; end if;
  insert into public.cleanguys_invoices (job_id, customer_email, amount_cad, status, due_date, kind, note, customer_id, title, bill_name, bill_company, bill_address, net_cents, tax_cents, made_by, request_key)
  values (null, v_email, (v_net + v_tax) / 100.0, 'sent', v_due, 'free', nullif(left(btrim(coalesce(p ->> 'note', '')), 1000), ''), (select c.id from public.cleanguys_customers c where lower(c.email) = v_email order by c.created_at limit 1),
    v_title, nullif(v_name, ''), nullif(v_company, ''), nullif(left(btrim(coalesce(p ->> 'address', '')), 300), ''), v_net, v_tax, app.actor(), v_key) returning * into i;
  insert into app.invoice_line (invoice_id, position, label, quantity, unit_cents, total_cents, taxed)
  select i.id, (x ->> 'position')::integer, x ->> 'label', (x ->> 'quantity')::numeric, (x ->> 'unit_cents')::integer, (x ->> 'total_cents')::integer, (x ->> 'taxed')::boolean from jsonb_array_elements(v_rows) x;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'invoice.write', i.number, jsonb_build_object('invoice_id', i.id, 'net_cents', v_net, 'tax_cents', v_tax, 'due', v_due));
  insert into app.activity (kind, summary, url) values ('invoice', 'Invoice ' || i.number || ' for ' || app.money(v_net + v_tax) || ' written', '/staff/invoices?on=' || i.id);
  perform app.live_bump(array['invoices', 'activity']);
  return jsonb_build_object('id', i.id, 'number', i.number, 'amount_cents', v_net + v_tax);
end $$;

/* Money that is on an invoice now: what came in less what went back. */
create function app.invoice_money_in(p_number text) returns bigint language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(sum(y.captured_cents - y.refunded_cents), 0)::bigint from app.payment y where y.reference = p_number and y.kind in ('charge', 'manual') and y.status = 'succeeded' $$;

/* Cancel one that has no job. Never with money on it: that goes back first. */
create function app.invoice_void(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i public.cleanguys_invoices; v_reason text := btrim(regexp_replace(coalesce(p ->> 'reason', ''), '\s+', ' ', 'g'));
begin
  select * into i from public.cleanguys_invoices where id = nullif(p ->> 'id', '')::uuid for update;
  if i.id is null then raise exception 'That invoice was not found.' using errcode = 'P0001'; end if;
  if i.job_id is not null then raise exception 'This invoice is for a job. Cancel it on the job.' using errcode = 'P0001'; end if;
  if i.status = 'void' then raise exception 'This invoice is already cancelled.' using errcode = 'P0001'; end if;
  if length(v_reason) < 3 then raise exception 'Say why it is cancelled. The client reads it.' using errcode = 'P0001'; end if;
  if length(v_reason) > 300 then raise exception 'Keep the reason under 300 letters.' using errcode = 'P0001'; end if;
  if app.being_paid(array[i.number]) then raise exception 'The client is paying right now. Try again in a minute.' using errcode = 'P0001'; end if;
  if app.invoice_money_in(i.number) > 0 then raise exception '% is paid on %. Give the money back first, then cancel it.', app.money(app.invoice_money_in(i.number)), i.number using errcode = 'P0001'; end if;
  perform set_config('app.invoice_reopen', i.id::text, true);
  update public.cleanguys_invoices set status = 'void', void_reason = v_reason, voided_at = now(), voided_by = app.actor() where id = i.id;
  perform set_config('app.invoice_reopen', '', true);
  update app.todo set done_at = now(), closed_by = 'rule' where done_at is null and source in ('invoice:' || i.id, 'etransfer:' || i.number);
  perform app.notify('client_invoice_cancelled', i.customer_email, jsonb_strip_nulls(jsonb_build_object('first_name', split_part(coalesce(i.bill_name, ''), ' ', 1), 'number', i.number, 'what', i.title, 'amount', app.money(round(i.amount_cad * 100)::bigint), 'reason', v_reason)), 'client_invoice_cancelled:' || i.id);
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'invoice.void', i.number, jsonb_build_object('invoice_id', i.id, 'reason', v_reason));
  insert into app.activity (kind, summary, url) values ('invoice', 'Invoice ' || i.number || ' cancelled: ' || v_reason, '/staff/invoices?on=' || i.id);
  perform app.live_bump(array['invoices', 'jobs', 'todos', 'activity']);
  return jsonb_build_object('ok', true, 'number', i.number);
end $$;

/* One reminder by hand, at most one a day. */
create function app.invoice_remind(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i public.cleanguys_invoices; v_late boolean;
begin
  select * into i from public.cleanguys_invoices where id = nullif(p ->> 'id', '')::uuid for update;
  if i.id is null or i.job_id is not null then raise exception 'That invoice was not found.' using errcode = 'P0001'; end if;
  if i.status in ('paid', 'void') or app.invoice_left(i) = 0 then raise exception 'Nothing is open to pay on %.', i.number using errcode = 'P0001'; end if;
  if app.etransfer_told(array[i.number]) then raise exception 'The client says an e-Transfer is sent. Check the bank first.' using errcode = 'P0001'; end if;
  if i.last_reminded_at > now() - interval '24 hours' or i.created_at > now() - interval '24 hours' then raise exception 'The client heard from us about % less than a day ago.', i.number using errcode = 'P0001'; end if;
  v_late := i.due_date < (now() at time zone 'America/Toronto')::date;
  perform app.notify(case when v_late then 'client_balance_overdue' else 'client_invoice_ready' end, i.customer_email, app.invoice_vars(i), 'client_balance:' || i.id || ':hand:' || (now() at time zone 'America/Toronto')::date);
  update public.cleanguys_invoices set last_reminded_at = now() where id = i.id;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'invoice.remind', i.number, jsonb_build_object('invoice_id', i.id));
  perform app.live_bump(array['invoices']);
  return jsonb_build_object('ok', true, 'number', i.number);
end $$;
create function app.invoice_vars(i public.cleanguys_invoices) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_strip_nulls(jsonb_build_object('first_name', split_part(coalesce(i.bill_name, ''), ' ', 1), 'number', i.number, 'what', i.title, 'amount', app.money(app.invoice_left(i)), 'due', to_char(i.due_date, 'FMMonth FMDD, YYYY'),
    'pay_url', app.setting_text('site_origin') || '/invoice/' || i.view_token)) $$;

/* A payment by hand on an invoice with no job: never more than is open. More money needs its own invoice. */
create function app.invoice_manual(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i public.cleanguys_invoices; v_id uuid; v_cents bigint := app.cents(p ->> 'amount'); v_bank boolean := coalesce(current_setting('app.bank_reference', true), '') <> '';
begin
  select * into i from public.cleanguys_invoices where id = nullif(p ->> 'invoice_id', '')::uuid for update;
  if i.id is null or i.job_id is not null then raise exception 'That invoice was not found.' using errcode = 'P0001'; end if;
  if i.status in ('paid', 'void') then raise exception 'That invoice has nothing open. Load the page again.' using errcode = 'P0001'; end if;
  if coalesce(v_cents, 0) <= 0 then raise exception 'Enter the amount received, in dollars.' using errcode = 'P0001'; end if;
  if v_cents > app.invoice_left(i) and not v_bank then raise exception 'Only % is open on %. Write a second invoice for anything more.', app.money(app.invoice_left(i)), i.number using errcode = 'P0001'; end if;
  if app.being_paid(array[i.number]) then raise exception 'The client is paying right now. Try again in a minute.' using errcode = 'P0001'; end if;
  perform app.payment_hand_check(p, 'invoice:' || i.id, i.number, array[i.number], app.invoice_left(i));
  v_id := app.manual_payment_record(app.actor(), jsonb_build_object('reference', i.number, 'party_id', coalesce(i.customer_id, i.id), 'amount_cents', v_cents, 'method', p ->> 'method', 'note', nullif(btrim(left(coalesce(p ->> 'note', ''), 500)), '')));
  perform app.payment_landed(null, null, i.number);
  perform app.notify('client_payment_receipt', i.customer_email, jsonb_build_object('first_name', split_part(coalesce(i.bill_name, ''), ' ', 1), 'amount', app.money(v_cents), 'reference', i.number, 'what', 'Payment by ' || replace(p ->> 'method', 'etransfer', 'e-transfer')), 'client_payment_receipt:' || v_id);
  insert into app.activity (kind, summary, url) values ('payment', app.money(v_cents) || case when app.actor() is null then ' recorded from its bank email on ' else ' recorded by hand on ' end || i.number, '/staff/invoices?on=' || i.id);
  perform app.live_bump(array['invoices', 'activity']);
  return jsonb_build_object('id', v_id, 'reference', i.number);
end $$;

/* After a payment was put right: open again when money is missing, paid when none is. */
create function app.invoice_resettle(p_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i public.cleanguys_invoices; v_late date := (now() at time zone 'America/Toronto')::date + app.setting_int('invoice_due_days', 14);
begin
  select * into i from public.cleanguys_invoices where id = p_id and status <> 'void' for update;
  if i.id is null then return; end if;
  i.status := 'sent';
  if app.invoice_left(i) > 0 then
    perform set_config('app.invoice_reopen', i.id::text, true);
    update public.cleanguys_invoices set status = 'sent', paid_at = null, due_date = greatest(due_date, v_late), reminder_count = 0, last_reminded_at = null where id = i.id;
    perform set_config('app.invoice_reopen', '', true);
    update app.notification_outbox set dedupe_key = null, status = case status when 'queued' then 'suppressed' else status end where dedupe_key = 'client_invoice_paid:' || i.id or dedupe_key like 'client_balance:' || i.id || ':%';
    update app.todo set done_at = now(), closed_by = 'rule' where source = 'invoice:' || i.id and done_at is null;
  else perform app.invoice_settle(i.number); end if;
  perform app.payreq_close(array[i.number]);
  perform app.live_bump(array['invoices']);
end $$;

/* The list for Finance: newest first, with its lines, its payments and what can be done. */
create function app.invoices_any(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('tax_bp', app.setting_int('tax_rate_bp', 1300), 'due_days', app.setting_int('invoice_due_days', 14), 'reminders_on', app.setting_bool('invoice_any_reminders_on', false),
    'invoices', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'kind', i.kind, 'status', case when i.status not in ('paid', 'void') and i.due_date < (now() at time zone 'America/Toronto')::date then 'overdue' when i.status in ('pending', 'overdue') then 'sent' else i.status end,
        'title', i.title, 'name', i.bill_name, 'company', i.bill_company, 'email', i.customer_email, 'address', i.bill_address, 'note', i.note, 'net_cents', i.net_cents, 'tax_cents', i.tax_cents, 'amount_cents', round(i.amount_cad * 100)::integer, 'left_cents', app.invoice_left(i),
        'due_date', i.due_date, 'paid_at', i.paid_at, 'created_at', i.created_at, 'token', i.view_token, 'void_reason', i.void_reason, 'made_by', (select s.name from app.staff s where s.id = i.made_by), 'reminded_at', i.last_reminded_at,
        'can_void', i.status <> 'void' and app.invoice_money_in(i.number) = 0,
        'lines', (select coalesce(jsonb_agg(jsonb_build_object('label', l.label, 'quantity', trim_scale(l.quantity), 'unit_cents', l.unit_cents, 'total_cents', l.total_cents, 'taxed', l.taxed) order by l.position), '[]'::jsonb) from app.invoice_line l where l.invoice_id = i.id),
        'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'method', y.method, 'kind', y.kind, 'status', y.status, 'amount_cents', y.amount_cents, 'refunded_cents', y.refunded_cents, 'card', nullif(concat_ws(' ', y.card_brand, y.card_last4), ''), 'created_at', y.created_at, 'error', y.error,
            'from_bank', y.bank_reference is not null, 'can_fix', y.kind = 'manual' and y.method <> 'gift_card' and y.status = 'succeeded' and y.refunded_cents = 0, 'refund_left_cents', case when (y.kind = 'charge' or y.method = 'gift_card') and y.status = 'succeeded' then app.refund_left(y.id) else 0 end) order by y.created_at desc), '[]'::jsonb)
          from app.payment y where y.reference = i.number and y.kind in ('charge', 'manual'))) order by i.created_at desc), '[]'::jsonb)
      from (select * from public.cleanguys_invoices where job_id is null order by created_at desc limit 300) i)) $$;

/* The invoice as a paper, by its private link (the same paper as in the account). */
create function app.invoice_paper(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.client_paper(jsonb_build_object('email', i.customer_email, 'kind', 'invoice', 'id', i.id)) from public.cleanguys_invoices i where i.id = (app.invoice_by_token(p ->> 'token')).id $$;

-- ------------------------------------------------------------------ 2. the books
/* The HST in this payment is the HST of everything paid so far less what the books already hold, so parts always add up to the cent. */
create function app.invoice_ledger_parts(i public.cleanguys_invoices, p_amount bigint) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_total bigint := round(i.amount_cad * 100); v_net bigint; v_tax bigint; v_over bigint; v_now bigint;
begin
  select coalesce(sum(l.credit_cents - l.debit_cents) filter (where l.account_code = '4000'), 0), coalesce(sum(l.credit_cents - l.debit_cents) filter (where l.account_code = '2100'), 0) into v_net, v_tax
    from app.journal j join app.journal_line l on l.journal_id = j.id where j.ref = i.number and j.kind in ('payment', 'reversal');
  v_over := greatest(v_net + v_tax + p_amount - v_total, 0);
  v_now := round(coalesce(i.tax_cents, round(v_total * app.setting_int('tax_rate_bp', 1300) / (10000.0 + app.setting_int('tax_rate_bp', 1300))))::numeric * (v_net + v_tax + p_amount - v_over) / v_total) - v_tax;
  return jsonb_build_array(jsonb_build_object('a', '4000', 'cents', -(p_amount - v_over - v_now)), jsonb_build_object('a', '2100', 'cents', -v_now), jsonb_build_object('a', '2400', 'cents', -v_over));
end $$;
select pg_temp.patch_fn('app.ledger_parts_of(app.payment, bigint)'::regprocedure,
  $o$declare j public.cleanguys_jobs; t$o$, $n$declare i public.cleanguys_invoices; j public.cleanguys_jobs; t$n$,
  $o$  select * into t from app.tip where number = x.reference;$o$, $n$  select * into i from public.cleanguys_invoices where number = x.reference and job_id is null;
  if i.id is not null then return app.invoice_ledger_parts(i, p_amount); end if;
  select * into t from app.tip where number = x.reference;$n$);

-- ------------------------------------------------------------------ 3. paying it: by card, by hand, by e-Transfer, by gift card
select pg_temp.patch_fn('app.payment_manual(jsonb)'::regprocedure, $o$  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid for update;$o$, $n$  if coalesce(p ->> 'job_id', '') = '' and coalesce(p ->> 'invoice_id', '') <> '' then return app.invoice_manual(p); end if;
  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid for update;$n$);
select pg_temp.patch_fn('app.payment_landed(uuid, uuid, text)'::regprocedure, $o$    perform app.deposit_mark(p_quote);
    return;$o$, $n$    if p_quote is null then perform app.invoice_settle(p_ref); else perform app.deposit_mark(p_quote); end if;
    return;$n$);
select pg_temp.patch_fn('app.invoice_settle(text)'::regprocedure,
  $o$where job_id = i.job_id and kind = 'balance_chase' and done_at is null;$o$, $n$where (job_id = i.job_id or source = 'invoice:' || i.id) and kind = 'balance_chase' and done_at is null;$n$,
  $o$array['jobs']$o$, $n$array['jobs', 'invoices']$n$);

select pg_temp.patch_fn('app.invoice_pay_begin(jsonb)'::regprocedure,
  $o$  v_tip := app.tip_amount(j, p);$o$, $n$  if j.id is not null then v_tip := app.tip_amount(j, p); end if;$n$,
  $o$i.number, j.customer_id, 'charge',$o$, $n$i.number, coalesce(j.customer_id, i.customer_id, i.id), 'charge',$n$,
  $o$jsonb_build_object('id', j.customer_id, 'email', i.customer_email, 'name', coalesce((select name from public.cleanguys_customers where id = j.customer_id), '')),$o$, $n$jsonb_build_object('id', coalesce(j.customer_id, i.customer_id, i.id), 'email', i.customer_email, 'name', coalesce((select name from public.cleanguys_customers where id = j.customer_id), i.bill_name, i.bill_company, '')),$n$,
  $o$where party_id = j.customer_id));$o$, $n$where party_id = coalesce(j.customer_id, i.customer_id, i.id)));$n$);

select pg_temp.patch_fn('app.gift_use(jsonb)'::regprocedure, $o$    select * into j from public.cleanguys_jobs where id = i.job_id;
    v_ref := i.number;$o$, $n$    if i.kind = 'free' then raise exception 'A gift card pays for a job, not for this invoice.' using errcode = 'P0001'; end if;
    select * into j from public.cleanguys_jobs where id = i.job_id;
    v_ref := i.number;$n$);

select pg_temp.patch_fn('app.payment_match(jsonb)'::regprocedure,
  $o$    if j.id is null then raise exception 'No job has$o$, $n$    if j.id is null then
      select * into i from public.cleanguys_invoices where number = v_ref and job_id is null for update;
      if i.status in ('paid', 'void') then raise exception 'Nothing is open to pay on %.', i.number using errcode = 'P0001'; end if;
      if i.id is not null and u.amount_cents > app.invoice_left(i) then raise exception 'Only % is open on %.', app.money(app.invoice_left(i)), i.number using errcode = 'P0001'; end if;
    end if;
    if j.id is null and i.id is null then raise exception 'No job has$n$,
  $o$    select * into i from public.cleanguys_invoices where job_id = j.id and$o$, $n$    if i.id is null then select * into i from public.cleanguys_invoices where job_id = j.id and$n$,
  $o$order by created_at desc limit 1;
    v_ref := coalesce$o$, $n$order by created_at desc limit 1; end if;
    v_ref := coalesce$n$,
  $o$case when v_back then null else j.customer_id end$o$, $n$case when v_back then null when j.id is null then coalesce(i.customer_id, i.id) else j.customer_id end$n$,
  $o$coalesce('/staff/jobs/' || j.id, '/staff/payments'));$o$, $n$coalesce('/staff/jobs/' || j.id, '/staff/invoices?on=' || i.id, '/staff/payments'));$n$);

-- ---- e-Transfers: what an invoice still asks for is matched like a job's
select pg_temp.patch_fn('app._bank_owed()'::regprocedure, $o$  union all
  select 'job:' || x.id$o$, $n$  union all
  select 'invoice:' || i.id, i.number, array_remove(array[i.bill_name, i.bill_company, c.name], null), app.invoice_left(i)::bigint, null::bigint[], '/staff/invoices?on=' || i.id
    from public.cleanguys_invoices i left join public.cleanguys_customers c on c.id = i.customer_id where i.job_id is null and i.status not in ('paid', 'void') and app.invoice_left(i) > 0
  union all
  select 'job:' || x.id$n$);
select pg_temp.patch_fn('app._bank_numbers(text)'::regprocedure, $o$(select j.job_number from public.cleanguys_invoices i join public.cleanguys_jobs j$o$, $n$(select coalesce(j.job_number, i.number) from public.cleanguys_invoices i left join public.cleanguys_jobs j$n$);
select pg_temp.patch_fn('app._bank_paid(date)'::regprocedure,
  $o$coalesce(j.job_number, q.number), array_remove(array[c.name, q.customer_name], null)$o$, $n$coalesce(j.job_number, q.number, i.number), array_remove(array[c.name, q.customer_name, i.bill_name, i.bill_company], null)$n$,
  $o$(j.id is not null or q.id is not null)$o$, $n$(j.id is not null or q.id is not null or i.id is not null)$n$);
select pg_temp.patch_fn('app._bank_words(text, timestamptz, timestamptz)'::regprocedure, $o$lower(coalesce(j.customer_email, q.customer_email)) as email$o$, $n$lower(coalesce(j.customer_email, q.customer_email, (select i.customer_email from public.cleanguys_invoices i where x.kind = 'invoice' and i.id = x.id))) as email$n$);
select pg_temp.patch_fn('app.bank_receipts(uuid)'::regprocedure,
  $o$select i.number as ref, j.job_number as number, c.name,$o$, $n$select i.number as ref, coalesce(j.job_number, i.number) as number, coalesce(c.name, i.bill_name, i.bill_company) as name,$n$,
  $o$t.source = 'etransfer:' || i.number join public.cleanguys_jobs j$o$, $n$t.source = 'etransfer:' || i.number left join public.cleanguys_jobs j$n$,
  $o$and i.status not in ('paid', 'void') and j.status <> 'cancelled'$o$, $n$and i.status not in ('paid', 'void') and coalesce(j.status, '') <> 'cancelled'$n$);
select pg_temp.patch_fn('app.etransfer_declined(jsonb)'::regprocedure, $o$where c.id = j.customer_id), q.customer_name, '')$o$, $n$where c.id = j.customer_id), q.customer_name, i.bill_name, '')$n$);

-- ------------------------------------------------------------------ 4. what the client sees and gets
select pg_temp.patch_fn('app.invoice_view(jsonb)'::regprocedure,
  $o$app.services_of(j.quote_id, j.service_type)$o$, $n$coalesce(i.title, app.services_of(j.quote_id, j.service_type))$n$,
  $o$'first_name', (select split_part(coalesce(c.name, ''), ' ', 1) from public.cleanguys_customers c where c.id = j.customer_id),
    'lines', (select$o$, $n$'first_name', coalesce((select split_part(coalesce(c.name, ''), ' ', 1) from public.cleanguys_customers c where c.id = j.customer_id), split_part(i.bill_name, ' ', 1)),
    'net_cents', i.net_cents, 'tax_cents', i.tax_cents, 'bill_to', nullif(concat_ws(', ', i.bill_name, i.bill_company, i.bill_address), ''), 'note', case when i.job_id is null then i.note end,
    'lines', case when i.job_id is null then (select coalesce(jsonb_agg(jsonb_build_object('label', l.label, 'quantity', trim_scale(l.quantity), 'total_cents', l.total_cents) order by l.position), '[]'::jsonb) from app.invoice_line l where l.invoice_id = i.id) else (select$n$,
  $o$from public.cleanguys_job_items x where x.job_id = j.id),$o$, $n$from public.cleanguys_job_items x where x.job_id = j.id) end,$n$,
  $o$'money', app.job_money_client(j.id) - 'payments', 'tip', app.tip_options(j),$o$, $n$'money', case when i.job_id is null then jsonb_build_object('total_cents', round(i.amount_cad * 100)::integer, 'paid_cents', app.invoice_money_in(i.number), 'balance_cents', app.invoice_left(i)) else app.job_money_client(j.id) - 'payments' end, 'tip', case when i.job_id is not null then app.tip_options(j) end,$n$,
  $o$'gift_ok', j.site_id is null and$o$, $n$'gift_ok', i.kind <> 'free' and j.site_id is null and$n$);
select pg_temp.patch_fn('app.pay_view(jsonb)'::regprocedure,
  $o$'service', app.services_of($o$, $n$'service', coalesce(i.title, app.services_of($n$,
  $o$coalesce(q.service_type, j.service_type)), 'job_number'$o$, $n$coalesce(q.service_type, j.service_type))), 'job_number'$n$);

select pg_temp.patch_fn('app.client_owed(text, uuid)'::regprocedure, $o$i.status not in ('paid', 'void') and j.status <> 'cancelled')$o$, $n$i.status not in ('paid', 'void') and j.status <> 'cancelled'
    union all
    select 'invoice:' || i.number, 'invoice', i.title, 'Invoice ' || i.number
        || case when app.invoice_left(i) < round(i.amount_cad * 100) then '. ' || app.money(round(i.amount_cad * 100)::bigint - app.invoice_left(i)) || ' of ' || app.money(round(i.amount_cad * 100)::bigint) || ' is paid' else '' end,
        app.invoice_left(i), i.due_date, i.view_token, null, null, i.number, array[i.number], i.number
      from public.cleanguys_invoices i, me where i.job_id is null and lower(i.customer_email) = me.e and p_job is null and i.status not in ('paid', 'void'))$n$);
select pg_temp.patch_fn('app.client_papers(jsonb)'::regprocedure,
  $o$where id = i.job_id), 'Invoice'), i.number$o$, $n$where id = i.job_id), i.title, 'Invoice'), i.number$n$,
  $o$then 'Tip, job ' else 'Job ' end$o$, $n$then 'Tip, job ' when y.job_number is null and y.reference like 'CG-I-%' then 'Invoice ' else 'Job ' end$n$);
select pg_temp.patch_fn('app.client_paper(jsonb)'::regprocedure,
  $o$'address', j.service_address, 'due', i.due_date, 'paid_at', i.paid_at);$o$, $n$'address', j.service_address, 'due', i.due_date, 'paid_at', i.paid_at);
    if i.job_id is null then
      m := jsonb_build_object('lines', (select coalesce(jsonb_agg(jsonb_build_array(l.label || case when l.quantity <> 1 then ' x ' || trim_scale(l.quantity) else '' end, l.total_cents) order by l.position), '[]'::jsonb) from app.invoice_line l where l.invoice_id = i.id),
        'totals', jsonb_build_array(jsonb_build_array('Subtotal', i.net_cents), jsonb_build_array('HST ' || v_rate, i.tax_cents), jsonb_build_array('Total', i.net_cents + i.tax_cents))
          || case when app.invoice_money_in(i.number) > 0 then jsonb_build_array(jsonb_build_array('Paid', -app.invoice_money_in(i.number)), jsonb_build_array('Left to pay', app.invoice_left(i))) else '[]'::jsonb end,
        'address', jsonb_build_object('line1', i.bill_address), 'due', i.due_date, 'paid_at', i.paid_at, 'note', i.note, 'service', i.title, 'name', nullif(concat_ws(', ', i.bill_name, i.bill_company), ''));
    end if;$n$,
  $o$    select * into j from public.cleanguys_jobs where job_number = replace(replace(v_row ->> 'title', 'Tip, job ', ''), 'Job ', '');$o$, $n$    select * into j from public.cleanguys_jobs where job_number = replace(replace(v_row ->> 'title', 'Tip, job ', ''), 'Job ', '');
    if j.id is null then select * into i from public.cleanguys_invoices where number = y.reference and job_id is null; end if;$n$,
  $o$'job_number', j.job_number, 'service', app.services_of($o$, $n$'job_number', j.job_number, 'service', coalesce(i.title, app.services_of($n$,
  $o$coalesce(j.service_type, q.service_type)),
    'name', coalesce(m ->> 'name',$o$, $n$coalesce(j.service_type, q.service_type))),
    'name', coalesce(m ->> 'name', nullif(concat_ws(', ', i.bill_name, i.bill_company), ''),$n$);

-- the emails: by the name on the invoice, with what it is for
select pg_temp.patch_fn('app.invoice_notice()'::regprocedure,
  $o$'first_name', (select split_part(coalesce(c.name, ''), ' ', 1) from public.cleanguys_customers c join public.cleanguys_jobs j on j.customer_id = c.id where j.id = new.job_id)), 'client_invoice_ready:'$o$, $n$'what', new.title, 'note', case when new.job_id is null then new.note end, 'first_name', coalesce((select split_part(coalesce(c.name, ''), ' ', 1) from public.cleanguys_customers c join public.cleanguys_jobs j on j.customer_id = c.id where j.id = new.job_id), split_part(new.bill_name, ' ', 1))), 'client_invoice_ready:'$n$,
  $o$jsonb_build_object('amount', to_char(new.amount_cad, 'FM$999,999,990.00'),
      'job_number', (select j.job_number from public.cleanguys_jobs j where j.id = new.job_id), 'paid_on'$o$, $n$jsonb_build_object('amount', to_char(new.amount_cad, 'FM$999,999,990.00'), 'number', case when new.job_id is null then new.number end, 'first_name', split_part(new.bill_name, ' ', 1),
      'job_number', (select j.job_number from public.cleanguys_jobs j where j.id = new.job_id), 'paid_on'$n$);
select pg_temp.patch_fn('app.payment_notice()'::regprocedure, $o$coalesce(q.customer_name, c.name)$o$, $n$coalesce(q.customer_name, c.name, i.bill_name)$n$);
select pg_temp.patch_fn('app.payreq_paid()'::regprocedure, $o$select i.customer_email, c.name, j.job_number$o$, $n$select i.customer_email, coalesce(c.name, i.bill_name), j.job_number$n$);

-- ---- reminders: for these invoices the client is only emailed when the switch is on; Finance always gets the To do
select pg_temp.patch_fn('app.job_balance_chase()'::regprocedure,
  $o$select inv.*, j.job_number, j.customer_id from public.cleanguys_invoices inv join public.cleanguys_jobs j$o$, $n$select inv.id, inv.number, inv.job_id, inv.customer_email, inv.due_date, inv.reminder_count, inv.view_token, inv.bill_name, inv.title, j.job_number, j.customer_id from public.cleanguys_invoices inv left join public.cleanguys_jobs j$n$,
  $o$v_late integer;$o$, $n$v_late integer; v_ask boolean := app.setting_bool('invoice_any_reminders_on', false);$n$,
  $o$    if i.reminder_count + 1 < coalesce(array_length(v_days, 1), 0) then$o$, $n$    if i.reminder_count + 1 < coalesce(array_length(v_days, 1), 0) and (i.job_id is not null or v_ask) then$n$,
  $o$'first_name', (select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where id = i.customer_id), 'number'$o$, $n$'first_name', coalesce((select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where id = i.customer_id), split_part(i.bill_name, ' ', 1)), 'what', i.title, 'number'$n$,
  $o$1, 'invoice', 'balance_chase', 'finance', now(), v_today, i.job_id, '/staff/jobs/' || i.job_id);$o$, $n$1, case when i.job_id is null then 'invoice:' || i.id else 'invoice' end, 'balance_chase', 'finance', now(), v_today, i.job_id, coalesce('/staff/jobs/' || i.job_id, '/staff/invoices?on=' || i.id));
      if i.job_id is null then update public.cleanguys_invoices set reminder_count = coalesce(array_length(v_days, 1), 0) - 1 where id = i.id; end if;$n$);

-- ---- the office lists
select pg_temp.patch_fn('app.desk_invoice_void(jsonb)'::regprocedure, $o$  if i.status = 'void' then$o$, $n$  if i.job_id is null then return app.invoice_void(jsonb_build_object('id', i.id, 'reason', coalesce(nullif(btrim(p ->> 'reason'), ''), 'Cancelled by our office'))); end if;
  if i.status = 'void' then$n$);
select pg_temp.patch_fn('app.payments_list(jsonb)'::regprocedure,
  $o$(select q.job_id from public.cleanguys_quotes q where q.number = y.reference)))$o$, $n$(select q.job_id from public.cleanguys_quotes q where q.number = y.reference)), 'invoice_id', (select i.id from public.cleanguys_invoices i where i.number = y.reference and i.job_id is null))$n$,
  $o$'number', i.number, 'job_id', i.job_id,$o$, $n$'number', i.number, 'id', i.id, 'job_id', i.job_id,$n$);
select pg_temp.patch_fn('app.desk_read(jsonb)'::regprocedure, $o$'number', x.number, 'job_id', x.job_id,$o$, $n$'number', x.number, 'job_id', x.job_id, 'title', x.title, 'bill_to', coalesce(x.bill_company, x.bill_name),$n$);
select pg_temp.patch_fn('app.client_account(jsonb)'::regprocedure, $o$jsonb_build_object('id', i.id, 'number', i.number, 'status', i.status, 'token', i.view_token,$o$, $n$jsonb_build_object('id', i.id, 'number', i.number, 'title', i.title, 'status', i.status, 'token', i.view_token,$n$);

-- ------------------------------------------------------------------ 5. money back on it
select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure,
  $o$declare j public.cleanguys_jobs; y$o$, $n$declare j public.cleanguys_jobs; i public.cleanguys_invoices; y$n$,
  $o$  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  select * into y from app.payment where id = (p ->> 'payment_id')::uuid and reference = any (app.job_refs(j.id)) for update;
  if y.id is null then raise exception 'Choose a payment of this job to refund.' using errcode = 'P0001'; end if;$o$, $n$  if coalesce(p ->> 'job_id', '') = '' and coalesce(p ->> 'invoice_id', '') <> '' then
    select * into i from public.cleanguys_invoices where id = (p ->> 'invoice_id')::uuid and job_id is null for update;
    if i.id is null then raise exception 'That invoice was not found.' using errcode = 'P0001'; end if;
  else
    select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid for update;
    if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  end if;
  select * into y from app.payment where id = (p ->> 'payment_id')::uuid and (reference = any (app.job_refs(j.id)) or reference = i.number) for update;
  if y.id is null then raise exception 'Choose a payment of this % to refund.', case when i.id is null then 'job' else 'invoice' end using errcode = 'P0001'; end if;$n$,
  $o$'reason', a.reason, 'job_number', j.job_number)$o$, $n$'reason', a.reason, 'job_number', coalesce(j.job_number, i.number))$n$,
  $o$'job', j.job_number));$o$, $n$'job', coalesce(j.job_number, i.number)));$n$);
select pg_temp.patch_fn('app.refund_result(jsonb)'::regprocedure, $o$    select job_number into v_number from public.cleanguys_jobs where id = a.job_id;$o$, $n$    v_number := coalesce((select job_number from public.cleanguys_jobs where id = a.job_id), (select reference from app.payment where id = a.payment_id));$n$);
select pg_temp.patch_fn('app.refund_etransfer(jsonb)'::regprocedure, $o$' sent back by e-Transfer on ' || job_number, '/staff/jobs/' || id from public.cleanguys_jobs where id = a.job_id;$o$, $n$' sent back by e-Transfer on ' || coalesce(j.job_number, y.reference), coalesce('/staff/jobs/' || j.id, '/staff/payments') from (select 1) z left join public.cleanguys_jobs j on j.id = a.job_id;$n$);
select pg_temp.patch_fn('app.approvals_list(jsonb)'::regprocedure,
  $o$'job_id', a.job_id, 'job_number', j.job_number,$o$, $n$'job_id', a.job_id, 'invoice_id', i.id, 'job_number', coalesce(j.job_number, i.number),$n$,
  $o$limit 100) a join public.cleanguys_jobs j on j.id = a.job_id$o$, $n$limit 100) a left join public.cleanguys_jobs j on j.id = a.job_id left join app.payment y on y.id = a.payment_id left join public.cleanguys_invoices i on a.job_id is null and i.number = y.reference$n$);
select pg_temp.patch_fn('app.internal_approvals()'::regprocedure,
  $o$'Refund on ' || j.job_number$o$, $n$'Refund on ' || coalesce(j.job_number, (select y.reference from app.payment y where y.id = r.payment_id))$n$,
  $o$from app.refund_ask r join public.cleanguys_jobs j$o$, $n$from app.refund_ask r left join public.cleanguys_jobs j$n$);

-- ------------------------------------------------------------------ 6. a payment by hand put right: also on these invoices, and split over two numbers
-- yi, ti: the invoice with no job that it is on, and the one it goes to. v_part: the piece that moves; n2: the piece that stays.
select pg_temp.patch_fn('app.payment_fix(jsonb)'::regprocedure,
  $o$declare y app.payment; n app.payment;$o$, $n$declare y app.payment; n app.payment; n2 app.payment; yi public.cleanguys_invoices; v_part bigint;$n$,
  $o$    if coalesce(p ->> 'do', '') not in ('take_back', 'gave_back', 'amount', 'move')$o$, $n$    if p ->> 'do' = 'split' then
      if v_to = '' then raise exception 'Write the job, invoice or quote number the other part belongs to.' using errcode = 'P0001'; end if;
      if coalesce(v_new, 0) <= 0 then raise exception 'Enter the part that moves, in dollars.' using errcode = 'P0001'; end if;
      v_part := v_new; p := (p - 'amount') || '{"do":"move"}'; v_new := null;
    end if;
    if coalesce(p ->> 'do', '') not in ('take_back', 'gave_back', 'amount', 'move')$n$,
  $o$    if tj.id is null then select * into tq from$o$, $n$    if tj.id is null then select * into ti from public.cleanguys_invoices where number = v_to and job_id is null for update; end if;
    if tj.id is null and ti.id is null then select * into tq from$n$,
  $o$  select * into y from app.payment where id = y.id for update;
  if y.kind <> 'manual' or y.method = 'gift_card' or j.id is null and q.id is null then$o$, $n$  if j.id is null and q.id is null then select * into yi from public.cleanguys_invoices where number = y.reference and job_id is null for update; end if;
  select * into y from app.payment where id = y.id for update;
  if y.kind <> 'manual' or y.method = 'gift_card' or j.id is null and q.id is null and yi.id is null then$n$,
  $o$array[y.reference]) then$o$, $n$array[y.reference, v_to]) then$n$,
  $o$    v_open := case when j.id is null then app.payreq_due(q.number)$o$, $n$    if yi.id is not null then
      if v_new - y.amount_cents > app.invoice_left(yi) then raise exception 'Only % more is open on %.', app.money(app.invoice_left(yi)), yi.number using errcode = 'P0001'; end if;
      v_any := true;
    end if;
    v_open := case when j.id is null then app.payreq_due(q.number)$n$,
  $o$    if tj.id = j.id or j.id is null and tq.id = q.id then raise exception 'It is on % already.', coalesce(j.job_number, q.number)$o$, $n$    if v_part >= y.amount_cents then raise exception 'The part that moves has to be less than the %. Move the whole payment instead.', app.money(y.amount_cents) using errcode = 'P0001'; end if;
    if tj.id = j.id or j.id is null and tq.id = q.id or ti.id = yi.id then raise exception 'It is on % already.', coalesce(j.job_number, q.number, yi.number)$n$,
  $o$      v_open := case when ti.id is not null then app.invoice_left(ti) else app.job_to_invoice(tj.id) end; v_to := coalesce(ti.number, tj.job_number);
    else$o$, $n$      v_open := case when ti.id is not null then app.invoice_left(ti) else app.job_to_invoice(tj.id) end; v_to := coalesce(ti.number, tj.job_number);
    elsif ti.id is not null then
      if ti.status in ('paid', 'void') then raise exception 'Nothing is open to pay on %.', v_to using errcode = 'P0001'; end if;
      v_open := app.invoice_left(ti); v_to := ti.number;
    else$n$,
  $o$    if y.amount_cents > v_open then raise exception 'Only % is open on %.', app.money(v_open), coalesce(tj.job_number, tq.number)$o$, $n$    if coalesce(v_part, y.amount_cents) > v_open then raise exception 'Only % is open on %.', app.money(v_open), coalesce(tj.job_number, tq.number, ti.number)$n$,
  $o$coalesce(tj.customer_id, tq.customer_id, app.customer_for($o$, $n$coalesce(tj.customer_id, tq.customer_id, case when tj.id is null then coalesce(ti.customer_id, ti.id) end, app.customer_for($n$,
  $o$'pending', coalesce(v_new, y.amount_cents), coalesce(v_new, y.amount_cents), y.currency,$o$, $n$'pending', coalesce(v_new, v_part, y.amount_cents), coalesce(v_new, v_part, y.amount_cents), y.currency,$n$,
  $o$'Moved from ' || coalesce(j.job_number, q.number)$o$, $n$case when v_part is null then 'Moved from ' else 'Part of a payment on ' end || coalesce(j.job_number, q.number, yi.number)$n$,
  $o$app.actor(), y.created_at) returning * into n;
  end if;$o$, $n$app.actor(), y.created_at) returning * into n;
  end if;
  if v_part is not null then
    insert into app.payment (reference, party_id, kind, method, status, amount_cents, captured_cents, currency, note, recorded_by, created_at)
    values (y.reference, y.party_id, 'manual', y.method, 'pending', y.amount_cents - v_part, y.amount_cents - v_part, y.currency, left('Split, ' || app.money(v_part) || ' went to ' || v_to || ': ' || v_reason || coalesce('. ' || y.note, ''), 500), app.actor(), y.created_at) returning * into n2;
  end if;$n$,
  $o$values (app.actor(), y.id, n.id, v_kind, y.reference,$o$, $n$values (app.actor(), y.id, n.id, case when v_part is null then v_kind else 'split' end, y.reference,$n$,
  $o$y.amount_cents, v_new, coalesce(j.status = 'paid', false)$o$, $n$y.amount_cents, coalesce(v_new, v_part), coalesce(j.status = 'paid', false)$n$,
  $o$when 'move' then 'Moved to ' || v_to when$o$, $n$when 'move' then case when v_part is null then 'Moved to ' else app.money(v_part) || ' moved to ' end || v_to when$n$,
  $o$where id in (y.id, n.id);
  if n.id is not null and v_bank is not null then update app.payment set bank_reference = v_bank where id = n.id; end if;$o$, $n$where id in (y.id, n.id, n2.id);
  -- a split keeps the bank email with the part that stays
  if n.id is not null and v_bank is not null then update app.payment set bank_reference = v_bank where id = coalesce(n2.id, n.id); end if;$n$,
  $o$  if r.id is not null and n.id is not null then$o$, $n$  if r.id is not null and n2.id is not null then
    update app.bank_receipt set payment_ref = n2.id::text, how = 'by a person', settled_by = app.actor() where id = r.id;
  elsif r.id is not null and n.id is not null then$n$,
  $o$where c.id = tj.customer_id), tq.customer_name)) where id = r.id;$o$, $n$where c.id = tj.customer_id), tq.customer_name, ti.bill_name, ti.bill_company)) where id = r.id;$n$,
  $o$else 'Taken back from ' end || coalesce(j.job_number, q.number)$o$, $n$else 'Taken back from ' end || coalesce(j.job_number, q.number, yi.number)$n$,
  $o$perform app.payment_resettle(j.id, y.reference); 
  else$o$, $n$perform app.payment_resettle(j.id, y.reference);
  elsif yi.id is not null then perform app.invoice_resettle(yi.id);
  else$n$,
  $o$coalesce(tj.customer_email, tq.customer_email), jsonb_strip_nulls(jsonb_build_object('first_name', split_part(coalesce((select c.name from public.cleanguys_customers c where c.id = tj.customer_id), tq.customer_name, '')$o$, $n$coalesce(tj.customer_email, tq.customer_email, ti.customer_email), jsonb_strip_nulls(jsonb_build_object('first_name', split_part(coalesce((select c.name from public.cleanguys_customers c where c.id = tj.customer_id), tq.customer_name, ti.bill_name, '')$n$,
  $o$  v_email := coalesce(j.customer_email, q.customer_email);$o$, $n$  v_email := coalesce(j.customer_email, q.customer_email, yi.customer_email);$n$,
  $o$where i.job_id = j.id and i.status not in ('paid', 'void')$o$, $n$where (i.job_id = j.id or i.id = yi.id) and i.status not in ('paid', 'void')$n$,
  $o$where c.id = j.customer_id), q.customer_name, ''), ' ', 1),
    'number', coalesce(j.job_number, q.number), 'job_number', j.job_number, 'kind', v_kind, 'amount', app.money(y.amount_cents), 'new_amount', app.money(v_new)$o$, $n$where c.id = j.customer_id), q.customer_name, yi.bill_name, ''), ' ', 1),
    'number', coalesce(j.job_number, q.number, yi.number), 'job_number', j.job_number, 'kind', case when v_part is null then v_kind else 'split' end, 'amount', app.money(y.amount_cents), 'new_amount', app.money(coalesce(v_new, n2.amount_cents))$n$,
  $o$app.actor()::text, 'payment.' || v_kind, y.id::text, jsonb_strip_nulls(jsonb_build_object('reference', y.reference, 'to', f.to_ref, 'amount_cents', y.amount_cents, 'new_amount_cents', v_new,$o$, $n$app.actor()::text, 'payment.' || f.kind, y.id::text, jsonb_strip_nulls(jsonb_build_object('reference', y.reference, 'to', f.to_ref, 'amount_cents', y.amount_cents, 'new_amount_cents', f.new_amount_cents,$n$,
  $o$when 'move' then app.money(y.amount_cents) || ' moved from '$o$, $n$when 'move' then app.money(coalesce(v_part, y.amount_cents)) || ' moved from '$n$,
  $o$    coalesce('/staff/jobs/' || j.id, '/staff/payments'));$o$, $n$    coalesce('/staff/jobs/' || j.id, '/staff/invoices?on=' || yi.id, '/staff/payments'));$n$,
  $o$'kind', v_kind, 'reference', coalesce$o$, $n$'kind', f.kind, 'reference', coalesce$n$);

-- ------------------------------------------------------------------ 7. the door, the server and the rights
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:payment_match' then$old$, $new$    when 'staff_read:invoices_any' then perform app.require_role('finance'); return app.invoices_any(p);
    when 'staff_do:invoice_write' then perform app.require_role('finance'); return app.invoice_write(p);
    when 'staff_do:invoice_void' then perform app.require_role('finance'); return app.invoice_void(p);
    when 'staff_do:invoice_remind' then perform app.require_role('finance'); return app.invoice_remind(p);
    when 'staff_do:payment_match' then$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'etransfer_sent' then$old$, $new$    when 'invoice_paper' then return app.invoice_paper(p);
    when 'etransfer_sent' then$new$);
revoke all on function app.invoice_write(jsonb), app.invoice_money_in(text), app.invoice_void(jsonb), app.invoice_remind(jsonb), app.invoice_vars(public.cleanguys_invoices), app.invoice_manual(jsonb), app.invoice_resettle(uuid), app.invoices_any(jsonb),
  app.invoice_paper(jsonb), app.invoice_ledger_parts(public.cleanguys_invoices, bigint) from public, anon, authenticated, service_role;

-- two accounts that become one (0247): this moves too
select pg_temp.patch_fn('app._merge_columns()'::regprocedure, $old$('app.sign_doc_signer', $old$, $new$('public.cleanguys_invoices', 'id', 'customer_id', 'id', 'invoices', null), ('app.sign_doc_signer', $new$);
drop trigger client_alias_row on public.cleanguys_invoices;
create trigger client_alias_row before insert or update of customer_email on public.cleanguys_invoices for each row when (new.job_id is not null) execute function app.client_alias_row('customer_email');
create trigger client_alias_row_no_job before insert or update of customer_email on public.cleanguys_invoices for each row when (new.job_id is null) execute function app.client_alias_row('customer_email', 'customer_id');
update app.schema_marker set version = 265, applied_at = now();
