-- 0101 The older portals on the door. /admin (dashboard, jobs, customers, invoices, money, crews) and /fleet read and wrote the
-- cleanguys_* tables through the REST service, which no local or CI run has, so no test ever opened them. They now use the two
-- entries of every newer page: public.door for an Admin, public.server for the signed-in crew company.
--   desk_read         one page's data for an Admin, in the shape the site and the native app already show
--   desk_job_save     crew, notes and the working status of a job. Money states (invoiced, paid, cancelled) are not a status
--                     change: the invoice, the payment and the cancellation each have their own rule
--   desk_job_message  a message on the job
--   desk_invoice_void cancels an unpaid invoice
--   desk_fleet_fee    the platform fee of a crew
--   fleet_web         the crew portal on the website: the same function as the app (0077), for the company of a confirmed email
-- Faults fixed on the way: a job finished in the older crew portal opened no payout for Finance (only the newer portal did),
-- a job Dispatch had scheduled could not be started there, and services saved there never matched a job offer.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ Admin: reads
/* one job as the Admin lists show it */
create function app.desk_job_row(j public.cleanguys_jobs) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('id', j.id, 'job_number', j.job_number, 'service_type', j.service_type, 'customer_email', j.customer_email,
    'customer_name', (select c.name from public.cleanguys_customers c where c.id = j.customer_id),
    'cleanguys_fleets', (select jsonb_build_object('name', f.name) from public.cleanguys_fleets f where f.id = j.fleet_id),
    'scheduled_date', j.scheduled_date, 'status', j.status, 'quoted_amount_cad', j.quoted_amount_cad, 'final_amount_cad', j.final_amount_cad) $$;

/* money received: every charge and payment by hand less refunds and tips, and invoices the old site marked paid without a payment on file */
create function app.desk_receipts() returns table (paid_at timestamptz, amount_cad numeric) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select x.created_at, (x.captured_cents - x.refunded_cents - app.payment_tip_cents(x.id)) / 100.0
  from app.payment x where x.kind in ('charge', 'manual') and x.method is distinct from 'gift_card' and x.status = 'succeeded' and x.captured_cents - x.refunded_cents - app.payment_tip_cents(x.id) > 0
  union all
  select coalesce(i.paid_at, i.created_at), i.amount_cad from public.cleanguys_invoices i
  where i.status = 'paid' and i.amount_cad > 0 and not exists (select 1 from app.payment x where x.reference = i.number and x.kind in ('charge', 'manual') and x.status = 'succeeded') $$;

