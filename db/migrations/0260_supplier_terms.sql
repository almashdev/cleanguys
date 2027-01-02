-- 0260_supplier_terms: the pay terms of each crew company (a share of the price or a set amount, better with more jobs, the fee of its own
-- site) and the commission of the person who brought it. See docs/changes.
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

insert into app.settings (key, value, section, label, hint) values
  ('sub_tier_days', '90', 'subcontractors', 'Count jobs for better pay over (days)', 'A company with its own pay terms can earn more from a number of finished jobs on. Jobs finished in this many days count.'),
  ('sub_commission_on', 'false', 'subcontractors', 'Commission for who brought a company', 'Off until you turn it on. When on, each payout you approve records the commission of the person who brought the company, if its pay terms say so. Finance pay it with their pay and mark it on Tips. Payouts approved before are not counted.');

-- ---------------------------------------------------------------- the terms: a new row each time, so the past stays readable
create table app.sub_terms (
  id               bigint generated always as identity primary key,
  fleet_id         uuid not null references public.cleanguys_fleets (id) on delete cascade,
  kind             text not null check (kind in ('standard', 'split', 'rate')),
  -- split: the company's share of the price before tax in basis points. rate: cents for each job.
  value            integer check (value > 0),
  tiers            jsonb not null default '[]' check (jsonb_typeof(tiers) = 'array' and jsonb_array_length(tiers) <= 5),
  site_fee_bps     integer check (site_fee_bps between 0 and 5000),
  brought_by       uuid references app.staff (id) on delete set null,
  commission_bps   integer not null default 0 check (commission_bps between 0 and 5000),
  commission_until date,
  note             text check (length(note) <= 500),
  set_by           uuid references app.staff (id) on delete set null,
  created_at       timestamptz not null default now(),
  check ((kind = 'standard') = (value is null)),
  check (kind <> 'split' or value <= 10000)
);
create index sub_terms_fleet on app.sub_terms (fleet_id, id desc);
create index sub_terms_brought_by on app.sub_terms (brought_by);
create index sub_terms_set_by on app.sub_terms (set_by);
alter table app.sub_terms enable row level security;
revoke all on app.sub_terms from public, anon, authenticated, service_role;

-- a job's payout that nobody typed: it follows the company, so another company gets its own
alter table public.cleanguys_jobs add column sub_payout_auto boolean not null default false;
alter table app.sub_payout drop constraint sub_payout_rule_check;
alter table app.sub_payout add constraint sub_payout_rule_check check (rule in ('margin', 'offer', 'platform_fee', 'terms'));

create function app.sub_terms_at(p_fleet uuid, p_at timestamptz default now()) returns app.sub_terms
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select t from app.sub_terms t where t.fleet_id = p_fleet and t.created_at <= p_at order by t.id desc limit 1 $$;

