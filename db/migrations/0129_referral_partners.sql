-- 0129 Referral partners (D9): realtors, property managers and cleaners who send clients. Each has a link and a code; the
-- lead it brings is tagged, a commission is earned when that job is done and paid, and taken back when money goes back.
-- Finance prepare the payout; it then follows the same path as every other payout. Nothing is paid by itself.
-- (A "partner" elsewhere in this database is a subcontractor's own site: this is something else.)
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint) values
  ('referral_commission_bp', '500', 'referrals', 'Referral commission (basis points)', 'What a referral partner earns on a client''s job, before tax. 500 is 5%. A change counts for jobs paid from then on.'),
  ('referral_hold_days', '14', 'referrals', 'Hold before a referral payout goes (days)', 'Counted from the day Finance prepare the payout. A refund in this time cancels it.'),
  ('referral_payout_min_cents', '2500', 'referrals', 'Smallest referral payout (cents)', 'Finance get a To-do once a partner is owed this much.');
insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('referral_partner_invite', 'client', 'transactional', 'Your referral link', 'Staff add a referral partner or send a new private link.', false),
  ('referral_partner_earned', 'client', 'transactional', 'Referral commission earned', 'A job from a client the partner sent is done and paid.', false);
insert into app.ledger_account (code, name, type, cra_line, note, expense) values
  ('5110', 'Referral commissions', 'expense', null, 'Earned by referral partners on jobs that were paid', false);

create table app.referral_partner (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name       text not null check (length(name) between 2 and 120),
  kind       text not null check (kind in ('realtor', 'property_manager', 'cleaner', 'other')),
  email      text not null unique check (email = lower(email) and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$'),
  phone      text check (phone ~ '^\+[0-9]{8,15}$'),
  code       text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  view_token uuid not null unique default gen_random_uuid(),
  active     boolean not null default true,
  created_by uuid references app.staff (id)
);
create index referral_partner_created_by on app.referral_partner (created_by);
alter table app.lead add column referral_partner_id uuid references app.referral_partner (id);
create index lead_referral_partner on app.lead (referral_partner_id) where referral_partner_id is not null;
-- append only: the first line of a job is what it earned, a later line is what a refund took back (or a won dispute gave again)
create table app.referral_earning (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  partner_id uuid not null references app.referral_partner (id),
  job_id     uuid not null references public.cleanguys_jobs (id),
  base_cents integer not null check (base_cents >= 0),
  rate_bp    integer not null check (rate_bp between 0 and 10000),
  cents      integer not null check (cents <> 0)
);
create index referral_earning_partner on app.referral_earning (partner_id);
create index referral_earning_job on app.referral_earning (job_id);
alter table app.referral_partner enable row level security;
alter table app.referral_earning enable row level security;
revoke all on app.referral_partner, app.referral_earning from public, anon, authenticated;

create function app.referral_link(p app.referral_partner) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.setting_text('site_origin') || '/quote?ref=' || p.code $$;
create function app.referral_page(p app.referral_partner) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.setting_text('site_origin') || '/refer/' || p.view_token $$;
-- earned less what was put in a payout: below zero after a refund on money already paid out, and the next jobs make it up
create function app.referral_owed(p_partner uuid) returns bigint language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select sum(cents) from app.referral_earning where partner_id = p_partner), 0)
       - coalesce((select sum(amount_cents - reversed_cents) from app.payout where party_id = p_partner and status <> 'canceled'), 0) $$;
create function app.referral_rate() returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select least(greatest(app.setting_int('referral_commission_bp', 500), 0), 10000) $$;

-- ------------------------------------------------------------------ the lead: null when tagged, else why not
create function app.referral_tag(p_lead uuid, p_code text) returns text language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare l app.lead; r app.referral_partner;
begin
  select * into r from app.referral_partner where code = upper(btrim(coalesce(p_code, ''))) and active;
  if r.id is null then return 'No active referral partner has that code.'; end if;
  select * into l from app.lead where id = p_lead for update;
  if l.referral_partner_id is not null then return 'This lead already has a referral partner.'; end if;
  if app.email_key(l.email) = app.email_key(r.email) or l.phone = r.phone then return 'A partner cannot refer themselves.'; end if;
  if exists (select 1 from public.cleanguys_jobs j join public.cleanguys_customers c on c.id = j.customer_id where lower(j.customer_email) = l.email or app.phone_e164(c.phone) = l.phone) then return 'This client already had a job with us, so no referral is owed.'; end if;
  update app.lead set referral_partner_id = r.id, updated_at = now() where id = l.id;
  return null;
