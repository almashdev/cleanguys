-- 0268_expense_receipt: an expense keeps its receipt, who paid it and whether that person got the money back; any staff member sends one in and Finance
-- books it; subscriptions are followed and a monthly reminder asks for what is missing. See docs/changes/2027-01-02-0268_expense_receipt.md.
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
  ('expense_reminder_on', 'true', 'accounting', 'Remind staff to send their receipts', 'Once a month, to our own staff only.'),
  ('expense_reminder_day', '1', 'accounting', 'Day of the month for that reminder', '1 to 28. It is about the month before.');
insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('staff_expense_waiting', 'staff', 'staff', 'An expense waits for Finance', 'A staff member sends an expense with its receipt'),
  ('staff_receipts_due', 'staff', 'staff', 'Send your receipts', 'The monthly receipt reminder');
insert into app.ledger_account (code, name, type, note) values ('2230', 'Owed to staff for expenses', 'liability', 'What staff paid from their own pocket for CleanGuys and did not get back yet');

-- ------------------------------------------------------------------ 1. the expense
-- paid_by: who paid from their own pocket (then paid_from is 2230, owed to them). repeats: a subscription
alter table app.expense drop constraint expense_paid_from_check;
alter table app.expense alter column account_code drop not null, alter column paid_from set not null,
  add constraint expense_paid_from_check check (paid_from in ('1010', '1020', '1000', '2230')),
  add column status text not null default 'booked' check (status in ('waiting', 'booked', 'declined', 'reversed')),
  add column sent_by uuid references app.staff(id) on delete set null,
  add column paid_by uuid references app.staff(id) on delete set null,
  add column receipt_key text check (length(receipt_key) <= 300), add column receipt_name text check (length(receipt_name) <= 200), add column receipt_type text check (receipt_type in ('application/pdf', 'image/png', 'image/jpeg')),
  add column repeats text check (repeats in ('month', 'year')),
  add column answer text check (length(answer) <= 300),
  add column decided_by uuid references app.staff(id) on delete set null, add column decided_at timestamptz,
  add column reimbursed_at date, add column reimbursed_from text check (reimbursed_from in ('1010', '1020')), add column reimbursed_by uuid references app.staff(id) on delete set null,
  add column reimburse_no integer not null default 0,
  add column request_key uuid,
  add constraint expense_booked_has_account check (status not in ('booked', 'reversed') or account_code is not null),
  add constraint expense_receipt_whole check ((receipt_key is null) = (receipt_type is null)),
  add constraint expense_paid_back check (reimbursed_at is null or paid_from = '2230' and status = 'booked' and reimbursed_from is not null);
create unique index expense_request_key on app.expense (request_key) where request_key is not null;
create index expense_sent_by on app.expense (sent_by);
create index expense_paid_by on app.expense (paid_by);
create index expense_decided_by on app.expense (decided_by);
create index expense_reimbursed_by on app.expense (reimbursed_by);
create index expense_open on app.expense (created_at) where status = 'waiting' or status = 'booked' and paid_from = '2230' and reimbursed_at is null;
alter table app.journal drop constraint journal_kind_check;
alter table app.journal add constraint journal_kind_check check (kind in ('payment', 'refund', 'sub_cost', 'payout', 'payout_reversal', 'tip_paid', 'dispute', 'expense', 'manual', 'reversal', 'gift_card', 'referral', 'commission', 'commission_paid', 'reimburse'));

/* One way into the books for every expense. A day in a closed month goes in on today's day, with its own day in the words. */
create function app.expense_post(e app.expense) returns bigint
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_closed boolean := exists (select 1 from app.ledger_period where month = date_trunc('month', e.spent_on)::date and closed_at is not null);
begin
  return app.ledger_post('expense:' || e.id, 'expense', case when v_closed and e.sent_by is not null then (now() at time zone 'America/Toronto')::date else e.spent_on end, left(e.vendor, 80), 'Expense: ' || e.vendor || coalesce(', ' || e.memo, '') || case when v_closed and e.sent_by is not null then ' (paid on ' || e.spent_on || ')' else '' end,
    jsonb_build_array(jsonb_build_object('a', e.account_code, 'cents', e.amount_cents - e.tax_cents), jsonb_build_object('a', '1300', 'cents', e.tax_cents), jsonb_build_object('a', e.paid_from, 'party', case when e.paid_from = '2230' then e.paid_by end, 'cents', -e.amount_cents)), coalesce(e.decided_by, e.recorded_by));
