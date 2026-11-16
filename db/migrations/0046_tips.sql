-- Tips (owner rule 2026-11-15, on by default). A client tips when paying the invoice (checkout), on the job page once
-- the job is done (completion), or from the link in the job-done email and text: 10, 15 or 20 percent of the job's price
-- before tax, or an amount of their own. Staff record a tip paid in cash or by e-transfer. Each paid tip is split: half
-- to the salesperson who sold the job and half to the crew (the subcontractor company) that did it; a sale that came
-- in directly (nobody sold it) leaves the sales half with CleanGuys; one person who did both gets it all (a partner
-- site's own job: its company sold and did it). An Admin can change the split while nothing of it is paid out. Tips
-- never pass through the subcontractor margin or the platform fee: the crew's share is paid out in full on its own
-- payout line, the staff share is paid with pay. Shares show on the company's pay view and on each person's tips.
-- New for CleanGuys: no inventory row covers tips (owner request), see docs/changes.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('tips_on', 'true', 'tips', 'Tips', 'Clients can tip at checkout, on the job page once it is done, and from the job-done email and text.', false),
  ('tip_choices', '[10, 15, 20]', 'tips', 'Tip choices (percent)', 'Percent of the job''s price before tax. Clients can also type their own amount.', false),
  ('tip_max_cents', '50000', 'tips', 'Largest tip (cents)', '50000 is $500.', false),
  ('tip_sales_pct', '50', 'tips', 'Salesperson''s share of a tip (percent)', 'The rest goes to the crew that did the job. A job that came in directly keeps the sales share with CleanGuys.', false)
on conflict (key) do nothing;

alter table public.cleanguys_jobs add column tip_token uuid not null default gen_random_uuid() unique;

create sequence app.tip_number start 1001;
revoke all on sequence app.tip_number from public, anon, authenticated;
create table app.tip (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique default 'CG-T-' || nextval('app.tip_number'),
  job_id        uuid not null references public.cleanguys_jobs (id) on delete cascade,
  amount_cents  integer not null check (amount_cents > 0),
  source        text not null check (source in ('checkout', 'completion', 'link', 'cash', 'etransfer')),
  status        text not null default 'pending' check (status in ('pending', 'paid', 'void')),
  payment_request_id uuid references app.payment_request (id),
  payment_id    uuid references app.payment (id),
  recorded_by   uuid references app.staff (id) on delete set null,
  overridden_by uuid references app.staff (id) on delete set null,
  created_at    timestamptz not null default now(),
  paid_at       timestamptz
);
create index tip_job on app.tip (job_id);
create index tip_payreq on app.tip (payment_request_id);
create index tip_payment on app.tip (payment_id);
create index tip_recorded_by on app.tip (recorded_by);
create index tip_overridden_by on app.tip (overridden_by);
create table app.tip_share (
  id         uuid primary key default gen_random_uuid(),
  tip_id     uuid not null references app.tip (id) on delete cascade,
  kind       text not null check (kind in ('sales', 'crew', 'company')),
  staff_id   uuid references app.staff (id) on delete set null,
  fleet_id   uuid references public.cleanguys_fleets (id) on delete set null,
  cents      integer not null check (cents > 0),
  payout_id  uuid references app.payout (id),
  paid_at    timestamptz,
  paid_by    uuid references app.staff (id) on delete set null,
  check (kind <> 'crew' or fleet_id is not null)
);
create index tip_share_tip on app.tip_share (tip_id);
create index tip_share_staff on app.tip_share (staff_id) where staff_id is not null;
create index tip_share_fleet on app.tip_share (fleet_id) where fleet_id is not null;
create index tip_share_payout on app.tip_share (payout_id);
create index tip_share_paid_by on app.tip_share (paid_by);
do $$
declare t text;
begin
  foreach t in array array['tip', 'tip_share'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ the money of a job leaves its tips out
-- What of a payment was a tip (a checkout payment carries the invoice and the tip in one charge).
create function app.payment_tip_cents(p_payment uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount_cents), 0)::bigint from app.tip where payment_id = p_payment and status = 'paid' $$;
select pg_temp.patch_fn('app.job_money(uuid)'::regprocedure,
  $old$paid as (select coalesce(sum(captured_cents - refunded_cents) filter (where status = 'succeeded'), 0)::integer c from pay)$old$,
  $new$paid as (select coalesce(sum(greatest(captured_cents - refunded_cents - app.payment_tip_cents(id), 0)) filter (where status = 'succeeded'), 0)::integer c from pay)$new$);
select pg_temp.patch_fn('app.job_money(uuid)'::regprocedure,
  $old$    'payments', (select$old$,
  $new$    'tips_cents', (select coalesce(sum(t.amount_cents), 0) from app.tip t where t.job_id = p_job and t.status = 'paid'),
    'payments', (select$new$);
select pg_temp.patch_fn('app.invoice_settle(text)'::regprocedure,
  $old$select coalesce(sum(captured_cents - refunded_cents), 0) into v_paid from app.payment where reference = i.number$old$,
  $new$select coalesce(sum(greatest(captured_cents - refunded_cents - app.payment_tip_cents(id), 0)), 0) into v_paid from app.payment where reference = i.number$new$);

-- ------------------------------------------------------------------ choosing a tip
-- The choices for a job: each percent of its price before tax, and the most allowed.
create function app.tip_options(j public.cleanguys_jobs) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('on', app.setting_bool('tips_on', true), 'max_cents', app.setting_int('tip_max_cents', 50000), 'net_cents', app.job_net_cents(j),
    'choices', (select coalesce(jsonb_agg(jsonb_build_object('pct', x::integer, 'cents', least(round(app.job_net_cents(j) * x::integer / 100.0)::integer, app.setting_int('tip_max_cents', 50000))) order by x::integer), '[]'::jsonb)
                from jsonb_array_elements_text(coalesce(app.setting('tip_choices'), '[10,15,20]'::jsonb)) x)) $$;

-- A tip asked as {tip_pct} (one of the choices) or {tip} (dollars), in cents; null when none was asked.
create function app.tip_amount(j public.cleanguys_jobs, p jsonb) returns integer language plpgsql stable security definer set search_path = '' as $$
declare v integer;
begin
  if nullif(btrim(coalesce(p ->> 'tip_pct', '')), '') is not null and p ->> 'tip_pct' <> '0' then
    if not exists (select 1 from jsonb_array_elements_text(coalesce(app.setting('tip_choices'), '[10,15,20]'::jsonb)) x where x = p ->> 'tip_pct') then raise exception 'Choose one of the tips shown.' using errcode = 'P0001'; end if;
    v := least(round(app.job_net_cents(j) * (p ->> 'tip_pct')::integer / 100.0)::integer, app.setting_int('tip_max_cents', 50000));
  elsif nullif(btrim(coalesce(p ->> 'tip', '')), '') is not null then
    v := app.cents(p ->> 'tip');
    if v is null or v < 0 then raise exception 'Enter the tip in dollars, like 25.' using errcode = 'P0001'; end if;
  end if;
  if coalesce(v, 0) = 0 then return null; end if;
  if v < 100 then raise exception 'A tip starts at $1.' using errcode = 'P0001'; end if;
  if v > app.setting_int('tip_max_cents', 50000) then raise exception 'A tip can be up to %.', app.money(app.setting_int('tip_max_cents', 50000)) using errcode = 'P0001'; end if;
  if not app.setting_bool('tips_on', true) then raise exception 'Tips are not taken right now.' using errcode = 'P0001'; end if;
  return v;
end $$;

-- checkout: the invoice's pay link carries the tip as well, in one card charge
select pg_temp.patch_fn('app.invoice_pay_begin(jsonb)'::regprocedure,
  $old$declare i public.cleanguys_invoices := app.invoice_by_token(p ->> 'token'); j public.cleanguys_jobs; v_id uuid; v_cents integer; v_paid integer;$old$,
  $new$declare i public.cleanguys_invoices := app.invoice_by_token(p ->> 'token'); j public.cleanguys_jobs; v_id uuid; v_cents integer; v_paid integer; v_tip integer;$new$);
select pg_temp.patch_fn('app.invoice_pay_begin(jsonb)'::regprocedure,
  $old$select coalesce(sum(captured_cents - refunded_cents), 0) into v_paid from app.payment where reference = i.number$old$,
  $new$v_tip := app.tip_amount(j, p);
  select coalesce(sum(greatest(captured_cents - refunded_cents - app.payment_tip_cents(id), 0)), 0) into v_paid from app.payment where reference = i.number$new$);
select pg_temp.patch_fn('app.invoice_pay_begin(jsonb)'::regprocedure,
  $old$  values (p ->> 'token_sha256', i.number, j.customer_id, 'charge', v_cents, 'Invoice ' || i.number, now() + interval '2 hours') returning id into v_id;$old$,
  $new$  values (p ->> 'token_sha256', i.number, j.customer_id, 'charge', v_cents + coalesce(v_tip, 0), 'Invoice ' || i.number || case when v_tip is not null then ' and a tip' else '' end, now() + interval '2 hours') returning id into v_id;
  if v_tip is not null then insert into app.tip (job_id, amount_cents, source, payment_request_id) values (j.id, v_tip, 'checkout', v_id); end if;
  v_cents := v_cents + coalesce(v_tip, 0);$new$);
select pg_temp.patch_fn('app.invoice_view(jsonb)'::regprocedure, $old$    'money', app.job_money(j.id) - 'payments' - 'refunds')$old$,
  $new$    'money', app.job_money(j.id) - 'payments' - 'refunds', 'tip', app.tip_options(j))$new$);

-- completion and the email link: a tip of its own, on its own pay link (the job's tip link is the key)
create function app.tip_page(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('job_number', j.job_number, 'service', initcap(replace(j.service_type, '_', ' ')), 'date', j.scheduled_date, 'done', j.status in ('completed', 'invoiced', 'paid'),
    'crew', (select coalesce(s.brand_name, f.name) from public.cleanguys_fleets f left join app.sub_site s on s.fleet_id = f.id where f.id = j.fleet_id),
    'first_name', (select split_part(coalesce(c.name, ''), ' ', 1) from public.cleanguys_customers c where c.id = j.customer_id),
    'tipped_cents', (select coalesce(sum(t.amount_cents), 0) from app.tip t where t.job_id = j.id and t.status = 'paid'), 'tip', app.tip_options(j))
  from public.cleanguys_jobs j where p ->> 'token' ~ '^[0-9a-f-]{36}$' and j.tip_token = (p ->> 'token')::uuid $$;
create function app.tip_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; v_tip integer; t app.tip; v_id uuid;
begin
  if p ->> 'token' ~ '^[0-9a-f-]{36}$' then select * into j from public.cleanguys_jobs where tip_token = (p ->> 'token')::uuid; end if;
  if j.id is null then raise exception 'That tip link was not found.' using errcode = 'P0001'; end if;
  if j.status not in ('completed', 'invoiced', 'paid') then raise exception 'You can tip once the job is done.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  v_tip := app.tip_amount(j, p);
  if v_tip is null then raise exception 'Choose a tip or type an amount.' using errcode = 'P0001'; end if;
  update app.tip set status = 'void' where job_id = j.id and status = 'pending' and source in ('completion', 'link');
  insert into app.tip (job_id, amount_cents, source) values (j.id, v_tip, case when p ->> 'from' = 'account' then 'completion' else 'link' end) returning * into t;
  insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, reason, expires_at)
  values (p ->> 'token_sha256', t.number, j.customer_id, 'charge', v_tip, 'Tip for the crew, job ' || j.job_number, now() + interval '2 hours') returning id into v_id;
  update app.tip set payment_request_id = v_id where id = t.id;
  return jsonb_build_object('payreq_id', v_id, 'reference', t.number, 'amount_cents', v_tip, 'currency', 'cad', 'description', 'Tip for the crew, job ' || j.job_number,
    'party', jsonb_build_object('id', j.customer_id, 'email', j.customer_email, 'name', coalesce((select name from public.cleanguys_customers where id = j.customer_id), '')),
    'customer_id', (select customer_id from app.payment_customer where party_id = j.customer_id));
end $$;

-- the pay page names a tip and leads back to the tip page
select pg_temp.patch_fn('app.pay_view(jsonb)'::regprocedure,
  $old$'what', case when q.id is not null then 'deposit' when i.id is not null then 'invoice' end,$old$,
  $new$'what', case when q.id is not null then 'deposit' when i.id is not null then 'invoice' when r.reference like 'CG-T-%' then 'tip' end,$new$);
select pg_temp.patch_fn('app.pay_view(jsonb)'::regprocedure,
  $old$when i.id is not null then '/invoice/' || i.view_token end)$old$,
  $new$when i.id is not null then '/invoice/' || i.view_token when r.reference like 'CG-T-%' then '/tip/' || (select tj.tip_token from app.tip tt join public.cleanguys_jobs tj on tj.id = tt.job_id where tt.number = r.reference) end)$new$);

