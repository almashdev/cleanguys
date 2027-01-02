-- 0252 Crew company finders: a referral partner who hands crew companies to our closers for a flat fee, with a page of their own. Off by default. See docs/changes/0252_crew_finders.md.
-- The fee is earned when the company becomes active. Finance prepare the payout, it waits on hold, and only an Admin lets it go.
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

-- for 0251: the last call saved on each lead. First, so it holds no table that the rest of the file changes
update app.lead l set called_at = n.at from (select lead_id, max(at) as at from app.lead_note where staff_id is not null and body like 'Called: %' group by lead_id) n where n.lead_id = l.id;

insert into app.settings (key, value, section, label, hint) values
  ('crew_finders_on', 'false', 'referrals', 'Crew company finders', 'On: a referral partner of the kind "Crew company finder" can hand over crew companies on their own page. It needs the fee below. Off: nobody hands over a new company, and what was earned stays owed.'),
  ('crew_finder_fee_cents', '0', 'referrals', 'Fee for a crew company (cents)', 'What a finder earns once, when a company they handed over becomes active. 10000 is $100. The fee of a company is the one on the day it was handed over.');
insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('crew_finder_invite', 'client', 'transactional', 'Your crew company page', 'Staff add a crew company finder or send a new private link.', false),
  ('crew_finder_earned', 'client', 'transactional', 'A crew company is active: fee earned', 'A company the finder handed over becomes active.', false),
  ('staff_crew_lead_new', 'staff', 'staff', 'A finder handed over a crew company', 'A crew company finder sends a company from their page.', false);
insert into app.todo_rule (src, role, admin_only) values ('crew_finder_payout', 'admin', 'Finance prepared this fee, and a second person lets it go: an Admin.');