end $$;
/* The receipt that came with a form: our server stored the file first and made its key. */
create function app.expense_receipt_ok(p jsonb) returns void language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
begin
  if coalesce(p ->> 'receipt_key', '') = '' then return; end if;
  if p ->> 'receipt_key' !~ '^receipts/[A-Za-z0-9/_.-]{8,200}$' or coalesce(p ->> 'receipt_type', '') not in ('application/pdf', 'image/png', 'image/jpeg') then raise exception 'The receipt could not be read. Use a PDF, PNG or JPEG.' using errcode = 'P0001'; end if;
end $$;

select pg_temp.patch_fn('app.expense_add(jsonb)'::regprocedure, $o$v_on date;
begin$o$, $n$v_on date; v_by uuid := nullif(p ->> 'paid_by', '')::uuid; v_from text := coalesce(p ->> 'paid_from', ''); v_sent jsonb;
begin
  if coalesce(p ->> 'request_key', '') ~ '^[0-9a-f-]{36}$' then
    perform pg_advisory_xact_lock(hashtextextended('expense:' || (p ->> 'request_key'), 0));
    select * into e from app.expense where request_key = (p ->> 'request_key')::uuid;
    if e.id is not null then return jsonb_build_object('ok', true, 'id', e.id, 'again', true, 'waits', e.status = 'waiting'); end if;
  end if;
  perform app.expense_receipt_ok(p);
  if v_from = '2230' and not exists (select 1 from app.staff where id = v_by and active and not app.is_agent(id)) then raise exception 'Choose which staff member paid.' using errcode = 'P0001'; end if;
  if v_from <> '2230' then v_by := null; end if;
  if coalesce(p ->> 'repeats', '') not in ('', 'month', 'year') then raise exception 'Choose how often it comes back.' using errcode = 'P0001'; end if;
  -- one's own pocket: sent in like everybody's, so another person books it
  if v_from = '2230' and app.own_money(v_by) then
    v_sent := app.expense_send(p || '{"paid_from": "me"}');
    update app.expense set repeats = nullif(p ->> 'repeats', '') where id = (v_sent ->> 'id')::uuid and status = 'waiting';
    return v_sent || '{"waits": true}';
  end if;$n$,
  $o$not in ('1010', '1020', '1000') then$o$, $n$not in ('1010', '1020', '1000', '2230') then$n$,
  $o$paid_from, recorded_by)$o$, $n$paid_from, recorded_by, paid_by, receipt_key, receipt_name, receipt_type, repeats, request_key)$n$,
  $o$p ->> 'paid_from', app.actor()) returning * into e;$o$, $n$v_from, app.actor(), v_by, nullif(p ->> 'receipt_key', ''), case when coalesce(p ->> 'receipt_key', '') <> '' then left(coalesce(nullif(btrim(p ->> 'receipt_name'), ''), 'receipt'), 200) end, case when coalesce(p ->> 'receipt_key', '') <> '' then p ->> 'receipt_type' end, nullif(p ->> 'repeats', ''), case when coalesce(p ->> 'request_key', '') ~ '^[0-9a-f-]{36}$' then (p ->> 'request_key')::uuid end) returning * into e;$n$,
  $o$  perform app.ledger_post('expense:' || e.id, 'expense', e.spent_on, left(e.vendor, 80), 'Expense: ' || e.vendor || coalesce(', ' || e.memo, ''),
    jsonb_build_array(jsonb_build_object('a', e.account_code, 'cents', e.amount_cents - e.tax_cents), jsonb_build_object('a', '1300', 'cents', e.tax_cents), jsonb_build_object('a', e.paid_from, 'cents', -e.amount_cents)), app.actor());$o$, $n$  perform app.expense_post(e);$n$,
  $o$array['accounting']$o$, $n$array['accounting', 'expenses']$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$from app.expense e where not exists$o$, $n$from app.expense e where e.status = 'booked' and not exists$n$,
  $o$        else perform app.ledger_post(r.k, 'expense', e.spent_on, left(e.vendor, 80), 'Expense: ' || e.vendor || coalesce(', ' || e.memo, ''),
            jsonb_build_array(jsonb_build_object('a', e.account_code, 'cents', e.amount_cents - e.tax_cents), jsonb_build_object('a', '1300', 'cents', e.tax_cents), jsonb_build_object('a', e.paid_from, 'cents', -e.amount_cents)), e.recorded_by)
          from$o$, $n$        else perform app.expense_post(e)
          from$n$,
  $o$where account_code in ('2000', '2200', '2210', '2220')$o$, $n$where account_code in ('2000', '2200', '2210', '2220', '2230')$n$);
