-- 0227_amount_comma: an amount typed as 12,50 is $12.50, not $1,250 (platform REQ-120). See docs/changes/0227_amount_comma.md.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

-- a comma with one or two digits after it at the end is the point of a phone that writes 12,50; any other comma parts the thousands
select pg_temp.patch_fn('app.cents(text)'::regprocedure, $o$  begin v := replace(replace(btrim(coalesce(p, '')), '$', ''), ',', '')::numeric;$o$,
  $n$  begin v := replace(regexp_replace(regexp_replace(coalesce(p, ''), '[$[:space:]]', '', 'g'), '^(\d+),(\d{1,2})$', '\1.\2'), ',', '')::numeric;$n$);

update app.schema_marker set version = 227, applied_at = now();