end $$;
create function app.referral_lead(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare l app.lead; v_no text;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid;
  if l.id is null or not app.lead_seen(l.owner_id) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  v_no := app.referral_tag(l.id, p ->> 'code');
  if v_no is not null then raise exception '%', v_no using errcode = 'P0001'; end if;
  insert into app.lead_note (lead_id, staff_id, body) values (l.id, app.actor(), 'Referred by code ' || upper(btrim(p ->> 'code')));
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;
-- a client is never refused over a referral code: a wrong one is simply not kept
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $old$  v_lead := app.lead_upsert(p, 'quote');$old$, $new$  v_lead := app.lead_upsert(p, 'quote');
  if nullif(btrim(p ->> 'ref'), '') is not null then perform app.referral_tag(v_lead, p ->> 'ref'); end if;$new$);
select pg_temp.patch_fn('app.lead_merge(jsonb)'::regprocedure, $old$visitor = coalesce(visitor, d.visitor),$old$, $new$visitor = coalesce(visitor, d.visitor), referral_partner_id = coalesce(referral_partner_id, d.referral_partner_id),$new$);
select pg_temp.patch_fn('app.lead_row(app.lead)'::regprocedure, $old$'landing', l.landing,$old$, $new$'landing', l.landing, 'referred_by', (select name from app.referral_partner where id = l.referral_partner_id),$new$);

