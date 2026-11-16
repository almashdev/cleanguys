-- CleanGuys keeps its own books (owner rule 2026-11-15: no Xero or QuickBooks). A double-entry ledger with a Canadian
-- chart of accounts; journal entries that always balance (checked at commit) and are never changed or removed (a
-- mistake is fixed by a reversing entry); an idempotent sweep that posts every money event once (a unique source key):
-- card and hand payments (deposits, invoices, tips), refunds, the subcontractor cost of each approved payout, payouts
-- sent and reversed (jobs and tips), tip shares paid to staff, card fees, chargebacks and expenses. Finance and Admin
-- read the trial balance, P&L, balance sheet, general ledger, the GST/HST return with the CRA lines and payouts owed;
-- write and reverse manual entries (each in the audit log); record expenses with their GST/HST; close months (Admin
-- reopens); download any view as CSV or PDF; Finance get the monthly statement by email. Existing money is posted now.
-- from Ajar 0058_ledger (the same design: ledger_post, ledger_alloc, the sweep, the reports); its parts are
-- CleanGuys': service revenue, partner-site platform fees, subcontractor costs and payables, tips owed, expenses.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('ledger_on', 'true', 'accounting', 'Post every money event to the books', 'Within five minutes of the event, once.', false),
  ('ledger_card_fee_bps', '290', 'accounting', 'Card fee booked on each card payment (hundredths of a percent)', '290 is 2.9 percent. Match it to the processor''s statement.', false),
  ('ledger_card_fee_cents', '30', 'accounting', 'Fixed card fee booked on each card payment (cents)', null, false),
  ('ledger_statement_on', 'true', 'accounting', 'Email Finance the monthly statement', 'On the 1st, for the month before.', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ chart of accounts (Canadian defaults)
create table app.ledger_account (
  code     text primary key check (code ~ '^[0-9]{4}$'),
  name     text not null check (length(name) between 2 and 80),
  type     text not null check (type in ('asset', 'liability', 'equity', 'revenue', 'expense')),
  cra_line text check (cra_line ~ '^[0-9]{3}$'),
  note     text check (length(note) <= 300),
  expense  boolean not null default false,  -- offered on the expense form
  active   boolean not null default true
);
insert into app.ledger_account (code, name, type, cra_line, note, expense) values
  ('1000', 'Stripe balance', 'asset', null, 'Card payments in, card fees, payouts and card refunds out', false),
  ('1010', 'Bank account', 'asset', null, 'E-transfers, cheques and bank payments; expenses paid from the bank; staff tips paid with pay', false),
  ('1020', 'Cash on hand', 'asset', null, 'Cash payments and cash tips', false),
  ('1200', 'Funds held in disputes', 'asset', null, 'Money the card network holds while a chargeback is open', false),
  ('1300', 'GST/HST paid on purchases (ITCs)', 'asset', '106', 'Input tax credits from expenses and supplier bills', false),
  ('2000', 'Subcontractor payouts payable', 'liability', null, 'What CleanGuys owes each company: approved job payouts and partner-site sales less the platform fee', false),
  ('2100', 'GST/HST payable', 'liability', '103', 'Tax collected on jobs', false),
  ('2200', 'Tips owed to crews', 'liability', null, 'The crew share of tips, owed to the company in full', false),
  ('2210', 'Tips owed to staff', 'liability', null, 'The sales share of tips, paid with pay', false),
  ('2400', 'Unallocated payments', 'liability', null, 'Money in that no quote, invoice or tip claims yet', false),
  ('3000', 'Owner''s equity', 'equity', null, null, false),
  ('3100', 'Retained earnings', 'equity', null, 'Profit of closed years', false),
  ('4000', 'Cleaning services', 'revenue', '101', 'Jobs done for CleanGuys clients, before tax', false),
  ('4010', 'Partner-site platform fees', 'revenue', '101', 'The fee kept on jobs booked on a company''s own site', false),
  ('4030', 'Tips kept by CleanGuys', 'revenue', null, 'The sales half of a tip on a job that came in directly (a tip is not a taxable sale)', false),
  ('4900', 'Refunds and credits given', 'revenue', '101', 'Revenue given back on refunds (reduces revenue)', false),
  ('5000', 'Card processing fees', 'expense', null, 'Booked on each card payment at the rate in Settings', false),
  ('5010', 'Chargebacks lost', 'expense', null, null, false),
  ('5100', 'Subcontractor costs', 'expense', null, 'Approved payouts for CleanGuys'' own jobs', false),
  ('5200', 'Supplies and equipment', 'expense', null, null, true),
  ('5210', 'Trucks, fuel and parking', 'expense', null, null, true),
  ('5220', 'Advertising and marketing', 'expense', null, null, true),
  ('5230', 'Software and subscriptions', 'expense', null, null, true),
  ('5240', 'Insurance', 'expense', null, null, true),
  ('5250', 'Office and general', 'expense', null, null, true),
  ('5260', 'Professional fees', 'expense', null, 'Accounting, legal', true),
  ('5270', 'Bank charges', 'expense', null, null, true),
  ('5900', 'Rounding differences', 'expense', null, null, false);

create table app.ledger_period (
  month        date primary key check (extract(day from month) = 1),
  closed_at    timestamptz,
  closed_by    uuid references app.staff (id) on delete set null,
  statement_at timestamptz
);
create index ledger_period_staff on app.ledger_period (closed_by);

create table app.journal (
  id          bigint generated always as identity primary key,
  source_key  text not null unique check (length(source_key) between 3 and 120),
  kind        text not null check (kind in ('payment', 'refund', 'sub_cost', 'payout', 'payout_reversal', 'tip_paid', 'dispute', 'expense', 'manual', 'reversal')),
  posted_on   date not null,
  event_on    date not null,
  ref         text check (length(ref) <= 80),
  memo        text not null check (length(memo) between 2 and 300),
  created_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index journal_posted on app.journal (posted_on);
create index journal_staff on app.journal (created_by);
create index journal_ref on app.journal (ref);
create table app.journal_line (
  id           bigint generated always as identity primary key,
  journal_id   bigint not null references app.journal (id),
  account_code text not null references app.ledger_account (code),
  debit_cents  bigint not null default 0 check (debit_cents >= 0),
  credit_cents bigint not null default 0 check (credit_cents >= 0),
  party_id     uuid,  -- the company (2000, 2200) or staff member (2210); no foreign key: the books keep the line after either goes
  check ((debit_cents > 0) <> (credit_cents > 0))
);
create index journal_line_journal on app.journal_line (journal_id);
create index journal_line_account on app.journal_line (account_code);
create index journal_line_party on app.journal_line (party_id) where party_id is not null;

-- money spent: recorded by Finance with its GST/HST (an input tax credit) and how it was paid
create table app.expense (
  id           uuid primary key default gen_random_uuid(),
  spent_on     date not null,
  account_code text not null references app.ledger_account (code),
  vendor       text not null check (length(btrim(vendor)) between 2 and 120),
  memo         text check (length(memo) <= 300),
  amount_cents bigint not null check (amount_cents > 0),
  tax_cents    bigint not null default 0 check (tax_cents >= 0),
  paid_from    text not null check (paid_from in ('1010', '1020', '1000')),
  recorded_by  uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  check (tax_cents < amount_cents)
);
create index expense_spent on app.expense (spent_on);
create index expense_account on app.expense (account_code);
create index expense_recorded_by on app.expense (recorded_by);

do $$
declare t text;
begin
  foreach t in array array['ledger_account', 'ledger_period', 'journal', 'journal_line', 'expense'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

-- every entry balances: checked at commit for each entry touched, so an entry is written in one go and never half
create function app.journal_balanced() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_d bigint; v_c bigint; v_n integer;
begin
  if tg_table_name = 'journal' then v_id := new.id; else v_id := new.journal_id; end if;
  select coalesce(sum(debit_cents), 0), coalesce(sum(credit_cents), 0), count(*) into v_d, v_c, v_n from app.journal_line where journal_id = v_id;
  if v_n < 2 or v_d <> v_c then raise exception 'Journal entry % does not balance (debits %, credits %, % lines).', v_id, v_d, v_c, v_n using errcode = '23514'; end if;
  return null;
end $$;
create constraint trigger journal_balanced after insert on app.journal deferrable initially deferred for each row execute function app.journal_balanced();
create constraint trigger journal_line_balanced after insert on app.journal_line deferrable initially deferred for each row execute function app.journal_balanced();

-- the books are written once: a mistake is fixed by a reversing entry, never by changing or removing one
create function app.journal_frozen() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'Journal entries cannot be changed or removed. Post a reversing entry instead.' using errcode = 'P0001'; end $$;
create trigger journal_frozen before update or delete on app.journal for each row execute function app.journal_frozen();
create trigger journal_line_frozen before update or delete on app.journal_line for each row execute function app.journal_frozen();

-- a closed month takes no entries: an automatic one lands on the first open day after it, a manual one is refused
create function app.journal_period() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  while exists (select 1 from app.ledger_period where month = date_trunc('month', new.posted_on)::date and closed_at is not null) loop
    if new.kind in ('manual', 'reversal', 'expense') then raise exception '% is closed. Reopen it or date the entry in an open month.', to_char(new.posted_on, 'FMMonth YYYY') using errcode = 'P0001'; end if;
    new.posted_on := (date_trunc('month', new.posted_on) + interval '1 month')::date;
  end loop;
  return new;
end $$;
create trigger journal_period before insert on app.journal for each row execute function app.journal_period();

-- Post one entry. p_lines: [{a, cents (+ debit, - credit), party}]; lines on the same account and party are added up,
-- zero lines dropped. A key seen before posts nothing (null back), so every event posts once.
create function app.ledger_post(p_key text, p_kind text, p_on date, p_ref text, p_memo text, p_lines jsonb, p_staff uuid default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if exists (select 1 from app.journal where source_key = p_key) then return null; end if;
  insert into app.journal (source_key, kind, posted_on, event_on, ref, memo, created_by) values (p_key, p_kind, p_on, p_on, left(p_ref, 80), left(p_memo, 300), p_staff) returning id into v_id;
  insert into app.journal_line (journal_id, account_code, debit_cents, credit_cents, party_id)
    select v_id, a, greatest(s, 0), greatest(-s, 0), party from (
      select x ->> 'a' a, nullif(x ->> 'party', '')::uuid party, sum((x ->> 'cents')::bigint) s from jsonb_array_elements(p_lines) x group by 1, 2) g where s <> 0;
  -- checked now, so a caller that catches the error keeps the rest of its work
  set constraints app.journal_balanced, app.journal_line_balanced immediate;
  set constraints app.journal_balanced, app.journal_line_balanced deferred;
  return v_id;
end $$;

-- spread an amount over weighted parts [{a, cents, party}] (sign kept), the odd cents on the largest part
create function app.ledger_alloc(p_amount bigint, p_parts jsonb, p_sign integer default 1) returns jsonb language plpgsql immutable set search_path = '' as $$
declare v_w numeric; v_out jsonb := '[]'; v_done bigint := 0; v_big integer; x jsonb; v_c bigint;
begin
  select sum(abs((e ->> 'cents')::bigint)) into v_w from jsonb_array_elements(p_parts) e;
  if coalesce(v_w, 0) = 0 or p_amount = 0 then return '[]'; end if;
  select o - 1 into v_big from jsonb_array_elements(p_parts) with ordinality t(e, o) order by abs((e ->> 'cents')::bigint) desc, o limit 1;
  for x in select e from jsonb_array_elements(p_parts) e loop
    v_c := floor(p_amount * abs((x ->> 'cents')::bigint) / v_w);
    v_out := v_out || jsonb_build_array(jsonb_build_object('a', x ->> 'a', 'party', x ->> 'party', 'cents', p_sign * v_c));
    v_done := v_done + v_c;
  end loop;
  return jsonb_set(v_out, array[v_big::text, 'cents'], to_jsonb(p_sign * (((v_out -> v_big ->> 'cents')::bigint * p_sign) + p_amount - v_done)));
end $$;

-- What a job's money is made of (weights): CleanGuys' revenue or, on a partner-site job, the platform fee and the
-- company's share; and the tax. The tax share is the HST rate's part of a price with tax.
create function app.ledger_job_parts(j public.cleanguys_jobs) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_bp integer := app.setting_int('tax_rate_bp', 1300); v_net bigint := 1000000; v_tax bigint; v_fee bigint;
begin
  v_tax := round(v_net * v_bp / 10000.0);
  if j.site_id is not null then
    v_fee := round(v_net * app.wl_fee_bps(j.site_id) / 10000.0);
    return jsonb_build_array(jsonb_build_object('a', '4010', 'cents', v_fee), jsonb_build_object('a', '2000', 'party', j.site_id, 'cents', v_net - v_fee), jsonb_build_object('a', '2100', 'cents', v_tax));
  end if;
  return jsonb_build_array(jsonb_build_object('a', '4000', 'cents', v_net), jsonb_build_object('a', '2100', 'cents', v_tax));
end $$;

-- the parts a tip pays: its shares (crew and staff are owed, CleanGuys' own share is revenue), or unallocated
create function app.ledger_tip_parts(p_tip uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_agg(jsonb_build_object('a', case s.kind when 'crew' then '2200' when 'sales' then '2210' else '4030' end, 'party', coalesce(s.fleet_id, s.staff_id), 'cents', s.cents))
    from app.tip_share s where s.tip_id = p_tip), jsonb_build_array(jsonb_build_object('a', '2400', 'cents', 1))) $$;

-- the credit lines a payment of p_amount on a reference makes: a quote's deposit or an invoice (the job's parts, less
-- any tip carried in the same charge, which goes to its shares), a tip on its own, else unallocated
create function app.ledger_parts_of(x app.payment, p_amount bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare j public.cleanguys_jobs; t app.tip; v_tips bigint := 0; v_out jsonb := '[]';
begin
  select * into t from app.tip where number = x.reference;
  if t.id is not null then return app.ledger_alloc(p_amount, app.ledger_tip_parts(t.id), -1); end if;
  select jj.* into j from public.cleanguys_jobs jj where jj.id = coalesce((select qq.job_id from public.cleanguys_quotes qq where qq.number = x.reference), (select ii.job_id from public.cleanguys_invoices ii where ii.number = x.reference));
  if j.id is null then
    -- a deposit paid on a quote whose job is not made yet: the quote's site decides
    select jj.* into j from public.cleanguys_jobs jj where false;
    if exists (select 1 from public.cleanguys_quotes qq where qq.number = x.reference) then
      j.site_id := (select qq.site_id from public.cleanguys_quotes qq where qq.number = x.reference);
    else
      return jsonb_build_array(jsonb_build_object('a', '2400', 'cents', -p_amount));
    end if;
  end if;
  for t in select * from app.tip where payment_id = x.id and status = 'paid' loop
    v_out := v_out || app.ledger_alloc(least(t.amount_cents, p_amount - v_tips), app.ledger_tip_parts(t.id), -1);
    v_tips := v_tips + least(t.amount_cents, p_amount - v_tips);
  end loop;
  return v_out || app.ledger_alloc(p_amount - v_tips, app.ledger_job_parts(j), -1);
end $$;

-- ------------------------------------------------------------------ posting each kind of event
create function app.ledger_payment(x app.payment) returns bigint language plpgsql security definer set search_path = '' as $$
declare v_day date := (coalesce(x.updated_at, x.created_at) at time zone 'America/Toronto')::date; v_amt bigint := x.captured_cents;
  v_cash text := case when x.kind <> 'manual' then '1000' when x.method = 'cash' then '1020' else '1010' end; v_fee bigint := 0;
begin
  if v_cash = '1000' then v_fee := least(round(v_amt * app.setting_int('ledger_card_fee_bps', 290) / 10000.0) + app.setting_int('ledger_card_fee_cents', 30), v_amt); end if;
  return app.ledger_post('pay:' || x.id, 'payment', v_day, x.reference,
    case when x.reference like 'CG-T-%' then 'Tip ' when x.kind = 'hold' then 'Deposit hold collected for ' when x.kind = 'manual' then 'Payment by hand (' || x.method || ') for ' else 'Card payment for ' end || x.reference,
    jsonb_build_array(jsonb_build_object('a', v_cash, 'cents', v_amt), jsonb_build_object('a', '5000', 'cents', v_fee), jsonb_build_object('a', '1000', 'cents', -v_fee)) || app.ledger_parts_of(x, v_amt));
end $$;

-- a refund gives back, in proportion, what the payment paid for; revenue given back shows as refunds and credits
create function app.ledger_refund(x app.payment) returns bigint language plpgsql security definer set search_path = '' as $$
declare v_day date := (coalesce(x.updated_at, x.created_at) at time zone 'America/Toronto')::date; v_parts jsonb; v_cash text;
begin
  select coalesce(jsonb_agg(jsonb_build_object('a', case when l.account_code in ('4000', '4010', '4030') then '4900' else l.account_code end, 'party', l.party_id, 'cents', l.credit_cents)), '[]'),
         max(case when l.debit_cents > 0 and l.account_code in ('1000', '1010', '1020') then l.account_code end)
    into v_parts, v_cash from app.journal j join app.journal_line l on l.journal_id = j.id
   where j.source_key = 'pay:' || x.parent_id and l.credit_cents > 0 and l.account_code not in ('1000', '1010', '1020');
  if jsonb_array_length(v_parts) = 0 then return null; end if;  -- its payment is posted first
  return app.ledger_post('refund:' || x.id, 'refund', v_day, x.reference, 'Refund on ' || x.reference,
    app.ledger_alloc(x.amount_cents, v_parts) || jsonb_build_array(jsonb_build_object('a', coalesce(v_cash, '1000'), 'cents', -x.amount_cents)));
end $$;

-- ------------------------------------------------------------------ the sweep: posts what is new, idempotently
create function app.ledger_sweep(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v_n integer := 0; v_err integer := 0; v_lim integer := greatest(least(coalesce((p ->> 'limit')::integer, 500), 100000), 1); v_key text;
  v_month date := (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date; v_s jsonb; v_t jsonb;
begin
  if not app.setting_bool('ledger_on', true) then return jsonb_build_object('posted', 0, 'failed', 0); end if;
  for r in
    select 'pay:' || x.id k, 1 o, x.id::text i from app.payment x where x.kind in ('charge', 'manual', 'hold') and x.status = 'succeeded' and x.captured_cents > 0
      -- a tip's own payment waits for its split
      and not (x.reference like 'CG-T-%' and exists (select 1 from app.tip t where t.number = x.reference and t.status = 'paid' and not exists (select 1 from app.tip_share s where s.tip_id = t.id)))
      and not exists (select 1 from app.journal j where j.source_key = 'pay:' || x.id)
    union all select 'refund:' || x.id, 2, x.id::text from app.payment x where x.kind = 'refund' and x.status = 'succeeded' and not exists (select 1 from app.journal j where j.source_key = 'refund:' || x.id)
    union all select 'sub_cost:' || s.id, 3, s.id::text from app.sub_payout s where s.status = 'approved' and s.rule <> 'platform_fee' and not exists (select 1 from app.journal j where j.source_key = 'sub_cost:' || s.id)
    union all select 'payout:' || o.id, 4, o.id::text from app.payout o where o.status in ('sent', 'reversed') and not exists (select 1 from app.journal j where j.source_key = 'payout:' || o.id)
    union all select 'payout_rev:' || o.id, 5, o.id::text from app.payout o where o.reversed_cents > 0 and not exists (select 1 from app.journal j where j.source_key = 'payout_rev:' || o.id)
    union all select 'tip_staff:' || s.id, 6, s.id::text from app.tip_share s where s.kind = 'sales' and s.paid_at is not null and not exists (select 1 from app.journal j where j.source_key = 'tip_staff:' || s.id)
    union all select 'dispute:' || d.dispute_id || ':open', 7, d.dispute_id from app.payment_dispute d where d.amount_cents > 0 and not exists (select 1 from app.journal j where j.source_key = 'dispute:' || d.dispute_id || ':open')
    union all select 'dispute:' || d.dispute_id || ':' || d.status, 8, d.dispute_id from app.payment_dispute d where d.status in ('won', 'lost') and d.amount_cents > 0 and not exists (select 1 from app.journal j where j.source_key = 'dispute:' || d.dispute_id || ':' || d.status)
    union all select 'expense:' || e.id, 9, e.id::text from app.expense e where not exists (select 1 from app.journal j where j.source_key = 'expense:' || e.id)
    order by 2 limit v_lim
  loop
    begin
      v_key := r.k;
      case r.o
        when 1 then perform app.ledger_payment(x) from app.payment x where x.id = r.i::uuid;
        when 2 then perform app.ledger_refund(x) from app.payment x where x.id = r.i::uuid;
        when 3 then perform app.ledger_post(r.k, 'sub_cost', (s.decided_at at time zone 'America/Toronto')::date, j.job_number, 'Subcontractor cost of job ' || j.job_number || ' (' || f.name || ')',
            jsonb_build_array(jsonb_build_object('a', '5100', 'cents', s.payout_cents), jsonb_build_object('a', '2000', 'party', s.fleet_id, 'cents', -s.payout_cents)))
          from app.sub_payout s join public.cleanguys_jobs j on j.id = s.job_id join public.cleanguys_fleets f on f.id = s.fleet_id where s.id = r.i::uuid;
        when 4 then perform app.ledger_post(r.k, 'payout', (coalesce(o.sent_at, o.updated_at) at time zone 'America/Toronto')::date, o.reference,
            case when o.reference like 'CG-T-%' then 'Tip paid out to the crew for ' else 'Payout to the subcontractor for ' end || o.reference,
            jsonb_build_array(jsonb_build_object('a', case when o.reference like 'CG-T-%' then '2200' else '2000' end, 'party', o.party_id, 'cents', o.amount_cents), jsonb_build_object('a', '1000', 'cents', -o.amount_cents)))
          from app.payout o where o.id = r.i::uuid;
        when 5 then perform app.ledger_post(r.k, 'payout_reversal', (o.updated_at at time zone 'America/Toronto')::date, o.reference, 'Payout for ' || o.reference || ' came back',
            jsonb_build_array(jsonb_build_object('a', '1000', 'cents', o.reversed_cents), jsonb_build_object('a', case when o.reference like 'CG-T-%' then '2200' else '2000' end, 'party', o.party_id, 'cents', -o.reversed_cents)))
          from app.payout o where o.id = r.i::uuid and exists (select 1 from app.journal j where j.source_key = 'payout:' || o.id);
        when 6 then perform app.ledger_post(r.k, 'tip_paid', (s.paid_at at time zone 'America/Toronto')::date, t.number, 'Tip share paid with pay: ' || coalesce((select name from app.staff where id = s.staff_id), 'staff'),
            jsonb_build_array(jsonb_build_object('a', '2210', 'party', s.staff_id, 'cents', s.cents), jsonb_build_object('a', '1010', 'cents', -s.cents)))
          from app.tip_share s join app.tip t on t.id = s.tip_id where s.id = r.i::uuid;
        when 7 then perform app.ledger_post(r.k, 'dispute', (d.updated_at at time zone 'America/Toronto')::date, x.reference, 'Chargeback opened on ' || coalesce(x.reference, d.dispute_id),
            jsonb_build_array(jsonb_build_object('a', '1200', 'cents', d.amount_cents), jsonb_build_object('a', '1000', 'cents', -d.amount_cents)))
          from app.payment_dispute d left join app.payment x on x.id = d.payment_id where d.dispute_id = r.i;
        when 8 then perform app.ledger_post(r.k, 'dispute', (d.updated_at at time zone 'America/Toronto')::date, x.reference, 'Chargeback ' || d.status || ' on ' || coalesce(x.reference, d.dispute_id),
            jsonb_build_array(jsonb_build_object('a', case when d.status = 'won' then '1000' else '5010' end, 'cents', d.amount_cents), jsonb_build_object('a', '1200', 'cents', -d.amount_cents)))
          from app.payment_dispute d left join app.payment x on x.id = d.payment_id where d.dispute_id = r.i and exists (select 1 from app.journal j where j.source_key = 'dispute:' || d.dispute_id || ':open');
        else perform app.ledger_post(r.k, 'expense', e.spent_on, left(e.vendor, 80), 'Expense: ' || e.vendor || coalesce(', ' || e.memo, ''),
            jsonb_build_array(jsonb_build_object('a', e.account_code, 'cents', e.amount_cents - e.tax_cents), jsonb_build_object('a', '1300', 'cents', e.tax_cents), jsonb_build_object('a', e.paid_from, 'cents', -e.amount_cents)), e.recorded_by)
          from app.expense e where e.id = r.i::uuid;
      end case;
      if exists (select 1 from app.journal where source_key = v_key) then v_n := v_n + 1; end if;
    exception when others then
      v_err := v_err + 1;
      if not exists (select 1 from app.todo where kind = 'ledger_failed' and done_at is null and detail like v_key || ':%') then
        insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
        values ('The books could not post ' || v_key || ': check it on Accounting', left(v_key || ': ' || sqlerrm, 500), 2, 'system', 'ledger_failed', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, '/staff/accounting');
      end if;
    end;
  end loop;
  -- the monthly statement for Finance, once, for last month (from the first month with entries)
  if not coalesce((p ->> 'no_statement')::boolean, false) and app.setting_bool('ledger_statement_on', true) and exists (select 1 from app.journal where posted_on < v_month + interval '1 month')
     and not exists (select 1 from app.ledger_period where month = v_month and statement_at is not null) then
    insert into app.ledger_period (month, statement_at) values (v_month, now()) on conflict (month) do update set statement_at = now();
    v_s := app.ledger_report(jsonb_build_object('view', 'pl', 'from', v_month, 'to', (v_month + interval '1 month' - interval '1 day')::date));
    v_t := app.ledger_report(jsonb_build_object('view', 'tax', 'from', v_month, 'to', (v_month + interval '1 month' - interval '1 day')::date));
    perform app.notify_staff('staff_ledger_statement', array['finance'], 'The books for ' || to_char(v_month, 'FMMonth YYYY'), '/staff/accounting?view=pl&from=' || v_month || '&to=' || (v_month + interval '1 month' - interval '1 day')::date,
      jsonb_build_object('month', to_char(v_month, 'FMMonth YYYY'), 'revenue', app.money((v_s ->> 'revenue_cents')::bigint), 'expenses', app.money((v_s ->> 'expense_cents')::bigint),
        'net', app.money((v_s ->> 'net_cents')::bigint), 'net_tax', app.money((select (l ->> 'cents')::bigint from jsonb_array_elements(v_t -> 'lines') l where l ->> 'line' = '109')),
        'owed', app.money((select coalesce(sum(credit_cents - debit_cents), 0)::bigint from app.journal_line where account_code in ('2000', '2200', '2210')))), 'normal', 'staff_ledger_statement:' || v_month);
  end if;
  if v_n > 0 then perform app.live_bump(array['accounting']); end if;
  return jsonb_build_object('posted', v_n, 'failed', v_err);
end $$;
create function app.job_ledger() returns jsonb language sql security definer set search_path = '' as $$ select app.ledger_sweep('{}'::jsonb) $$;

-- ------------------------------------------------------------------ reports (one read for the page, the export and the statement)
create function app.ledger_party(p_id uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select name from public.cleanguys_fleets where id = p_id), (select name from app.staff where id = p_id), (select coalesce(name, email) from public.cleanguys_customers where id = p_id)) $$;
create function app.ledger_report(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_view text := coalesce(nullif(p ->> 'view', ''), 'tb'); v_today date := (now() at time zone 'America/Toronto')::date;
  v_from date := coalesce(nullif(p ->> 'from', '')::date, date_trunc('month', v_today)::date); v_to date := coalesce(nullif(p ->> 'to', '')::date, v_today); v jsonb;
  v_103 bigint; v_104 bigint; v_101 bigint; v_106 bigint;
begin
  if v_to < v_from then raise exception 'The end date is before the start date.' using errcode = 'P0001'; end if;
  v := jsonb_build_object('view', v_view, 'from', v_from, 'to', v_to, 'currency', 'CAD',
    'periods', (select coalesce(jsonb_agg(jsonb_build_object('month', month, 'closed_at', closed_at, 'by', (select name from app.staff where id = closed_by)) order by month desc), '[]') from app.ledger_period where closed_at is not null),
    'problems', (select count(*) from app.todo where kind = 'ledger_failed' and done_at is null));
  if v_view = 'tb' then
    return v || jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('code', a.code, 'name', a.name, 'type', a.type, 'debit_cents', coalesce(t.d, 0), 'credit_cents', coalesce(t.c, 0)) order by a.code), '[]')
      from app.ledger_account a left join (select l.account_code, sum(l.debit_cents) d, sum(l.credit_cents) c from app.journal_line l join app.journal j on j.id = l.journal_id where j.posted_on <= v_to group by 1) t on t.account_code = a.code
      where coalesce(t.d, 0) + coalesce(t.c, 0) > 0 or a.active));
  elsif v_view = 'pl' then
    select v || jsonb_build_object('rows', coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'type', type, 'cents', cents) order by code), '[]'),
        'revenue_cents', coalesce(sum(cents) filter (where type = 'revenue'), 0), 'expense_cents', coalesce(sum(cents) filter (where type = 'expense'), 0),
        'net_cents', coalesce(sum(cents) filter (where type = 'revenue'), 0) - coalesce(sum(cents) filter (where type = 'expense'), 0)) into v
      from (select a.code, a.name, a.type, coalesce(sum(case when a.type = 'revenue' then l.credit_cents - l.debit_cents else l.debit_cents - l.credit_cents end), 0)::bigint cents
        from app.ledger_account a left join app.journal_line l on l.account_code = a.code and exists (select 1 from app.journal j where j.id = l.journal_id and j.posted_on between v_from and v_to)
        where a.type in ('revenue', 'expense') group by a.code, a.name, a.type) s;
    return v;
  elsif v_view = 'bs' then
    return v || (select jsonb_build_object('rows', coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'type', type, 'cents', cents) order by code) filter (where type in ('asset', 'liability', 'equity')), '[]'),
        'assets_cents', coalesce(sum(cents) filter (where type = 'asset'), 0), 'liabilities_cents', coalesce(sum(cents) filter (where type = 'liability'), 0),
        'earnings_cents', coalesce(sum(cents) filter (where type = 'revenue'), 0) - coalesce(sum(cents) filter (where type = 'expense'), 0),
        'equity_cents', coalesce(sum(cents) filter (where type = 'equity'), 0) + coalesce(sum(cents) filter (where type = 'revenue'), 0) - coalesce(sum(cents) filter (where type = 'expense'), 0))
      from (select a.code, a.name, a.type, coalesce(sum(case when a.type in ('asset', 'expense') then l.debit_cents - l.credit_cents else l.credit_cents - l.debit_cents end), 0)::bigint cents
        from app.ledger_account a left join app.journal_line l on l.account_code = a.code and exists (select 1 from app.journal j where j.id = l.journal_id and j.posted_on <= v_to) group by a.code, a.name, a.type) s);
  elsif v_view = 'gl' then
    return v || jsonb_build_object('account', nullif(p ->> 'account', ''), 'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'posted_on', j.posted_on, 'kind', j.kind, 'ref', j.ref, 'memo', j.memo, 'code', l.account_code,
        'name', a.name, 'debit_cents', l.debit_cents, 'credit_cents', l.credit_cents, 'party', app.ledger_party(l.party_id)) order by j.posted_on, j.id, l.id), '[]')
      from (select * from app.journal j where j.posted_on between v_from and v_to order by j.posted_on desc, j.id desc limit 2000) j join app.journal_line l on l.journal_id = j.id join app.ledger_account a on a.code = l.account_code
      where coalesce(p ->> 'account', '') = '' or l.account_code = p ->> 'account'));
  elsif v_view = 'tax' then
    -- the GST/HST return (GST34) for the period: 101 revenue, 103 tax collected, 104 adjustments (tax given back), 106 ITCs, 109 net tax
    select coalesce(sum(l.credit_cents - l.debit_cents), 0) into v_101 from app.journal_line l join app.journal j on j.id = l.journal_id join app.ledger_account a on a.code = l.account_code where a.cra_line = '101' and j.posted_on between v_from and v_to;
    select coalesce(sum(l.credit_cents), 0), -coalesce(sum(l.debit_cents), 0) into v_103, v_104 from app.journal_line l join app.journal j on j.id = l.journal_id where l.account_code = '2100' and j.kind not in ('manual', 'reversal') and j.posted_on between v_from and v_to;
    select coalesce(sum(l.debit_cents - l.credit_cents), 0) into v_106 from app.journal_line l join app.journal j on j.id = l.journal_id where l.account_code = '1300' and j.posted_on between v_from and v_to;
    return v || jsonb_build_object('lines', jsonb_build_array(
      jsonb_build_object('line', '101', 'label', 'Sales and other revenue', 'cents', v_101), jsonb_build_object('line', '103', 'label', 'GST/HST collected or collectible', 'cents', v_103),
      jsonb_build_object('line', '104', 'label', 'Adjustments (tax given back on refunds)', 'cents', v_104), jsonb_build_object('line', '105', 'label', 'Total GST/HST and adjustments', 'cents', v_103 + v_104),
      jsonb_build_object('line', '106', 'label', 'Input tax credits (ITCs)', 'cents', v_106), jsonb_build_object('line', '108', 'label', 'Total ITCs and adjustments', 'cents', v_106),
      jsonb_build_object('line', '109', 'label', 'Net tax', 'cents', v_103 + v_104 - v_106)));
  elsif v_view = 'payouts' then
    return v || jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('party_id', party_id, 'what', a.name, 'name', coalesce(app.ledger_party(o.party_id), 'Closed account'), 'cents', owed) order by a.code, owed desc), '[]')
      from (select account_code, party_id, sum(credit_cents - debit_cents) owed from app.journal_line where account_code in ('2000', '2200', '2210') and party_id is not null group by 1, 2 having sum(credit_cents - debit_cents) <> 0) o
        join app.ledger_account a on a.code = o.account_code),
      'total_cents', (select coalesce(sum(credit_cents - debit_cents), 0) from app.journal_line where account_code in ('2000', '2200', '2210')));
  elsif v_view = 'journal' then
    return v || jsonb_build_object('accounts', (select jsonb_agg(jsonb_build_object('code', code, 'name', name, 'expense', expense) order by code) from app.ledger_account where active),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'posted_on', j.posted_on, 'kind', j.kind, 'ref', j.ref, 'memo', j.memo, 'by', (select name from app.staff where id = j.created_by),
        'reversed', exists (select 1 from app.journal r where r.source_key = 'reverse:' || j.id),
        'lines', (select jsonb_agg(jsonb_build_object('code', l.account_code, 'debit_cents', l.debit_cents, 'credit_cents', l.credit_cents) order by l.id) from app.journal_line l where l.journal_id = j.id)) order by j.id desc), '[]')
      from (select * from app.journal where kind in ('manual', 'reversal', 'expense') and posted_on between v_from and v_to order by id desc limit 300) j),
      'audit', (select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'who', coalesce((select name from app.staff where id::text = a.actor), a.actor), 'action', a.action, 'subject', a.subject, 'memo', a.detail ->> 'memo') order by a.at desc), '[]')
        from (select * from app.audit_log where action like 'ledger.%' order by at desc limit 100) a));
  end if;
  raise exception 'Choose a report.' using errcode = 'P0001';