create function app.desk_read(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_view text := p ->> 'view';
  v_today date := (now() at time zone 'America/Toronto')::date;
  v_month timestamptz := date_trunc('month', now() at time zone 'America/Toronto') at time zone 'America/Toronto';
  v_status text := nullif(p ->> 'status', '');
  v_fleet uuid := case when p ->> 'fleet' ~ '^[0-9a-f-]{36}$' then (p ->> 'fleet')::uuid end;
  v_q text := nullif(lower(left(btrim(coalesce(p ->> 'q', '')), 80)), '');
  j public.cleanguys_jobs;
begin
  if v_view = 'dashboard' then
    return jsonb_build_object(
      'active', (select count(*) from public.cleanguys_jobs where status in ('scheduled', 'assigned', 'en_route', 'in_progress')),
      'pending', (select count(*) from public.cleanguys_jobs where status = 'requested'),
      'completedToday', (select count(*) from public.cleanguys_jobs where status in ('completed', 'invoiced', 'paid') and scheduled_date = v_today),
      'revenue', (select coalesce(sum(r.amount_cad), 0) from app.desk_receipts() r where r.paid_at >= v_month),
      'attention', (select coalesce(jsonb_agg(app.desk_job_row(x) order by x.created_at), '[]'::jsonb) from (select * from public.cleanguys_jobs where status in ('requested', 'quoted', 'quote_accepted') order by created_at limit 10) x),
      'upcoming', (select coalesce(jsonb_agg(app.desk_job_row(x) order by x.scheduled_date, x.scheduled_time_start), '[]'::jsonb)
                   from (select * from public.cleanguys_jobs where scheduled_date >= v_today and status in ('scheduled', 'assigned') order by scheduled_date, scheduled_time_start limit 10) x));
  elsif v_view = 'jobs' then
    return (select coalesce(jsonb_agg(app.desk_job_row(x) order by x.created_at desc), '[]'::jsonb) from (
      select t.* from public.cleanguys_jobs t left join public.cleanguys_customers c on c.id = t.customer_id
      where (v_status is null or t.status = v_status) and (v_fleet is null or t.fleet_id = v_fleet)
        and (v_q is null or position(v_q in lower(concat_ws(' ', t.job_number, t.customer_email, c.name, t.service_address ->> 'line1', t.service_address ->> 'city'))) > 0)
      order by t.created_at desc limit 200) x);
  elsif v_view = 'job' then
    if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then return null; end if;
    select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid;
    if not found then return null; end if;
    return jsonb_build_object(
      'job', to_jsonb(j) - 'tip_token' - 'ics_token' || app.desk_job_row(j) || jsonb_build_object('cleanguys_fleets', (select jsonb_build_object('name', f.name, 'owner_email', f.owner_email) from public.cleanguys_fleets f where f.id = j.fleet_id)),
      'fleets', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by f.name), '[]'::jsonb) from public.cleanguys_fleets f where f.status = 'active' or f.id = j.fleet_id),
      'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'photo_type', x.photo_type, 'uploaded_at', x.uploaded_at, 'url', x.url, 'storage_key', x.storage_key) order by x.uploaded_at), '[]'::jsonb) from public.cleanguys_job_photos x where x.job_id = j.id),
      'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'sender_type', x.sender_type, 'sender_email', x.sender_email, 'message', x.message, 'created_at', x.created_at) order by x.created_at), '[]'::jsonb) from public.cleanguys_messages x where x.job_id = j.id),
      'timeEntries', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'clock_in', x.clock_in, 'clock_out', x.clock_out, 'duration_mins', x.duration_mins) order by x.clock_in), '[]'::jsonb) from public.cleanguys_time_entries x where x.job_id = j.id),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'description', x.description, 'quantity', x.quantity, 'unit_price_cad', x.unit_price_cad, 'total_cad', x.total_cad)), '[]'::jsonb) from public.cleanguys_job_items x where x.job_id = j.id),
      'open_invoice', (select i.number from public.cleanguys_invoices i where i.job_id = j.id and i.status not in ('paid', 'void') order by i.created_at desc limit 1));
  elsif v_view = 'customers' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'email', x.email, 'phone', x.phone, 'city', x.city, 'is_commercial', x.is_commercial, 'company_name', x.company_name, 'created_at', x.created_at,
        'jobs', (select count(*) from public.cleanguys_jobs t where t.customer_id = x.id)) order by x.created_at desc), '[]'::jsonb)
      from (select * from public.cleanguys_customers c where v_q is null or position(v_q in lower(concat_ws(' ', c.name, c.email, c.phone, c.city, c.company_name))) > 0 order by c.created_at desc limit 500) x);
  elsif v_view = 'financials' then
    return jsonb_build_object(
      'totalRevenue', (select coalesce(sum(r.amount_cad), 0) from app.desk_receipts() r),
      'outstanding', (select coalesce(sum(i.amount_cad), 0) from public.cleanguys_invoices i where i.status in ('pending', 'sent', 'overdue')),
      -- the old fee rule only fits a job of a crew paid by that rule; the newer payouts keep their own share
      'platformFees', (select coalesce(sum(case when s.id is not null then s.kept_cents / 100.0 else coalesce(t.final_amount_cad, 0) * coalesce(t.platform_fee_pct, 7) / 100 end), 0)
                       from public.cleanguys_jobs t left join app.sub_payout s on s.job_id = t.id where t.status = 'paid' and t.fleet_id is not null and t.updated_at >= v_month),
      'fleetPayouts', (select coalesce(sum(case when s.id is not null then s.payout_cents / 100.0 else coalesce(t.fleet_payout_cad, 0) end), 0)
                       from public.cleanguys_jobs t left join app.sub_payout s on s.job_id = t.id where t.status = 'paid' and t.fleet_id is not null and t.updated_at >= v_month),
      'recent', (select coalesce(jsonb_agg(jsonb_build_object('amount_cad', x.amount_cad, 'paid_at', x.paid_at) order by x.paid_at desc), '[]'::jsonb) from (select * from app.desk_receipts() r order by r.paid_at desc limit 20) x));
  elsif v_view = 'fleets' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'owner_email', f.owner_email, 'phone', f.phone, 'plan', f.plan, 'status', f.status, 'platform_fee_pct', f.platform_fee_pct, 'rating', f.rating,
        'review_count', f.review_count, 'stripe_account_id', f.stripe_account_id, 'services', f.services, 'service_areas', f.service_areas, 'years_experience', f.years_experience, 'paused_reason', f.paused_reason, 'created_at', f.created_at) order by f.created_at desc), '[]'::jsonb)
      from public.cleanguys_fleets f);
  elsif v_view = 'invoices' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'number', x.number, 'job_id', x.job_id, 'customer_email', x.customer_email, 'amount_cad', x.amount_cad, 'status', x.status, 'due_date', x.due_date,
        'past_due', x.status in ('pending', 'sent', 'overdue') and x.due_date < v_today, 'paid_at', x.paid_at, 'created_at', x.created_at, 'view_token', x.view_token,
        'cleanguys_jobs', (select jsonb_build_object('job_number', t.job_number, 'service_type', t.service_type) from public.cleanguys_jobs t where t.id = x.job_id)) order by x.created_at desc), '[]'::jsonb)
      from (select * from public.cleanguys_invoices i where v_status is null or i.status = v_status order by i.created_at desc limit 500) x);
  elsif v_view = 'services' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id', s.slug, 'name', s.name, 'description', s.summary, 'base_price_cad', s.from_price_cents / 100.0, 'unit', s.price_unit, 'active', s.active) order by s.sort, s.name), '[]'::jsonb) from app.service s);
  end if;
  raise exception 'That page is not available.' using errcode = 'P0001';
