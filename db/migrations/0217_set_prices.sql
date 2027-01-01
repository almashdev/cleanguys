-- REQ-148: the owner's first set prices, and what each one covers (owner, Jan 1 2027: "Yes, use these prices"). Outside windows,
-- gutters and snow can be booked without a quote from us. A rate an Admin already saved is never changed here.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzz_by_category.sql.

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

-- what the price is for, in a few words: shown with the price before the client books, and on the quote they sign
-- locks-ok: three rows go into a table of at most nine
alter table app.quote_rate add column covers text check (length(covers) between 2 and 40);

insert into app.quote_rate (service_slug, base_cents, storey_cents, medium_pct, large_pct, xlarge_pct, spread_pct, covers)
select v.* from (values
  ('window-cleaning', 14900, 5000, 25, 60, null::integer, 0, 'outside only'),
  ('gutter-cleaning', 14900, 4000, 20, 50, null, 0, null),
  ('snow-removal', 6000, null, 35, 100, null, 0, 'one visit')) v(slug, base, storey, medium, large, xlarge, spread, covers)
  join app.service s on s.slug = v.slug
on conflict (service_slug) do nothing;

select pg_temp.patch_fn('app.quote_estimate(text[], jsonb, text)'::regprocedure,
  $old$v_lines || jsonb_build_object('service', x.name, 'low_cents', v -> 'low', 'high_cents', v -> 'high');$old$,
  $new$v_lines || jsonb_strip_nulls(jsonb_build_object('service', x.name, 'low_cents', v -> 'low', 'high_cents', v -> 'high',
        'covers', (select r.covers from app.quote_rate r where r.service_slug = x.slug)));$new$);
select pg_temp.patch_fn('app.quote_at_set_price(app.quote_request, boolean)'::regprocedure, $old$    update app.quote_line l set unit_cents$old$, $new$    update app.quote_line l set label = l.label || coalesce(' (' || (x.v ->> 'covers') || ')', ''), unit_cents$new$);
select pg_temp.patch_fn('app.kinds()'::regprocedure, $old$'from_cents', case$old$, $new$'covers', r.covers, 'from_cents', case$new$);
select pg_temp.patch_fn('app.quote_rates()'::regprocedure, $old$'spread_pct', r.spread_pct,$old$, $new$'spread_pct', r.spread_pct, 'covers', r.covers,$new$);

-- an app that does not send the words keeps the ones that are there
select pg_temp.patch_fn('app.quote_rate_save(jsonb)'::regprocedure, $old$  select to_jsonb(r) into v_old$old$, $new$  if nullif(btrim(p ->> 'covers'), '') is not null and length(btrim(p ->> 'covers')) not between 2 and 40 then
    raise exception 'Say what the price covers in 2 to 40 letters, or leave it empty.' using errcode = 'P0001';
  end if;
  select to_jsonb(r) into v_old$new$);
select pg_temp.patch_fn('app.quote_rate_save(jsonb)'::regprocedure, $old$xlarge_pct, spread_pct, updated_by)$old$, $new$xlarge_pct, spread_pct, covers, updated_by)$new$);
select pg_temp.patch_fn('app.quote_rate_save(jsonb)'::regprocedure, $old$          nullif(btrim(p ->> 'spread_pct'), '')::integer, nullif(current$old$, $new$          nullif(btrim(p ->> 'spread_pct'), '')::integer, nullif(btrim(p ->> 'covers'), ''), nullif(current$new$);
select pg_temp.patch_fn('app.quote_rate_save(jsonb)'::regprocedure, $old$spread_pct = excluded.spread_pct, updated_by$old$, $new$spread_pct = excluded.spread_pct, covers = case when p ? 'covers' then excluded.covers else r.covers end, updated_by$new$);

update app.schema_marker set version = 217, applied_at = now();
