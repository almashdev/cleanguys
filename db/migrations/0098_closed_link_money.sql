-- 0098 Money taken on a card link that had already closed is recorded. Pressing Pay again, or a new price, closes the older link; a
-- client who finishes in the older card form paid with nothing on the books but a line in the unlinked list. It is now
-- recorded like any payment, and Finance hears about it.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.payreq_settle(uuid, jsonb)'::regprocedure, $o$  if r.status <> 'open' then return$o$,
  $n$  if r.status in ('canceled', 'expired') and r.kind = 'charge' and p_intent ->> 'status' = 'succeeded' then
    r.intent_id := coalesce(r.intent_id, p_intent ->> 'id');
  elsif r.status <> 'open' then return$n$);
-- A tip whose link had closed was voided: the tip that was paid all the same counts.
select pg_temp.patch_fn('app.tip_payreq()'::regprocedure, $o$where payment_request_id = new.id and status = 'pending';
  elsif$o$, $n$where payment_request_id = new.id and status in ('pending', 'void');
  elsif$n$);
update app.schema_marker set version = 98, applied_at = now();