end $$;

-- ------------------------------------------------------------------ Admin: writes
create function app.desk_job_save(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; v_to text := p ->> 'status'; v_fleet uuid; v_working text[] := array['requested', 'quoted', 'quote_accepted', 'scheduled', 'assigned', 'en_route', 'in_progress', 'completed'];
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'fleet_id', '') <> '' then v_fleet := (p ->> 'fleet_id')::uuid; end if;
  if v_to is distinct from j.status then
    if v_to in ('invoiced', 'paid') then raise exception 'A job is invoiced and paid by its invoice and its payment. Open it in the staff portal to do that.' using errcode = 'P0001'; end if;
    if v_to = 'cancelled' then raise exception 'Cancel the job in the staff portal, so the client is told and any deposit goes back.' using errcode = 'P0001'; end if;
    if not coalesce(v_to = any (v_working), false) then raise exception 'Choose a status.' using errcode = 'P0001'; end if;
    if not j.status = any (v_working) then raise exception 'This job is % and stays that way.', j.status using errcode = 'P0001'; end if;
  end if;
  if v_fleet is distinct from j.fleet_id then
    if not j.status = any (v_working[1:6]) then raise exception 'The crew of a job that has started cannot change here.' using errcode = 'P0001'; end if;
    if j.sub_accepted_at is not null then raise exception 'A crew has taken this job. Move it or take it back in the staff portal, so the crew is told.' using errcode = 'P0001'; end if;
    if v_fleet is not null and not exists (select 1 from public.cleanguys_fleets where id = v_fleet and status = 'active') then raise exception 'Choose an active crew.' using errcode = 'P0001'; end if;
    if j.site_id is not null and v_fleet is distinct from j.site_id then raise exception 'This job is from a partner site: its own company does it.' using errcode = 'P0001'; end if;
  end if;
  if v_to in ('assigned', 'en_route', 'in_progress') and v_fleet is null then raise exception 'Choose the crew first.' using errcode = 'P0001'; end if;
  update public.cleanguys_jobs set status = v_to, fleet_id = v_fleet, internal_notes = nullif(left(btrim(coalesce(p ->> 'internal_notes', '')), 4000), ''), updated_at = now() where id = j.id;
  if v_to is distinct from j.status then
    insert into app.status_history (kind, subject_id, from_status, to_status, staff_id) values ('job', j.id, j.status, v_to, app.actor());
    if v_to = 'completed' and v_fleet is not null then perform app.sub_job_finish(j.id); end if;
  end if;
  perform app.live_bump(array['jobs', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

create function app.desk_job_message(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_body text := left(btrim(coalesce(p ->> 'message', '')), 2000);
begin
  if v_body = '' then raise exception 'Write the message first.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.cleanguys_jobs where id = (p ->> 'id')::uuid) then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  insert into public.cleanguys_messages (job_id, sender_type, sender_email, message) values ((p ->> 'id')::uuid, 'admin', 'staff', v_body);
  perform app.live_bump(array['jobs']);
  return jsonb_build_object('ok', true);
end $$;

create function app.desk_invoice_void(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i public.cleanguys_invoices;
begin
  select * into i from public.cleanguys_invoices where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That invoice was not found.' using errcode = 'P0001'; end if;
  if i.status = 'void' then raise exception 'This invoice is already cancelled.' using errcode = 'P0001'; end if;
  if i.status = 'paid' then raise exception 'This invoice is paid. Give money back with a refund on the job.' using errcode = 'P0001'; end if;
  update public.cleanguys_invoices set status = 'void' where id = i.id;
  insert into app.activity (kind, summary, url) values ('invoice', 'Invoice ' || i.number || ' cancelled', '/staff/jobs/' || i.job_id);
  perform app.live_bump(array['jobs', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

create function app.desk_fleet_fee(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if coalesce(p ->> 'fee_pct', '') !~ '^[0-9]{1,3}$' or (p ->> 'fee_pct')::integer > 100 then raise exception 'Write the fee as a whole percent, 0 to 100.' using errcode = 'P0001'; end if;
  update public.cleanguys_fleets set platform_fee_pct = (p ->> 'fee_pct')::integer, updated_at = now() where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That crew was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['subs']);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ a finished job: the payout for Finance, whichever portal it was finished in
create function app.sub_job_finish(p_job uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; f public.cleanguys_fleets; v_net integer; v_pay integer; v_rule text; s app.sub_payout;
begin
  select * into j from public.cleanguys_jobs where id = p_job;
  select * into f from public.cleanguys_fleets where id = j.fleet_id;
  if f.id is null then return; end if;
  update public.cleanguys_jobs set sub_done_at = coalesce(sub_done_at, now()) where id = j.id;
  v_net := app.job_net_cents(j);
  if j.site_id is not null then
    v_pay := v_net - round(v_net * app.wl_fee_bps(j.site_id) / 10000.0)::integer; v_rule := 'platform_fee';
  else
    v_pay := coalesce(j.sub_payout_cents, round(j.fleet_payout_cad * 100)::integer, app.sub_default_payout(j)); v_rule := case when j.sub_payout_cents is null and j.fleet_payout_cad is null then 'margin' else 'offer' end;
  end if;
  if v_pay > 0 then
    insert into app.sub_payout (job_id, fleet_id, gross_cents, payout_cents, kept_cents, rule) values (j.id, f.id, v_net, v_pay, v_net - v_pay, v_rule)
    on conflict (job_id) do nothing returning * into s;
    if s.id is not null then
      insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, fleet_id, url)
      values ('Approve the payout for job ' || j.job_number, f.name || ': ' || app.money(v_pay), 2, 'subcontractor', 'sub_payout', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, j.id, f.id, '/staff/payouts');
      perform app.notify_staff('staff_payout_approval', array['finance'], 'Payout to approve: ' || f.name || ', job ' || j.job_number, '/staff/payouts',
        jsonb_build_object('company', f.name, 'job_number', j.job_number, 'amount', app.money(v_pay)), 'normal', 'staff_payout_approval:' || j.id);
    end if;
  end if;
  perform app.notify_staff('staff_job_done', array['dispatch'], f.name || ' finished job ' || j.job_number, '/staff/jobs/' || j.id, jsonb_build_object('job_number', j.job_number, 'company', f.name), 'normal', 'staff_job_done:' || j.id);
  insert into app.activity (kind, summary, url) values ('job', 'Job ' || j.job_number || ' completed by ' || f.name, '/staff/jobs/' || j.id);
  -- the older portal's earnings show the payout itself, never a guess
  update public.cleanguys_jobs set fleet_payout_cad = v_pay / 100.0 where id = j.id and fleet_payout_cad is null and v_pay > 0;
end $$;
select pg_temp.patch_fn('app.sub_job_status(jsonb)'::regprocedure, $old$    v_net := app.job_net_cents(j);
    if j.site_id is not null then
      v_pay := v_net - round(v_net * app.wl_fee_bps(j.site_id) / 10000.0)::integer; v_rule := 'platform_fee';
    else
      v_pay := coalesce(j.sub_payout_cents, app.sub_default_payout(j)); v_rule := case when j.sub_payout_cents is null then 'margin' else 'offer' end;
    end if;
    if v_pay > 0 then
      insert into app.sub_payout (job_id, fleet_id, gross_cents, payout_cents, kept_cents, rule) values (j.id, f.id, v_net, v_pay, v_net - v_pay, v_rule)
      on conflict (job_id) do nothing returning * into s;
      if s.id is not null then
        insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, fleet_id, url)
        values ('Approve the payout for job ' || j.job_number, f.name || ': ' || app.money(v_pay), 2, 'subcontractor', 'sub_payout', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, j.id, f.id, '/staff/payouts');
        perform app.notify_staff('staff_payout_approval', array['finance'], 'Payout to approve: ' || f.name || ', job ' || j.job_number, '/staff/payouts',
          jsonb_build_object('company', f.name, 'job_number', j.job_number, 'amount', app.money(v_pay)), 'normal', 'staff_payout_approval:' || j.id);
      end if;
    end if;
    perform app.notify_staff('staff_job_done', array['dispatch'], f.name || ' finished job ' || j.job_number, '/staff/jobs/' || j.id, jsonb_build_object('job_number', j.job_number, 'company', f.name), 'normal', 'staff_job_done:' || j.id);
    insert into app.activity (kind, summary, url) values ('job', 'Job ' || j.job_number || ' completed by ' || f.name, '/staff/jobs/' || j.id);
$old$, $new$    perform app.sub_job_finish(j.id);
$new$);

-- ------------------------------------------------------------------ the crew portal on the website
/* the company a call is for: the app's session, or the confirmed email the website's sign-in proved */
create function app.fleet_caller(p jsonb) returns public.cleanguys_fleets language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f public.cleanguys_fleets;
begin
  if not p ? 'crew_email' then return app.sub_of(p); end if;
  select * into f from public.cleanguys_fleets where lower(owner_email) = lower(btrim(p ->> 'crew_email')) and status not in ('declined', 'suspended') order by created_at limit 1;
  if not found then raise exception 'This is for crews.' using errcode = '42501'; end if;
  return f;
end $$;
create function app.fleet_web(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if p ->> 'op' = 'whoami' then
    return (select jsonb_build_object('id', f.id, 'name', f.name, 'status', f.status) from public.cleanguys_fleets f
      where lower(f.owner_email) = lower(btrim(p ->> 'crew_email')) and f.status not in ('declined', 'suspended') order by f.created_at limit 1);
  end if;
  if coalesce(p ->> 'crew_email', '') = '' then raise exception 'This is for crews.' using errcode = '42501'; end if;
  return app.fleet_app(p - 'session');
end $$;
select pg_temp.patch_fn('app.fleet_app(jsonb)'::regprocedure, $old$f public.cleanguys_fleets := app.sub_of(p);$old$, $new$f public.cleanguys_fleets := app.fleet_caller(p);$new$);
select pg_temp.patch_fn('app.fleet_app(jsonb)'::regprocedure, $old$when 'assigned' then 'en_route'$old$, $new$when 'scheduled' then 'en_route' when 'assigned' then 'en_route'$new$);
select pg_temp.patch_fn('app.fleet_app(jsonb)'::regprocedure, $old$    elsif v_to = 'completed' then
$old$, $new$    elsif v_to = 'completed' then
      perform app.sub_job_finish(j.id);
$new$);
-- the earnings page says where each payout is (waiting, approved, held), not only what the client has paid
select pg_temp.patch_fn('app.fleet_app(jsonb)'::regprocedure, $old$'platform_fee_pct', x.platform_fee_pct, 'status', x.status)$old$,
  $new$'platform_fee_pct', x.platform_fee_pct, 'status', x.status, 'id', x.id, 'payout_status', (select s.status from app.sub_payout s where s.job_id = x.id))$new$);
-- the older account page wrote services and areas its own way ("window_cleaning", "North York"); job offers match on the
-- catalogue's names ("window-cleaning", "north-york"), so a crew that saved there was never offered a job
create function app.fleet_slugs(p_list text[], p_kind text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(array_agg(distinct coalesce((select c.slug from (select slug, 'service' kind from app.service union all select slug, 'area' from app.service_area) c where c.kind = p_kind and c.slug = x.n), x.v)), '{}')
  from (select v, regexp_replace(lower(btrim(v)), '[ _]+', '-', 'g') n from unnest(p_list) v) x $$;
select pg_temp.patch_fn('app.fleet_app(jsonb)'::regprocedure, $old$services = v_services, service_areas = v_areas,$old$,
  $new$services = app.fleet_slugs(v_services, 'service'), service_areas = app.fleet_slugs(v_areas, 'area'),$new$);
update public.cleanguys_fleets set services = app.fleet_slugs(services, 'service') where services is not null and services is distinct from app.fleet_slugs(services, 'service');
update public.cleanguys_fleets set service_areas = app.fleet_slugs(service_areas, 'area') where service_areas is not null and service_areas is distinct from app.fleet_slugs(service_areas, 'area');

-- internal functions are reached only through the two entries
do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace
      and p.proname in ('desk_job_row', 'desk_receipts', 'desk_read', 'desk_job_save', 'desk_job_message', 'desk_invoice_void', 'desk_fleet_fee', 'sub_job_finish', 'fleet_caller', 'fleet_web', 'fleet_slugs') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'admin_read:audit' then return app.audit_list(p);$old$,
  $new$    when 'admin_read:audit' then return app.audit_list(p);
    when 'admin_read:desk' then return app.desk_read(p);
    when 'admin_do:desk_job_save' then return app.desk_job_save(p);
    when 'admin_do:desk_job_message' then return app.desk_job_message(p);
    when 'admin_do:desk_invoice_void' then return app.desk_invoice_void(p);
    when 'admin_do:desk_fleet_fee' then return app.desk_fleet_fee(p);$new$);
-- a session call can never name an email, and an email call can never carry a session
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'fleet_app' then return app.fleet_app(p);$old$,
  $new$    when 'fleet_app' then return app.fleet_app(p - 'crew_email');
    when 'fleet_web' then return app.fleet_web(p);$new$);

update app.schema_marker set version = 101, applied_at = now();