select pg_temp.patch_fn('app.accounting(jsonb)'::regprocedure, $o$in ('2000', '2200', '2210', '2220')$o$, $n$in ('2000', '2200', '2210', '2220', '2230')$n$);
-- reversing an expense marks it, and never one that was paid back: that is undone first
select pg_temp.patch_fn('app.ledger_entry(jsonb)'::regprocedure, $o$    v_id := app.ledger_post('reverse:' || jr.id,$o$, $n$    if jr.source_key like 'expense:%' then
      if exists (select 1 from app.expense where id = substr(jr.source_key, 9)::uuid and reimbursed_at is not null) then raise exception 'This expense was paid back to the staff member. Undo that on Expenses first.' using errcode = 'P0001'; end if;
      update app.expense set status = 'reversed' where id = substr(jr.source_key, 9)::uuid and status = 'booked';
    end if;
    v_id := app.ledger_post('reverse:' || jr.id,$n$);

-- ------------------------------------------------------------------ 2. sent in by staff, answered by Finance, paid back
create function app.expense_send(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare e app.expense; v_amt bigint := app.cents(p ->> 'amount'); v_tax bigint := coalesce(app.cents(nullif(btrim(coalesce(p ->> 'tax', '')), '')), 0); v_on date; v_today date := (now() at time zone 'America/Toronto')::date; v_who text; v_own boolean := coalesce(p ->> 'paid_from', '') = 'me';
begin
  select name into v_who from app.staff where id = app.actor() and active and not app.is_agent(id);
  if v_who is null then raise exception 'A person sends their own expense.' using errcode = '42501'; end if;
  if coalesce(p ->> 'request_key', '') !~ '^[0-9a-f-]{36}$' then raise exception 'Load the page again before you send.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('expense:' || (p ->> 'request_key'), 0));
  select * into e from app.expense where request_key = (p ->> 'request_key')::uuid;
  if e.id is not null then return jsonb_build_object('ok', true, 'id', e.id, 'again', true); end if;
  if coalesce(p ->> 'spent_on', '') ~ '^\d{4}-\d{2}-\d{2}$' then begin v_on := (p ->> 'spent_on')::date; exception when others then v_on := null; end; end if;
  if v_on is null or v_on > v_today then raise exception 'Choose the day it was paid, today or before.' using errcode = 'P0001'; end if;
  if v_on < v_today - 366 then raise exception 'This is more than a year old. Talk to Finance.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'vendor', ''))) < 2 then raise exception 'Write who was paid.' using errcode = 'P0001'; end if;
  if coalesce(v_amt, 0) <= 0 or v_amt > 10000000 then raise exception 'Enter the total paid in dollars, tax included.' using errcode = 'P0001'; end if;
  if v_tax < 0 or v_tax >= v_amt then raise exception 'The GST/HST must be less than the total.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'paid_from', '') not in ('me', '1010', '1020') then raise exception 'Choose who paid: you, or CleanGuys.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'memo', ''))) < 3 then raise exception 'Write what it was for.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'receipt_key', '') = '' then raise exception 'Add a picture or PDF of the receipt.' using errcode = 'P0001'; end if;
  perform app.expense_receipt_ok(p);
  insert into app.expense (spent_on, vendor, memo, amount_cents, tax_cents, paid_from, recorded_by, sent_by, paid_by, status, receipt_key, receipt_name, receipt_type, request_key)
  values (v_on, btrim(left(p ->> 'vendor', 120)), btrim(left(p ->> 'memo', 300)), v_amt, v_tax, case when v_own then '2230' else p ->> 'paid_from' end, app.actor(), app.actor(), case when v_own then app.actor() end, 'waiting', p ->> 'receipt_key', left(coalesce(nullif(btrim(p ->> 'receipt_name'), ''), 'receipt'), 200), p ->> 'receipt_type', (p ->> 'request_key')::uuid) returning * into e;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
  values ('Book the expense of ' || v_who || ': ' || app.money(v_amt) || ', ' || e.vendor, e.memo, 2, 'expense:' || e.id, 'expense', 'finance', now() + interval '3 days', v_today + 3, '/staff/expenses?on=' || e.id);
  perform app.notify_staff('staff_expense_waiting', array['finance'], v_who || ' sent an expense of ' || app.money(v_amt), '/staff/expenses?on=' || e.id, jsonb_build_object('name', v_who, 'amount', app.money(v_amt), 'vendor', e.vendor, 'memo', e.memo, 'own', v_own), 'normal', 'staff_expense_waiting:' || e.id);
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'expense.send', e.id::text, jsonb_build_object('cents', v_amt, 'own', v_own));
  perform app.live_bump(array['expenses', 'todos']);
  return jsonb_build_object('ok', true, 'id', e.id);
