-- 0101 REQ-050: the payout job of kit 0.50 and later asks the database which approved payouts fit the wallet
-- (kit_payout_awx_fit), so this goes out in one deploy with the kit bump. The kit's sql/airwallex-payout-proven.sql.tmpl as it is,
-- then the two CleanGuys parts: the entry in public.server, and no direct grant to the server role (0059).

-- What the first real payouts of the reference platform taught (kit 0.50.0, REQ-112). Apply right after
-- airwallex-payout-guards.sql.tmpl in a new business; a business that already has payouts takes this as its next migration.
--   1. app.payout_awx_fit(p): the server job tells the money in the wallet and gets back the payouts that fit, in the order
--      given (oldest approval first). One large payout never holds up the small ones, nothing is sent into an empty wallet,
--      what does not fit stays approved for the next run, and the Admins get one To do a day that closes itself.
--   2. An approved payout whose payment was refunded or is disputed raised no word to anyone: now one To do.
--   3. A payout To do closes itself once the payout is paid, held, canceled or reversed, and a released payout gets a new one.
--   4. A transfer that failed at Airwallex is sent again under a new request id (the old one only finds the failed transfer),
--      and a payout that was ever tried is looked up at Airwallex before a transfer is made, also after a hold and a release.
--   5. A payout that was tried is never asked for by hand while Airwallex may hold it, and one that hangs is told (payout_awx_watch).
-- Money still moves only for a payout an Admin approved.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- A payout the claim will refuse (its payment was refunded or is disputed, its bank account is not the verified current one, a
-- hand payment To do is open): it is passed on, so the claim says why, but it reserves no money.
create function app.payout_awx_refused(p_id uuid) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from app.payout o where o.id = p_id and (
       exists (select 1 from app.payment s where s.id = o.source_payment and (s.disputed or s.status <> 'succeeded' or s.refunded_cents >= s.captured_cents))
    or not exists (select 1 from app.payout_bank b where b.id = o.bank_id and b.is_current and b.verified_at is not null)
    or exists (select 1 from app.todo t where t.source = 'payout:' || o.id::text and t.done_at is null)))
$$;