-- CleanGuys jobs the company finished in the days that count, up to that moment (its own site's jobs and come-back visits do not count)
create function app.sub_jobs_done(p_fleet uuid, p_at timestamptz default now()) returns integer
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select count(*)::integer from public.cleanguys_jobs j where j.fleet_id = p_fleet and j.site_id is null and j.redo_of is null and j.status in ('completed', 'invoiced', 'paid')
    and j.sub_done_at <= p_at and j.sub_done_at > p_at - make_interval(days => greatest(app.setting_int('sub_tier_days', 90), 1)) $$;

-- the share (basis points) or the amount (cents) with that many finished jobs
create function app.sub_terms_value(t app.sub_terms, p_done integer) returns integer
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce((select (x ->> 'value')::integer from jsonb_array_elements((t).tiers) x where (x ->> 'from')::integer <= p_done order by (x ->> 'from')::integer desc limit 1), (t).value) $$;

-- THE payout of a job for a company when nobody typed one. The terms and the count of jobs are those of the moment it took the job.
create function app.sub_company_payout(j public.cleanguys_jobs, p_fleet uuid, p_at timestamptz default now()) returns integer
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare t app.sub_terms := app.sub_terms_at(p_fleet, p_at); v_net integer := app.job_net_cents(j); v integer;
begin
  if t.id is null or t.kind = 'standard' then return app.sub_default_payout(j); end if;
  v := app.sub_terms_value(t, app.sub_jobs_done(p_fleet, p_at));
  return case t.kind when 'rate' then least(v, v_net) else round(v_net::numeric * v / 10000)::integer end;
end $$;

-- the terms in the company's words: the same lines in the email, on its account, in the app and for staff
create function app.sub_terms_words(t app.sub_terms) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(w order by n), '[]'::jsonb) from (
    select 0 n, case (t).kind when 'split' then 'You get ' || trim_scale((t).value / 100.0) || ' percent of the price before tax of each job.'
      when 'rate' then 'You get ' || app.money((t).value) || ' for each job, never more than its price before tax.'
      else 'You get ' || (100 - least(greatest(app.setting_int('sub_margin_pct', 30), 0), 95)) || ' percent of the price before tax of each job, the standard share.' end w
    union all
    select (x ->> 'from')::integer, 'From ' || (x ->> 'from') || ' finished job' || case when x ->> 'from' = '1' then '' else 's' end || ' in ' || greatest(app.setting_int('sub_tier_days', 90), 1) || ' days on: '
      || case (t).kind when 'split' then trim_scale((x ->> 'value')::integer / 100.0) || ' percent.' else app.money((x ->> 'value')::integer) || ' for each job.' end
      from jsonb_array_elements((t).tiers) x
    union all select 1000000, 'The fee on jobs from your own site is ' || trim_scale((t).site_fee_bps / 100.0) || ' percent.' where (t).site_fee_bps is not null) q $$;

create function app.pct_bps(p text, p_max integer) returns integer
language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare v text := replace(btrim(coalesce(p, ''), ' %'), ',', '.');
begin
  if v = '' then return null; end if;
  if v !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' or v::numeric > p_max then raise exception 'Write a percent from 0 to %, like 72.5.', p_max using errcode = 'P0001'; end if;
  return round(v::numeric * 100)::integer;
end $$;