-- ------------------------------------------------------------------ earned, and taken back
create function app.referral_sync(p_job uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; r app.referral_partner; e app.referral_earning; v_client text; v_gross bigint; v_net bigint; v_had bigint; v_diff bigint; v_owed bigint; y record;
begin
  select * into j from public.cleanguys_jobs where id = p_job;
  select l.referral_partner_id into r.id from public.cleanguys_quotes q join app.quote_request x on x.id = q.quote_request_id join app.lead l on l.id = x.lead_id where q.id = j.quote_id;
  if r.id is null then return; end if;
  select * into r from app.referral_partner where id = r.id for update;
  select * into e from app.referral_earning where job_id = j.id order by created_at limit 1;
  select coalesce(sum(m.took), 0), coalesce(sum(case when m.disputed then 0 else greatest(m.took - m.refunded_cents, 0) end), 0) into v_gross, v_net
    from (select p.captured_cents - app.payment_tip_cents(p.id) as took, p.refunded_cents, p.disputed from app.payment p
           where p.reference = any (app.job_refs(j.id)) and p.kind in ('charge', 'manual') and p.status = 'succeeded') m;
  if e.id is null then
    if j.status not in ('completed', 'invoiced', 'paid') or v_net <= 0 or (app.job_money(j.id) ->> 'balance_cents')::bigint > 0 then return; end if;
    e.base_cents := app.job_net_cents(j); e.rate_bp := app.referral_rate(); e.partner_id := r.id;
  end if;
  select coalesce(sum(cents), 0) into v_had from app.referral_earning where job_id = j.id;
  v_diff := round(e.base_cents::numeric * e.rate_bp / 10000 * v_net / greatest(v_gross, 1)) - v_had;
  if v_diff = 0 then return; end if;
  insert into app.referral_earning (partner_id, job_id, base_cents, rate_bp, cents) values (e.partner_id, j.id, e.base_cents, e.rate_bp, v_diff);
  if e.id is null then
    perform app.notify('referral_partner_earned', r.email, jsonb_build_object('first_name', app.first_name(r.name), 'amount', app.money(v_diff),
      'service', app.services_of(j.quote_id, j.service_type), 'page_url', app.referral_page(r)), 'referral_partner_earned:' || j.id);
  end if;
  -- money went back: a payout that has not left yet and is no longer covered is cancelled, newest first (one that was tried stays: the bank side may hold it)
  v_owed := app.referral_owed(e.partner_id);
  if v_owed < 0 then
    for y in select * from app.payout where party_id = e.partner_id and status in ('pending', 'held', 'failed') and transfer_id is null and request_id is null order by created_at desc for update loop
      exit when v_owed >= 0;
      update app.payout set status = 'canceled', hold_reason = 'A refund on job ' || j.job_number || ' took this commission back.', updated_at = now() where id = y.id;
      insert into app.audit_log (actor, action, subject, detail) values ('system', 'payout.cancel', y.id::text, jsonb_build_object('reason', 'referral refund', 'job', j.job_number));
      v_owed := v_owed + y.amount_cents;
    end loop;
  end if;
  perform app.referral_todo(e.partner_id);
  perform app.live_bump(array['referrals', 'todos', 'payouts']);
end $$;
-- one open To-do for Finance while a partner is owed enough to pay
create function app.referral_todo(p_partner uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_owed bigint := app.referral_owed(p_partner); v_key text := 'referral:' || p_partner; v_title text;
begin
  if v_owed < greatest(app.setting_int('referral_payout_min_cents', 2500), 1) then
    update app.todo set done_at = now(), closed_by = 'rule' where source = v_key and done_at is null;
    return;
  end if;
  v_title := 'Prepare the referral payout of ' || app.money(v_owed) || ' for ' || (select name from app.referral_partner where id = p_partner);
  update app.todo set title = v_title where source = v_key and done_at is null;
  if not found then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
    values (v_title, 'Open the partner, check the jobs and prepare the payout. This closes itself when it is prepared.', 2, v_key, 'referral_payout', 'finance', now() + interval '7 days',
      (now() at time zone 'America/Toronto')::date + 7, '/staff/referrals?id=' || p_partner);
  end if;
end $$;
-- taking a payment or closing a job never fails over a commission: Finance hear of it instead
create function app.referral_try(p_job uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform app.referral_sync(p_job);
exception when others then
  if not exists (select 1 from app.todo where kind = 'referral_failed' and job_id = p_job and done_at is null) then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
    values ('A referral commission could not be worked out: check the job', left(sqlerrm, 300), 2, 'system', 'referral_failed', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, p_job, '/staff/jobs/' || p_job);
  end if;
end $$;
create function app.referral_payment_moved() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_job uuid;
begin
  select j.id into v_job from public.cleanguys_jobs j where j.job_number = new.reference
    union select j.id from public.cleanguys_quotes q join public.cleanguys_jobs j on j.quote_id = q.id where q.number = new.reference
    union select i.job_id from public.cleanguys_invoices i where i.number = new.reference and i.job_id is not null limit 1;
  if v_job is not null then perform app.referral_try(v_job); end if;
  return new;
end $$;
create trigger referral_payment_moved after insert or update of status, captured_cents, refunded_cents, disputed, reference on app.payment
  for each row when (new.kind in ('charge', 'manual')) execute function app.referral_payment_moved();
create function app.referral_job_moved() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin perform app.referral_try(new.id); return new; end $$;
create trigger referral_job_moved after update of status on public.cleanguys_jobs for each row when (new.quote_id is not null and new.status is distinct from old.status) execute function app.referral_job_moved();
-- a payout that was cancelled or came back is owed again
create function app.referral_payout_moved() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if exists (select 1 from app.referral_partner where id = new.party_id) then perform app.referral_todo(new.party_id); end if;
  return new;
end $$;
create trigger referral_payout_moved after insert or update of status, reversed_cents on app.payout for each row when (new.reference like 'CG-R-%') execute function app.referral_payout_moved();

-- ------------------------------------------------------------------ the desk
create function app.referral_row(r app.referral_partner) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('id', r.id, 'name', r.name, 'kind', r.kind, 'code', r.code, 'link', app.referral_link(r), 'active', r.active, 'created_at', r.created_at,
    'leads', (select count(*) from app.lead where referral_partner_id = r.id and merged_into is null),
    'jobs', (select count(distinct job_id) from app.referral_earning where partner_id = r.id),
    'earned_cents', (select coalesce(sum(cents), 0) from app.referral_earning where partner_id = r.id),
    'sent_cents', (select coalesce(sum(amount_cents - reversed_cents), 0) from app.payout where party_id = r.id and status in ('sent', 'reversed')),
    'preparing_cents', (select coalesce(sum(amount_cents), 0) from app.payout where party_id = r.id and status in ('pending', 'held', 'sending', 'failed')),
    'owed_cents', app.referral_owed(r.id)) $$;
create function app.referral_list(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('rate_bp', app.referral_rate(), 'min_cents', app.setting_int('referral_payout_min_cents', 2500),
    'rows', (select coalesce(jsonb_agg(app.referral_row(r) order by r.active desc, r.name), '[]'::jsonb) from app.referral_partner r),
    'one', (select app.referral_row(r) || jsonb_build_object('email', r.email, 'phone', r.phone,
        'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'at', e.created_at, 'job_id', e.job_id, 'job_number', j.job_number, 'base_cents', e.base_cents, 'rate_bp', e.rate_bp, 'cents', e.cents) order by e.created_at desc, e.id), '[]'::jsonb)
          from app.referral_earning e join public.cleanguys_jobs j on j.id = e.job_id where e.partner_id = r.id),
        'payouts', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'reference', y.reference, 'cents', y.amount_cents, 'status', y.status, 'eligible_at', y.eligible_at, 'sent_at', y.sent_at, 'why', y.hold_reason) order by y.created_at desc), '[]'::jsonb)
          from app.payout y where y.party_id = r.id)) from app.referral_partner r where r.id::text = p ->> 'id')) $$;

