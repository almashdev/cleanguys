-- 0159 (almash REQ-112): what a client owes, in one list, and a changed price that the offer, the pay link and the invoice follow.
-- A: client_owed is every open amount of a client or of one job; a pay link never takes more than is still due.
-- B: a sent quote that is changed goes out again at once. After booking a price can go up or down: dearer is added to the open
--    invoice or gets its own, cheaper waits as one refund to approve that follows later changes. One email says it all.
-- D: a closed quote is asked for again in one tap, a past day is picked again, a sent e-Transfer is said.
-- E: a change can be saved without any email; the item says so and staff send it later.
-- Test: db/tests/99_owed.sql.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- 1. New facts. A charge can be a price taken off (kind less, below zero); emailed is false while the client was not told of it.
alter table app.job_charge drop constraint job_charge_amount_cents_check, drop constraint job_charge_tax_cents_check, drop constraint job_charge_kind_check;
alter table app.job_charge add constraint job_charge_kind_check check (kind in ('extra', 'added_hours', 'no_show', 'lockout', 'extra_time', 'damage', 'less')),
  add constraint job_charge_amount_check check (case when kind = 'less' then amount_cents < 0 and tax_cents <= 0 else amount_cents > 0 and tax_cents >= 0 end),
  add column emailed boolean not null default true;
alter table public.cleanguys_jobs add column day_emailed boolean not null default true;
alter table public.cleanguys_quotes add column emailed boolean not null default true;
-- kind price: money that comes back because a price went down. The rule keeps its amount; withdrawn is by the rule, declined is by a person.
alter table app.refund_ask drop constraint refund_ask_status_check;
alter table app.refund_ask add constraint refund_ask_status_check check (status in ('waiting', 'approved', 'declined', 'done', 'failed', 'withdrawn')),
  add column kind text not null default 'asked' check (kind in ('asked', 'price'));
create unique index refund_ask_price_one on app.refund_ask (payment_id) where kind = 'price' and status = 'waiting';

-- 2. A quiet change: no email to the client leaves the database while it is saved. The reminder the day before is about the visit, so it stays.
create function app.quiet(p_on boolean) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  select set_config('app.quiet', case when p_on then '1' else '' end, true) $$;
create function app.tell_of(p jsonb) returns boolean language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(nullif(p ->> 'tell', ''), 'true') not in ('false', '0', 'off', 'no') $$;
select pg_temp.patch_fn('app.notify(text, text, jsonb, text, timestamptz)'::regprocedure, $old$  if not found then raise exception 'Unknown notification %', p_code; end if;
$old$, $new$  if not found then raise exception 'Unknown notification %', p_code; end if;
  if current_setting('app.quiet', true) = '1' and p_code like 'client\_%' and p_code <> 'client_job_reminder' then return null; end if;
$new$);

-- 3. What is still due on an invoice, on a pay link's number and on a job.
create function app.invoice_left(i public.cleanguys_invoices) returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when i.status in ('paid', 'void') then 0 else greatest(round(i.amount_cad * 100)::integer
    - coalesce((select sum(greatest(captured_cents - refunded_cents - app.payment_tip_cents(id), 0)) from app.payment where reference = i.number and kind in ('charge', 'manual') and status = 'succeeded'), 0)::integer, 0) end $$;
create function app.payreq_due(p_reference text) returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select app.invoice_left(i) from public.cleanguys_invoices i where i.number = p_reference),
                  (select greatest(q.deposit_cents - app.gift_on(q.number), 0) from public.cleanguys_quotes q where q.number = p_reference)) $$;
-- money already on its way back: approved, or at the card company
create function app.job_going_back(p_job uuid) returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select (coalesce((select sum(amount_cents) from app.refund_ask where job_id = p_job and status = 'approved'), 0)
    + coalesce((select sum(r.amount_cents) from app.payment r join app.payment y on y.id = r.parent_id where y.reference = any (app.job_refs(p_job)) and r.kind = 'refund' and r.status = 'pending'
        and not exists (select 1 from app.refund_ask a where a.refund_id = r.refund_id and a.status = 'approved')), 0))::integer $$;
-- what the next invoice asks: the balance. After a paid invoice only what was added since, so a refund given for goodwill is never billed again.
create function app.job_to_invoice(p_job uuid) returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when exists (select 1 from public.cleanguys_invoices where job_id = p_job and status not in ('paid', 'void')) then 0
    else greatest(case when exists (select 1 from public.cleanguys_invoices where job_id = p_job and status = 'paid')
      then least(b + app.job_going_back(p_job), coalesce((select sum(c.amount_cents + c.tax_cents) from app.job_charge c left join public.cleanguys_invoices i on i.id = c.invoice_id
        where c.job_id = p_job and c.evidence_status <> 'needs_evidence' and (c.invoice_id is null or i.status = 'void')), 0)) else b end, 0)::integer end
  from (select (app.job_money(p_job) ->> 'balance_cents')::integer b) x $$;
-- what comes back because a price went down: never more than was taken off the price, and less what a person said no to
create function app.job_credit(p_job uuid) returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select greatest(least(-b - other - declined, less - sent - declined), 0)::integer from (
    select (app.job_money(p_job) ->> 'balance_cents')::integer + app.job_going_back(p_job) b,
      coalesce((select -sum(amount_cents + tax_cents) from app.job_charge where job_id = p_job and kind = 'less'), 0) less,
      coalesce(sum(a.amount_cents) filter (where a.kind = 'asked' and a.status = 'waiting'), 0) other,
      coalesce(sum(a.amount_cents) filter (where a.kind = 'price' and a.status = 'declined'), 0) declined,
      coalesce(sum(a.amount_cents) filter (where a.kind = 'price' and a.status in ('approved', 'done')), 0)
        + coalesce((select sum(r.amount_cents) from app.payment r where r.reference = any (app.job_refs(p_job)) and r.kind = 'refund' and r.refund_id like 'hand:%' and r.status = 'succeeded'), 0) sent
    from (select 1) one left join app.refund_ask a on a.job_id = p_job) x $$;