end $$;

create function app.expense_decide(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare e app.expense; v_do text := p ->> 'do'; v_why text := btrim(regexp_replace(coalesce(p ->> 'answer', ''), '\s+', ' ', 'g')); v_tax bigint;
begin
  select * into e from app.expense where id = nullif(p ->> 'id', '')::uuid for update;
  if e.id is null then raise exception 'That expense was not found.' using errcode = 'P0001'; end if;
  if e.status <> 'waiting' then raise exception 'This expense was already answered.' using errcode = 'P0001'; end if;
  -- an owner works alone in a small company; anybody else asks a colleague
  if e.sent_by = app.actor() and not exists (select 1 from app.staff where id = app.actor() and owner) then raise exception 'You sent this expense, so another person books it.' using errcode = '42501'; end if;
  if v_do = 'book' then
    if not exists (select 1 from app.ledger_account where code = p ->> 'account' and expense and active) then raise exception 'Choose what the expense was for.' using errcode = 'P0001'; end if;
    v_tax := case when coalesce(btrim(p ->> 'tax'), '') = '' then e.tax_cents else app.cents(p ->> 'tax') end;
    if v_tax is null or v_tax < 0 or v_tax >= e.amount_cents then raise exception 'The GST/HST must be less than the total.' using errcode = 'P0001'; end if;
    update app.expense set status = 'booked', account_code = p ->> 'account', tax_cents = v_tax, decided_by = app.actor(), decided_at = now(), answer = nullif(left(v_why, 300), '') where id = e.id returning * into e;
    perform app.expense_post(e);
  elsif v_do = 'decline' then
    if length(v_why) < 3 then raise exception 'Say why. The person reads it.' using errcode = 'P0001'; end if;
    update app.expense set status = 'declined', decided_by = app.actor(), decided_at = now(), answer = left(v_why, 300) where id = e.id returning * into e;
  else raise exception 'Choose book or decline.' using errcode = 'P0001'; end if;
  update app.todo set done_at = now(), closed_by = app.actor()::text where source = 'expense:' || e.id and done_at is null;
  if e.sent_by is distinct from app.actor() then perform app.todo_tell(array[e.sent_by], 'staff_request_decided', 'Your expense of ' || app.money(e.amount_cents) || ' at ' || e.vendor || case when v_do = 'book' then ' is booked' else ' was declined' end,
    coalesce(e.answer, case when v_do = 'book' and e.paid_from = '2230' then 'Finance pays it back to you. You hear it here when it is sent.' end), '/staff/expenses?on=' || e.id); end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'expense.' || v_do, e.id::text, jsonb_build_object('cents', e.amount_cents, 'account', e.account_code));
  perform app.live_bump(array['expenses', 'todos', 'accounting']);
  return jsonb_build_object('ok', true, 'status', e.status);
