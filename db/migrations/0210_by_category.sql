-- REQ-148 (platform), CarmaCars REQ-1515: book by service. "For Clean Guys, it would just be like just window cleaning, and
-- then we'll just show up." A rate with a spread of 0 is a set price: the request answers with the quote itself, ready to
-- approve, so the client picks the day, signs and pays without waiting for staff. Everything else stays a request.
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

-- a set price is one number, rounded up to the step; "set" says so, because a narrow range can round to one number too
select pg_temp.patch_fn('app.estimate_one(text, jsonb, text)'::regprocedure, $old$  return jsonb_build_object('low', (floor($old$, $new$  if r.spread_pct = 0 then return jsonb_build_object('low', (ceil(v_mid / v_step) * v_step)::bigint, 'high', (ceil(v_mid / v_step) * v_step)::bigint, 'set', true); end if;
  return jsonb_build_object('low', (floor($new$);
select pg_temp.patch_fn('app.quote_estimate(text[], jsonb, text)'::regprocedure, $old$v_low bigint := 0; v_high bigint := 0;$old$, $new$v_low bigint := 0; v_high bigint := 0; v_set boolean := true;$new$);
select pg_temp.patch_fn('app.quote_estimate(text[], jsonb, text)'::regprocedure, $old$    if v ? 'low' then$old$, $new$    v_set := v_set and coalesce(v ? 'set', false);
    if v ? 'low' then$new$);
select pg_temp.patch_fn('app.quote_estimate(text[], jsonb, text)'::regprocedure, $old$'later', to_jsonb(v_later));$old$, $new$'later', to_jsonb(v_later)) || case when v_set then '{"set": true}'::jsonb else '{}'::jsonb end;$new$);

-- The quote of a request whose every service has a set price: drafted with those prices and sent. Null when it cannot be: no
-- email to send it to, no street address, an address outside the area or unknown, a price that is not set, or extra work written
-- in the details (a prize code the form wrote there is not extra work).
-- p_open: the page may open the quote at once. Otherwise only the email has the link: an address we know gets its own discounts
-- and details on that page, and nobody may see them or book in that name by typing somebody else's email.
create function app.quote_at_set_price(r app.quote_request, p_open boolean) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_id uuid; q public.cleanguys_quotes; v_code text;
begin
  if r.email is null or r.address_line is null or r.in_service_area is not true or not coalesce((r.estimate ->> 'set')::boolean, false)
     or btrim(regexp_replace(coalesce(r.notes, ''), 'prize code CG[A-Z0-9]{6}', '', 'gi')) <> '' then return null; end if;
  begin
    v_id := (app.quote_draft(jsonb_build_object('request_id', r.id)) ->> 'id')::uuid;
    update app.quote_line l set unit_cents = (x.v ->> 'low_cents')::integer, total_cents = (x.v ->> 'low_cents')::integer
      from jsonb_array_elements(r.estimate -> 'lines') with ordinality x(v, n) where l.quote_id = v_id and l.position = x.n;
    -- a prize code the form wrote in the details comes off by itself
    v_code := upper(substring(r.notes from '(?i)prize code (CG[A-Z0-9]{6})'));
    if app.code_discount(v_code, 1000000, v_id) is not null then
      update public.cleanguys_quotes set discount_code = v_code where id = v_id and discount_code is null;
    end if;
    perform app.quote_send(jsonb_build_object('id', v_id));
    select * into q from public.cleanguys_quotes where id = v_id;
    return case when p_open then jsonb_build_object('token', q.view_token, 'total_cents', q.total_cents) else '{}'::jsonb end;
  exception when raise_exception then
    -- a rule of the quote refused it: the request itself is safe and staff price it as before
    return null;
  end;
end $$;
revoke all on function app.quote_at_set_price(app.quote_request, boolean) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $old$  v_all text;
begin$old$, $new$  v_all text;
  v_quote jsonb;
  v_mail text := lower(nullif(btrim(p ->> 'email'), ''));
  v_open boolean := coalesce((p ->> 'verified')::boolean, false);
begin$new$);
-- the same request sent twice (a second press, a lost answer) is the same quote, never two that can both be booked
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $old$  v_lead := app.lead_upsert(p, 'quote');$old$, $new$  if v_mail is not null then
    perform pg_advisory_xact_lock(hashtextextended('quote_request:' || v_mail, 0));
    select r.* into v_q from app.quote_request r join public.cleanguys_quotes c on c.quote_request_id = r.id and c.status = 'sent' and c.expires_at > now()
     where lower(r.email) = v_mail and r.created_at > now() - interval '1 day' and r.service_slugs = v_slugs and (r.estimate ->> 'set')::boolean
       and r.details = app.quote_details(v_slugs, p -> 'details') and lower(r.address_line) = lower(left(btrim(p ->> 'address'), 200)) and r.preferred_date is not distinct from v_pref
     order by r.created_at desc limit 1;
    if found then
      return jsonb_build_object('ok', true, 'number', v_q.number, 'token', case when v_open then v_q.view_token end, 'lead_id', v_q.lead_id, 'in_service_area', true, 'area', v_q.city, 'service', v_all, 'again', true,
        'quote', (select case when v_open then jsonb_build_object('token', c.view_token, 'total_cents', c.total_cents) else '{}'::jsonb end from public.cleanguys_quotes c where c.quote_request_id = v_q.id));
    end if;
    v_open := v_open or not (exists (select 1 from app.lead where lower(email) = v_mail) or exists (select 1 from public.cleanguys_customers where lower(email) = v_mail)
      or exists (select 1 from public.cleanguys_quotes where lower(customer_email) = v_mail) or exists (select 1 from public.cleanguys_jobs where lower(customer_email) = v_mail));
  end if;
  v_lead := app.lead_upsert(p, 'quote');$new$);
-- a request with its quote out needs nobody to price it
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $old$  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, lead_id, quote_request_id, url)
  values ('Follow up quote request ' || v_q.number, v_title, 1, 'quote_request', 'quote_followup', 'sales',
          now() + make_interval(mins => app.setting_int('quote_followup_minutes', 60)), (now() at time zone 'America/Toronto')::date, v_lead, v_q.id, '/staff/leads/' || v_lead::text);
  insert into app.status_history (kind, subject_id, to_status) values ('quote', v_q.id, 'requested');
$old$, $new$  insert into app.status_history (kind, subject_id, to_status) values ('quote', v_q.id, 'requested');
  v_quote := app.quote_at_set_price(v_q, v_open);
  if v_quote is null then
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, lead_id, quote_request_id, url)
  values ('Follow up quote request ' || v_q.number, v_title, 1, 'quote_request', 'quote_followup', 'sales',
          now() + make_interval(mins => app.setting_int('quote_followup_minutes', 60)), (now() at time zone 'America/Toronto')::date, v_lead, v_q.id, '/staff/leads/' || v_lead::text);
  end if;