end $$;

create function app.accounting(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  return app.ledger_report(p);
exception when invalid_datetime_format or datetime_field_overflow then raise exception 'Enter dates as YYYY-MM-DD.' using errcode = 'P0001';
end $$;

-- a manual entry (up to 8 lines: account_N, debit_N, credit_N) or the reversal of one; both audited
create function app.ledger_entry(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_lines jsonb := '[]'; i integer; v_a text; v_d bigint; v_c bigint; v_sd bigint := 0; v_sc bigint := 0; v_id bigint; jr app.journal;
  v_on date := coalesce(nullif(p ->> 'posted_on', '')::date, (now() at time zone 'America/Toronto')::date); v_memo text := btrim(left(coalesce(p ->> 'memo', ''), 300));
begin
  if p ->> 'action' = 'reverse' then
    select * into jr from app.journal where id = (p ->> 'id')::bigint and kind in ('manual', 'expense');
    if jr.id is null then raise exception 'Only a manual entry or an expense can be reversed here.' using errcode = 'P0001'; end if;
    v_id := app.ledger_post('reverse:' || jr.id, 'reversal', v_on, jr.ref, 'Reverses entry ' || jr.id || ': ' || jr.memo,
      (select jsonb_agg(jsonb_build_object('a', l.account_code, 'party', l.party_id, 'cents', l.credit_cents - l.debit_cents)) from app.journal_line l where l.journal_id = jr.id), app.actor());
    if v_id is null then raise exception 'This entry was already reversed.' using errcode = 'P0001'; end if;
  else
    if length(v_memo) < 2 then raise exception 'Say what the entry is for.' using errcode = 'P0001'; end if;
    for i in 1..8 loop
      v_a := nullif(btrim(p ->> ('account_' || i)), '');
      v_d := coalesce(round(nullif(btrim(p ->> ('debit_' || i)), '')::numeric * 100), 0); v_c := coalesce(round(nullif(btrim(p ->> ('credit_' || i)), '')::numeric * 100), 0);
      continue when v_a is null and v_d = 0 and v_c = 0;
      if v_a is null or not exists (select 1 from app.ledger_account where code = v_a and active) then raise exception 'Line %: choose an account.', i using errcode = 'P0001'; end if;
      if v_d < 0 or v_c < 0 or (v_d > 0) = (v_c > 0) then raise exception 'Line %: enter a debit or a credit, not both.', i using errcode = 'P0001'; end if;
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('a', v_a, 'cents', v_d - v_c)); v_sd := v_sd + v_d; v_sc := v_sc + v_c;
    end loop;
    if jsonb_array_length(v_lines) < 2 then raise exception 'An entry needs at least two lines.' using errcode = 'P0001'; end if;
    if v_sd <> v_sc then raise exception 'Debits (%) and credits (%) must be equal.', app.money(v_sd), app.money(v_sc) using errcode = 'P0001'; end if;
    v_id := app.ledger_post('manual:' || gen_random_uuid(), 'manual', v_on, nullif(btrim(left(p ->> 'ref', 80)), ''), v_memo, v_lines, app.actor());
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'ledger.' || coalesce(nullif(p ->> 'action', ''), 'entry'), v_id::text,
    jsonb_build_object('memo', coalesce(nullif(v_memo, ''), jr.memo), 'on', v_on, 'lines', v_lines));
  perform app.live_bump(array['accounting']);
  return jsonb_build_object('ok', true, 'id', v_id);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then raise exception 'Enter amounts like 12.50 and dates as YYYY-MM-DD.' using errcode = 'P0001';