create table app.crew_lead (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  partner_id uuid not null references app.referral_partner (id),
  company    text not null check (length(company) between 2 and 120),
  contact    text not null check (length(contact) between 2 and 120),
  email      text check (email = lower(email) and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$'),
  phone      text check (phone ~ '^\+[0-9]{8,15}$'),
  city       text check (length(city) <= 80),
  note       text check (length(note) <= 1000),
  status     text not null default 'new' check (status in ('new', 'talking', 'invited', 'applied', 'active', 'closed')),
  why        text check (length(why) <= 300),
  fee_cents  integer not null check (fee_cents > 0),
  owner_id   uuid references app.staff (id) on delete set null,
  fleet_id   uuid unique references public.cleanguys_fleets (id),
  active_at  timestamptz,
  check (email is not null or phone is not null)
);
create index crew_lead_partner on app.crew_lead (partner_id, created_at desc);
create index crew_lead_owner on app.crew_lead (owner_id);
create index crew_lead_status on app.crew_lead (status, created_at desc);
create index crew_lead_email on app.crew_lead (email);
create index crew_lead_phone on app.crew_lead (phone);
alter table app.crew_lead enable row level security;
revoke all on app.crew_lead from public, anon, authenticated, service_role;
create function app.crew_finders_open() returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.setting_bool('crew_finders_on') and app.setting_int('crew_finder_fee_cents', 0) > 0 $$;
create function app.crew_lead_tell(r app.referral_partner) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  select app.notify('crew_finder_invite', r.email, jsonb_build_object('first_name', app.first_name(r.name), 'fee', app.money(app.setting_int('crew_finder_fee_cents', 0)), 'page_url', app.referral_page(r)), 'crew_finder_invite:' || r.view_token) $$;
-- one To do while nobody has talked to the company
create function app.crew_lead_todo(c app.crew_lead) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if c.status = 'new' then
    update app.todo set assignee = c.owner_id where source = 'crew_lead:' || c.id and done_at is null and assignee is distinct from c.owner_id;
    if not found and not exists (select 1 from app.todo where source = 'crew_lead:' || c.id and done_at is null) then
      insert into app.todo (title, detail, priority, source, kind, role, assignee, due_at, due, url)
      values ('Call a crew company a finder handed over: ' || c.company, 'Take it, call them, then send the application. This closes when you say how it went.', 2, 'crew_lead:' || c.id, 'crew_lead', 'sales', c.owner_id,
        now() + interval '1 day', (now() at time zone 'America/Toronto')::date + 1, '/staff/crew-leads?id=' || c.id);
    end if;
  else update app.todo set done_at = now(), closed_by = 'rule' where source = 'crew_lead:' || c.id and done_at is null; end if;
end $$;

-- ---------------------------------------------------------------- the finder's page
create function app.crew_lead_add(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.referral_partner; c app.crew_lead; v_company text := btrim(regexp_replace(coalesce(p ->> 'company', ''), '\s+', ' ', 'g')); v_contact text := btrim(coalesce(p ->> 'contact', ''));
  v_email text := lower(nullif(btrim(p ->> 'email'), '')); v_raw text := nullif(btrim(p ->> 'phone'), ''); v_phone text := app.phone_e164(v_raw);
begin
  select * into r from app.referral_partner where view_token::text = p ->> 'token' and kind = 'crew_finder' for update;
  if r.id is null then raise exception 'This page was not found. Open the newest link in your email.' using errcode = 'P0001'; end if;
  if not r.active then raise exception 'Your page is paused, so it takes no new companies.' using errcode = 'P0001'; end if;
  if not app.crew_finders_open() then raise exception 'We take no new companies right now. What you earned stays yours.' using errcode = 'P0001'; end if;
  if length(v_company) not between 2 and 120 then raise exception 'Write the name of the company.' using errcode = 'P0001'; end if;
  if length(v_contact) not between 2 and 120 then raise exception 'Write the name of the person we talk to.' using errcode = 'P0001'; end if;
  if v_email is null and v_raw is null then raise exception 'Add their phone number or email address.' using errcode = 'P0001'; end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'That email address does not look right. Check it and try again.' using errcode = 'P0001'; end if;
  if v_raw is not null and v_phone is null then raise exception 'That phone number does not look right. Include the area code.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'note', ''))) > 1000 then raise exception 'Keep the note to 1,000 characters.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'agreed', '') not in ('true', '1', 'on') then raise exception 'Ask them first, then tick that they agreed to hear from us.' using errcode = 'P0001'; end if;
  if app.email_key(v_email) = app.email_key(r.email) or v_phone = r.phone then raise exception 'You cannot hand over your own company. Apply on our site instead.' using errcode = 'P0001'; end if;
  if not app.rate_limit('crew_lead:' || r.id, 20, interval '1 day') then raise exception 'You handed over many companies today. Send the next ones tomorrow.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('app.crew_lead', 0));
  if exists (select 1 from app.crew_lead x where x.partner_id = r.id and (x.email = v_email or x.phone = v_phone)) then raise exception 'You handed over this company already. It is in your list.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.cleanguys_fleets f where app.email_key(f.owner_email) = app.email_key(v_email) or app.phone_e164(f.phone) = v_phone)
     or exists (select 1 from app.crew_lead x where app.email_key(x.email) = app.email_key(v_email) or x.phone = v_phone) then
    raise exception 'We know this company already, so no fee is owed for it.' using errcode = 'P0001'; end if;
  insert into app.crew_lead (partner_id, company, contact, email, phone, city, note, fee_cents)
    values (r.id, v_company, v_contact, v_email, v_phone, nullif(left(btrim(p ->> 'city'), 80), ''), nullif(btrim(p ->> 'note'), ''), app.setting_int('crew_finder_fee_cents', 0)) returning * into c;
  perform app.crew_lead_todo(c);
  perform app.notify_staff('staff_crew_lead_new', array['sales', 'dispatch'], 'A finder handed over a crew company: ' || c.company, '/staff/crew-leads?id=' || c.id, jsonb_build_object('company', c.company), 'normal', 'staff_crew_lead_new:' || c.id);
  insert into app.activity (kind, summary, url) values ('crew_lead', r.name || ' handed over ' || c.company, '/staff/crew-leads?id=' || c.id);
  perform app.live_bump(array['referrals', 'todos', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- the closers
create function app.crew_lead_row(c app.crew_lead) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('id', c.id, 'created_at', c.created_at, 'company', c.company, 'contact', c.contact, 'email', c.email, 'phone', c.phone, 'city', c.city, 'note', c.note, 'status', c.status, 'why', c.why, 'fee_cents', c.fee_cents,
    'finder', (select name from app.referral_partner where id = c.partner_id), 'owner_id', c.owner_id, 'owner_name', (select name from app.staff where id = c.owner_id), 'mine', c.owner_id is not distinct from app.actor(), 'fleet_id', c.fleet_id, 'active_at', c.active_at) $$;
create function app.crew_leads_list(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('open', app.crew_finders_open(),
    'rows', (select coalesce(jsonb_agg(app.crew_lead_row(x) order by x.created_at desc), '[]'::jsonb) from (select * from app.crew_lead order by created_at desc limit 300) x),
    'one', (select app.crew_lead_row(c) || jsonb_build_object(
        'history', (select coalesce(jsonb_agg(jsonb_build_object('at', h.at, 'from', h.from_status, 'to', h.to_status, 'by', (select name from app.staff where id = h.staff_id)) order by h.at desc), '[]'::jsonb) from app.status_history h where h.kind = 'crew_lead' and h.subject_id = c.id),
        -- an application under another address is joined by hand: those that came after the company was handed over
        'applications', case when c.fleet_id is null then (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'status', f.status) order by f.created_at desc), '[]'::jsonb) from (select * from public.cleanguys_fleets f
            where f.created_at >= c.created_at and f.status <> 'declined' and not f.is_cleanguys and not exists (select 1 from app.crew_lead o where o.fleet_id = f.id) order by f.created_at desc limit 50) f) else '[]'::jsonb end)
      from app.crew_lead c where c.id::text = p ->> 'id')) $$;
create function app.crew_lead_move(c app.crew_lead, p_to text, p_why text default null) returns app.crew_lead language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare n app.crew_lead;
begin
  update app.crew_lead set status = p_to, why = p_why, updated_at = now(), active_at = case when p_to = 'active' then now() else active_at end where id = c.id returning * into n;
  if c.status <> p_to then insert into app.status_history (kind, subject_id, from_status, to_status, staff_id) values ('crew_lead', c.id, c.status, p_to, app.actor()); end if;
  perform app.crew_lead_todo(n);
  perform app.live_bump(array['referrals', 'todos']);
  return n;
end $$;
create function app.crew_lead_do(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c app.crew_lead; f public.cleanguys_fleets; v_do text := p ->> 'do'; v_why text := nullif(left(btrim(coalesce(p ->> 'why', '')), 300), ''); v_token uuid; v_admin boolean := current_setting('app.staff_role', true) = 'admin';
begin
  select * into c from app.crew_lead where id::text = p ->> 'id' for update;
  if c.id is null then raise exception 'That company was not found.' using errcode = 'P0001'; end if;
  if v_do = 'take' then
    if c.owner_id is not null and c.owner_id <> app.actor() then raise exception 'Someone else has already taken this company.' using errcode = 'P0001'; end if;
    if c.status in ('active', 'closed') then raise exception 'This company is %. There is nothing to do.', c.status using errcode = 'P0001'; end if;
    update app.crew_lead set owner_id = app.actor(), updated_at = now() where id = c.id returning * into c;
    perform app.crew_lead_todo(c); perform app.live_bump(array['referrals', 'todos']);
    return jsonb_build_object('ok', true);
  end if;
  if c.owner_id is distinct from app.actor() and not v_admin then raise exception '%', case when c.owner_id is null then 'Take this company first.' else 'This company is with a colleague.' end using errcode = 'P0001'; end if;
  case v_do
    when 'release' then
      update app.crew_lead set owner_id = null, updated_at = now() where id = c.id returning * into c;
      perform app.crew_lead_todo(c); perform app.live_bump(array['referrals', 'todos']);
    when 'talked' then
      if c.status not in ('new', 'invited') then raise exception 'This company is past that step.' using errcode = 'P0001'; end if;
      if c.status = 'new' then c := app.crew_lead_move(c, 'talking'); end if;
    when 'invite' then
      if c.status not in ('new', 'talking') then raise exception 'They have the application already, or they are past that step.' using errcode = 'P0001'; end if;
      if c.email is null then raise exception 'There is no email address. Ask them for it, or help them apply on the site and join the application here.' using errcode = 'P0001'; end if;
      insert into app.role_referral (crew_lead_id, created_by) values (c.id, app.actor()) returning token into v_token;
      if app.notify('subcontractor_referral_invite', c.email, jsonb_build_object('first_name', app.first_name(c.contact), 'apply_url', app.setting_text('site_origin') || '/become-a-subcontractor?from=' || v_token), 'sub-referral:' || c.id) is null then
        raise exception 'Email to this address does not arrive, or they asked for none. Call them.' using errcode = 'P0001'; end if;
      c := app.crew_lead_move(c, 'invited');
    when 'join' then
      if c.fleet_id is not null then raise exception 'This company has an application already.' using errcode = 'P0001'; end if;
      select * into f from public.cleanguys_fleets where id::text = p ->> 'fleet_id' and not is_cleanguys;
      if f.id is null then raise exception 'Choose the application.' using errcode = 'P0001'; end if;
      if f.created_at < c.created_at then raise exception 'That company applied before it was handed over, so no fee is owed.' using errcode = 'P0001'; end if;
      if exists (select 1 from app.crew_lead where fleet_id = f.id) then raise exception 'That application belongs to another company here.' using errcode = 'P0001'; end if;
      update app.crew_lead set fleet_id = f.id where id = c.id;
      insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'crew_lead.join', c.id::text, jsonb_build_object('fleet', f.id));
      perform app.crew_lead_sync(f.id);
    when 'close' then
      if c.status in ('active', 'closed') or c.fleet_id is not null then raise exception '%', case when c.fleet_id is null then 'This company is closed already.' else 'They applied. Answer the application under Subcontractors.' end using errcode = 'P0001'; end if;
      if length(coalesce(v_why, '')) < 3 then raise exception 'Write why. Only staff read it.' using errcode = 'P0001'; end if;
      c := app.crew_lead_move(c, 'closed', v_why);
    when 'reopen' then
      if c.status <> 'closed' or c.fleet_id is not null then raise exception 'Only a company that was closed here can be opened again.' using errcode = 'P0001'; end if;
      c := app.crew_lead_move(c, 'talking');
    else raise exception 'Choose what to do.' using errcode = 'P0001';
  end case;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- the company applies, and becomes active
create function app.crew_lead_sync(p_fleet uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f public.cleanguys_fleets; c app.crew_lead; r app.referral_partner;
begin
  select * into f from public.cleanguys_fleets where id = p_fleet;
  select * into c from app.crew_lead where fleet_id = f.id for update;
  if c.id is null then
    -- the same address or number, handed over before they applied. One that a closer had closed counts too: the finder brought them
    select * into c from app.crew_lead x where x.fleet_id is null and x.created_at <= f.created_at and (app.email_key(x.email) = app.email_key(f.owner_email) or x.phone = app.phone_e164(f.phone)) order by x.created_at limit 1 for update;
    if c.id is null then return; end if;
    update app.crew_lead set fleet_id = f.id where id = c.id;
  end if;
  if c.status = 'active' then return; end if;
  if f.status = 'active' then
    select * into r from app.referral_partner where id = c.partner_id for update;
    perform app.crew_lead_move(c, 'active');
    insert into app.referral_earning (partner_id, crew_lead_id, base_cents, rate_bp, cents) values (r.id, c.id, c.fee_cents, 10000, c.fee_cents);
    perform app.notify('crew_finder_earned', r.email, jsonb_build_object('first_name', app.first_name(r.name), 'company', c.company, 'amount', app.money(c.fee_cents), 'page_url', app.referral_page(r)), 'crew_finder_earned:' || c.id);
    perform app.referral_todo(r.id);
  elsif f.status = 'declined' then perform app.crew_lead_move(c, 'closed', 'The application was declined.');
  elsif c.status <> 'applied' then perform app.crew_lead_move(c, 'applied');
  end if;
end $$;
-- a company is never stopped over a finder's fee: Finance hear of it instead
create function app.crew_lead_fleet_moved() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.is_cleanguys then return null; end if;
  perform app.crew_lead_sync(new.id);
  return null;
exception when others then
  if not exists (select 1 from app.todo where source = 'crew_fee_failed:' || new.id and done_at is null) then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url) values ('A finder''s fee could not be worked out: check the company', left(sqlerrm, 300), 2, 'crew_fee_failed:' || new.id, 'referral_failed', 'finance', now() + interval '1 day',
      (now() at time zone 'America/Toronto')::date + 1, '/staff/subcontractors/' || new.id);
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------- the partner list, the page, the payout and the books
do $$ begin
  perform pg_temp.patch_fn('app.referral_add(jsonb)'::regprocedure, $o$('realtor', 'property_manager', 'cleaner', 'other') then raise exception 'Choose what kind of partner this is.' using errcode = 'P0001'; end if;$o$,
    $n$('realtor', 'property_manager', 'cleaner', 'other', 'crew_finder') then raise exception 'Choose what kind of partner this is.' using errcode = 'P0001'; end if;
  if p ->> 'kind' = 'crew_finder' and not app.crew_finders_open() then raise exception 'Crew company finders are off. An Admin switches them on and sets the fee in Settings, Referral partners.' using errcode = 'P0001'; end if;$n$);
  perform pg_temp.patch_fn('app.referral_add(jsonb)'::regprocedure, 'perform app.referral_invite(r);', $n$if r.kind = 'crew_finder' then perform app.crew_lead_tell(r); else perform app.referral_invite(r); end if;$n$);
  perform pg_temp.patch_fn('app.referral_change(jsonb)'::regprocedure, 'perform app.referral_invite(r);', $n$if r.kind = 'crew_finder' then perform app.crew_lead_tell(r); else perform app.referral_invite(r); end if;$n$);
  -- a finder's code brings no clients
  perform pg_temp.patch_fn('app.referral_tag(uuid,text)'::regprocedure, $o$and active;$o$, $n$and active and kind <> 'crew_finder';$n$);
  perform pg_temp.patch_fn('app.referral_payout(jsonb)'::regprocedure, $o$  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'referral.payout'$o$, $n$  if r.kind = 'crew_finder' then
    update app.payout set status = 'held', held_by = app.actor(), hold_reason = 'Waits for an Admin to approve it.', updated_at = now() where id = v_id;
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url) values ('Approve the finder''s fee of ' || app.money(v_owed) || ' for ' || r.name, 'Finance prepared it. Look at the companies it is for, then approve it or cancel it. Nothing is paid before that.', 1,
      'crew_finder_payout:' || v_id, 'crew_finder_payout', 'admin', now() + interval '3 days', (now() at time zone 'America/Toronto')::date + 3, '/staff/referrals?id=' || r.id);
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'referral.payout'$n$);
  perform pg_temp.patch_fn('app.referral_payout_moved()'::regprocedure, $o$begin
$o$, $n$begin
  if new.status <> 'held' then update app.todo set done_at = now(), closed_by = 'rule' where source = 'crew_finder_payout:' || new.id and done_at is null; end if;
$n$);
  -- the application opened from our email is theirs, whatever address they typed in it
  perform pg_temp.patch_fn('app.sub_apply(jsonb)'::regprocedure, $o$  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, fleet_id, url)$o$, $n$  update app.crew_lead c set fleet_id = f.id from app.role_referral r where coalesce(p ->> 'from', '') ~ '^[0-9a-f-]{36}$' and r.token = (p ->> 'from')::uuid and c.id = r.crew_lead_id and c.fleet_id is null
    and not exists (select 1 from app.crew_lead x where x.fleet_id = f.id);
  if found then perform app.crew_lead_sync(f.id); end if;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, fleet_id, url)$n$);
  perform pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$j.job_number, case when g.cents > 0 then 'Referral commission on job ' else$o$, $n$coalesce(j.job_number, c.company), case when g.job_id is null then 'Finder''s fee for the crew company ' when g.cents > 0 then 'Referral commission on job ' else$n$);
  perform pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$'Referral commission taken back on job ' end || j.job_number,$o$, $n$'Referral commission taken back on job ' end || coalesce(j.job_number, c.company),$n$);
  perform pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$from app.referral_earning g join public.cleanguys_jobs j on j.id = g.job_id where$o$, $n$from app.referral_earning g left join public.cleanguys_jobs j on j.id = g.job_id left join app.crew_lead c on c.id = g.crew_lead_id where$n$);
  perform pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $o$    when 'referral_view' then$o$, $new$    when 'crew_lead_add' then return app.crew_lead_add(p);
    when 'referral_view' then$new$);
  perform pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_read:referrals' then$o$, $new$    when 'staff_read:crew_leads' then perform app.require_role('sales', 'dispatch'); return app.crew_leads_list(p);
    when 'staff_do:crew_lead_do' then perform app.require_role('sales', 'dispatch'); return app.crew_lead_do(p);
    when 'staff_read:referrals' then$new$);
