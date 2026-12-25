-- 0119 A thing that is closed takes no money. 0098 lets go of a card on a closed link; here the links themselves close with
-- what they were for: a void or paid invoice, a quote that was declined, expired, withdrawn or priced again, a cancelled job
-- and a tip that was replaced. The settle and book functions refuse the same states as a second guard, and money that
-- arrives all the same is never booked on old facts: Finance gets one to-do and a way to match it or mark it given back.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ one rule: what may still be paid
create function app.payreq_payable(p_reference text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case
    when p_reference like 'CG-T-%' then exists (select 1 from app.tip t join public.cleanguys_jobs j on j.id = t.job_id where t.number = p_reference and t.status = 'pending' and j.status <> 'cancelled')
    when exists (select 1 from public.cleanguys_quotes where number = p_reference) then exists (
      select 1 from public.cleanguys_quotes q left join public.cleanguys_jobs j on j.id = q.job_id
       where q.number = p_reference and q.status in ('sent', 'accepted') and q.deposit_paid_at is null and coalesce(j.status, '') <> 'cancelled'
         and not exists (select 1 from public.cleanguys_invoices i where i.job_id = q.job_id and i.status <> 'void'))
    when exists (select 1 from public.cleanguys_invoices where number = p_reference) then exists (
      select 1 from public.cleanguys_invoices i left join public.cleanguys_jobs j on j.id = i.job_id
       where i.number = p_reference and i.status not in ('paid', 'void') and coalesce(j.status, '') <> 'cancelled')
    else not exists (select 1 from public.cleanguys_jobs where job_number = p_reference and status = 'cancelled') end $$;

create function app.payreq_close(p_references text[]) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  update app.payment_request set status = 'canceled' where reference = any (p_references) and status = 'open' $$;

-- the same order of locks as a cancellation or a void (job, quote, invoice, then the link), so the two never wait on each other
create function app.payreq_lock(p_reference text) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform 1 from public.cleanguys_jobs where id in (select job_id from public.cleanguys_quotes where number = p_reference union all select job_id from public.cleanguys_invoices where number = p_reference) order by id for update;
  perform 1 from public.cleanguys_quotes where number = p_reference for update;
  perform 1 from public.cleanguys_invoices where number = p_reference for update;
end $$;

-- one to-do for one link, whoever reports it first (the pay page or the processor's event)
create function app.closed_link_todo(r app.payment_request, p_cents bigint) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if exists (select 1 from app.todo where kind = 'closed_link_paid' and detail like '%(link ' || left(r.id::text, 8) || ')') then return; end if;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
  values ('Check ' || r.reference || ': ' || app.money(coalesce(p_cents, r.amount_cents)) || ' was charged on a payment link that had closed',
    'Nothing was booked with it. On the Payments page, match it to a job, or refund it at the card processor and mark it given back. (link ' || left(r.id::text, 8) || ')',
    1, 'payment', 'closed_link_paid', 'finance', now() + interval '4 hours', (now() at time zone 'America/Toronto')::date, '/staff/payments');
  perform app.live_bump(array['todos']);
end $$;

-- ------------------------------------------------------------------ the links close with what they were for
create function app.invoice_links_close() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    -- the balance is on this invoice now: an unfinished deposit or an older invoice's link would be paid on top of it
    if new.job_id is not null then perform app.payreq_close(array_remove(app.job_refs(new.job_id), new.number)); end if;
  elsif new.status in ('void', 'paid') and new.status is distinct from old.status or new.amount_cad is distinct from old.amount_cad then
    perform app.payreq_close(array[new.number]);
  end if;
  return new;
end $$;
create trigger invoice_links_close after insert or update of status, amount_cad on public.cleanguys_invoices for each row execute function app.invoice_links_close();

create function app.invoice_paid_stays() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if old.status = 'paid' and new.status is distinct from 'paid' then raise exception 'Invoice % is paid and stays paid. To give money back, use Refund on the job.', old.number using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger invoice_paid_stays before update of status on public.cleanguys_invoices for each row execute function app.invoice_paid_stays();

create function app.quote_links_close() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.status is distinct from old.status and new.status not in ('sent', 'accepted') or new.deposit_cents is distinct from old.deposit_cents then
    perform app.payreq_close(array[new.number]);
  end if;
  return new;
end $$;
create trigger quote_links_close after update of status, deposit_cents on public.cleanguys_quotes for each row execute function app.quote_links_close();

-- a signature is for the price that was shown: a new total asks for a new one, and the unsigned page with the old price closes
create function app.quote_price_unsigns() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.total_cents is distinct from old.total_cents and new.job_id is null then
    update app.sign_request set status = 'void', closed_at = now(), closed_reason = 'the price changed' where id = old.sign_request_id and status = 'open';
    new.sign_request_id := null;
    if new.signed_at is not distinct from old.signed_at then new.signed_at := null; end if;
  end if;
  return new;
end $$;
create trigger quote_price_unsigns before update of total_cents on public.cleanguys_quotes for each row execute function app.quote_price_unsigns();

create function app.job_links_close() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    perform app.payreq_close(app.job_refs(new.id) || coalesce((select array_agg(number) from app.tip where job_id = new.id and status = 'pending'), '{}'));
  end if;
  return new;
end $$;
create trigger job_links_close after update of status on public.cleanguys_jobs for each row execute function app.job_links_close();

create function app.tip_link_close() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.status = 'void' and old.status = 'pending' and new.payment_request_id is not null then
    update app.payment_request set status = 'canceled' where id = new.payment_request_id and status = 'open';
  end if;
  return new;
end $$;
create trigger tip_link_close after update of status on app.tip for each row execute function app.tip_link_close();

-- ------------------------------------------------------------------ the second guard, where money lands
select pg_temp.patch_fn('app.payreq_settle(uuid, jsonb)'::regprocedure, $old$  select * into r from app.payment_request where id = p_id for update;$old$,
  $new$  perform app.payreq_lock((select reference from app.payment_request where id = p_id));
  select * into r from app.payment_request where id = p_id for update;$new$);
select pg_temp.patch_fn('app.payreq_settle(uuid, jsonb)'::regprocedure, $old$  if r.status in ('canceled', 'expired') and r.kind = 'charge' and p_intent ->> 'status' = 'succeeded' then
    insert into app.todo (title, priority, source, kind, role, url)
    select v.title, 1, 'payment', 'closed_link_paid', 'finance', '/staff/payments'
    from (select 'Check ' || r.reference || ': a card was charged on a payment link that had closed. Match it or give it back' as title) v
    where not exists (select 1 from app.todo t where t.kind = 'closed_link_paid' and t.title = v.title and t.done_at is null);
  end if;$old$,
  $new$  if r.status = 'open' and r.kind = 'charge' and not app.payreq_payable(r.reference) then
    update app.payment_request set status = 'canceled' where id = p_id returning * into r;
  end if;
  if r.kind = 'charge' and p_intent ->> 'status' = 'succeeded' and (r.status in ('canceled', 'expired') or r.status = 'open'
      and (r.intent_id is distinct from p_intent ->> 'id' or coalesce((p_intent ->> 'amount')::bigint, -1) <> r.amount_cents)) then
    perform app.closed_link_todo(r, (p_intent ->> 'amount')::bigint);
  end if;$new$);

-- the processor's event can find a payment that was still on its way when its link closed
select pg_temp.patch_fn('app.payment_intent_event(jsonb)'::regprocedure, $old$declare v_row app.payment;$old$, $new$declare v_row app.payment; r app.payment_request;$new$);
select pg_temp.patch_fn('app.payment_intent_event(jsonb)'::regprocedure, $old$  if found then
    perform app.payment_record($old$, $new$  if found then
    if v_row.kind = 'charge' and p ->> 'status' = 'succeeded' then
      perform app.payreq_lock(v_row.reference);
      update app.payment_request set status = 'canceled' where intent_id = p ->> 'id' and status = 'open' and not app.payreq_payable(reference);
      select * into r from app.payment_request where intent_id = p ->> 'id' and status in ('canceled', 'expired') order by created_at desc limit 1;
      if r.id is not null then perform app.closed_link_todo(r, (p ->> 'amount')::bigint); end if;
    end if;
    perform app.payment_record($new$);

select pg_temp.patch_fn('app.payreq_paid()'::regprocedure, $old$new.kind = 'charge' then
    select * into q$old$, $new$new.kind = 'charge' then
    if not app.payreq_payable(new.reference) then perform app.closed_link_todo(new, new.amount_cents); return new; end if;
    select * into q$new$);
select pg_temp.patch_fn('app.invoice_settle(text)'::regprocedure, $old$i.status = 'paid' then return$old$, $new$i.status in ('paid', 'void') then return$new$);
select pg_temp.patch_fn('app.quote_book(uuid)'::regprocedure, $old$return j; end if;
  if q.discount_kind$old$, $new$return j; end if;
  if q.status in ('declined', 'expired', 'withdrawn') then raise exception 'This quote is % and cannot be booked. Reopen it first.', q.status using errcode = 'P0001'; end if;
  if q.discount_kind$new$);
-- a payment by hand lowers what is owed: an open card link still asks for the old amount
select pg_temp.patch_fn('app.payment_manual(jsonb)'::regprocedure, $old$if i.id is not null then perform app.invoice_settle(i.number);$old$,
  $new$if i.id is not null then perform app.payreq_close(array[i.number]); perform app.invoice_settle(i.number);$new$);

-- ------------------------------------------------------------------ a deposit started before the last minute may finish
-- The deposit link lives two hours at most. While one is open with the card form loaded, the quote waits for it instead of
-- expiring under the client's hands; when it closes unpaid, the next hourly run expires the quote.
create function app.deposit_started(p_number text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from app.payment_request where reference = p_number and status = 'open' and intent_id is not null and expires_at > now()) $$;
select pg_temp.patch_fn('app.quote_expire(uuid)'::regprocedure, $old$deposit_paid_at is null returning$old$, $new$deposit_paid_at is null and not app.deposit_started(number) returning$new$);
select pg_temp.patch_fn('app.job_quote_followups()'::regprocedure, $old$deposit_paid_at is null for update$old$, $new$deposit_paid_at is null and not app.deposit_started(number) for update$new$);

-- ------------------------------------------------------------------ Finance matches it or marks it given back
create function app.payment_match(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_ref text := upper(btrim(coalesce(p ->> 'reference', ''))); j public.cleanguys_jobs; i public.cleanguys_invoices; r app.payment_request; v_back boolean := coalesce((p ->> 'given_back')::boolean, false); u app.payment_unlinked;
begin
  select * into u from app.payment_unlinked where intent_id = p ->> 'intent_id' and resolution is null for update;
  if not found then raise exception 'This payment was already dealt with.' using errcode = 'P0001'; end if;
  if not v_back then
    if v_ref = '' then raise exception 'Enter the job, invoice or quote number this money is for.' using errcode = 'P0001'; end if;
    if u.status <> 'succeeded' then raise exception 'This card was only held, not charged. Let it go at the card processor and mark it given back.' using errcode = 'P0001'; end if;
    select x.* into j from public.cleanguys_jobs x where x.id = coalesce((select id from public.cleanguys_jobs where job_number = v_ref), (select job_id from public.cleanguys_quotes where number = v_ref), (select job_id from public.cleanguys_invoices where number = v_ref));
    if j.id is null then raise exception 'No job has the number %. A quote needs to be booked before money can be matched to it.', v_ref using errcode = 'P0001'; end if;
    -- the open invoice of the job takes it, so the balance and the invoice always agree
    select * into i from public.cleanguys_invoices where job_id = j.id and status not in ('paid', 'void') order by created_at desc limit 1;
    v_ref := coalesce(i.number, j.job_number);
  end if;
  perform app.payment_unlinked_resolve(app.actor(), u.intent_id, case when v_back then null else v_ref end, case when v_back then null else j.customer_id end);
  if i.id is not null then perform app.payreq_close(array[i.number]); perform app.invoice_settle(i.number); end if;
  for r in select * from app.payment_request where intent_id = u.intent_id loop
    update app.todo set done_at = now(), closed_by = 'rule' where kind = 'closed_link_paid' and done_at is null and detail like '%(link ' || left(r.id::text, 8) || ')';
  end loop;
  insert into app.activity (kind, summary, url) values ('payment', app.money(u.amount_cents) || case when v_back then ' marked as given back' else ' matched to ' || v_ref end, coalesce('/staff/jobs/' || j.id, '/staff/payments'));
  perform app.live_bump(array['jobs', 'todos', 'activity']);
  return jsonb_build_object('ok', true, 'job_id', j.id, 'reference', v_ref);
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:refund_ask' then$old$, $new$    when 'staff_do:payment_match' then perform app.require_role('finance'); return app.payment_match(p);
    when 'staff_do:refund_ask' then$new$);

do $$
declare f text;
begin
  foreach f in array array['payreq_payable(text)', 'payreq_close(text[])', 'payreq_lock(text)', 'closed_link_todo(app.payment_request, bigint)', 'invoice_links_close()', 'invoice_paid_stays()', 'quote_links_close()',
    'quote_price_unsigns()', 'job_links_close()', 'tip_link_close()', 'deposit_started(text)', 'payment_match(jsonb)'] loop
    execute 'revoke all on function app.' || f || ' from public, anon, authenticated';
  end loop;
end $$;

-- links open right now for something already closed
update app.payment_request set status = 'canceled' where status = 'open' and kind = 'charge' and not app.payreq_payable(reference);
update app.schema_marker set version = 119, applied_at = now();