-- p: {ids: [the due payouts in order], available_cents}. No ids: nothing waits, so an open wallet To do is over.
create function app.payout_awx_fit(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  r record;
  v_left bigint := greatest((p ->> 'available_cents')::bigint, 0);
  v_send uuid[] := '{}';
  v_n integer := 0;
  v_wait bigint := 0;
  v_title text;
begin
  if jsonb_array_length(coalesce(p -> 'ids', '[]')) > 0 and p ->> 'available_cents' is null then raise exception 'No wallet amount' using errcode = '22023'; end if;
  for r in select o.id, o.amount_cents, o.request_id from jsonb_array_elements_text(coalesce(p -> 'ids', '[]')) with ordinality x (id, n)
             join app.payout o on o.id = x.id::uuid order by x.n loop
    if app.payout_awx_refused(r.id) then v_send := v_send || r.id; continue; end if;
    -- one that was tried before may already be at Airwallex: it always goes on, so its answer is looked up
    if r.amount_cents <= v_left or r.request_id is not null then
      v_send := v_send || r.id; v_left := greatest(v_left - r.amount_cents, 0);
    else
      v_n := v_n + 1; v_wait := v_wait + r.amount_cents;
    end if;
  end loop;
  if v_n = 0 then
    update app.todo set done_at = now() where source = 'payout_wallet' and done_at is null;
  else
    v_title := format('Add $%s CAD to the Airwallex wallet: %s approved payout%s wait%s. Then %s by %s.', to_char((v_wait - v_left) / 100.0, 'FM999999990.00'), v_n,
      case when v_n = 1 then '' else 's' end, case when v_n = 1 then 's' else '' end, case when v_n = 1 then 'it goes' else 'they go' end, case when v_n = 1 then 'itself' else 'themselves' end);
    update app.todo set title = v_title where source = 'payout_wallet' and done_at is null and title <> v_title;
    if not exists (select 1 from app.todo t where t.source = 'payout_wallet' and (t.done_at is null or t.created_at > now() - interval '1 day')) then
      insert into app.todo (title, due, priority, source) values (v_title, current_date, 1, 'payout_wallet');
    end if;
  end if;
  return jsonb_build_object('send', to_jsonb(v_send), 'waiting', v_n, 'waiting_cents', v_wait);
end $$;

create function app.payout_awx_blocked(p_id uuid) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  insert into app.todo (title, due, priority, source)
  select format('The approved payout for %s is not sent: the payment behind it was refunded or is disputed. Hold it or cancel it on Payouts.', o.reference), current_date, 1, 'payout_failed:' || o.id::text || ':payment'
    from app.payout o where o.id = p_id and not exists (select 1 from app.todo t where t.source = 'payout_failed:' || p_id::text || ':payment')
$$;
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure,
  $old$    return jsonb_build_object('ok', false, 'reason', 'The payment behind it$old$,
  $new$    perform app.payout_awx_blocked(r.id);
    return jsonb_build_object('ok', false, 'reason', 'The payment behind it$new$);

-- What nobody would hear about otherwise. One To do a payout at a time, closed by app.payout_todos_over.
--   tried, answer lost, and no way through Airwallex now (switched off, no verified account): Airwallex may hold the transfer,
--     so it is never asked for by hand;
--   a run that died on the last try, or before the switch went off, leaves 'sending': after an hour it is failed;
--   sent, and Airwallex did not approve the transfer, or has not paid it in ten days.
create function app.payout_awx_watch() returns integer language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_n integer; v_on boolean := (select on_ from app.payout_switch);
begin
  update app.payout set status = 'failed', claimed_at = null, updated_at = now(), error = coalesce(error, 'The run stopped before Airwallex answered')
   where status = 'sending' and request_id is not null and transfer_id is null and claimed_at < now() - interval '1 hour' and (attempts >= 5 or not v_on or approved_at is null);
  insert into app.todo (title, due, priority, source)
  select format(case when o.status = 'sent' then 'The payout for %s was sent but is not paid. Look at the transfer in Airwallex before anything is sent again.'
      else 'The payout for %s was tried and Airwallex may hold it. Do not pay it by hand: release and approve it with Airwallex payouts on, and the first try is looked up. Or cancel it after a look in Airwallex.' end, o.reference),
      current_date, 1, 'payout_failed:' || o.id::text || case when o.status = 'sent' then ':unpaid' else ':unsure' end
    from app.payout o
   where o.request_id is not null
     and ((o.transfer_id is null and o.eligible_at <= now() and (o.status = 'failed' or (o.status = 'pending' and not (v_on and app.payout_bank_of(o.party_id) is not null))))
       or (o.status = 'sent' and o.transfer_id not like 'manual:%' and o.awx_status is distinct from 'PAID' and o.sent_at > now() - interval '60 days'
         and (o.sent_at < now() - interval '10 days' or o.awx_status in ('APPROVAL_REJECTED', 'APPROVAL_BLOCKED', 'APPROVAL_RECALLED'))))
     and not exists (select 1 from app.todo t where t.source like 'payout_failed:' || o.id::text || ':%' and (t.done_at is null or t.done_at > now() - interval '1 day'));
  get diagnostics v_n = row_count;
  return v_n;
end $$;
-- a sent payout that is not paid yet is looked up for 60 days; a paid one for 10, for a bank that sends it back
select pg_temp.patch_fn('app.payout_awx_due()'::regprocedure, $old$and o.sent_at > now() - interval '10 days'$old$,
  $new$and o.sent_at > now() - case when o.awx_status = 'PAID' then interval '10 days' else interval '60 days' end$new$);

-- A closed approval To do never stands in the way of the next one (held and released, or the approval taken off). A failed payout
-- has its own To do and cannot be approved before it is released. One that was tried is never asked for by hand.
select pg_temp.patch_fn('app.payouts_manual_todos(integer)'::regprocedure,
  $old$t.source in ('payout:' || o.id::text, 'payout_approve:' || o.id::text))$old$,
  $new$t.source = 'payout:' || o.id::text or (t.source = 'payout_approve:' || o.id::text and t.done_at is null))
       and not (v_awx and app.payout_bank_of(o.party_id) is not null and o.status = 'failed')
       and not (o.request_id is not null and not (v_awx and app.payout_bank_of(o.party_id) is not null))$new$);
select pg_temp.patch_fn('app.payouts_manual_todos(integer)'::regprocedure, $old$return v_n;$old$, $new$return v_n + app.payout_awx_watch();$new$);

alter table app.payout add column awx_gen integer not null default 0;   -- raised when a transfer failed: part of the next request id
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure,
  $old$request_id = coalesce(request_id, 'payout_' || replace(id::text, '-', ''))$old$,
  $new$request_id = coalesce(request_id, 'payout_' || replace(id::text, '-', '') || case when awx_gen > 0 then '_' || awx_gen else '' end)$new$);
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure, $old$declare r app.payout; b app.payout_bank;$old$, $new$declare r app.payout; b app.payout_bank; v_tried boolean;$new$);
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure,
  $old$  update app.payout set status = 'sending', claimed_at = now()$old$, $new$  v_tried := r.request_id is not null;
  update app.payout set status = 'sending', claimed_at = now()$new$);
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure, $old$'recover', r.attempts > 1$old$, $new$'recover', v_tried$new$);
-- a first try refused for good made no transfer: the next claim starts clean
select pg_temp.patch_fn('app.payout_awx_result(uuid, jsonb)'::regprocedure,
  $old$set status = 'failed', error = v_err, claimed_at = null$old$, $new$set status = 'failed', request_id = null, error = v_err, claimed_at = null$new$);
select pg_temp.patch_fn('app.payout_awx_result(uuid, jsonb)'::regprocedure,
  $old$transfer_id = null, request_id = null, attempts = 0$old$, $new$transfer_id = null, request_id = null, awx_gen = awx_gen + 1, attempts = 0$new$);

create function app.payout_todos_close(p_id uuid) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  update app.todo set done_at = now() where done_at is null and (source = 'payout_approve:' || p_id::text or source like 'payout_failed:' || p_id::text || ':%')
$$;
create function app.payout_todos_over() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  perform app.payout_todos_close(new.id);
  return new;
end $$;
create trigger payout_todos_over after update of status, awx_status, transfer_id on app.payout for each row
  when (new.status in ('held', 'canceled', 'reversed') or (new.status = 'sent' and (new.awx_status = 'PAID' or new.transfer_id like 'manual:%'))) execute function app.payout_todos_over();

-- ------------------------------------------------------------ CleanGuys
revoke all on function app.payout_awx_fit(jsonb), app.payout_awx_refused(uuid), app.payout_awx_watch(), app.payout_awx_blocked(uuid), app.payout_todos_close(uuid), app.payout_todos_over() from public, anon, authenticated, service_role;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'kit_payout_awx_due' then$old$, $new$    when 'kit_payout_awx_fit' then return app.payout_awx_fit(p -> 'p');
    when 'kit_payout_awx_due' then$new$);

update app.schema_marker set version = 101, applied_at = now();