-- a partner-site job's tip page and tip payment open on the company's own site only
select pg_temp.patch_fn('app.wl_token_site(jsonb)'::regprocedure, $old$    when 'pay' then (select coalesce(q.site_id, j.site_id) from$old$,
  $new$    when 'tip' then (select site_id from public.cleanguys_jobs where (p ->> 'token') ~ '^[0-9a-f-]{36}$' and tip_token = (p ->> 'token')::uuid)
    when 'pay' then (select coalesce(q.site_id, j.site_id, (select tj.site_id from app.tip tt join public.cleanguys_jobs tj on tj.id = tt.job_id where tt.number = r.reference)) from$new$);

-- ------------------------------------------------------------------ paid: split it, pay the crew's share, say thanks
create function app.tip_split(t app.tip) returns void language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; v_sales uuid; v_crew uuid; v_pct integer := least(greatest(app.setting_int('tip_sales_pct', 50), 0), 100); v_s integer; v_src uuid;
begin
  select * into j from public.cleanguys_jobs where id = t.job_id;
  -- the job a repeat visit came from carries the sale
  v_src := coalesce((select s.source_job_id from app.job_series s where s.id = j.series_id), j.id);
  select coalesce(q.booked_by, (select l.owner_id from app.quote_request r join app.lead l on l.id = r.lead_id where r.id = q.quote_request_id)) into v_sales
    from public.cleanguys_jobs sj join public.cleanguys_quotes q on q.id = sj.quote_id where sj.id = v_src;
  v_crew := j.fleet_id;
  delete from app.tip_share where tip_id = t.id;
  -- one who sold and did it gets it all: a partner site's own job, or a salesperson who is the crew's owner
  if j.site_id is not null or v_crew is not null and v_sales is not null and exists (select 1 from app.staff s join public.cleanguys_fleets f on lower(f.owner_email) = lower(s.email) where s.id = v_sales and f.id = v_crew) then
    insert into app.tip_share (tip_id, kind, fleet_id, cents) values (t.id, 'crew', coalesce(j.site_id, v_crew), t.amount_cents);
    return;
  end if;
  v_s := round(t.amount_cents * v_pct / 100.0)::integer;
  if v_s > 0 then insert into app.tip_share (tip_id, kind, staff_id, cents) values (t.id, case when v_sales is null then 'company' else 'sales' end, v_sales, v_s); end if;
  if t.amount_cents - v_s > 0 then
    insert into app.tip_share (tip_id, kind, fleet_id, cents) values (t.id, case when v_crew is null then 'company' else 'crew' end, v_crew, t.amount_cents - v_s);
  end if;
end $$;

-- the crew's share is queued as its own payout (no margin, no fee), after the same hold as job payouts
create function app.tip_crew_payouts(p_tip uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s app.tip_share; t app.tip; n integer;
begin
  select * into t from app.tip where id = p_tip;
  for s in select * from app.tip_share where tip_id = p_tip and kind = 'crew' and payout_id is null loop
    select count(*) + 1 into n from app.payout where party_id = s.fleet_id and reference like t.number || '%';
    update app.tip_share set payout_id = app.payout_queue(jsonb_build_object('party_id', s.fleet_id, 'reference', t.number || case when n > 1 then '-' || n else '' end, 'amount_cents', s.cents,
      'hold', app.setting_int('sub_payout_hold_days', 3) || ' days')) where id = s.id;
    perform app.sub_tell(s.fleet_id, 'subcontractor_tip', 'A tip of ' || app.money(s.cents) || ' on job ' || (select job_number from public.cleanguys_jobs where id = t.job_id), '/earnings',
      jsonb_build_object('job_number', (select job_number from public.cleanguys_jobs where id = t.job_id), 'amount', app.money(s.cents)), t.number || ':' || s.id);
  end loop;
end $$;

create function app.tip_paid() returns trigger language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs;
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    perform app.tip_split(new);
    perform app.tip_crew_payouts(new.id);
    select * into j from public.cleanguys_jobs where id = new.job_id;
    if new.source not in ('cash', 'etransfer') then
      perform app.notify('client_tip_thanks', j.customer_email, jsonb_build_object('first_name', (select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where id = j.customer_id),
        'amount', app.money(new.amount_cents), 'job_number', j.job_number), 'client_tip_thanks:' || new.id);
    end if;
    insert into app.activity (kind, summary, url) values ('payment', 'Tip of ' || app.money(new.amount_cents) || ' on job ' || j.job_number, '/staff/jobs/' || j.id);
    perform app.live_bump(array['jobs', 'tips', 'activity'] || case when j.fleet_id is not null then array['sub:' || j.fleet_id::text] else '{}'::text[] end);
  end if;
  return new;
end $$;
create trigger tip_paid after update of status on app.tip for each row execute function app.tip_paid();

-- a pay link that is paid pays its tip; one that closes unpaid drops it
create function app.tip_payreq() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    update app.tip set status = 'paid', paid_at = now(), payment_id = new.payment_id where payment_request_id = new.id and status = 'pending';
  elsif new.status in ('canceled', 'expired') and old.status = 'open' then
    update app.tip set status = 'void' where payment_request_id = new.id and status = 'pending';
  end if;
  return new;
end $$;
create trigger payment_request_tip after update of status on app.payment_request for each row execute function app.tip_payreq();

-- ------------------------------------------------------------------ staff: record, override, pay out, read
-- A tip paid in cash or by e-transfer (Dispatch, Finance): recorded as money received, then split the same way.
create function app.tip_record(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; v_tip integer; t app.tip; v_pay uuid; v_method text := p ->> 'method';
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.status not in ('in_progress', 'completed', 'invoiced', 'paid') then raise exception 'Record a tip once the job is under way or done.' using errcode = 'P0001'; end if;
  if v_method not in ('cash', 'etransfer') then raise exception 'Choose cash or e-transfer.' using errcode = 'P0001'; end if;
  v_tip := app.tip_amount(j, jsonb_build_object('tip', p ->> 'amount'));
  if v_tip is null then raise exception 'Enter the tip in dollars, like 25.' using errcode = 'P0001'; end if;
  insert into app.tip (job_id, amount_cents, source, recorded_by) values (j.id, v_tip, v_method, app.actor()) returning * into t;
  insert into app.payment (reference, party_id, kind, method, status, amount_cents, captured_cents, recorded_by, note)
  values (t.number, j.customer_id, 'manual', v_method, 'succeeded', v_tip, v_tip, app.actor(), left('Tip on job ' || j.job_number || coalesce(': ' || nullif(btrim(p ->> 'note'), ''), ''), 300)) returning id into v_pay;
  update app.tip set status = 'paid', paid_at = now(), payment_id = v_pay where id = t.id;
  return jsonb_build_object('ok', true, 'number', t.number);
end $$;

-- Admin changes who gets a tip: shares [{kind: sales|crew|company, staff_id|fleet_id, cents}] adding up to the tip.
create function app.tip_override(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare t app.tip; x jsonb; v_sum integer := 0; v_old jsonb;
begin
  select * into t from app.tip where id = (p ->> 'id')::uuid for update;
  if not found or t.status <> 'paid' then raise exception 'Only a paid tip can be split.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.tip_share s left join app.payout y on y.id = s.payout_id where s.tip_id = t.id and (s.paid_at is not null or y.status in ('sending', 'sent'))) then
    raise exception 'Part of this tip is already paid out, so its split is final.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'shares') is distinct from 'array' or jsonb_array_length(p -> 'shares') = 0 then raise exception 'Give at least one share.' using errcode = 'P0001'; end if;
  for x in select * from jsonb_array_elements(p -> 'shares') loop
    if x ->> 'kind' not in ('sales', 'crew', 'company') then raise exception 'Each share goes to a salesperson, a crew or CleanGuys.' using errcode = 'P0001'; end if;
    if x ->> 'kind' = 'sales' and not exists (select 1 from app.staff where id = (x ->> 'staff_id')::uuid) then raise exception 'Choose the salesperson.' using errcode = 'P0001'; end if;
    if x ->> 'kind' = 'crew' and not exists (select 1 from public.cleanguys_fleets where id = (x ->> 'fleet_id')::uuid) then raise exception 'Choose the crew.' using errcode = 'P0001'; end if;
    if app.cents(x ->> 'amount') is null or app.cents(x ->> 'amount') <= 0 then raise exception 'Enter each share in dollars.' using errcode = 'P0001'; end if;
    v_sum := v_sum + app.cents(x ->> 'amount');
  end loop;
  if v_sum <> t.amount_cents then raise exception 'The shares add up to %, the tip is %.', app.money(v_sum), app.money(t.amount_cents) using errcode = 'P0001'; end if;
  select jsonb_agg(jsonb_build_object('kind', kind, 'staff_id', staff_id, 'fleet_id', fleet_id, 'cents', cents)) into v_old from app.tip_share where tip_id = t.id;
  update app.payout set status = 'canceled', error = 'Tip split changed by an Admin', updated_at = now() where id in (select payout_id from app.tip_share where tip_id = t.id and payout_id is not null) and status in ('pending', 'held', 'failed');
  delete from app.tip_share where tip_id = t.id;
  insert into app.tip_share (tip_id, kind, staff_id, fleet_id, cents)
  select t.id, e ->> 'kind', case when e ->> 'kind' = 'sales' then (e ->> 'staff_id')::uuid end, case when e ->> 'kind' = 'crew' then (e ->> 'fleet_id')::uuid end, app.cents(e ->> 'amount')
    from jsonb_array_elements(p -> 'shares') e;
  update app.tip set overridden_by = app.actor() where id = t.id;
  perform app.tip_crew_payouts(t.id);
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'tip.split', t.number, jsonb_build_object('before', v_old, 'after', p -> 'shares'));
  perform app.live_bump(array['tips']);
  return jsonb_build_object('ok', true);
end $$;

-- Finance mark a salesperson's owed tip shares as paid with their pay.
create function app.tip_staff_paid(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare n integer; v bigint;
begin
  update app.tip_share set paid_at = now(), paid_by = app.actor() where staff_id = (p ->> 'staff_id')::uuid and kind = 'sales' and paid_at is null
    and tip_id in (select id from app.tip where status = 'paid');
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Nothing is owed to this person.' using errcode = 'P0001'; end if;
  select coalesce(sum(cents), 0) into v from app.tip_share where staff_id = (p ->> 'staff_id')::uuid and paid_by = app.actor() and paid_at > now() - interval '1 minute';
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'tip.staff_paid', p ->> 'staff_id', jsonb_build_object('shares', n, 'cents', v));
  perform app.live_bump(array['tips']);
  return jsonb_build_object('ok', true, 'shares', n);
end $$;

-- Tips: my own (every role), and for Finance and Admin every tip with its split and what is owed to staff.
create function app.tips_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mine', (select coalesce(jsonb_agg(jsonb_build_object('number', t.number, 'job_number', j.job_number, 'cents', s.cents, 'paid_at', s.paid_at, 'at', t.paid_at) order by t.paid_at desc), '[]'::jsonb)
             from app.tip_share s join app.tip t on t.id = s.tip_id join public.cleanguys_jobs j on j.id = t.job_id where s.staff_id = app.actor() and t.status = 'paid'),
    'mine_owed_cents', (select coalesce(sum(s.cents), 0) from app.tip_share s join app.tip t on t.id = s.tip_id where s.staff_id = app.actor() and s.paid_at is null and t.status = 'paid'),
    'all', case when current_setting('app.staff_role', true) in ('admin', 'finance') then (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'number', t.number, 'job_id', j.id, 'job_number', j.job_number,
        'amount_cents', t.amount_cents, 'source', t.source, 'paid_at', t.paid_at, 'overridden', t.overridden_by is not null,
        'shares', (select jsonb_agg(jsonb_build_object('kind', s.kind, 'who', coalesce((select name from app.staff where id = s.staff_id), (select name from public.cleanguys_fleets where id = s.fleet_id), 'CleanGuys'),
            'staff_id', s.staff_id, 'fleet_id', s.fleet_id, 'cents', s.cents, 'paid', s.paid_at is not null or (select status from app.payout where id = s.payout_id) = 'sent') order by s.kind) from app.tip_share s where s.tip_id = t.id))
        order by t.paid_at desc), '[]'::jsonb) from (select * from app.tip where status = 'paid' order by paid_at desc limit 300) t join public.cleanguys_jobs j on j.id = t.job_id) end,
    'owed', case when current_setting('app.staff_role', true) in ('admin', 'finance') then (select coalesce(jsonb_agg(jsonb_build_object('staff_id', o.staff_id, 'name', (select name from app.staff where id = o.staff_id), 'cents', o.c) order by o.c desc), '[]'::jsonb)
        from (select s.staff_id, sum(s.cents) c from app.tip_share s join app.tip t on t.id = s.tip_id where s.kind = 'sales' and s.paid_at is null and t.status = 'paid' group by 1) o) end,
    'staff', case when current_setting('app.staff_role', true) = 'admin' then (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb) from app.staff where active and role in ('sales', 'admin')) end) $$;