create function app.sub_terms_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f public.cleanguys_fleets; t app.sub_terms; w app.sub_terms; x jsonb; v_from integer; v_val integer; v_fee integer; v_same boolean;
begin
  select * into f from public.cleanguys_fleets where id = (p ->> 'id')::uuid and not is_cleanguys for update;
  if not found then raise exception 'That company was not found.' using errcode = 'P0001'; end if;
  if f.status in ('declined', 'suspended') then raise exception 'This company does not work with us.' using errcode = 'P0001'; end if;
  w.fleet_id := f.id; w.kind := p ->> 'kind'; w.tiers := '[]'::jsonb;
  if coalesce(w.kind, '') not in ('standard', 'split', 'rate') then raise exception 'Choose how the company is paid.' using errcode = 'P0001'; end if;
  if w.kind <> 'standard' then
    w.value := case w.kind when 'split' then app.pct_bps(p ->> 'value', 100) else app.cents(nullif(btrim(p ->> 'value'), '')) end;
    if coalesce(w.value, 0) <= 0 then raise exception '%', case w.kind when 'split' then 'Write the company''s share as a percent, like 72.5.' else 'Write the amount for each job in dollars.' end using errcode = 'P0001'; end if;
    v_val := w.value; v_from := 0;
    for x in select e from jsonb_array_elements(case when jsonb_typeof(p -> 'tiers') = 'array' then p -> 'tiers' else '[]' end) e where btrim(coalesce(e ->> 'from', '') || coalesce(e ->> 'value', '')) <> '' loop
      if btrim(coalesce(x ->> 'from', '')) !~ '^[0-9]{1,4}$' or (x ->> 'from')::integer <= v_from then raise exception 'Each step starts at more jobs than the one before it.' using errcode = 'P0001'; end if;
      v_fee := case w.kind when 'split' then app.pct_bps(x ->> 'value', 100) else app.cents(nullif(btrim(x ->> 'value'), '')) end;
      if v_fee is null or v_fee <= v_val then raise exception 'Each step pays more than the one before it.' using errcode = 'P0001'; end if;
      v_from := (x ->> 'from')::integer; v_val := v_fee;
      w.tiers := w.tiers || jsonb_build_array(jsonb_build_object('from', v_from, 'value', v_val));
    end loop;
    if jsonb_array_length(w.tiers) > 5 then raise exception 'Five steps at most.' using errcode = 'P0001'; end if;
  end if;
  w.site_fee_bps := app.pct_bps(p ->> 'site_fee', 50);
  w.commission_bps := coalesce(app.pct_bps(p ->> 'commission', 50), 0);
  if coalesce(p ->> 'brought_by', '') ~ '^[0-9a-f-]{36}$' then
    select s.id into w.brought_by from app.staff s where s.id = (p ->> 'brought_by')::uuid and s.active and not app.is_agent(s.id);
    if w.brought_by is null then raise exception 'Choose a person who works here.' using errcode = 'P0001'; end if;
  end if;
  if w.commission_bps > 0 and w.brought_by is null then raise exception 'Choose who brought the company, or leave the commission empty.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'commission_until', '') is not null then
    if p ->> 'commission_until' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Choose the last day of the commission.' using errcode = 'P0001'; end if;
    w.commission_until := (p ->> 'commission_until')::date;
  end if;
  w.note := nullif(left(btrim(coalesce(p ->> 'note', '')), 500), '');
  t := app.sub_terms_at(f.id);
  v_same := t.id is not null and (t.kind, t.value, t.tiers, t.site_fee_bps, t.brought_by, t.commission_bps, t.commission_until, t.note) is not distinct from (w.kind, w.value, w.tiers, w.site_fee_bps, w.brought_by, w.commission_bps, w.commission_until, w.note);
  if not v_same then
    v_fee := app.wl_fee_bps(f.id);
    insert into app.sub_terms (fleet_id, kind, value, tiers, site_fee_bps, brought_by, commission_bps, commission_until, note, set_by, created_at)
    values (f.id, w.kind, w.value, w.tiers, w.site_fee_bps, w.brought_by, w.commission_bps, w.commission_until, w.note, app.actor(), clock_timestamp()) returning * into t;
    if w.site_fee_bps is not null then
      update app.sub_site set fee_bps = w.site_fee_bps, updated_at = now() where fleet_id = f.id;
      if found then perform app.sub_fee_tell(f.id, v_fee); end if;
    end if;
    insert into app.activity (kind, summary, url) values ('subcontractor', 'Pay terms of ' || f.name || ' set', '/staff/subcontractors/' || f.id);
  end if;
  -- the company always reads its terms on its account; the email goes only when the Admin ticks it
  if coalesce((p ->> 'tell')::boolean, false) then
    perform app.sub_tell(f.id, 'subcontractor_pay_terms', 'Your pay terms', '/onboarding', jsonb_build_object('terms', app.sub_terms_words(t)), t.id::text);
  end if;
  perform app.live_bump(array['subs', 'activity', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'same', v_same);
end $$;

-- for staff: the terms, what they come to now, and the ones before. Commission is for Admin and Finance.
create function app.sub_terms_view(p_fleet uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare t app.sub_terms := app.sub_terms_at(p_fleet); v_money boolean := current_setting('app.staff_role', true) in ('admin', 'finance'); v_done integer := app.sub_jobs_done(p_fleet);
begin
  return jsonb_build_object('kind', coalesce(t.kind, 'standard'), 'value', t.value, 'tiers', coalesce(t.tiers, '[]'), 'site_fee_bps', t.site_fee_bps, 'note', t.note,
    'words', case when t.id is null then app.sub_terms_words(row(null, p_fleet, 'standard', null, '[]'::jsonb, null, null, 0, null, null, null, now())::app.sub_terms) else app.sub_terms_words(t) end,
    'done', v_done, 'now', case when t.kind in ('split', 'rate') then app.sub_terms_value(t, v_done) end, 'set_at', t.created_at, 'set_by', (select name from app.staff where id = t.set_by),
    'commission', case when v_money then jsonb_build_object('on', app.setting_bool('sub_commission_on', false), 'brought_by', t.brought_by, 'name', (select name from app.staff where id = t.brought_by), 'bps', coalesce(t.commission_bps, 0), 'until', t.commission_until) end,
    'suggested', case when v_money and t.id is null then (select s.id from app.staff s join public.cleanguys_fleets f on f.id = p_fleet where s.active and f.referred_by in ('Sales: ' || s.name, 'Invited by ' || s.name) order by s.id limit 1) end,
    'staff', case when current_setting('app.staff_role', true) = 'admin' then (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name), '[]') from app.staff s where s.active and not app.is_agent(s.id)) end,
    'before', (select coalesce(jsonb_agg(jsonb_build_object('words', app.sub_terms_words(b), 'at', b.created_at, 'by', (select name from app.staff where id = b.set_by)) order by b.id desc), '[]')
      from (select * from app.sub_terms where fleet_id = p_fleet and id <> t.id order by id desc limit 10) b));