-- 4. The credit waits as one refund per payment, newest first. Money paid by hand is one To do for Finance.
create function app.job_credit_sync(p_job uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; y app.payment; a app.refund_ask; v_left integer := app.job_credit(p_job); v_all integer := v_left; v_take integer; v_new boolean := false; v_wait integer;
begin
  select * into j from public.cleanguys_jobs where id = p_job;
  if j.status = 'cancelled' then return; end if;
  for y in select * from app.payment where reference = any (app.job_refs(p_job)) and (kind = 'charge' or kind = 'manual' and method = 'gift_card') and status = 'succeeded' order by created_at desc, id loop
    select * into a from app.refund_ask where payment_id = y.id and kind = 'price' and status = 'waiting' for update;
    v_take := greatest(least(v_left, app.refund_left(y.id) + coalesce(a.amount_cents, 0) - app.payment_tip_cents(y.id)), 0);
    if v_take > 0 and a.id is null then
      insert into app.refund_ask (job_id, payment_id, amount_cents, reason, kind) values (p_job, y.id, v_take, 'The price went down after it was paid', 'price');
      v_new := true;
    elsif v_take > 0 and a.amount_cents <> v_take then update app.refund_ask set amount_cents = v_take where id = a.id;
    elsif v_take = 0 and a.id is not null then update app.refund_ask set status = 'withdrawn', decided_at = now() where id = a.id; end if;
    v_left := v_left - v_take;
  end loop;
  v_wait := v_all - v_left;
  if v_wait > 0 then
    update app.todo set title = 'Send refund of ' || app.money(v_wait) || ' on job ' || j.job_number || ': the price went down' where source = 'price:' || p_job and done_at is null;
    if not found then insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
      values ('Send refund of ' || app.money(v_wait) || ' on job ' || j.job_number || ': the price went down', 'Approve it on the Approvals page.', 1, 'price:' || p_job, 'refund_send', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, p_job, '/staff/approvals'); end if;
    if v_new then perform app.notify_staff('staff_approval_needed', array['finance'], 'Refund of ' || app.money(v_wait) || ' to send for ' || j.job_number, '/staff/approvals',
      jsonb_build_object('amount', app.money(v_wait), 'reason', 'The price went down', 'job_number', j.job_number), 'normal', 'staff_approval_price:' || p_job || ':' || now()); end if;
  else update app.todo set done_at = now(), closed_by = 'rule' where source = 'price:' || p_job and done_at is null; end if;
  if v_left > 0 then
    update app.todo set title = 'Give back ' || app.money(v_left) || ' on job ' || j.job_number where source = 'price_hand:' || p_job and done_at is null;
    if not found then insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
      values ('Give back ' || app.money(v_left) || ' on job ' || j.job_number, 'The price went down and the client paid by e-Transfer or cash. Send it back, then record it on the job.', 1, 'price_hand:' || p_job, 'refund_hand', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, p_job, '/staff/jobs/' || p_job); end if;
  else update app.todo set done_at = now(), closed_by = 'rule' where source = 'price_hand:' || p_job and done_at is null; end if;
  perform app.live_bump(array['jobs', 'todos', 'approvals']);
end $$;
create function app.job_hand_back(p_job uuid) returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select greatest(app.job_credit(p_job) - coalesce((select sum(amount_cents) from app.refund_ask where job_id = p_job and kind = 'price' and status = 'waiting'), 0), 0)::integer
    where exists (select 1 from public.cleanguys_jobs where id = p_job and status <> 'cancelled') $$;
-- Finance sent it back by hand: it is written on the payments it came from. Nothing is sent from here.
create function app.refund_hand_done(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_job uuid := (p ->> 'job_id')::uuid; y app.payment; v_left integer; v_all integer; v_take integer; v_key text;
begin
  perform 1 from public.cleanguys_jobs where id = v_job for update;
  v_all := coalesce(app.job_hand_back(v_job), 0); v_left := v_all;
  if v_all <= 0 then raise exception 'Nothing is left to give back by hand on this job.' using errcode = 'P0001'; end if;
  if app.cents(p ->> 'amount') is distinct from v_all then raise exception 'The amount to give back is %. Open the job again and check it.', app.money(v_all) using errcode = 'P0001'; end if;
  for y in select * from app.payment where reference = any (app.job_refs(v_job)) and kind = 'manual' and method <> 'gift_card' and status = 'succeeded' order by created_at desc, id for update loop
    v_take := least(v_left, app.refund_left(y.id) - app.payment_tip_cents(y.id));
    continue when v_take <= 0;
    v_key := 'hand:' || gen_random_uuid();
    insert into app.payment (reference, party_id, kind, method, status, amount_cents, currency, refund_id, parent_id, note, recorded_by) values (y.reference, y.party_id, 'refund', y.method, 'succeeded', v_take, y.currency, v_key, y.id, 'Given back by hand', app.actor());
    update app.payment set refunded_cents = refunded_cents + v_take, updated_at = now() where id = y.id;
    v_left := v_left - v_take;
    exit when v_left <= 0;
  end loop;
  if v_left > 0 then raise exception 'The payments on this job hold less than that. Check the job''s payments.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'refund.hand', v_job::text, jsonb_build_object('amount_cents', v_all));
  insert into app.activity (kind, summary, url) select 'payment', app.money(v_all) || ' given back by hand on ' || job_number, '/staff/jobs/' || id from public.cleanguys_jobs where id = v_job;
  perform app.job_credit_sync(v_job);
  return jsonb_build_object('ok', true, 'amount_cents', v_all);
end $$;

-- 5. After any change of a booked job's price: the open invoice follows it, or a new one asks for what was added, or the credit does.
create function app.job_price_follow(p_job uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; i public.cleanguys_invoices; v_more integer; v_now integer; v_paid integer; v_quiet text := current_setting('app.quiet', true);
begin
  select * into j from public.cleanguys_jobs where id = p_job for update;
  if j.status = 'cancelled' then return; end if;
  -- the one email about the change carries the invoice, so the invoice does not send its own
  perform app.quiet(true);
  select * into i from public.cleanguys_invoices where job_id = p_job and status not in ('paid', 'void') order by created_at desc limit 1 for update;
  if i.id is not null then
    select sum(c.amount_cents + c.tax_cents) into v_more from app.job_charge c where c.job_id = p_job and c.invoice_id is null and c.evidence_status <> 'needs_evidence';
    if v_more is not null then
      v_paid := round(i.amount_cad * 100)::integer - app.invoice_left(i);
      v_now := greatest(round(i.amount_cad * 100)::integer + v_more, v_paid);
      update app.job_charge set invoice_id = i.id where job_id = p_job and invoice_id is null and evidence_status <> 'needs_evidence';
      if v_now = 0 then update public.cleanguys_invoices set status = 'void', amount_cad = 0 where id = i.id;
      else update public.cleanguys_invoices set amount_cad = v_now / 100.0 where id = i.id; perform app.invoice_settle(i.number); end if;
    end if;
  elsif j.status in ('invoiced', 'paid') then
    if app.job_to_invoice(p_job) > 0 then perform app.invoice_make(jsonb_build_object('job_id', p_job));
    else update app.job_charge set invoice_id = (select id from public.cleanguys_invoices where job_id = p_job and status = 'paid' order by created_at desc limit 1) where job_id = p_job and invoice_id is null and evidence_status <> 'needs_evidence'; end if;
  end if;
  update public.cleanguys_jobs set quoted_amount_cad = coalesce(quoted_amount_cad, final_amount_cad), final_amount_cad = (app.job_money(p_job) ->> 'total_cents')::integer / 100.0 where id = p_job and status in ('invoiced', 'paid');
  perform app.gift_job_paid(p_job);
  perform app.job_credit_sync(p_job);
  perform set_config('app.quiet', coalesce(v_quiet, ''), true);
end $$;
-- a finished job that is fully paid is paid, however it was paid
select pg_temp.patch_fn('app.gift_job_paid(uuid)'::regprocedure, $old$  if exists (select 1 from app.payment where reference = any (app.job_refs(p_job)) and method = 'gift_card' and kind = 'manual') and (app.job_money(p_job) ->> 'balance_cents')::integer <= 0 then$old$,
  $new$  if (app.job_money(p_job) ->> 'paid_cents')::integer > 0 and (app.job_money(p_job) ->> 'balance_cents')::integer <= 0 then$new$);
select pg_temp.patch_fn('app.gift_job_paid(uuid)'::regprocedure, $old$and status = 'completed' and$old$, $new$and status in ('completed', 'invoiced') and$new$);

-- One email for a change of price: what changed, the new total, what is left and where to pay it.
create function app.job_price_vars(p_job uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('first_name', (select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where id = j.customer_id), 'job_number', j.job_number, 'later', i.id is null,
    'total', app.money((m ->> 'total_cents')::bigint), 'left', app.money(case when i.id is not null then app.invoice_left(i) else greatest((m ->> 'balance_cents')::integer, 0) end), 'due', to_char(case when i.due_date >= (now() at time zone 'America/Toronto')::date then i.due_date end, 'FMMonth FMDD, YYYY'),
    'number', i.number, 'pay_url', app.setting_text('site_origin') || '/invoice/' || i.view_token, 'credit', case when app.job_credit(j.id) > 0 then app.money(app.job_credit(j.id)) end)
  from public.cleanguys_jobs j cross join lateral (select app.job_money(j.id) m) mm
    left join lateral (select * from public.cleanguys_invoices x where x.job_id = j.id and x.status not in ('paid', 'void') order by x.created_at desc limit 1) i on true
  where j.id = p_job $$;
create function app.job_price_tell(p_job uuid, p_charges uuid[]) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  select app.notify('client_extra_charge', j.customer_email, app.job_price_vars(j.id) || (select jsonb_build_object('label', string_agg(c.label, ', ' order by c.created_at, c.id), 'amount', app.money(abs(sum(c.amount_cents + c.tax_cents))), 'less', sum(c.amount_cents) < 0)
      from app.job_charge c where c.id = any (p_charges)), 'client_extra_charge:' || (select string_agg(c::text, ',') from unnest(p_charges) c))
  from public.cleanguys_jobs j where j.id = p_job $$;

create or replace function app.job_charge_add(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; v_cents integer := app.cents(p ->> 'amount'); c app.job_charge; v_less boolean := p ->> 'kind' = 'less'; v_tell boolean := app.tell_of(p); v_was integer;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.status = 'cancelled' then raise exception 'This job is cancelled.' using errcode = 'P0001'; end if;
  if v_cents is null or v_cents <= 0 then raise exception 'Enter the price in dollars, before tax.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'label', ''))) < 2 then raise exception '%', case when v_less then 'Say why the price goes down.' else 'Say what the charge is for.' end using errcode = 'P0001'; end if;
  v_was := (app.job_money(j.id) ->> 'total_cents')::integer;
  if v_less and v_cents + round(v_cents * app.setting_int('tax_rate_bp', 1300) / 10000.0)::integer > v_was then raise exception 'The whole job is % with tax. Take off less than that, or cancel the job.', app.money(v_was) using errcode = 'P0001'; end if;
  if v_less then v_cents := -v_cents; end if;
  insert into app.job_charge (job_id, kind, label, amount_cents, tax_cents, added_by, emailed)
  values (j.id, case when p ->> 'kind' in ('added_hours', 'less') then p ->> 'kind' else 'extra' end, btrim(left(p ->> 'label', 120)), v_cents,
          round(v_cents * app.setting_int('tax_rate_bp', 1300) / 10000.0)::integer, app.actor(), v_tell) returning * into c;
  perform app.job_price_follow(j.id);
  if v_tell then perform app.job_price_tell(j.id, array[c.id]); end if;
  insert into app.activity (kind, summary, url) values ('job', case when v_less then app.money(-c.amount_cents) || ' taken off ' else 'Charge ' || app.money(c.amount_cents) || ' added to ' end || j.job_number || ': ' || c.label || case when v_tell then '' else ' (not emailed)' end, '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'activity']);
  return jsonb_build_object('id', c.id, 'invoice', (select jsonb_build_object('id', i.id, 'number', i.number, 'amount_cents', round(i.amount_cad * 100)::integer) from public.cleanguys_invoices i where i.job_id = j.id and i.status not in ('paid', 'void') order by i.created_at desc limit 1), 'credit_cents', app.job_credit(j.id));
end $$;
select pg_temp.patch_fn('app.fee_released(uuid)'::regprocedure, $old$  perform app.notify('client_extra_charge', j.customer_email, jsonb_build_object('first_name', (select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where id = j.customer_id),
    'job_number', j.job_number, 'label', c.label, 'amount', app.money(c.amount_cents + c.tax_cents), 'later', j.status not in ('invoiced', 'paid')), 'client_extra_charge:' || c.id);
  if j.status in ('invoiced', 'paid') and not exists (select 1 from public.cleanguys_invoices where job_id = j.id and status not in ('paid', 'void')) then
    perform app.invoice_make(jsonb_build_object('job_id', j.id));
  end if;
$old$, $new$  perform app.job_price_follow(j.id);
  perform app.job_price_tell(j.id, array[c.id]);
$new$);
-- approved hours: the answer to the client is the one email
select pg_temp.patch_fn('app.job_change_decide(jsonb)'::regprocedure, $old$'kind', 'added_hours', 'label'$old$, $new$'kind', 'added_hours', 'tell', false, 'label'$new$);
select pg_temp.patch_fn('app.job_change_decide(jsonb)'::regprocedure, $old$    jsonb_build_object('job_number', j.job_number, 'kind', c.kind, 'date'$old$, $new$    case when v_approve and c.kind = 'add_hours' then app.job_price_vars(j.id) else '{}'::jsonb end || jsonb_build_object('job_number', j.job_number, 'kind', c.kind, 'date'$new$);
select pg_temp.patch_fn('app.job_change_decide(jsonb)'::regprocedure, $old$  update app.todo set done_at = now(), closed_by = 'rule' where job_id = j.id and kind = 'job_change'$old$, $new$  if v_approve and c.kind = 'add_hours' then update app.job_charge set emailed = true where job_id = j.id and kind = 'added_hours' and not emailed and created_at = now(); end if;
  update app.todo set done_at = now(), closed_by = 'rule' where job_id = j.id and kind = 'job_change'$new$);

-- an invoice asks for what is really owed, and a manual or matched payment finishes a job as a card does
select pg_temp.patch_fn('app.invoice_make(jsonb)'::regprocedure, $old$  v_bal := (m ->> 'balance_cents')::integer;$old$, $new$  v_bal := app.job_to_invoice(j.id);$new$);
select pg_temp.patch_fn('app.invoice_make(jsonb)'::regprocedure, $old$where job_id = j.id and invoice_id is null and evidence_status <> 'needs_evidence';$old$, $new$where job_id = j.id and evidence_status <> 'needs_evidence' and (invoice_id is null or invoice_id in (select id from public.cleanguys_invoices where job_id = j.id and status = 'void'));$new$);
select pg_temp.patch_fn('app.payment_manual(jsonb)'::regprocedure, $old$perform app.invoice_settle(i.number); end if;$old$, $new$perform app.invoice_settle(i.number); else perform app.gift_job_paid(j.id); end if;
  perform app.etransfer_arrived(j.id);
  perform app.job_credit_sync(j.id);$new$);
select pg_temp.patch_fn('app.payment_match(jsonb)'::regprocedure, $old$perform app.invoice_settle(i.number); end if;$old$, $new$perform app.invoice_settle(i.number); elsif j.id is not null then perform app.gift_job_paid(j.id); end if;
  if j.id is not null then perform app.job_credit_sync(j.id); end if;$new$);
-- a cancelled job settles by its own terms: the refund for a lower price is part of that one
select pg_temp.patch_fn('app.job_cancel_do(cleanguys_jobs, text, text, integer)'::regprocedure, $old$  for y in select * from app.payment$old$, $new$  update app.refund_ask set status = 'withdrawn', decided_at = now() where job_id = j.id and kind = 'price' and status = 'waiting';
  update app.todo set done_at = now(), closed_by = 'rule' where source in ('price:' || j.id, 'price_hand:' || j.id) and done_at is null;
  for y in select * from app.payment$new$);
select pg_temp.patch_fn('app.approvals_list(jsonb)'::regprocedure, $old$coalesce(s.name, 'Client cancellation')$old$, $new$coalesce(s.name, case when a.kind = 'price' then 'The lower price' else 'Client cancellation' end)$new$);
select pg_temp.patch_fn('app.approvals_list(jsonb)'::regprocedure, $old$from (select * from app.refund_ask order by$old$, $new$from (select * from app.refund_ask where status <> 'withdrawn' order by$new$);
-- a job without a quote: its agreed price is quoted_amount_cad. final_amount_cad already holds the added charges, so a total built on it counted them twice
update public.cleanguys_jobs j set quoted_amount_cad = final_amount_cad where quote_id is null and final_amount_cad is distinct from quoted_amount_cad and final_amount_cad is not null
  and not exists (select 1 from app.job_charge where job_id = j.id);
select pg_temp.patch_fn('app.job_money(uuid)'::regprocedure, $old$coalesce(final_amount_cad, quoted_amount_cad) from j$old$, $new$coalesce(quoted_amount_cad, final_amount_cad) from j$new$);
select pg_temp.patch_fn('app.invoice_make(jsonb)'::regprocedure, $old$set status = 'invoiced', final_amount_cad = $old$, $new$set status = 'invoiced', quoted_amount_cad = coalesce(quoted_amount_cad, final_amount_cad), final_amount_cad = $new$);
select pg_temp.patch_fn('app.job_money(uuid)'::regprocedure, $old$where id = a.asked_by), 'Client cancellation')$old$, $new$where id = a.asked_by), case when a.kind = 'price' then 'The lower price' else 'Client cancellation' end)$new$);
select pg_temp.patch_fn('app.job_money(uuid)'::regprocedure, $old$from app.refund_ask a where a.job_id = p_job))$old$, $new$from app.refund_ask a where a.job_id = p_job and a.status <> 'withdrawn'))$new$);
select pg_temp.patch_fn('app.job_money(uuid)'::regprocedure, $old$'invoiced', c.invoice_id is not null,$old$, $new$'invoiced', c.invoice_id is not null, 'emailed', c.emailed,$new$);
select pg_temp.patch_fn('app.job_money_client(uuid)'::regprocedure, $old$c - 'evidence' -$old$, $new$c - 'emailed' - 'evidence' -$new$);
-- approving the refund of a lower price closes only its own To do, never another one of the job
select pg_temp.patch_fn('app.refund_decide(jsonb)'::regprocedure, $old$where job_id = a.job_id and kind = 'refund_send' and done_at is null;$old$, $new$where job_id = a.job_id and kind = 'refund_send' and done_at is null
    and (source = 'price:' || a.job_id) = (a.kind = 'price') and not exists (select 1 from app.refund_ask x where x.job_id = a.job_id and x.kind = a.kind and x.status = 'waiting');$new$);

-- 6. The pay link: asked again just before the money is taken, it never takes more than is still due.
select pg_temp.patch_fn('app.payreq_settle(uuid, jsonb)'::regprocedure, $old$and not app.payreq_payable(r.reference) then$old$, $new$and (not app.payreq_payable(r.reference)
      or r.amount_cents - coalesce((select sum(t.amount_cents) from app.tip t where t.payment_request_id = r.id), 0) > app.payreq_due(r.reference)) then$new$);
select pg_temp.patch_fn('app.invoice_view(jsonb)'::regprocedure, $old$'due_date', i.due_date, 'paid_at', i.paid_at,
    'job_number'$old$, $new$'left_cents', app.invoice_left(i), 'due_date', i.due_date, 'paid_at', i.paid_at,
    'job_number'$new$);
select pg_temp.patch_fn('app.job_balance_chase()'::regprocedure, $old$          'amount', app.money(round(i.amount_cad * 100)::bigint)$old$, $new$          'amount', app.money(app.payreq_due(i.number))$new$);
select pg_temp.patch_fn('app.job_balance_chase()'::regprocedure, $old$app.money(round(i.amount_cad * 100)::bigint) || ', '$old$, $new$app.money(app.payreq_due(i.number)) || ', '$new$);

-- 7. "I sent the e-Transfer": Finance checks the bank, and until then the client reads that it is on its way.
create function app.etransfer_told(p_refs text[]) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from app.todo where kind = 'etransfer_sent' and done_at is null and source = any (select 'etransfer:' || r from unnest(p_refs) r)) $$;
create function app.etransfer_arrived(p_job uuid) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  update app.todo set done_at = now(), closed_by = 'rule' where kind = 'etransfer_sent' and done_at is null and source = any (select 'etransfer:' || r from unnest(app.job_refs(p_job)) r) $$;
create function app.etransfer_sent(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.payment_request; v_due integer; v_job public.cleanguys_jobs; v_quote uuid;
begin
  select * into r from app.payment_request where token_sha256 = p ->> 'token_sha256' for update;
  v_due := app.payreq_due(r.reference);
  if r.id is null or v_due is null then raise exception 'That payment was not found.' using errcode = 'P0001'; end if;
  if v_due = 0 or not app.payreq_payable(r.reference) then raise exception 'Nothing is left to pay here.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('etransfer:' || r.reference));
  if app.etransfer_told(array[r.reference]) then return jsonb_build_object('ok', true); end if;
  select j.* into v_job from public.cleanguys_jobs j where j.id = coalesce((select job_id from public.cleanguys_invoices where number = r.reference), (select job_id from public.cleanguys_quotes where number = r.reference));
  select id into v_quote from public.cleanguys_quotes where number = r.reference;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
  values ('Check the bank: the client says ' || app.money(v_due) || ' was sent for ' || r.reference, 'An e-Transfer' || coalesce(' with the message ' || v_job.job_number, ' with the message ' || r.reference) || '. When it is there, record it on the job. For a deposit, book the quote first.', 1,
    'etransfer:' || r.reference, 'etransfer_sent', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, v_job.id, coalesce('/staff/jobs/' || v_job.id, '/staff/quotes/' || v_quote));
  perform app.live_bump(array['todos']);
  return jsonb_build_object('ok', true);
end $$;

select pg_temp.patch_fn('app.pay_view(jsonb)'::regprocedure, $old$'job_number', j.job_number,$old$, $new$'job_number', j.job_number, 'told', app.etransfer_told(array[r.reference]),$new$);

-- 8. Every open amount of one client, or of one of their jobs: the signed quote's deposit, each open invoice (what is left of it), and
-- a finished job's rest that has no invoice yet. Never a cancelled job.
create function app.client_owed(p_email text, p_job uuid default null) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with me as (select lower(btrim(coalesce(p_email, ''))) e),
  r as (
    select 'quote:' || q.number as key, 'quote' as kind, 'Deposit for ' || lower(app.services_of(q.id, q.service_type)) as title,
        case when q.chosen_date < (now() at time zone 'America/Toronto')::date then 'The day you picked has passed. Pick a new day on the quote.' else 'Quote ' || q.number end as note,
        greatest(q.deposit_cents - app.gift_on(q.number), 0) as cents, (q.expires_at at time zone 'America/Toronto')::date as due_on, q.view_token as token, q.job_id, q.site_id, q.number as ref, array[q.number] as refs, q.number as say
      from public.cleanguys_quotes q, me where lower(q.customer_email) = me.e and p_job is null and q.status = 'sent' and q.signed_at is not null and q.deposit_paid_at is null and q.expires_at > now()
    union all
    select 'invoice:' || i.number, 'invoice', app.services_of(j.quote_id, j.service_type), 'Invoice ' || i.number || ', job ' || j.job_number
        || case when app.invoice_left(i) < round(i.amount_cad * 100) then '. ' || app.money(round(i.amount_cad * 100)::bigint - app.invoice_left(i)) || ' of ' || app.money(round(i.amount_cad * 100)::bigint) || ' is paid' else '' end,
        app.invoice_left(i), i.due_date, i.view_token, j.id, j.site_id, i.number, array[i.number], j.job_number
      from public.cleanguys_invoices i join public.cleanguys_jobs j on j.id = i.job_id, me
     where lower(j.customer_email) = me.e and (p_job is null or j.id = p_job) and i.status not in ('paid', 'void') and j.status <> 'cancelled'
    union all
    select 'job:' || j.job_number, 'job', app.services_of(j.quote_id, j.service_type), 'Left to pay on job ' || j.job_number, app.job_to_invoice(j.id), null, null, j.id, j.site_id, j.job_number, array[j.job_number], j.job_number
      from public.cleanguys_jobs j, me where lower(j.customer_email) = me.e and (p_job is null or j.id = p_job) and j.status in ('completed', 'invoiced', 'paid') and j.redo_of is null)
  select coalesce(jsonb_agg(jsonb_build_object('key', r.key, 'kind', r.kind, 'title', r.title, 'note', r.note, 'cents', r.cents, 'due_on', r.due_on, 'overdue', coalesce(r.due_on < (now() at time zone 'America/Toronto')::date, false),
      'token', r.token, 'job_id', r.job_id, 'say', r.say, 'origin', (select app.wl_origin(s) from app.sub_site s where s.fleet_id = r.site_id), 'told', app.etransfer_told(r.refs),
      'checking', exists (select 1 from app.payment y join app.payment_request x on x.intent_id = y.intent_id where y.reference = r.ref and y.kind = 'charge' and y.status = 'pending' and x.status = 'open' and x.expires_at > now()))
    order by coalesce(r.due_on, (now() at time zone 'America/Toronto')::date), r.key), '[]'::jsonb) from r where r.cents > 0 $$;
-- Pay on a finished job with no invoice yet: the invoice is made now, for what is owed now, and its page takes the payment
create function app.job_pay_open(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs := app.client_job_of(p ->> 'email', (p ->> 'job_id')::uuid); v_token uuid;
begin
  if j.id is null then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  perform 1 from public.cleanguys_jobs where id = j.id for update;
  if j.status in ('completed', 'invoiced', 'paid') and app.job_to_invoice(j.id) > 0 then
    perform app.quiet(true); perform app.invoice_make(jsonb_build_object('job_id', j.id)); perform app.quiet(false);
  end if;
  select view_token into v_token from public.cleanguys_invoices where job_id = j.id and status not in ('paid', 'void') order by created_at desc limit 1;
  return jsonb_build_object('token', v_token);
end $$;
create function app.job_refunds_client(p_job uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(x order by x ->> 'at' desc), '[]'::jsonb) from (
    select jsonb_build_object('cents', r.amount_cents, 'done', true, 'at', r.created_at) x from app.payment r where r.reference = any (app.job_refs(p_job)) and r.kind = 'refund' and r.status in ('succeeded', 'pending')
    union all select jsonb_build_object('cents', a.amount_cents, 'done', false, 'at', a.created_at) from app.refund_ask a where a.job_id = p_job and (a.status = 'waiting' or a.status = 'approved' and a.refund_id is null)
    union all select jsonb_build_object('cents', app.job_hand_back(p_job), 'done', false, 'at', now()) where app.job_hand_back(p_job) > 0) z $$;
select pg_temp.patch_fn('app.client_account(jsonb)'::regprocedure, $old$    'rewards', (select$old$, $new$    'owed', (select app.client_owed(me.e) from me),
    'rewards', (select$new$);
select pg_temp.patch_fn('app.client_account(jsonb)'::regprocedure, $old$'due_date', i.due_date,
        'paid_at'$old$, $new$'due_date', i.due_date, 'left_cents', app.invoice_left(i),
        'paid_at'$new$);
select pg_temp.patch_fn('app.client_job(jsonb)'::regprocedure, $old$    'money', app.job_money_client(j.id),$old$, $new$    'money', app.job_money_client(j.id), 'owed', app.client_owed(j.customer_email, j.id), 'refunds', app.job_refunds_client(j.id),$new$);
select pg_temp.patch_fn('app.job_get(jsonb)'::regprocedure, $old$    'money', app.job_money(j.id),$old$, $new$    'money', app.job_money(j.id), 'owed', app.client_owed(j.customer_email, j.id), 'to_invoice_cents', app.job_to_invoice(j.id), 'hand_back_cents', app.job_hand_back(j.id),
    'not_emailed', not j.day_emailed or exists (select 1 from app.job_charge c where c.job_id = j.id and not c.emailed),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('summary', a.summary, 'at', a.at) order by a.id desc), '[]'::jsonb) from (select * from app.activity where url = '/staff/jobs/' || j.id order by id desc limit 20) a),$new$);

-- 9. A quote that is out: a saved change is its next version and goes out at once. What was agreed on other lines, the rewards
-- discount and a code that has since ended stay as they were.
select pg_temp.patch_fn('app.quote_recalc(uuid)'::regprocedure, $old$v_disc := coalesce((d ->> 'cents')::integer, 0); end if;$old$, $new$
    if d is null and q.status = 'sent' and q.discount_kind in ('code', 'birthday') then
      select jsonb_build_object('source', q.discount_kind, 'cents', least(v_sub + v_rush, coalesce(x.amount_cents, round((v_sub + v_rush)::bigint * x.percent_bps / 10000.0)::integer))) into d
        from (select amount_cents, percent_bps from app.promo_code where code = q.discount_code union all select z.amount_cents, z.percent_bps from app.game_claim g join app.game_prize z on z.key = g.prize_key where g.code = q.discount_code) x limit 1;
    end if;
    v_disc := coalesce((d ->> 'cents')::integer, 0); end if;$new$);
create or replace function app.quote_save(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare q public.cleanguys_quotes; w public.cleanguys_quotes; l jsonb; i integer := 0; v_unit integer; v_qty numeric; v_code text := nullif(upper(btrim(coalesce(p ->> 'code', ''))), ''); v_lines jsonb; v_tell boolean := app.tell_of(p);
begin
  select * into q from public.cleanguys_quotes where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  if q.status = 'accepted' then raise exception 'This quote is booked and cannot be changed here. Change the price on its job.' using errcode = 'P0001'; end if;
  if q.status not in ('pending', 'sent') then raise exception 'This quote is % and cannot be changed. Reopen it first.', q.status using errcode = 'P0001'; end if;
  w := q;
  v_lines := app.quote_row(q) -> 'lines';
  if jsonb_typeof(p -> 'lines') is distinct from 'array' or jsonb_array_length(p -> 'lines') = 0 then raise exception 'Add at least one line to the quote.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p -> 'lines') > 30 then raise exception 'A quote can have 30 lines at most.' using errcode = 'P0001'; end if;
  if v_code is not null and app.code_discount(v_code, 1000000, q.id) is null and not (q.status = 'sent' and v_code = q.discount_code) then raise exception 'That code is not valid, already used or ended.' using errcode = 'P0001'; end if;
  delete from app.quote_line where quote_id = q.id;
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    i := i + 1;
    v_unit := app.cents(l ->> 'unit');
    begin v_qty := coalesce(nullif(l ->> 'quantity', ''), '1')::numeric; exception when others then v_qty := null; end;
    if v_unit is null then raise exception 'Line %: enter the price in dollars.', i using errcode = 'P0001'; end if;
    if v_qty is null or v_qty <= 0 or v_qty > 10000 then raise exception 'Line %: enter a quantity above zero.', i using errcode = 'P0001'; end if;
    if length(btrim(coalesce(l ->> 'label', ''))) < 2 then raise exception 'Line %: say what the work is.', i using errcode = 'P0001'; end if;
    insert into app.quote_line (quote_id, position, kind, service_slug, label, quantity, unit_cents, total_cents)
    values (q.id, i, case when l ->> 'kind' = 'addon' then 'addon' else 'service' end, coalesce((select slug from app.service where position(lower(name) in lower(l ->> 'label')) > 0 order by sort limit 1), (select slug from app.service where slug = l ->> 'service_slug')),
            left(btrim(l ->> 'label'), 120), v_qty, v_unit, round(v_qty * v_unit)::integer);
  end loop;
  if nullif(btrim(coalesce(p ->> 'total', '')), '') is not null and app.cents(p ->> 'total') is null then raise exception 'Enter the hand-set price in dollars, or leave it empty.' using errcode = 'P0001'; end if;
  perform app.quiet(true);
  update public.cleanguys_quotes set rush = coalesce((p ->> 'rush')::boolean, false), discount_code = v_code, override_cents = case when nullif(btrim(coalesce(p ->> 'total', '')), '') is not null then app.cents(p ->> 'total') end,
    note = nullif(btrim(left(coalesce(p ->> 'note', ''), 1000)), ''), updated_at = now()
  where id = q.id;
  q := app.quote_recalc(q.id);
  perform app.quiet(false);
  if w.status = 'sent' then
    if q.total_cents <= 0 then raise exception 'This quote is with the client, so it needs a price.' using errcode = 'P0001'; end if;
    if q.total_cents <> w.total_cents or q.rush <> w.rush or q.note is distinct from w.note or q.discount_cents <> w.discount_cents
       or (select jsonb_agg(x - 'id') from jsonb_array_elements(app.quote_row(q) -> 'lines') x) is distinct from (select jsonb_agg(x - 'id') from jsonb_array_elements(v_lines) x) then
      -- an old link never takes an old amount
      update app.payment_request set status = 'canceled' where reference = q.number and status = 'open';
      perform set_config('app.quote_was', app.money(w.total_cents), true);
      perform app.quote_send(jsonb_build_object('id', q.id, 'tell', v_tell));
      perform set_config('app.quote_was', '', true);
    end if;
    select * into q from public.cleanguys_quotes where id = q.id;
  end if;
  perform app.live_bump(array['quotes', 'leads']);
  return app.quote_row(q);
end $$;
select pg_temp.patch_fn('app.quote_send(jsonb)'::regprocedure, $old$  update public.cleanguys_quotes set status = 'sent',$old$, $new$  -- the first sending always reaches the client
  perform app.quiet(q.status = 'sent' and not app.tell_of(p));
  update app.todo set done_at = now(), closed_by = 'rule' where source = 'quote_again:' || q.id and done_at is null;
  update public.cleanguys_quotes set status = 'sent', emailed = q.status <> 'sent' or app.tell_of(p),$new$);
select pg_temp.patch_fn('app.quote_send(jsonb)'::regprocedure, $old$' sent for ' || app.money(q.total_cents), '/staff/quotes/' || q.id);$old$, $new$case when coalesce(current_setting('app.quote_was', true), '') <> '' then ' changed from ' || current_setting('app.quote_was', true) || ' to ' else ' sent for ' end || app.money(q.total_cents) || case when q.emailed then '' else ' (not emailed)' end, '/staff/quotes/' || q.id);
  perform app.quiet(false);$new$);
select pg_temp.patch_fn('app.quote_notice()'::regprocedure, $old$or old.quoted_amount_cad is distinct from new.quoted_amount_cad)$old$, $new$or old.quoted_amount_cad is distinct from new.quoted_amount_cad or old.sent_at is distinct from new.sent_at)$new$);
select pg_temp.patch_fn('app.quote_notice()'::regprocedure, $old$'rush', new.rush)$old$, $new$'rush', new.rush, 'note', new.note, 'was', nullif(current_setting('app.quote_was', true), ''))$new$);
select pg_temp.patch_fn('app.quote_get(jsonb)'::regprocedure, $old$  select app.quote_row(q) || jsonb_build_object($old$, $new$  select app.quote_row(q) || jsonb_build_object('emailed', q.emailed, $new$);
-- the job of a quote whose picked day has passed is booked without a day, and no email names that day
select pg_temp.patch_fn('app.quote_book(uuid)'::regprocedure, $old$          coalesce(q.chosen_date, q.preferred_date), q.notes, q.id)$old$, $new$          (select d from unnest(array[q.chosen_date, q.preferred_date]) with ordinality x(d, n) where d >= (now() at time zone 'America/Toronto')::date order by n limit 1), q.notes, q.id)$new$);
select pg_temp.patch_fn('app.quote_book(uuid)'::regprocedure, $old$  update public.cleanguys_quotes set status = 'accepted',$old$, $new$  update app.todo set done_at = now(), closed_by = 'rule' where source = 'quote_again:' || q.id and done_at is null;
  update public.cleanguys_quotes set status = 'accepted',$new$);