-- the job page: its tips and splits; the company's pay view: its tips
select pg_temp.patch_fn('app.job_get(jsonb)'::regprocedure, $old$'start', j.scheduled_time_start, 'end', j.scheduled_time_end, 'fleet_id', j.fleet_id,$old$,
  $new$'start', j.scheduled_time_start, 'end', j.scheduled_time_end, 'fleet_id', j.fleet_id,
    'tips', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'number', t.number, 'amount_cents', t.amount_cents, 'source', t.source, 'status', t.status, 'paid_at', t.paid_at,
        'shares', (select coalesce(jsonb_agg(jsonb_build_object('kind', s.kind, 'who', coalesce((select name from app.staff where id = s.staff_id), (select name from public.cleanguys_fleets where id = s.fleet_id), 'CleanGuys'), 'cents', s.cents) order by s.kind), '[]'::jsonb) from app.tip_share s where s.tip_id = t.id))
      order by t.created_at desc), '[]'::jsonb) from app.tip t where t.job_id = j.id and t.status = 'paid'),$new$);
select pg_temp.patch_fn('app.sub_earnings(jsonb)'::regprocedure,
  $old$    'totals', (select jsonb_build_object($old$,
  $new$    'tips', (select coalesce(jsonb_agg(jsonb_build_object('job_number', j.job_number, 'cents', s.cents, 'at', t.paid_at, 'status', coalesce(y.status, 'pending'), 'eligible_at', y.eligible_at) order by t.paid_at desc), '[]'::jsonb)
      from app.tip_share s join app.tip t on t.id = s.tip_id join public.cleanguys_jobs j on j.id = t.job_id left join app.payout y on y.id = s.payout_id where s.fleet_id = f.id and s.kind = 'crew' and t.status = 'paid'),
    'totals', (select jsonb_build_object('tips', (select coalesce(sum(s.cents), 0) from app.tip_share s join app.tip t on t.id = s.tip_id where s.fleet_id = f.id and s.kind = 'crew' and t.status = 'paid'), $new$);
select pg_temp.patch_fn('app.client_job(jsonb)'::regprocedure, $old$'cancel_reason', j.cancel_reason,$old$,
  $new$'cancel_reason', j.cancel_reason, 'tip_token', case when app.setting_bool('tips_on', true) and j.status in ('completed', 'invoiced', 'paid') then j.tip_token end,
    'tipped_cents', (select coalesce(sum(t.amount_cents), 0) from app.tip t where t.job_id = j.id and t.status = 'paid'),$new$);

-- the job-done email and text carry the tip link
select pg_temp.patch_fn('app.job_notice_vars(public.cleanguys_jobs)'::regprocedure, $old$'date', to_char(j.scheduled_date, 'FMDay, FMMonth FMDD'),$old$,
  $new$'date', to_char(j.scheduled_date, 'FMDay, FMMonth FMDD'), 'tip_url', case when app.setting_bool('tips_on', true) then app.setting_text('site_origin') || '/tip/' || j.tip_token end,$new$);

-- a tip's payout says so in the company's notice
select pg_temp.patch_fn('app.payout_sent_notice()'::regprocedure, $old$' for job ' || new.reference$old$,
  $new$case when new.reference like 'CG-T-%' then ' for tip ' else ' for job ' end || new.reference$new$);

insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('client_tip_thanks', 'client', 'transactional', 'Thanks for your tip', 'A client''s tip is paid.', false),
  ('subcontractor_tip', 'crew', 'transactional', 'A tip for your crew', 'A client''s tip is paid; the crew''s share is queued for payout.', false);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_read:tips' then return app.tips_list(p);
    when 'staff_do:tip_record' then perform app.require_role('dispatch', 'finance'); return app.tip_record(p);
    when 'staff_do:tip_staff_paid' then perform app.require_role('finance'); return app.tip_staff_paid(p);
    when 'admin_do:tip_override' then return app.tip_override(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'live_poll' then return app.live_poll(p);$old$,
  $new$    when 'live_poll' then return app.live_poll(p);
    when 'tip_page' then return app.tip_page(p);
    when 'tip_begin' then return app.tip_begin(p);$new$);

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f'
             and p.oid::regprocedure::text not in ('app.gsc_token()', 'app.gsc_token_set(text)') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
revoke all on all sequences in schema app from public, anon, authenticated;

update app.schema_marker set version = 46, applied_at = now();
