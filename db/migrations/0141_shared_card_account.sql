-- 0141 REQ-012: a dispute of a payment this site does not know is ignored.
-- The Airwallex account is shared, so every site on it hears of every dispute. A dispute already on record is still
-- followed to its end, also when a later message names no payment.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.dispute_event(jsonb)'::regprocedure, $old$  insert into app.payment_dispute ($old$,
  $new$  if v_payment is null and not exists (select 1 from app.payment_dispute where dispute_id = p ->> 'dispute_id') then return; end if;
  insert into app.payment_dispute ($new$);
-- the ledger's card account names no company
update app.ledger_account set name = 'Card processor balance' where code = '1000' and name = 'Stripe balance';
update app.schema_marker set version = 141, applied_at = now();