end $$;
-- a covered number (0246) of a company that was handed over: Show and Call for the two roles that read the page
select pg_temp.patch_fn('app.contact_of(uuid, text, jsonb)'::regprocedure, $old$when 'text' then array['sales', 'dispatch'] end;$old$, $new$when 'text' then array['sales', 'dispatch'] when 'crew_lead' then array['sales', 'dispatch'] end;$new$);
select pg_temp.patch_fn('app.contact_of(uuid, text, jsonb)'::regprocedure, $old$    when 'chat' then select$old$, $new$    when 'crew_lead' then select jsonb_build_object('name', o.company, 'numbers', jsonb_build_array(jsonb_build_object('label', o.contact, 'phone', o.phone))) into v from app.crew_lead o where o.id = v_id;
    when 'chat' then select$new$);
select pg_temp.patch_fn('app.audit_about(text)'::regprocedure, $old$      when 'partner' then$old$, $new$      when 'crew_lead' then (select o.company from app.crew_lead o where o.id = i.id)
      when 'partner' then$new$);
select pg_temp.patch_fn('app.audit_about(text)'::regprocedure, $old$'^[a-z]+:$old$, $new$'^[a-z_]+:$new$);

-- ---------------------------------------------------------------- what locks a table that is in use comes last
alter table app.referral_partner drop constraint referral_partner_kind_check;
alter table app.referral_partner add constraint referral_partner_kind_check check (kind in ('realtor', 'property_manager', 'cleaner', 'other', 'crew_finder'));
-- what a partner earns is for a job or for a company
alter table app.referral_earning alter column job_id drop not null, add column crew_lead_id uuid references app.crew_lead (id), add constraint referral_earning_for check (num_nonnulls(job_id, crew_lead_id) = 1);
create unique index referral_earning_crew_once on app.referral_earning (crew_lead_id) where crew_lead_id is not null;
-- the application we send a company opens with what the finder told us
alter table app.role_referral alter column lead_id drop not null, add column crew_lead_id uuid references app.crew_lead (id) on delete cascade, add constraint role_referral_for check (num_nonnulls(lead_id, crew_lead_id) = 1);
create index role_referral_crew on app.role_referral (crew_lead_id) where crew_lead_id is not null;
create trigger crew_lead_fleet_new after insert on public.cleanguys_fleets for each row execute function app.crew_lead_fleet_moved();
create trigger crew_lead_fleet_moved after update of status, owner_email, phone on public.cleanguys_fleets for each row
  when (new.status is distinct from old.status or new.owner_email is distinct from old.owner_email or new.phone is distinct from old.phone) execute function app.crew_lead_fleet_moved();