end $$;
select pg_temp.patch_fn('app.sub_get(jsonb)'::regprocedure, $o$    'decided_by', (select name$o$, $n$    'pay_terms', case when not f.is_cleanguys then app.sub_terms_view(f.id) end,
    'decided_by', (select name$n$);
-- for the company: the words and where it stands. Nothing about a commission.
select pg_temp.patch_fn('app.sub_home(jsonb)'::regprocedure, $o$    'unread', (select count(*)$o$, $n$    'pay_terms', (select jsonb_build_object('words', app.sub_terms_words(t), 'since', t.created_at, 'done', case when t.tiers <> '[]' then app.sub_jobs_done(f.id) end, 'days', app.setting_int('sub_tier_days', 90))
                  from app.sub_terms_at(f.id) t where t.id is not null),
    'unread', (select count(*)$n$);

-- ---------------------------------------------------------------- every place a payout is worked out
select pg_temp.patch_fn('app.job_offer_make(jsonb)'::regprocedure, $o$v_pay integer; v_exp$o$, $n$v_pay integer; v_one integer; v_auto boolean := nullif(btrim(coalesce(p ->> 'payout', '')), '') is null; v_exp$n$);
select pg_temp.patch_fn('app.job_offer_make(jsonb)'::regprocedure, $o$    insert into app.job_offer (job_id, fleet_id, mode, payout_cents, expires_at, offered_by) values (j.id, f.id, v_mode, v_pay,$o$,
  $n$    v_one := case when v_auto then app.sub_company_payout(j, f.id) else v_pay end;   -- its own terms, unless Dispatch typed an amount
    insert into app.job_offer (job_id, fleet_id, mode, payout_cents, expires_at, offered_by) values (j.id, f.id, v_mode, v_one,$n$);
select pg_temp.patch_fn('app.job_offer_make(jsonb)'::regprocedure, $o$'payout', app.money(v_pay)$o$, $n$'payout', app.money(v_one)$n$);
select pg_temp.patch_fn('app.job_offer_make(jsonb)'::regprocedure, $o$set sub_payout_cents = v_pay, updated_at$o$, $n$set sub_payout_cents = case when v_auto then null else v_pay end, sub_payout_auto = v_auto, updated_at$n$);
select pg_temp.patch_fn('app.job_offer_withdraw(jsonb)'::regprocedure, $o$set fleet_id = null, sub_accepted_at = null,$o$, $n$set fleet_id = null, sub_accepted_at = null, sub_payout_cents = case when sub_payout_auto then null else sub_payout_cents end,$n$);
select pg_temp.patch_fn('app.job_schedule(jsonb)'::regprocedure, $o$    sub_accepted_at = case when v_fleet$o$, $n$    sub_payout_cents = case when v_fleet is distinct from j.fleet_id and j.sub_payout_auto then null else sub_payout_cents end,
    sub_accepted_at = case when v_fleet$n$);
select pg_temp.patch_fn('app.job_schedule(jsonb)'::regprocedure, $o$app.money(coalesce(j.sub_payout_cents, app.sub_default_payout(j)))$o$, $n$app.money(coalesce(case when not j.sub_payout_auto then j.sub_payout_cents end, app.sub_company_payout(j, v_fleet)))$n$);
select pg_temp.patch_fn('app.job_recurring()'::regprocedure, $o$app.sub_default_payout(j)$o$, $n$app.sub_company_payout(j, s.fleet_id)$n$);
select pg_temp.patch_fn('app.first_choice_run()'::regprocedure, $o$app.sub_default_payout(j)$o$, $n$app.sub_company_payout(j, f.id)$n$);
select pg_temp.patch_fn('app.job_subs(jsonb)'::regprocedure, $o$jsonb_build_object('id', f.id, 'name', f.name, 'rating'$o$, $n$jsonb_build_object('id', f.id, 'name', f.name, 'payout_cents', app.sub_company_payout(j, f.id), 'rating'$n$);
-- a job given to a company without an offer shows what it pays
select pg_temp.patch_fn('app.sub_job_row(cleanguys_jobs, boolean)'::regprocedure, $o$'payout_cents', j.sub_payout_cents,$o$,
  $n$'payout_cents', coalesce(j.sub_payout_cents, case when j.fleet_id is not null and j.site_id is null then app.sub_company_payout(j, j.fleet_id, coalesce(j.sub_accepted_at, now())) end),$n$);
select pg_temp.patch_fn('app.sub_job_finish(uuid)'::regprocedure, $o$app.sub_default_payout(j)); v_rule := case when j.sub_payout_cents is null and j.fleet_payout_cad is null then 'margin' else 'offer' end;$o$,
  $n$app.sub_company_payout(j, f.id, coalesce(j.sub_accepted_at, now())));
    v_rule := case when j.sub_payout_cents is not null or j.fleet_payout_cad is not null then 'offer' when (app.sub_terms_at(f.id, coalesce(j.sub_accepted_at, now()))).kind in ('split', 'rate') then 'terms' else 'margin' end;$n$);
-- a large job: cents times basis points is more than a whole number holds
select pg_temp.patch_fn('app.sub_job_finish(uuid)'::regprocedure, $o$round(v_net * app.wl_fee_bps$o$, $n$round(v_net::numeric * app.wl_fee_bps$n$);
-- the fee of its own site: the site's own number, then the terms, then the standard fee
select pg_temp.patch_fn('app.wl_fee_bps(uuid)'::regprocedure, $o$where fleet_id = p_fleet), least$o$, $n$where fleet_id = p_fleet), (select (t).site_fee_bps from app.sub_terms_at(p_fleet) t), least$n$);

-- ---------------------------------------------------------------- the commission of who brought the company
create table app.sub_commission (
  id         uuid primary key default gen_random_uuid(),
  payout_id  uuid not null references app.sub_payout (id) on delete cascade,
  kind       text not null check (kind in ('earned', 'back')),
  staff_id   uuid not null references app.staff (id),
  cents      integer not null check (case kind when 'earned' then cents > 0 else cents < 0 end),
  bps        integer not null,
  paid_at    timestamptz,
  paid_by    uuid references app.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (payout_id, kind)
);
create index sub_commission_staff on app.sub_commission (staff_id, created_at desc);
create index sub_commission_paid_by on app.sub_commission (paid_by);
alter table app.sub_commission enable row level security;
revoke all on app.sub_commission from public, anon, authenticated, service_role;
-- what the payout earns for who brought the company when it is approved now: a percent of what CleanGuys keeps. No row: nothing
create function app.sub_commission_due(s app.sub_payout) returns table (staff_id uuid, cents integer, bps integer)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select t.brought_by, x.v, t.commission_bps from app.sub_terms_at(s.fleet_id) t, lateral (select round(s.kept_cents::numeric * coalesce(t.commission_bps, 0) / 10000)::integer as v) x
   where app.setting_bool('sub_commission_on', false) and t.brought_by is not null and x.v > 0 and (t.commission_until is null or (s.created_at at time zone 'America/Toronto')::date <= t.commission_until) $$;
-- an owner works alone in a small company; anybody else asks a colleague when the money is their own
create function app.own_money(p_staff uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select p_staff = app.actor() and not exists (select 1 from app.staff where id = app.actor() and owner) $$;
-- recorded when a person approves the payout, taken back when the payout is cancelled
create function app.sub_commission_note() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.status = 'approved' then
    insert into app.sub_commission (payout_id, kind, staff_id, cents, bps) select new.id, 'earned', d.staff_id, d.cents, d.bps from app.sub_commission_due(new) d on conflict do nothing;
    perform app.sub_commission_refund(new.job_id);
  elsif new.status = 'cancelled' then
    insert into app.sub_commission (payout_id, kind, staff_id, cents, bps) select payout_id, 'back', staff_id, -cents, bps from app.sub_commission where payout_id = new.id and kind = 'earned' on conflict do nothing;
    update app.todo set done_at = now(), closed_by = 'rule' where source = 'commission_refund:' || new.id and done_at is null;
  end if;
  return null;
end $$;
insert into app.todo_rule (src, role, admin_only) values ('commission_refund', 'admin', 'It is about the pay of a colleague, so an Admin decides it.');
-- the client got money back on a job that earned a commission: an Admin decides. The commission changes by itself only when the payout is cancelled
create function app.sub_commission_refund(p_job uuid) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c app.sub_commission; s app.sub_payout; v_num text; v_back bigint; v_net bigint; v_share bigint; v_title text; v_words text;
begin
  select * into s from app.sub_payout where job_id = p_job;
  select * into c from app.sub_commission where payout_id = s.id and kind = 'earned';
  if c.id is null or s.status <> 'approved' then return; end if;
  select coalesce(sum(p.refunded_cents), 0) into v_back from app.payment p where p.reference = any (app.job_refs(p_job)) and p.kind in ('charge', 'manual') and p.status = 'succeeded';
  if v_back <= 0 then return; end if;
  v_net := round(v_back * 10000.0 / (10000 + app.setting_int('tax_rate_bp', 1300)));
  v_share := round(c.cents::numeric * least(v_net, s.kept_cents) / s.kept_cents);
  select job_number into v_num from public.cleanguys_jobs where id = p_job;
  v_title := 'Look at the commission of job ' || v_num || ': ' || app.money(v_back) || ' went back to the client';
  v_words := coalesce((select name from app.staff where id = c.staff_id), 'Staff') || ' has ' || app.money(c.cents) || ' for this job. ' || app.money(v_back) || ' is ' || app.money(v_net) || ' before tax, and we kept ' || app.money(s.kept_cents)
    || ', so the same share of the commission is ' || app.money(v_share) || '. Nothing changed by itself. Cancelling the payout, while it is not sent, takes the whole commission back.';
  update app.todo set title = v_title, detail = v_words where source = 'commission_refund:' || s.id and done_at is null;
  if not found and not exists (select 1 from app.todo where source = 'commission_refund:' || s.id and title = v_title) then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, fleet_id, url)
    values (v_title, v_words, 2, 'commission_refund:' || s.id, 'commission_refund', 'admin', now() + interval '3 days', (now() at time zone 'America/Toronto')::date + 3, p_job, s.fleet_id, '/staff/payouts?on=' || s.id);
    perform app.live_bump(array['todos']);
  end if;
end $$;
create function app.sub_commission_refunded() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_job uuid;
begin
  for v_job in select j.id from public.cleanguys_jobs j where j.job_number = new.reference
    union select j.id from public.cleanguys_quotes q join public.cleanguys_jobs j on j.quote_id = q.id where q.number = new.reference
    union select i.job_id from public.cleanguys_invoices i where i.number = new.reference and i.job_id is not null loop
    perform app.sub_commission_refund(v_job);
  end loop;
  return null;
end $$;
create trigger payment_commission_refund after update of refunded_cents on app.payment for each row when (new.refunded_cents > old.refunded_cents) execute function app.sub_commission_refunded();
create trigger sub_commission_note after update of status on app.sub_payout for each row when (new.status is distinct from old.status) execute function app.sub_commission_note();
create function app.sub_commission_paid(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v bigint; n integer;
begin
  if app.own_money((p ->> 'staff_id')::uuid) then raise exception 'This commission is your own, so another person marks it as paid.' using errcode = '42501'; end if;
  perform 1 from app.sub_commission where staff_id = (p ->> 'staff_id')::uuid and paid_at is null for update;
  select coalesce(sum(cents), 0) into v from app.sub_commission where staff_id = (p ->> 'staff_id')::uuid and paid_at is null;
  if v <= 0 then raise exception 'Nothing is owed to this person.' using errcode = 'P0001'; end if;
  if p ->> 'cents' is distinct from v::text then raise exception 'The amount is % now. Load the page again, look at it and press again.', app.money(v) using errcode = 'P0001'; end if;
  update app.sub_commission set paid_at = now(), paid_by = app.actor() where staff_id = (p ->> 'staff_id')::uuid and paid_at is null;
  get diagnostics n = row_count;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'commission.paid', p ->> 'staff_id', jsonb_build_object('rows', n, 'cents', v));
  perform app.live_bump(array['tips']);
  return jsonb_build_object('ok', true, 'cents', v);
end $$;
create function app.sub_commission_rows(p_staff uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'job_id', j.id, 'job_number', j.job_number, 'company', f.name, 'who', (select name from app.staff where id = c.staff_id), 'cents', c.cents, 'bps', c.bps, 'at', c.created_at, 'paid_at', c.paid_at) order by c.created_at desc), '[]')
    from (select * from app.sub_commission where p_staff is null or staff_id = p_staff order by created_at desc limit 300) c
    join app.sub_payout s on s.id = c.payout_id join public.cleanguys_jobs j on j.id = s.job_id join public.cleanguys_fleets f on f.id = s.fleet_id $$;
-- who approves a payout sees what it earns for whom, and approves exactly that; never the commission of their own
select pg_temp.patch_fn('app.sub_payout_decide(jsonb)'::regprocedure, $o$    if current_setting('app.staff_role', true) <> 'admin' and s.payout_cents >$o$, $n$    if exists (select 1 from app.sub_commission_due(s) d where app.own_money(d.staff_id)) then raise exception 'This payout earns your own commission, so another person approves it.' using errcode = '42501'; end if;
    if (p ? 'cents' or exists (select 1 from app.sub_commission_due(s))) and (p ->> 'cents' is distinct from s.payout_cents::text or coalesce(p ->> 'commission_cents', '0') is distinct from coalesce((select d.cents from app.sub_commission_due(s) d), 0)::text) then
      raise exception 'The amounts changed. Load the page again, look at them and press again.' using errcode = 'P0001'; end if;
    if current_setting('app.staff_role', true) <> 'admin' and s.payout_cents >$n$);
select pg_temp.patch_fn('app.sub_payouts_list(jsonb)'::regprocedure, $o$'rule', s.rule,$o$, $n$'rule', s.rule, 'commission', case when s.status in ('waiting', 'held') then (select jsonb_build_object('cents', d.cents, 'name', (select name from app.staff where id = d.staff_id), 'own', app.own_money(d.staff_id)) from app.sub_commission_due(s) d) end,$n$);
select pg_temp.patch_fn('app.tips_list(jsonb)'::regprocedure, $o$    'mine_owed_cents',$o$, $n$    'commission', jsonb_build_object('on', app.setting_bool('sub_commission_on', false), 'mine', app.sub_commission_rows(app.actor()),
      'mine_owed_cents', (select coalesce(sum(cents), 0) from app.sub_commission where staff_id = app.actor() and paid_at is null),
      'all', case when current_setting('app.staff_role', true) in ('admin', 'finance') then app.sub_commission_rows(null) end,
      'owed', case when current_setting('app.staff_role', true) in ('admin', 'finance') then (select coalesce(jsonb_agg(jsonb_build_object('staff_id', o.staff_id, 'name', (select name from app.staff where id = o.staff_id), 'cents', o.c, 'own', app.own_money(o.staff_id)) order by o.c desc), '[]')
        from (select staff_id, sum(cents) c from app.sub_commission where paid_at is null group by 1 having sum(cents) <> 0) o) end),
    'mine_owed_cents',$n$);

-- the books: the cost when it is earned, the bank when it is paid with pay
insert into app.ledger_account (code, name, type, note) values
  ('2220', 'Commissions owed to staff', 'liability', 'The commission of the person who brought a company, paid with pay'),
  ('5120', 'Sales commissions', 'expense', 'Earned by staff on the payouts of companies they brought');
alter table app.journal drop constraint journal_kind_check;
alter table app.journal add constraint journal_kind_check check (kind in ('payment', 'refund', 'sub_cost', 'payout', 'payout_reversal', 'tip_paid', 'dispute', 'expense', 'manual', 'reversal', 'gift_card', 'referral', 'commission', 'commission_paid'));
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$    order by 2 limit v_lim$o$, $n$    union all select 'commission:' || c.id, 12, c.id::text from app.sub_commission c where not exists (select 1 from app.journal j where j.source_key = 'commission:' || c.id)
    union all select 'commission_paid:' || c.id, 13, c.id::text from app.sub_commission c where c.paid_at is not null and not exists (select 1 from app.journal j where j.source_key = 'commission_paid:' || c.id)
    order by 2 limit v_lim$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$        when 11 then$o$, $n$        when 12 then perform app.ledger_post(r.k, 'commission', (c.created_at at time zone 'America/Toronto')::date, j.job_number, case when c.cents > 0 then 'Sales commission on job ' else 'Sales commission taken back on job ' end || j.job_number,
            jsonb_build_array(jsonb_build_object('a', '5120', 'cents', c.cents), jsonb_build_object('a', '2220', 'party', c.staff_id, 'cents', -c.cents)))
          from app.sub_commission c join app.sub_payout s on s.id = c.payout_id join public.cleanguys_jobs j on j.id = s.job_id where c.id = r.i::uuid;
        when 13 then perform app.ledger_post(r.k, 'commission_paid', (c.paid_at at time zone 'America/Toronto')::date, j.job_number, 'Commission paid with pay: ' || coalesce((select name from app.staff where id = c.staff_id), 'staff'),
            jsonb_build_array(jsonb_build_object('a', '2220', 'party', c.staff_id, 'cents', c.cents), jsonb_build_object('a', '1010', 'cents', -c.cents)))
          from app.sub_commission c join app.sub_payout s on s.id = c.payout_id join public.cleanguys_jobs j on j.id = s.job_id where c.id = r.i::uuid;
        when 11 then$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$in ('2000', '2200', '2210')$o$, $n$in ('2000', '2200', '2210', '2220')$n$);
select pg_temp.patch_fn('app.accounting(jsonb)'::regprocedure, $o$in ('2000', '2200', '2210')$o$, $n$in ('2000', '2200', '2210', '2220')$n$);

-- ---------------------------------------------------------------- notice, settings, doors
insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('subcontractor_pay_terms', 'client', 'transactional', 'Your pay terms', 'An Admin sets the pay terms of a company and ticks the email');
select pg_temp.patch_fn('app.push_title(text)'::regprocedure, $o$    when 'subcontractor_week' then$o$, $n$    when 'subcontractor_pay_terms' then 'Your pay terms'
    when 'subcontractor_week' then$n$);
select pg_temp.patch_fn('app.setting_fit(text, jsonb, jsonb)'::regprocedure, $o$  if p_key in ('wl_domain_price_cents',$o$, $n$  if p_key = 'sub_tier_days' and (coalesce(t, '') !~ '^[0-9]{1,3}$' or t::integer < 1) then raise exception 'Write a whole number of days from 1 to 999.' using errcode = 'P0001'; end if;
  if p_key in ('wl_domain_price_cents',$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'admin_do:crew_first' then$old$, $new$    when 'admin_do:sub_pay_terms_set' then return app.sub_terms_set(p);
    when 'staff_do:commission_paid' then perform app.require_role('finance'); return app.sub_commission_paid(p);
    when 'admin_do:crew_first' then$new$);
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('sub_terms_at', 'sub_jobs_done', 'sub_terms_value', 'sub_company_payout', 'sub_terms_words', 'pct_bps', 'sub_terms_set', 'sub_terms_view', 'sub_commission_note', 'sub_commission_paid', 'sub_commission_rows', 'sub_commission_due', 'own_money', 'sub_commission_refund', 'sub_commission_refunded') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 260, applied_at = now();