$new$);
-- the quote email says it all: no "we got your request" beside it
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $old$  perform app.notify('client_request_received', v_q.email,$old$, $new$  perform app.notify('client_request_received', case when v_quote is null then v_q.email end,$new$);
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $old$array['sales'], 'New quote request: ' || v_title,$old$, $new$array['sales'], case when v_quote is null then 'New quote request: ' else 'Priced and sent by itself: ' end || v_title,$new$);
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $old$'in_service_area', v_q.in_service_area), 'urgent', 'staff_quote$old$, $new$'in_service_area', v_q.in_service_area) || case when v_quote is null then '{}'::jsonb else '{"priced": true}'::jsonb end,
    case when v_quote is null then 'urgent' else 'normal' end, 'staff_quote$new$);
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $old$'area', v_area_name, 'service', v_all);
end$old$, $new$'area', v_area_name, 'service', v_all, 'quote', v_quote);
end$new$);

-- The services a client can pick, for the site and the app (kit src/by-category/model.ts). from_cents is the smallest size on
-- one storey and only for a set price; null means we confirm the price first.
create function app.kinds() returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', s.slug, 'label', s.name, 'open', true, 'line', s.summary, 'href', '/quote?service=' || s.slug,
           'from_cents', case when r.spread_pct = 0 then (ceil(r.base_cents::numeric / k.step) * k.step)::bigint end) order by s.sort), '[]'::jsonb)
    from app.service s left join app.quote_rate r on r.service_slug = s.slug
    cross join (select greatest(app.setting_int('estimate_round_cents', 500), 1) as step) k
   where s.active $$;
revoke all on function app.kinds() from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.catalogue(jsonb)'::regprocedure, $old$  select jsonb_build_object($old$, $new$  select jsonb_build_object('kinds', app.kinds(),$new$);

-- One To do while any service has no price at all: people can only ask there. It closes by itself; one a person closed stays
-- closed for 30 days.
create function app.job_kind_watch() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_names text[]; n integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('kind_watch'));
  select array_agg(s.name order by s.sort) into v_names from app.service s left join app.quote_rate r on r.service_slug = s.slug where s.active and r.base_cents is null;
  if v_names is null then
    update app.todo set done_at = now(), closed_by = 'rule' where source = 'kind_empty:price' and done_at is null;
  elsif not exists (select 1 from app.todo where source = 'kind_empty:price' and (done_at is null or closed_by is distinct from 'rule' and done_at > now() - interval '30 days')) then
    insert into app.todo (title, detail, priority, source, kind, role, url)
    values ('Services without a price: people can ask, not book', app.name_list(v_names) || '. Set a starting price and a spread of 0 to let people book them.', 2, 'kind_empty:price', 'task', 'admin', '/admin/services');
    n := 1;
    perform app.live_bump(array['todos']);
  end if;
  return jsonb_build_object('opened', n, 'without', coalesce(cardinality(v_names), 0));
end $$;
revoke all on function app.job_kind_watch() from public, anon, authenticated, service_role;
insert into app.todo_rule (src, role, admin_only, url) values ('kind_empty', 'admin', 'Only an Admin sets prices.', '/admin/services');
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_photo_watch' then return app.job_photo_watch();$old$, $new$    when 'job_photo_watch' then return app.job_photo_watch();
    when 'job_kind_watch' then return app.job_kind_watch();$new$);

update app.schema_marker set version = 210, applied_at = now();