-- 10. A closed quote asked for again in one tap, and a new day for a signed quote whose day has passed.
create function app.quote_again(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare q public.cleanguys_quotes := app.quote_by_token(p ->> 'token');
begin
  if q.id is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  perform 1 from public.cleanguys_quotes where id = q.id for update;
  if q.status not in ('expired', 'withdrawn', 'declined') then raise exception 'This quote is not closed. Load the page again.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.todo where source = 'quote_again:' || q.id and done_at is null) then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
    values ('Send a fresh quote for ' || q.number, coalesce(q.customer_name, q.customer_email) || ' asked for it again. It was ' || app.money(q.total_cents) || '. Reopen the quote, check the price and send it.', 1, 'quote_again:' || q.id, 'quote_again', 'sales',
            now() + interval '1 day', (now() at time zone 'America/Toronto')::date + 1, '/staff/quotes/' || q.id);
    perform app.live_bump(array['todos', 'quotes']);
  end if;
  return jsonb_build_object('ok', true);
end $$;
create function app.quote_day(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare q public.cleanguys_quotes := app.quote_by_token(p ->> 'token'); v_date date; v_min date := (now() at time zone 'America/Toronto')::date + app.setting_int('quote_min_days_ahead', 2);
begin
  if q.id is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  if q.status <> 'sent' or q.signed_at is null or q.expires_at <= now() then raise exception 'This quote is not waiting for its deposit. Load the page again.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_date := (p ->> 'date')::date; end if;
  if v_date is null or v_date < v_min then raise exception 'Choose a date from % on. For something sooner, call us.', to_char(v_min, 'FMMonth FMDD') using errcode = 'P0001'; end if;
  if v_date > (now() at time zone 'America/Toronto')::date + 365 then raise exception 'Choose a date within the next year.' using errcode = 'P0001'; end if;
  update public.cleanguys_quotes set chosen_date = v_date, updated_at = now() where id = q.id;
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.deposit_begin(jsonb)'::regprocedure, $old$  if q.deposit_cents <= 0 then$old$, $new$  if q.chosen_date < (now() at time zone 'America/Toronto')::date then raise exception 'The day you picked has passed. Pick a new day first, then pay the deposit.' using errcode = 'P0001'; end if;
  if q.deposit_cents <= 0 then$new$);
select pg_temp.patch_fn('app.quote_view(jsonb)'::regprocedure, $old$    'needs_deposit',$old$, $new$    'asked_again', exists (select 1 from app.todo where source = 'quote_again:' || q.id and done_at is null), 'day_passed', q.status = 'sent' and q.signed_at is not null and coalesce(q.chosen_date < (now() at time zone 'America/Toronto')::date, false),
    'told', app.etransfer_told(array[q.number]),
    'needs_deposit',$new$);

-- 11. The day saved without an email, and one button that sends what was not sent.
select pg_temp.patch_fn('app.job_schedule(jsonb)'::regprocedure, $old$  update public.cleanguys_jobs set fleet_id = v_fleet, scheduled_date = v_date,$old$, $new$  perform app.quiet(not app.tell_of(p));
  update public.cleanguys_jobs set day_emailed = app.tell_of(p), fleet_id = v_fleet, scheduled_date = v_date,$new$);
select pg_temp.patch_fn('app.job_schedule(jsonb)'::regprocedure, $old$  update app.job_offer set status = 'withdrawn'$old$, $new$  perform app.quiet(false);
  update app.job_offer set status = 'withdrawn'$new$);
select pg_temp.patch_fn('app.job_schedule(jsonb)'::regprocedure, $old$ || ')' else '' end, '/staff/jobs/' || j.id);$old$, $new$ || ')' else '' end || case when app.tell_of(p) then '' else ' (not emailed)' end, '/staff/jobs/' || j.id);$new$);
create function app.job_tell(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; v_ids uuid[];
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  select array_agg(id order by created_at, id) into v_ids from app.job_charge where job_id = j.id and not emailed;
  if v_ids is null and j.day_emailed then raise exception 'The client already has every change of this job.' using errcode = 'P0001'; end if;
  if j.status = 'cancelled' then raise exception 'This job is cancelled.' using errcode = 'P0001'; end if;
  if v_ids is not null then perform app.job_price_tell(j.id, v_ids); update app.job_charge set emailed = true where id = any (v_ids); end if;
  if not j.day_emailed then
    if j.scheduled_date >= (now() at time zone 'America/Toronto')::date and j.status in ('scheduled', 'assigned') then
      perform app.notify('client_job_scheduled', j.customer_email, app.job_notice_vars(j), 'client_job_scheduled:' || j.id || ':' || now());
    end if;
    update public.cleanguys_jobs set day_emailed = true where id = j.id;
  end if;
  insert into app.activity (kind, summary, url) values ('job', 'Changes of ' || j.job_number || ' emailed to the client', '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

-- 12. The doors
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'deposit_begin' then return app.deposit_begin(p);$old$, $new$    when 'deposit_begin' then return app.deposit_begin(p);
    when 'quote_again' then return app.quote_again(p);
    when 'quote_day' then return app.quote_day(p);
    when 'job_pay_open' then return app.job_pay_open(p);
    when 'etransfer_sent' then return app.etransfer_sent(p);$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:job_charge_add' then$old$, $new$    when 'staff_do:job_tell' then perform app.require_role('dispatch', 'finance'); return app.job_tell(p);
    when 'staff_do:refund_hand_done' then perform app.require_role('finance'); return app.refund_hand_done(p);
    when 'staff_do:job_charge_add' then$new$);
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('quiet', 'tell_of', 'invoice_left', 'payreq_due', 'job_going_back', 'job_to_invoice', 'job_credit', 'job_credit_sync', 'job_hand_back',
    'refund_hand_done', 'job_price_follow', 'job_price_vars', 'job_price_tell', 'etransfer_told', 'etransfer_arrived', 'etransfer_sent', 'client_owed', 'job_pay_open', 'job_refunds_client', 'quote_again', 'quote_day', 'job_tell') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.notification_catalogue set label = 'The price of your job changed', trigger = 'Staff add a charge or added hours, or take something off the price.' where code = 'client_extra_charge';

update app.schema_marker set version = 159, applied_at = now();
