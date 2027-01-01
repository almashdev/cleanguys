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

-- the same rule as amountText of the kit: a comma with three digits after it parts the thousands, any other single comma is the
-- point of a phone that writes 12,50, and in 1.250,00 the comma is the point because it comes last
select pg_temp.patch_fn('app.cents(text)'::regprocedure, $o$  begin v := replace(replace(btrim(coalesce(p, '')), '$', ''), ',', '')::numeric;$o$,
  $n$  begin v := (select case when x.t ~ '\.[^.]*,[^.,]*$' then replace(replace(x.t, '.', ''), ',', '.')
      when x.t ~ '^[^,.]*,[^,.]*$' and x.t !~ '^[1-9]\d{0,2},\d{3}$' then replace(x.t, ',', '.')
      else replace(x.t, ',', '') end
    from (select regexp_replace(coalesce(p, ''), '[$[:space:]]', '', 'g') as t) x)::numeric;$n$);

update app.schema_marker set version = 227, applied_at = now();