end $$;

-- an expense, posted at once (Dr the expense and the ITC, Cr where it was paid from)
create function app.expense_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare e app.expense; v_amt integer := app.cents(p ->> 'amount'); v_tax integer := coalesce(app.cents(nullif(btrim(coalesce(p ->> 'tax', '')), '')), 0); v_on date;
begin
  if coalesce(p ->> 'spent_on', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_on := (p ->> 'spent_on')::date; end if;
  if v_on is null or v_on > (now() at time zone 'America/Toronto')::date then raise exception 'Choose the day it was paid, today or before.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.ledger_account where code = p ->> 'account' and expense and active) then raise exception 'Choose what the expense was for.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'vendor', ''))) < 2 then raise exception 'Write who was paid.' using errcode = 'P0001'; end if;
  if v_amt is null or v_amt <= 0 then raise exception 'Enter the total paid in dollars, tax included.' using errcode = 'P0001'; end if;
  if v_tax < 0 or v_tax >= v_amt then raise exception 'The GST/HST must be less than the total.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'paid_from', '') not in ('1010', '1020', '1000') then raise exception 'Choose how it was paid.' using errcode = 'P0001'; end if;
  insert into app.expense (spent_on, account_code, vendor, memo, amount_cents, tax_cents, paid_from, recorded_by)
  values (v_on, p ->> 'account', btrim(left(p ->> 'vendor', 120)), nullif(btrim(left(coalesce(p ->> 'memo', ''), 300)), ''), v_amt, v_tax, p ->> 'paid_from', app.actor()) returning * into e;
  perform app.ledger_post('expense:' || e.id, 'expense', e.spent_on, left(e.vendor, 80), 'Expense: ' || e.vendor || coalesce(', ' || e.memo, ''),
    jsonb_build_array(jsonb_build_object('a', e.account_code, 'cents', e.amount_cents - e.tax_cents), jsonb_build_object('a', '1300', 'cents', e.tax_cents), jsonb_build_object('a', e.paid_from, 'cents', -e.amount_cents)), app.actor());
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'ledger.expense', e.id::text, jsonb_build_object('memo', e.vendor, 'on', e.spent_on, 'cents', e.amount_cents, 'tax', e.tax_cents));
  perform app.live_bump(array['accounting']);
  return jsonb_build_object('ok', true, 'id', e.id);