end $$;

/* Finance sent the money and writes it down here. Nothing is sent by this. */
create function app.expense_reimburse(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare e app.expense; v_undo boolean := p ->> 'do' = 'undo'; v_on date; v_today date := (now() at time zone 'America/Toronto')::date; v_id bigint;
begin
  select * into e from app.expense where id = nullif(p ->> 'id', '')::uuid for update;
  if e.id is null then raise exception 'That expense was not found.' using errcode = 'P0001'; end if;
  if e.paid_from <> '2230' then raise exception 'CleanGuys paid this one, so nobody gets money back.' using errcode = 'P0001'; end if;
  if e.status <> 'booked' then raise exception 'Book the expense first.' using errcode = 'P0001'; end if;
  if e.paid_by = app.actor() and not exists (select 1 from app.staff where id = app.actor() and owner) then raise exception 'This money is yours, so another person records it.' using errcode = '42501'; end if;
  if v_undo then
    if e.reimbursed_at is null then raise exception 'This was not paid back yet.' using errcode = 'P0001'; end if;
    perform app.ledger_post('unreimburse:' || e.id || ':' || e.reimburse_no, 'reversal', v_today, left(e.vendor, 80), 'Not paid back after all: ' || e.vendor, jsonb_build_array(jsonb_build_object('a', e.reimbursed_from, 'cents', e.amount_cents), jsonb_build_object('a', '2230', 'party', e.paid_by, 'cents', -e.amount_cents)), app.actor());
    update app.expense set reimbursed_at = null, reimbursed_from = null, reimbursed_by = null where id = e.id;
  else
    if e.reimbursed_at is not null then raise exception 'This was paid back already.' using errcode = 'P0001'; end if;
    if coalesce(p ->> 'from', '') not in ('1010', '1020') then raise exception 'Choose where the money came from.' using errcode = 'P0001'; end if;
    begin v_on := coalesce(nullif(btrim(p ->> 'on'), '')::date, v_today); exception when others then v_on := null; end;
    if v_on is null or v_on > v_today or v_on < e.spent_on then raise exception 'Choose the day the money went back: not before it was spent, and not after today.' using errcode = 'P0001'; end if;
    update app.expense set reimbursed_at = v_on, reimbursed_from = p ->> 'from', reimbursed_by = app.actor(), reimburse_no = reimburse_no + 1 where id = e.id returning * into e;
    v_id := app.ledger_post('reimburse:' || e.id || ':' || e.reimburse_no, 'reimburse', v_on, left(e.vendor, 80), 'Paid back to ' || coalesce((select name from app.staff where id = e.paid_by), 'staff') || ': ' || e.vendor,
      jsonb_build_array(jsonb_build_object('a', '2230', 'party', e.paid_by, 'cents', e.amount_cents), jsonb_build_object('a', e.reimbursed_from, 'cents', -e.amount_cents)), app.actor());
    if e.paid_by is distinct from app.actor() then perform app.todo_tell(array[e.paid_by], 'staff_request_decided', 'Your expense of ' || app.money(e.amount_cents) || ' is paid back', e.vendor || case e.reimbursed_from when '1010' then ', by e-Transfer or bank' else ', in cash' end, '/staff/expenses?on=' || e.id); end if;
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, case when v_undo then 'expense.unreimburse' else 'expense.reimburse' end, e.id::text, jsonb_build_object('cents', e.amount_cents, 'on', v_on, 'from', p ->> 'from'));
  perform app.live_bump(array['expenses', 'accounting']);
  return jsonb_build_object('ok', true);
