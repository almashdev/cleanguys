-- 0185 A typed price is checked before the client sees it (REQ-112).
-- Fault: Sales could type a hand-set price of $5 for a $500 quote, or take almost a whole job off, and the client got it at once.
--   A price more than price_drop_max_pct below the lines of the quote, or below the job's price, needs an Admin.
--   Codes, birthday and rewards discounts are not counted: they have their own limits.
-- Test: db/tests/99_zzzzzzzzzzz_price_guard.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('price_drop_max_pct', '30', 'quotes', 'Largest price cut staff give alone (percent)', 'More than this below the lines of a quote, or below the price of a job, needs an Admin.', false);

-- p_off: everything typed off so far, this change included; p_of: the price before those cuts
create function app.price_drop_check(p_off bigint, p_of bigint) returns void language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_pct integer := app.setting_int('price_drop_max_pct', 30);
begin
  if p_off * 100 > p_of * v_pct and coalesce(current_setting('app.staff_role', true), '') <> 'admin' then
    raise exception 'That is % below the price of %. More than % percent off needs an Admin. Check the amount or ask one.', app.money(p_off::integer), app.money(p_of::integer), v_pct using errcode = 'P0001';
  end if;
end $$;
revoke execute on function app.price_drop_check(bigint, bigint) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.quote_save(jsonb)'::regprocedure, $o$v_tell boolean := app.tell_of(p);$o$,
  $n$v_tell boolean := app.tell_of(p); v_low bigint := 0;$n$);
select pg_temp.patch_fn('app.quote_save(jsonb)'::regprocedure, $o$  q := app.quote_recalc(q.id);
$o$,
  $n$  q := app.quote_recalc(q.id);
  -- a lower price on the same line of a quote that is out is a cut too; a line taken off or fewer pieces is less work
  if w.status = 'sent' then
    select coalesce(sum(round((o.unit - n.unit_cents) * n.quantity)), 0)::bigint into v_low from app.quote_line n
      join lateral (select (x ->> 'unit_cents')::integer as unit from jsonb_array_elements(v_lines) x where lower(x ->> 'label') = lower(n.label)
        and not exists (select 1 from app.quote_line k where k.quote_id = q.id and lower(k.label) = lower(n.label) and k.unit_cents = (x ->> 'unit_cents')::integer) order by 1 desc limit 1) o on o.unit > n.unit_cents
      where n.quote_id = q.id and not exists (select 1 from jsonb_array_elements(v_lines) x where lower(x ->> 'label') = lower(n.label) and (x ->> 'unit_cents')::integer = n.unit_cents);
  end if;
  -- a cut an Admin gave before stays when nothing makes it larger
  if v_low > 0 or q.override_cents is not null and (w.override_cents is null or q.subtotal_cents + q.rush_cents - q.override_cents > w.subtotal_cents + w.rush_cents - w.override_cents or q.override_cents < w.override_cents) then
    perform app.price_drop_check(v_low + q.subtotal_cents + q.rush_cents - coalesce(q.override_cents, q.subtotal_cents + q.rush_cents), v_low + q.subtotal_cents + q.rush_cents);
  end if;
$n$);

-- the cuts already on the job and the hand-set price of its quote count too; all with tax
select pg_temp.patch_fn('app.job_charge_add(jsonb)'::regprocedure, $o$  if v_less then v_cents := -v_cents; end if;
$o$,
  $n$  if v_less then
    perform app.price_drop_check(o.less + o.hand + v_cents + round(v_cents * app.setting_int('tax_rate_bp', 1300) / 10000.0)::integer, v_was + o.less + o.hand)
      from (select coalesce((select -sum(y.amount_cents + y.tax_cents) from app.job_charge y where y.job_id = j.id and y.kind = 'less'), 0)::bigint as less,
        coalesce((select round(greatest(x.subtotal_cents + x.rush_cents - x.override_cents, 0) * (1 + app.setting_int('tax_rate_bp', 1300) / 10000.0)) from public.cleanguys_quotes x where x.id = j.quote_id and x.override_cents is not null), 0)::bigint as hand) o;
    v_cents := -v_cents;
  end if;
$n$);

update app.schema_marker set version = 185, applied_at = now();