create function app.referral_invite(r app.referral_partner) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  select app.notify('referral_partner_invite', r.email, jsonb_build_object('first_name', app.first_name(r.name), 'code', r.code, 'share_url', app.referral_link(r), 'page_url', app.referral_page(r),
    'percent', trim_scale(app.referral_rate() / 100.0) || '%'), 'referral_partner_invite:' || r.view_token) $$;
create function app.referral_add(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.referral_partner; v_name text := btrim(coalesce(p ->> 'name', '')); v_email text := lower(btrim(coalesce(p ->> 'email', ''))); v_phone text := nullif(btrim(coalesce(p ->> 'phone', '')), ''); v_code text;
begin
  if length(v_name) not between 2 and 120 then raise exception 'Add the partner''s name.' using errcode = 'P0001'; end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'That email address does not look right.' using errcode = 'P0001'; end if;
  if v_phone is not null and v_phone !~ '^\+[0-9]{8,15}$' then raise exception 'That phone number does not look right. Include the area code.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'kind', '') not in ('realtor', 'property_manager', 'cleaner', 'other') then raise exception 'Choose what kind of partner this is.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.referral_partner where email = v_email) then raise exception 'A partner with that email is already on the list.' using errcode = 'P0001'; end if;
  -- six characters, none that read alike (0 O, 1 I L)
  loop
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 31), 1), '') into v_code from (select uuid_send(gen_random_uuid()) b) x, generate_series(0, 5) i;
    exit when not exists (select 1 from app.referral_partner where code = v_code);
  end loop;
  insert into app.referral_partner (name, kind, email, phone, code, created_by) values (v_name, p ->> 'kind', v_email, v_phone, v_code, app.actor()) returning * into r;
  perform app.referral_invite(r);
  perform app.live_bump(array['referrals']);
  return jsonb_build_object('ok', true, 'id', r.id, 'code', r.code);
end $$;
create function app.referral_change(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.referral_partner;
begin
  case p ->> 'do'
    when 'pause' then update app.referral_partner set active = false where id = (p ->> 'id')::uuid returning * into r;
    when 'resume' then update app.referral_partner set active = true where id = (p ->> 'id')::uuid returning * into r;
    -- the old private link stops working
    when 'new_link' then update app.referral_partner set view_token = gen_random_uuid() where id = (p ->> 'id')::uuid returning * into r; if r.id is not null then perform app.referral_invite(r); end if;
    else raise exception 'Choose what to change.' using errcode = 'P0001';
  end case;
  if r.id is null then raise exception 'That partner was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['referrals']);
  return jsonb_build_object('ok', true);
end $$;
-- everything owed goes in one payout; it waits the hold days and is then sent like any other
create function app.referral_payout(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.referral_partner; v_owed bigint; v_min integer := app.setting_int('referral_payout_min_cents', 2500); v_id uuid;
begin
  select * into r from app.referral_partner where id = (p ->> 'id')::uuid for update;
  if r.id is null then raise exception 'That partner was not found.' using errcode = 'P0001'; end if;
  v_owed := app.referral_owed(r.id);
  if v_owed <= 0 or v_owed < v_min then raise exception 'Payouts start at %. This partner is owed %.', app.money(greatest(v_min, 1)), app.money(greatest(v_owed, 0)) using errcode = 'P0001'; end if;
  if (p ->> 'cents')::bigint is distinct from v_owed then raise exception 'The amount changed to %. Check it and press again.', app.money(v_owed) using errcode = 'P0001'; end if;
  if current_setting('app.staff_role', true) <> 'admin' and v_owed > app.setting_int('sub_payout_finance_limit_cents', 150000) then
    raise exception 'This payout is above the Finance limit of %. An Admin prepares it.', app.money(app.setting_int('sub_payout_finance_limit_cents', 150000)) using errcode = 'P0001';
  end if;
  v_id := app.payout_queue(jsonb_build_object('party_id', r.id, 'amount_cents', v_owed, 'hold', app.setting_int('referral_hold_days', 14) || ' days',
    'reference', 'CG-R-' || r.code || '-' || (select count(*) + 1 from app.payout where party_id = r.id)));
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'referral.payout', v_id::text, jsonb_build_object('partner', r.id, 'cents', v_owed));
  perform app.live_bump(array['referrals', 'payouts', 'todos']);
  return jsonb_build_object('ok', true, 'payout_id', v_id);
end $$;

-- ------------------------------------------------------------------ the partner's own page: numbers only, never who the client is
create function app.referral_view(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.referral_row(r) - 'id' || jsonb_build_object('first_name', app.first_name(r.name), 'rate_bp', app.referral_rate(), 'min_cents', app.setting_int('referral_payout_min_cents', 2500),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('on', (e.created_at at time zone 'America/Toronto')::date, 'service', app.services_of(j.quote_id, j.service_type), 'cents', e.cents) order by e.created_at desc, e.id), '[]'::jsonb)
      from (select * from app.referral_earning where partner_id = r.id order by created_at desc limit 100) e join public.cleanguys_jobs j on j.id = e.job_id),
    'payouts', (select coalesce(jsonb_agg(jsonb_build_object('cents', y.amount_cents - y.reversed_cents, 'sent', y.status = 'sent', 'on', (coalesce(y.sent_at, y.eligible_at) at time zone 'America/Toronto')::date) order by y.created_at desc), '[]'::jsonb)
      from app.payout y where y.party_id = r.id and y.status not in ('canceled', 'reversed')))
    from app.referral_partner r where r.view_token::text = p ->> 'token' $$;

