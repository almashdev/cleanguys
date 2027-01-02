-- 0263_supplier_outreach: an Admin writes to crew companies we do not know yet, from Supplier prices. Each message is approved by a person
-- before it goes, each address has the reason we may write to it (Canada's anti-spam law), and there is a cap per day. Off until an Admin
-- turns it on. See docs/changes.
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
  ('outreach_on', 'false', 'subcontractors', 'Write to new crew companies', 'Off until you turn it on. When on, an Admin can write to companies on Supplier prices. Nothing goes out by itself: a person approves each message. It also needs the mailing address of the business in Settings.'),
  ('outreach_daily_cap', '10', 'subcontractors', 'Messages to new companies per day', 'At most this many a day, all Admins together.'),
  ('outreach_gap_days', '14', 'subcontractors', 'Days between two messages to one company', 'A company gets three messages at most, and no more after it answers.'),
  ('outreach_subject', '"Exterior cleaning jobs for your crew"', 'subcontractors', 'First subject for a new company', 'An Admin can change it on each message.'),
  ('outreach_text', '"We are looking for exterior property crews in the Greater Toronto Area to take jobs with us. You choose which offers to accept, and each offer shows the day and the pay before you say yes. Reply to this email with any question, or apply on our site."', 'subcontractors', 'First text for a new company', 'An Admin can change it on each message. The greeting, the button to apply, our address and the unsubscribe link are added.');

-- why we may write to this address. One row per address: the newest reason that was recorded counts, the old ones stay in the audit log.
create table app.outreach_basis (
  address     text primary key check (address = lower(btrim(address)) and address ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  basis       text not null check (basis in ('express', 'business', 'inquiry', 'published', 'given')),
  source      text not null check (length(source) between 5 and 500),
  since       date not null,
  recorded_by uuid references app.staff (id) on delete set null,
  recorded_at timestamptz not null default now()
);
create index outreach_basis_by on app.outreach_basis (recorded_by);
create table app.outreach (
  id          uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references app.sourcing_supplier (id) on delete cascade,
  address     text not null,
  subject     text not null check (length(subject) between 5 and 120),
  body        text not null check (length(body) between 20 and 4000),
  status      text not null default 'draft' check (status in ('draft', 'approved', 'answered', 'applied')),
  link        uuid not null unique default gen_random_uuid(),
  created_by  uuid references app.staff (id) on delete set null,
  updated_at  timestamptz not null default clock_timestamp(),
  approved_by uuid references app.staff (id) on delete set null,
  approved_at timestamptz,
  outbox_id   uuid references app.notification_outbox (id) on delete set null,
  answered_at timestamptz,
  answer      text check (length(answer) <= 500),
  applied_at  timestamptz,
  fleet_id    uuid references public.cleanguys_fleets (id) on delete set null,
  check ((status = 'draft') = (approved_at is null))
);
create unique index outreach_one_draft on app.outreach (supplier_id) where status = 'draft';
create index outreach_supplier on app.outreach (supplier_id, updated_at desc);
create index outreach_address on app.outreach (address, approved_at desc);
create index outreach_day on app.outreach (approved_at) where approved_at is not null;
create index outreach_created_by on app.outreach (created_by);
create index outreach_approved_by on app.outreach (approved_by);
create index outreach_outbox on app.outreach (outbox_id);
create index outreach_fleet on app.outreach (fleet_id);
alter table app.outreach_basis enable row level security;
alter table app.outreach enable row level security;
revoke all on app.outreach_basis, app.outreach from public, anon, authenticated, service_role;

-- the last day a reason counts: 2 years after the last work together, 6 months after they asked us something. The others do not run out.
create function app.outreach_until(b app.outreach_basis) returns date
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case (b).basis when 'business' then ((b).since + interval '2 years')::date when 'inquiry' then ((b).since + interval '6 months')::date end $$;
-- the first thing that keeps us from writing to this address, in plain words, or null
create function app.outreach_block(p_address text) returns text
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare b app.outreach_basis; v_last timestamptz; v_n integer; v_gap integer := greatest(app.setting_int('outreach_gap_days', 14), 1); v_to text := lower(btrim(coalesce(p_address, '')));
begin
  if v_to !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then return 'Add the company''s email address first.'; end if;
  if not app.email_may_send(v_to, 'marketing') then return 'This address asked us to stop, or email to it bounced. We do not write to it.'; end if;
  if exists (select 1 from public.cleanguys_fleets f where lower(f.owner_email) = v_to) then return 'This company applied already. Write to it from its own page.'; end if;
  select * into b from app.outreach_basis where address = v_to;
  if b.address is null then return 'Record why we may write to this address first.'; end if;
  if app.outreach_until(b) < (now() at time zone 'America/Toronto')::date then return 'The reason we may write to this address ran out on ' || to_char(app.outreach_until(b), 'FMMonth FMDD, YYYY') || '.'; end if;
  select max(approved_at), count(*) into v_last, v_n from app.outreach where address = v_to and approved_at is not null;
  if exists (select 1 from app.outreach where address = v_to and status in ('answered', 'applied')) then return 'This company answered. Go on by email or phone, as with anyone you know.'; end if;
  if v_n >= 3 then return 'This company got three messages. We leave it at that.'; end if;
  if (v_last at time zone 'America/Toronto')::date + v_gap > (now() at time zone 'America/Toronto')::date then
    return 'The last message went out ' || to_char(v_last at time zone 'America/Toronto', 'FMMonth FMDD') || '. Write again from ' || to_char((v_last at time zone 'America/Toronto')::date + v_gap, 'FMMonth FMDD') || ' on.'; end if;
  return null;
end $$;
create function app.outreach_today() returns integer
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select count(*)::integer from app.outreach where approved_at >= ((now() at time zone 'America/Toronto')::date)::timestamp at time zone 'America/Toronto' $$;
-- what the business still needs before anything can go out
create function app.outreach_ready() returns text
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when not app.setting_bool('outreach_on', false) then 'Writing to new companies is off. Turn it on in Settings, Subcontractors.'
    when coalesce(app.setting_text('mailing_address'), '') = '' then 'Add the mailing address of the business in Settings: the law asks for it in every message.'
    when not coalesce((select enabled from app.notification_catalogue where code = 'subcontractor_invite'), false) then 'This email is switched off.' end $$;

create function app.outreach_supplier(p_id text) returns app.sourcing_supplier
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare s app.sourcing_supplier;
begin
  select * into s from app.sourcing_supplier where id::text = p_id;
  if s.id is null or s.kind <> 'crew' then raise exception 'That company was not found.' using errcode = 'P0001'; end if;
  return s;
end $$;
create function app.outreach_basis_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.sourcing_supplier := app.outreach_supplier(p ->> 'id'); v_to text := lower(btrim(coalesce(s.contact_email, ''))); v_basis text := p ->> 'basis'; v_source text := btrim(coalesce(p ->> 'source', '')); v_since date; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  if v_to !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Add the company''s email address first.' using errcode = 'P0001'; end if;
  if coalesce(v_basis, '') not in ('express', 'business', 'inquiry', 'published', 'given') then raise exception 'Choose why we may write to this address.' using errcode = 'P0001'; end if;
  if length(v_source) not between 5 and 500 then raise exception 'Write where and how, so we can show it later.' using errcode = 'P0001'; end if;
  if v_basis = 'published' and v_source !~* 'https?://[^[:space:]]+\.[^[:space:]]+' then raise exception 'Add the link to the page that shows the address.' using errcode = 'P0001'; end if;
  if v_basis = 'published' and not coalesce((p ->> 'no_refusal')::boolean, false) then raise exception 'Check that the page does not say "no unsolicited email", then tick the box.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'since', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_since := (p ->> 'since')::date; end if;
  if v_since is null or v_since > v_today then raise exception 'Choose the day it happened, today or earlier.' using errcode = 'P0001'; end if;
  insert into app.outreach_basis (address, basis, source, since, recorded_by) values (v_to, v_basis, v_source, v_since, app.actor())
  on conflict (address) do update set basis = excluded.basis, source = excluded.source, since = excluded.since, recorded_by = excluded.recorded_by, recorded_at = now();
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'outreach.basis', s.id::text, jsonb_build_object('basis', v_basis, 'source', v_source, 'since', v_since));
  perform app.live_bump(array['supplier_prices']);
  return jsonb_build_object('ok', true);
end $$;
create function app.outreach_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.sourcing_supplier := app.outreach_supplier(p ->> 'id'); v_subject text := regexp_replace(btrim(coalesce(p ->> 'subject', '')), '[\r\n]+', ' ', 'g'); v_body text := btrim(replace(coalesce(p ->> 'body', ''), E'\r\n', E'\n')); v_why text;
begin
  if app.outreach_ready() is not null then raise exception '%', app.outreach_ready() using errcode = 'P0001'; end if;
  if s.ref is not null then raise exception 'This company is in our list already. Write to it from its own page.' using errcode = 'P0001'; end if;
  v_why := app.outreach_block(s.contact_email);
  if v_why is not null then raise exception '%', v_why using errcode = 'P0001'; end if;
  if length(v_subject) not between 5 and 120 then raise exception 'Write the subject, in 5 to 120 characters.' using errcode = 'P0001'; end if;
  if length(v_body) not between 20 and 4000 then raise exception 'Write the message, in up to 4,000 characters.' using errcode = 'P0001'; end if;
  insert into app.outreach (supplier_id, address, subject, body, created_by) values (s.id, lower(btrim(s.contact_email)), v_subject, v_body, app.actor())
  on conflict (supplier_id) where status = 'draft' do update set address = excluded.address, subject = excluded.subject, body = excluded.body, created_by = excluded.created_by, updated_at = clock_timestamp();
  perform app.live_bump(array['supplier_prices']);
  return jsonb_build_object('ok', true);
end $$;
-- One message, by the person who read it. Every rule is checked again here: this is the moment it goes.
create function app.outreach_approve(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o app.outreach; s app.sourcing_supplier; v_why text; v_cap integer := greatest(app.setting_int('outreach_daily_cap', 10), 0); v_box uuid;
begin
  if app.is_agent(app.actor()) then raise exception 'A person approves each message.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('outreach'));
  select * into o from app.outreach where id::text = p ->> 'id' for update;
  if o.id is null or o.status <> 'draft' then raise exception 'That message went out already, or was thrown away.' using errcode = 'P0001'; end if;
  if o.updated_at::text is distinct from p ->> 'seen' then raise exception 'The message changed after you opened it. Read it again, then send.' using errcode = 'P0001'; end if;
  if app.outreach_ready() is not null then raise exception '%', app.outreach_ready() using errcode = 'P0001'; end if;
  select * into s from app.sourcing_supplier where id = o.supplier_id;
  if s.ref is not null then raise exception 'This company is in our list already. Write to it from its own page.' using errcode = 'P0001'; end if;
  if lower(btrim(coalesce(s.contact_email, ''))) is distinct from o.address then raise exception 'The company''s email address changed. Save the message again first.' using errcode = 'P0001'; end if;
  v_why := app.outreach_block(o.address);
  if v_why is not null then raise exception '%', v_why using errcode = 'P0001'; end if;
  if app.outreach_today() >= v_cap then raise exception 'That is % today, the most in one day. Send this one tomorrow.', v_cap using errcode = 'P0001'; end if;
  v_box := app.notify('subcontractor_invite', o.address, jsonb_build_object('subject', o.subject, 'text', o.body, 'company', s.name, 'first_name', split_part(coalesce(s.contact_name, ''), ' ', 1),
    'by', (select name from app.staff where id = app.actor()), 'url', app.setting_text('site_origin') || '/become-a-subcontractor?from=' || o.link), 'subcontractor_invite:' || o.id || ':' || extract(epoch from o.updated_at));
  if v_box is null then raise exception 'It could not be sent to this address.' using errcode = 'P0001'; end if;
  update app.outreach set status = 'approved', approved_by = app.actor(), approved_at = now(), outbox_id = v_box where id = o.id;
  insert into app.activity (kind, summary, url) values ('subcontractor', 'Wrote to ' || s.name || ' about taking jobs', '/staff/supplier-prices?on=' || s.id);
  perform app.live_bump(array['supplier_prices', 'activity']);
  return jsonb_build_object('ok', true, 'left', v_cap - app.outreach_today());
end $$;
-- throw a draft away, take a message back while it waits to go out, note an answer by phone, or write never again
create function app.outreach_do(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o app.outreach; s app.sourcing_supplier; v_do text := p ->> 'do';
begin
  if v_do = 'stop' then
    s := app.outreach_supplier(p ->> 'id');
    if coalesce(btrim(s.contact_email), '') = '' then raise exception 'Add the company''s email address first.' using errcode = 'P0001'; end if;
    perform app.email_suppress(s.contact_email, 'unsubscribe');
    insert into app.contact_consent (email, brand_id, channel, status, basis) values (lower(btrim(s.contact_email)), 'cleanguys', 'email', 'withdrawn', 'express');
    delete from app.outreach where supplier_id = s.id and status = 'draft';
  else
    select * into o from app.outreach where id::text = p ->> 'id' for update;
    if o.id is null then raise exception 'That message was not found.' using errcode = 'P0001'; end if;
    if v_do = 'drop' and o.status = 'draft' then delete from app.outreach where id = o.id;
    elsif v_do = 'back' and o.status = 'approved' then
      update app.notification_outbox set status = 'suppressed', last_error = 'Taken back by a person' where id = o.outbox_id and status = 'queued' and attempts = 0;
      if not found then raise exception 'It went out already.' using errcode = 'P0001'; end if;
      delete from app.outreach where supplier_id = o.supplier_id and status = 'draft';
      update app.outreach set status = 'draft', approved_by = null, approved_at = null, outbox_id = null, updated_at = clock_timestamp() where id = o.id;
    elsif v_do = 'answered' and o.status in ('approved', 'answered') then
      if length(btrim(coalesce(p ->> 'note', ''))) < 3 then raise exception 'Write what they said.' using errcode = 'P0001'; end if;
      update app.outreach set status = 'answered', answered_at = coalesce(answered_at, now()), answer = left(btrim(p ->> 'note'), 500) where id = o.id;
    else raise exception 'That is not possible for this message.' using errcode = 'P0001'; end if;
  end if;
  perform app.live_bump(array['supplier_prices']);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- what comes back
-- an email from an address we wrote to is its answer. "Stop" in it counts as unsubscribe. A person answers it, not the assistant.
create function app.outreach_mail() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.automated or new.status = 'system' or not exists (select 1 from app.outreach where address = new.from_address and approved_at is not null) then return null; end if;
  update app.outreach set status = 'answered', answered_at = new.received_at, answer = coalesce(answer, 'By email: ' || left(nullif(btrim(new.subject), ''), 200)) where id = (select id from app.outreach where address = new.from_address and approved_at is not null order by approved_at desc limit 1) and status = 'approved';
  if tg_op = 'INSERT' and btrim(left(new.body, 300)) ~* '^(please )?(stop|unsubscribe|remove me|take me off|(do not|don''t) (write|email|contact))' then
    perform app.email_suppress(new.from_address, 'unsubscribe');
    insert into app.contact_consent (email, brand_id, channel, status, basis) values (new.from_address, 'cleanguys', 'email', 'withdrawn', 'express');
  end if;
  if new.lead_id is not null then insert into app.agent_person_only (conv) values ('lead:' || new.lead_id) on conflict do nothing; end if;
  perform app.live_bump(array['supplier_prices']);
  return null;
end $$;
create trigger outreach_mail after insert or update of lead_id on app.inbound_mail for each row execute function app.outreach_mail();
-- the company applied: by the link of the message, or with the same address
create function app.outreach_applied(p_fleet uuid, p_from text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o app.outreach; f public.cleanguys_fleets;
begin
  select * into f from public.cleanguys_fleets where id = p_fleet;
  select x.* into o from app.outreach x where x.approved_at is not null and (x.link::text = p_from or x.address = lower(f.owner_email)) order by (x.link::text = p_from) desc, x.approved_at desc limit 1;
  if o.id is null then return; end if;
  update app.outreach set status = 'applied', applied_at = coalesce(applied_at, now()), fleet_id = f.id where id = o.id and status <> 'applied';
  update public.cleanguys_fleets set referred_by = coalesce(referred_by, 'Invited by ' || (select name from app.staff where id = o.approved_by)) where id = f.id;
  update app.sourcing_supplier s set ref = f.id, updated_at = now() where s.id = o.supplier_id and s.ref is null and not exists (select 1 from app.sourcing_supplier y where y.kind = s.kind and y.ref = f.id);
  perform app.live_bump(array['supplier_prices']);
end $$;
select pg_temp.patch_fn('app.sub_apply(jsonb)'::regprocedure, $o$  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, fleet_id, url)
  values ('Review subcontractor application$o$, $n$  perform app.outreach_applied(f.id, p ->> 'from');
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, fleet_id, url)
  values ('Review subcontractor application$n$);

-- ---------------------------------------------------------------- the email: marketing with its own switch
insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('subcontractor_invite', 'crew', 'marketing', 'Jobs for your crew', 'An Admin approves a message to a company that does not work with us yet');
select pg_temp.patch_fn('app.push_title(text)'::regprocedure, $o$    when 'subcontractor_week' then$o$, $n$    when 'subcontractor_invite' then 'Jobs for your crew'
    when 'subcontractor_week' then$n$);
select pg_temp.patch_fn('app.notify(text, text, jsonb, text, timestamptz)'::regprocedure, $o$or not app.setting_bool('marketing_on', false) then return null$o$,
  $n$or not app.setting_bool(case when p_code = 'subcontractor_invite' then 'outreach_on' else 'marketing_on' end, false) then return null$n$);
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure, $o$or template = 'holiday_greeting' or app.setting_bool('marketing_on', false))$o$,
  $n$or template = 'holiday_greeting' or app.setting_bool(case when template = 'subcontractor_invite' then 'outreach_on' else 'marketing_on' end, false))$n$);

create function app.outreach_read() returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('on', app.setting_bool('outreach_on', false), 'not_ready', app.outreach_ready(), 'cap', greatest(app.setting_int('outreach_daily_cap', 10), 0), 'today', app.outreach_today(),
    'day', (now() at time zone 'America/Toronto')::date, 'subject', app.setting_text('outreach_subject'), 'text', app.setting_text('outreach_text'), 'mailing_address', app.setting_text('mailing_address'),
    'totals', (select jsonb_build_object('sent', count(*) filter (where b.status = 'sent'), 'answered', count(*) filter (where o.answered_at is not null), 'applied', count(*) filter (where o.status = 'applied')) from app.outreach o left join app.notification_outbox b on b.id = o.outbox_id),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'contact_name', s.contact_name, 'email', s.contact_email, 'phone', s.contact_phone, 'url', s.url, 'ours', s.ref,
        'stopped', s.contact_email is not null and not app.email_may_send(s.contact_email, 'marketing'), 'block', case when s.ref is not null then 'In our list' else app.outreach_block(s.contact_email) end,
        'basis', (select jsonb_build_object('basis', b.basis, 'source', b.source, 'since', b.since, 'until', app.outreach_until(b), 'by', (select name from app.staff where id = b.recorded_by)) from app.outreach_basis b where b.address = lower(btrim(s.contact_email))),
        'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'subject', o.subject, 'body', o.body, 'seen', o.updated_at::text,
            'state', case when o.status = 'approved' then case x.status when 'sent' then 'sent' when 'queued' then 'waiting' else 'failed' end else o.status end,
            'by', (select name from app.staff where id = coalesce(o.approved_by, o.created_by)), 'sent_at', x.sent_at, 'approved_at', o.approved_at, 'answered_at', o.answered_at, 'answer', o.answer, 'applied_at', o.applied_at, 'fleet_id', o.fleet_id) order by o.updated_at desc), '[]')
          from app.outreach o left join app.notification_outbox x on x.id = o.outbox_id where o.supplier_id = s.id)) order by s.ref is not null, s.created_at desc), '[]')
      from (select * from app.sourcing_supplier c where c.kind = 'crew' and (c.ref is null or exists (select 1 from app.outreach o where o.supplier_id = c.id)) order by c.ref is not null, c.created_at desc limit 200) s)) $$;

select pg_temp.patch_fn('app.setting_fit(text, jsonb, jsonb)'::regprocedure, $o$  if p_key = 'sub_tier_days'$o$, $n$  if p_key in ('outreach_daily_cap', 'outreach_gap_days') and (coalesce(t, '') !~ '^[0-9]{1,3}$' or (p_key = 'outreach_gap_days' and t::integer < 1) or (p_key = 'outreach_daily_cap' and t::integer > 50)) then
    raise exception '%', case p_key when 'outreach_gap_days' then 'Write a whole number of days from 1 to 999.' else 'Write a whole number from 0 to 50.' end using errcode = 'P0001';
  end if;
  if p_key = 'sub_tier_days'$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'admin_do:crew_first' then$old$, $new$    when 'admin_read:outreach' then return app.outreach_read();
    when 'admin_do:outreach_basis' then return app.outreach_basis_save(p);
    when 'admin_do:outreach_save' then return app.outreach_save(p);
    when 'admin_do:outreach_approve' then return app.outreach_approve(p);
    when 'admin_do:outreach_do' then return app.outreach_do(p);
    when 'admin_do:crew_first' then$new$);
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname ~ '^outreach_' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 263, applied_at = now();