do $$ begin
  perform pg_temp.patch_fn('app.referral_row(app.referral_partner)'::regprocedure, $o$    'jobs', (select count(distinct job_id)$o$, $n$    'companies', (select count(*) from app.crew_lead where partner_id = r.id), 'companies_active', (select count(*) from app.crew_lead where partner_id = r.id and status = 'active'),
    'jobs', (select count(distinct job_id)$n$);
  perform pg_temp.patch_fn('app.referral_list(jsonb)'::regprocedure, $o$select jsonb_build_object('rate_bp', app.referral_rate(),$o$, $n$select jsonb_build_object('rate_bp', app.referral_rate(), 'finders_on', app.crew_finders_open(), 'finder_fee_cents', app.setting_int('crew_finder_fee_cents', 0),$n$);
  perform pg_temp.patch_fn('app.referral_list(jsonb)'::regprocedure, $o$from app.referral_earning e join public.cleanguys_jobs j on j.id = e.job_id where$o$, $n$from app.referral_earning e left join public.cleanguys_jobs j on j.id = e.job_id left join app.crew_lead c on c.id = e.crew_lead_id where$n$);
  perform pg_temp.patch_fn('app.referral_list(jsonb)'::regprocedure, $o$'job_number', j.job_number,$o$, $n$'job_number', coalesce(j.job_number, c.company), 'crew_lead_id', e.crew_lead_id,$n$);
  perform pg_temp.patch_fn('app.referral_view(jsonb)'::regprocedure, $o$ e join public.cleanguys_jobs j on j.id = e.job_id),$o$, $n$ e left join public.cleanguys_jobs j on j.id = e.job_id left join app.crew_lead c on c.id = e.crew_lead_id),
    'finder', case when r.kind = 'crew_finder' then jsonb_build_object('open', app.crew_finders_open() and r.active, 'fee_cents', app.setting_int('crew_finder_fee_cents', 0),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('company', x.company, 'on', (x.created_at at time zone 'America/Toronto')::date, 'status', x.status, 'fee_cents', x.fee_cents) order by x.created_at desc, x.id), '[]'::jsonb) from (select * from app.crew_lead where partner_id = r.id order by created_at desc limit 200) x)) end,$n$);
  perform pg_temp.patch_fn('app.referral_view(jsonb)'::regprocedure, $o$'service', app.services_of(j.quote_id, j.service_type),$o$, $n$'service', case when e.job_id is null then c.company else app.services_of(j.quote_id, j.service_type) end,$n$);
  perform pg_temp.patch_fn('app.sub_referral_prefill(jsonb)'::regprocedure, $o$  select jsonb_build_object('contact', l.name, 'email', l.email, 'phone', l.phone, 'city', l.city, 'service', l.service_slug, 'area', l.area_slug)
    from app.role_referral r join app.lead l on l.id = r.lead_id$o$, $n$  select jsonb_build_object('contact', coalesce(l.name, c.contact), 'email', coalesce(l.email, c.email), 'phone', coalesce(l.phone, c.phone), 'city', coalesce(l.city, c.city), 'service', l.service_slug, 'area', l.area_slug, 'company', c.company)
    from app.role_referral r left join app.lead l on l.id = r.lead_id left join app.crew_lead c on c.id = r.crew_lead_id$n$);
end $$;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like 'crew\_lead%' or p.proname = 'crew_finders_open') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
update app.schema_marker set version = 252, applied_at = now();