end $$;

/* A receipt that comes later, from Finance or from the person who sent the expense. One that is there is replaced only by Finance. */
create function app.expense_receipt(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare e app.expense; v_fin boolean := current_setting('app.staff_role', true) in ('admin', 'finance');
begin
  select * into e from app.expense where id = nullif(p ->> 'id', '')::uuid for update;
  if e.id is null or not v_fin and e.sent_by is distinct from app.actor() then raise exception 'That expense was not found.' using errcode = 'P0001'; end if;
  if e.receipt_key is not null and not v_fin then raise exception 'This expense has its receipt.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'receipt_key', '') = '' then raise exception 'Add a picture or PDF of the receipt.' using errcode = 'P0001'; end if;
  perform app.expense_receipt_ok(p);
  update app.expense set receipt_key = p ->> 'receipt_key', receipt_name = left(coalesce(nullif(btrim(p ->> 'receipt_name'), ''), 'receipt'), 200), receipt_type = p ->> 'receipt_type' where id = e.id;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'expense.receipt', e.id::text, jsonb_build_object('before', e.receipt_key));
  perform app.live_bump(array['expenses']);
  return jsonb_build_object('ok', true, 'old_key', e.receipt_key);
end $$;
create function app.expense_file(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('key', e.receipt_key, 'name', e.receipt_name, 'content_type', e.receipt_type) from app.expense e where e.id::text = p ->> 'id' and e.receipt_key is not null and (current_setting('app.staff_role', true) in ('admin', 'finance') or e.sent_by = app.actor()) $$;

/* Subscriptions whose next bill is past its time by five days: the newest one of each vendor counts. */
create function app.subscriptions_due() returns table (vendor text, repeats text, last_on date, amount_cents bigint) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select x.vendor, x.repeats, x.spent_on, x.amount_cents from (select distinct on (lower(e.vendor)) e.* from app.expense e where e.status = 'booked' order by lower(e.vendor), e.spent_on desc, e.created_at desc) x
   where x.repeats is not null and (x.spent_on + case x.repeats when 'month' then interval '1 month' else interval '1 year' end)::date + 5 <= (now() at time zone 'America/Toronto')::date $$;

/* Finance sees all of them, anybody else their own. */
create function app.expenses_list(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with me as (select current_setting('app.staff_role', true) in ('admin', 'finance') as fin, exists (select 1 from app.staff where id = app.actor() and owner) as own)
  select jsonb_build_object('finance', me.fin, 'accounts', case when me.fin then (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name) order by code), '[]'::jsonb) from app.ledger_account where expense and active) else '[]'::jsonb end,
    'staff', case when me.fin then (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb) from app.staff where active and suspended_at is null and not app.is_agent(id)) else '[]'::jsonb end,
    'due', case when me.fin then (select coalesce(jsonb_agg(to_jsonb(d) order by d.vendor), '[]'::jsonb) from app.subscriptions_due() d) else '[]'::jsonb end,
    'owed', case when me.fin then (select coalesce(jsonb_agg(jsonb_build_object('name', o.name, 'cents', o.cents) order by o.name), '[]'::jsonb) from (select coalesce(s.name, 'Staff') as name, sum(x.amount_cents) as cents from app.expense x left join app.staff s on s.id = x.paid_by where x.paid_from = '2230' and x.status = 'booked' and x.reimbursed_at is null group by 1) o) else '[]'::jsonb end,
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'spent_on', e.spent_on, 'vendor', e.vendor, 'memo', e.memo, 'account', (select a.name from app.ledger_account a where a.code = e.account_code), 'amount_cents', e.amount_cents, 'tax_cents', e.tax_cents, 'paid_from', e.paid_from,
        'paid_by', (select s.name from app.staff s where s.id = e.paid_by), 'sent_by', (select s.name from app.staff s where s.id = e.sent_by), 'status', e.status, 'answer', e.answer, 'repeats', e.repeats, 'has_receipt', e.receipt_key is not null, 'receipt_name', e.receipt_name, 'receipt_type', e.receipt_type,
        'reimbursed_at', e.reimbursed_at, 'reimbursed_from', e.reimbursed_from, 'created_at', e.created_at,
        'can_decide', me.fin and e.status = 'waiting' and (e.sent_by is distinct from app.actor() or me.own), 'can_reimburse', me.fin and e.status = 'booked' and e.paid_from = '2230' and e.reimbursed_at is null and (e.paid_by is distinct from app.actor() or me.own),
        'can_undo', me.fin and e.reimbursed_at is not null and (e.paid_by is distinct from app.actor() or me.own), 'can_add_receipt', e.receipt_key is null and (me.fin or e.sent_by = app.actor())) order by (e.status = 'waiting') desc, e.spent_on desc, e.created_at desc), '[]'::jsonb)
      from (select * from app.expense x where me.fin or x.sent_by = app.actor() order by (x.status = 'waiting') desc, x.spent_on desc, x.created_at desc limit 300) e))
  from me $$;

