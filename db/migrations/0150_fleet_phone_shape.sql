-- 0150 A crew company's phone number is stored in one shape, also when it is saved on the account page (REQ-120). A number the
-- rule does not know stays as it was typed.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.fleet_app(jsonb)'::regprocedure, $o$v_phone := left(btrim(coalesce(p ->> 'phone', '')), 40);$o$,
  $n$v_phone := coalesce(app.phone_e164(p ->> 'phone'), left(btrim(coalesce(p ->> 'phone', '')), 40));$n$);

update app.schema_marker set version = 150, applied_at = now();