-- ------------------------------------------------------------------ the books and the payout screens know a partner by name
select pg_temp.patch_fn('app.s_payout_approvals(jsonb)'::regprocedure, $old$(select f.name from public.cleanguys_fleets f where f.id = (x ->> 'party_id')::uuid)$old$,
  $new$coalesce((select f.name from public.cleanguys_fleets f where f.id = (x ->> 'party_id')::uuid), (select r.name from app.referral_partner r where r.id = (x ->> 'party_id')::uuid))$new$);
select pg_temp.patch_fn('app.ledger_party(uuid)'::regprocedure, $old$(select name from app.staff where id = p_id),$old$, $new$(select name from app.staff where id = p_id), (select name from app.referral_partner where id = p_id),$new$);
alter table app.journal drop constraint journal_kind_check;
alter table app.journal add constraint journal_kind_check check (kind in ('payment', 'refund', 'sub_cost', 'payout', 'payout_reversal', 'tip_paid', 'dispute', 'expense', 'manual', 'reversal', 'gift_card', 'referral'));
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $old$    order by 2 limit v_lim$old$,
  $new$    union all select 'referral:' || g.id, 11, g.id::text from app.referral_earning g where not exists (select 1 from app.journal j where j.source_key = 'referral:' || g.id)
    order by 2 limit v_lim$new$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $old$        else perform app.ledger_post(r.k, 'expense',$old$,
  $new$        when 11 then perform app.ledger_post(r.k, 'referral', (g.created_at at time zone 'America/Toronto')::date, j.job_number, case when g.cents > 0 then 'Referral commission on job ' else 'Referral commission taken back on job ' end || j.job_number,
            jsonb_build_array(jsonb_build_object('a', '5110', 'cents', g.cents), jsonb_build_object('a', '2000', 'party', g.partner_id, 'cents', -g.cents)))
          from app.referral_earning g join public.cleanguys_jobs j on j.id = g.job_id where g.id = r.i::uuid;
        else perform app.ledger_post(r.k, 'expense',$new$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $old$else 'Payout to the subcontractor for ' end$old$, $new$when o.reference like 'CG-R-%' then 'Payout to the referral partner for ' else 'Payout to the subcontractor for ' end$new$);

-- the payout list to the banks names a referral partner too
select pg_temp.patch_fn('app.s_payout_approvals(jsonb)'::regprocedure, $old$(select f.name from public.cleanguys_fleets f where f.id = y.party_id)$old$,
  $new$coalesce((select f.name from public.cleanguys_fleets f where f.id = y.party_id), (select r.name from app.referral_partner r where r.id = y.party_id))$new$);

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_sub_watch' then$old$, $new$    when 'referral_view' then return app.referral_view(p);
    when 'job_sub_watch' then$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:lead_merge' then$old$, $new$    when 'staff_read:referrals' then perform app.require_role('sales', 'finance'); return app.referral_list(p);
    when 'staff_do:referral_add' then perform app.require_role('sales'); return app.referral_add(p);
    when 'staff_do:referral_change' then perform app.require_role('sales'); return app.referral_change(p);
    when 'staff_do:referral_lead' then perform app.require_role('sales'); return app.referral_lead(p);
    when 'staff_do:referral_payout' then perform app.require_role('finance'); return app.referral_payout(p);
    when 'staff_do:lead_merge' then$new$);

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname like 'referral\_%' loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
  end loop;
end $$;
update app.schema_marker set version = 129, applied_at = now();