end $$;

-- close a month (Finance or Admin, a month that has ended) or reopen it (Admin only)
create function app.ledger_period_set(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_m date;
begin
  begin v_m := date_trunc('month', nullif(p ->> 'month', '')::date)::date; exception when others then v_m := null; end;
  if v_m is null then raise exception 'Choose a month.' using errcode = 'P0001'; end if;
  if p ->> 'action' = 'reopen' then
    if current_setting('app.staff_role', true) <> 'admin' then raise exception 'Only an Admin reopens a month.' using errcode = '42501'; end if;
    update app.ledger_period set closed_at = null, closed_by = null where month = v_m and closed_at is not null;
    if not found then raise exception 'That month is open.' using errcode = 'P0001'; end if;
  else
    if v_m >= date_trunc('month', now() at time zone 'America/Toronto')::date then raise exception 'Only a month that has ended can be closed.' using errcode = 'P0001'; end if;
    if exists (select 1 from app.todo where kind = 'ledger_failed' and done_at is null) then raise exception 'Some money events could not be posted yet. Fix them first (see the To do list).' using errcode = 'P0001'; end if;
    perform app.ledger_sweep('{"no_statement": true, "limit": 100000}'::jsonb);
    insert into app.ledger_period (month, closed_at, closed_by) values (v_m, now(), app.actor()) on conflict (month) do update set closed_at = now(), closed_by = app.actor() where app.ledger_period.closed_at is null;
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'ledger.' || coalesce(nullif(p ->> 'action', ''), 'close'), v_m::text, jsonb_build_object('memo', to_char(v_m, 'FMMonth YYYY')));
  perform app.live_bump(array['accounting']);
  return jsonb_build_object('ok', true);