/* Once a month, to our own staff: send last month's receipts. Finance also reads how many are missing and which subscriptions have no bill yet. */
create function app.job_expense_reminder() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_today date := (now() at time zone 'America/Toronto')::date; v_from date := (date_trunc('month', v_today) - interval '1 month')::date; v_missing integer; v_due text; v_month text := to_char(v_from, 'FMMonth'); n integer;
begin
  if not app.setting_bool('expense_reminder_on', true) or extract(day from v_today) < least(greatest(app.setting_int('expense_reminder_day', 1), 1), 28) then return jsonb_build_object('told', 0); end if;
  perform pg_advisory_xact_lock(hashtext('app.expense_reminder'));
  if exists (select 1 from app.alert where code = 'staff_receipts_due' and (created_at at time zone 'America/Toronto')::date >= date_trunc('month', v_today)::date) then return jsonb_build_object('told', 0); end if;
  select count(*) into v_missing from app.expense where status = 'booked' and receipt_key is null and spent_on >= v_from and spent_on < date_trunc('month', v_today)::date;
  select string_agg(d.vendor, ', ' order by d.vendor) into v_due from app.subscriptions_due() d;
  n := app.notify_staff('staff_receipts_due', array['finance'], 'Receipts of ' || v_month, '/staff/expenses', jsonb_strip_nulls(jsonb_build_object('month', v_month, 'finance', true, 'missing', v_missing, 'due', v_due)), 'normal', 'staff_receipts_due:' || v_from);
  n := n + app.notify_staff('staff_receipts_due', (select coalesce(array_agg(distinct s.role), '{}') from app.staff s where s.active and s.suspended_at is null and not app.is_agent(s.id) and s.role not in ('finance', 'admin')), 'Send your receipts of ' || v_month, '/staff/expenses', jsonb_build_object('month', v_month), 'normal', 'staff_receipts_due:' || v_from);
  return jsonb_build_object('told', n);
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:expense_add' then$old$, $new$    when 'staff_read:expenses' then return app.expenses_list(p);
    when 'staff_read:expense_file' then return app.expense_file(p);
    when 'staff_do:expense_send' then return app.expense_send(p);
    when 'staff_do:expense_receipt' then return app.expense_receipt(p);
    when 'staff_do:expense_decide' then perform app.require_role('finance'); return app.expense_decide(p);
    when 'staff_do:expense_reimburse' then perform app.require_role('finance'); return app.expense_reimburse(p);
    when 'staff_do:expense_add' then$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'invoice_paper' then$old$, $new$    when 'job_expense_reminder' then return app.job_expense_reminder();
    when 'invoice_paper' then$new$);
revoke all on function app.expense_post(app.expense), app.expense_receipt_ok(jsonb), app.expense_send(jsonb), app.expense_decide(jsonb), app.expense_reimburse(jsonb), app.expense_receipt(jsonb), app.expense_file(jsonb), app.subscriptions_due(), app.expenses_list(jsonb), app.job_expense_reminder() from public, anon, authenticated, service_role;

update app.schema_marker set version = 268, applied_at = now();