end $$;

insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('staff_ledger_statement', 'staff', 'staff', 'The month''s books', 'On the 1st: last month''s profit and loss, GST/HST and what is owed.', false);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_read:accounting' then perform app.require_role('finance'); return app.accounting(p);
    when 'staff_do:ledger_entry' then perform app.require_role('finance'); return app.ledger_entry(p);
    when 'staff_do:ledger_period' then perform app.require_role('finance'); return app.ledger_period_set(p);
    when 'staff_do:expense_add' then perform app.require_role('finance'); return app.expense_add(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'live_poll' then return app.live_poll(p);$old$,
  $new$    when 'live_poll' then return app.live_poll(p);
    when 'job_ledger' then return app.job_ledger();$new$);

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f'
             and p.oid::regprocedure::text not in ('app.gsc_token()', 'app.gsc_token_set(text)') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

-- the backfill: every existing money event is posted now (no statement for months before the books existed)
select app.ledger_sweep('{"no_statement": true, "limit": 100000}'::jsonb);
insert into app.ledger_period (month, statement_at)
select m, now() from generate_series(coalesce((select date_trunc('month', min(posted_on)) from app.journal), date_trunc('month', now())), date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month', interval '1 month') m
on conflict (month) do nothing;

update app.schema_marker set version = 48, applied_at = now();
