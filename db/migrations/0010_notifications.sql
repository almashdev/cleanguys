-- notifications: the catalogue of messages and the outbox they wait in. The database decides who is told and when
-- (one row per message per moment); the web app renders the row's template in the CleanGuys email theme and sends it
-- on the minute tick (Amazon SES first, Resend as the fallback).
-- from CarmaCars 0018_notifications, 0023_notification_wiring, 0270_no_double_texts, 0900_r35v_fewer_repeats and
-- 0034/0035 (marketing waits for the mailing address); renter_* became client_*, booking became job.
create table app.notification_catalogue (
  code      text primary key check (code ~ '^[a-z][a-z0-9_]{2,59}$'),
  audience  text not null check (audience in ('client', 'staff', 'crew', 'account')),
  category  text not null check (category in ('transactional', 'marketing', 'staff')),
  channel   text not null default 'email' check (channel in ('email', 'text')),
  label     text not null,
  trigger   text not null,
  enabled   boolean not null default true
);
alter table app.notification_catalogue enable row level security;
revoke all on app.notification_catalogue from public, anon, authenticated;

insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('account_password_reset', 'account', 'transactional', 'Password reset link', 'A person asks to reset their password.'),
  ('account_sign_in_link', 'account', 'transactional', 'Sign-in link', 'A person asks for a sign-in link.'),
  ('account_security_notice', 'account', 'transactional', 'Security notice', 'The password, email or sign-in method of an account changed.'),
  ('client_account_created', 'client', 'transactional', 'Welcome to your account', 'A client account is made.'),
  ('client_continue_request', 'client', 'transactional', 'Continue your quote request', 'A quote request form was started and left unfinished.'),
  ('client_request_received', 'client', 'transactional', 'We got your quote request', 'A quote request is sent.'),
  ('staff_quote_request_new', 'staff', 'staff', 'New quote request', 'A quote request is sent.'),
  ('staff_request_waiting', 'staff', 'staff', 'A quote request is waiting', 'A quote request has no owner after the alert time.'),
  ('staff_site_alert', 'staff', 'staff', 'The site has a problem', 'The site check failed.'),
  ('staff_site_recovered', 'staff', 'staff', 'The site is back', 'The site check passes again.'),
  ('staff_job_failed', 'staff', 'staff', 'A scheduled task failed', 'A scheduled task failed three times in a row.');

alter table app.notification_outbox
  add column template   text references app.notification_catalogue (code),
  add column vars       jsonb not null default '{}'::jsonb,
  add column dedupe_key text,
  add column reply_to   text,
  alter column subject set default '',
  alter column html set default '',
  alter column body_text set default '';
create unique index notification_outbox_dedupe on app.notification_outbox (dedupe_key) where dedupe_key is not null;
create index notification_outbox_template on app.notification_outbox (template);
create index notification_outbox_sent on app.notification_outbox (sent_at) where status = 'sent';

-- One-click unsubscribe: a token per address, made when the first marketing mail to it is queued.
create table app.unsubscribe_token (
  token      uuid primary key default gen_random_uuid(),
  address    text not null unique check (address = lower(address)),
  created_at timestamptz not null default now()
);
alter table app.unsubscribe_token enable row level security;
revoke all on app.unsubscribe_token from public, anon, authenticated;

-- Queue one message. Returns the outbox id, or null when the code is switched off, the address is suppressed, the same
-- moment was already queued (dedupe key), or marketing has no mailing address or consent yet.
create function app.notify(p_code text, p_to text, p_vars jsonb default '{}'::jsonb, p_dedupe text default null, p_after timestamptz default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c app.notification_catalogue;
  v_to text := lower(btrim(coalesce(p_to, '')));
  v_id uuid;
  v_unsub text;
  v_token uuid;
begin
  select * into c from app.notification_catalogue where code = p_code;
  if not found then raise exception 'Unknown notification %', p_code; end if;
  if not c.enabled or v_to = '' or v_to !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then return null; end if;
  if exists (select 1 from app.email_suppression s where s.address = v_to) then return null; end if;
  if c.category = 'marketing' then
    if app.setting_text('mailing_address') = '' then return null; end if;
    insert into app.unsubscribe_token (address) values (v_to) on conflict (address) do update set address = excluded.address returning token into v_token;
    v_unsub := app.setting_text('site_origin') || '/api/unsubscribe?t=' || v_token::text;
  end if;
  -- the same message to the same person inside the repeat window is one message
  if p_dedupe is null and exists (
    select 1 from app.notification_outbox o
     where o.template = p_code and o.to_address = v_to and o.vars = coalesce(p_vars, '{}'::jsonb)
       and o.created_at > now() - make_interval(mins => app.setting_int('notify_repeat_window_minutes', 30))) then
    return null;
  end if;
  insert into app.notification_outbox (to_address, category, template, vars, dedupe_key, send_after, unsubscribe_url, reply_to)
  values (v_to, c.category, p_code, coalesce(p_vars, '{}'::jsonb), p_dedupe, coalesce(p_after, now()), v_unsub, nullif(app.setting_text('email_reply_to'), ''))
  on conflict (dedupe_key) where dedupe_key is not null do nothing
  returning id into v_id;
  return v_id;
end $$;

-- Tell the staff of some roles: an email each and a bell alert each. Nobody active in those roles: Admins are told.
create function app.notify_staff(p_code text, p_roles text[], p_title text, p_url text, p_vars jsonb default '{}'::jsonb, p_tier text default 'normal', p_dedupe text default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  s record;
  n integer := 0;
begin
  for s in
    select id, email from app.staff where active and (role = any (p_roles) or role = 'admin' and not exists (select 1 from app.staff x where x.active and x.role = any (p_roles) and x.role <> 'admin'))
  loop
    perform app.notify(p_code, s.email, p_vars || jsonb_build_object('url', p_url, 'title', p_title), case when p_dedupe is null then null else p_dedupe || ':' || s.id::text end);
    insert into app.alert (staff_id, code, tier, title, url, grp) values (s.id, p_code, p_tier, p_title, p_url, split_part(p_code, '_', 2));
    n := n + 1;
  end loop;
  perform app.live_bump(array['alerts']);
  return n;
end $$;

-- The minute tick takes the due rows (locked so two runs never send the same one), then writes each outcome back.
create function app.outbox_claim(p_limit integer default 50) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  with due as (
    select id from app.notification_outbox where status = 'queued' and send_after <= now() order by send_after limit greatest(1, least(p_limit, 200)) for update skip locked
  ), held as (
    update app.notification_outbox o set send_after = now() + interval '10 minutes' from due where o.id = due.id
    returning o.id, o.to_address, o.subject, o.html, o.body_text, o.category, o.attempts, o.unsubscribe_url, o.template, o.vars, o.reply_to
  )
  select coalesce(jsonb_agg(to_jsonb(held)), '[]'::jsonb) into v from held;
  return jsonb_build_object(
    'rows', v,
    'suppressed', (select coalesce(jsonb_agg(address), '[]'::jsonb) from app.email_suppression where address in (select r ->> 'to_address' from jsonb_array_elements(v) r)),
    'ses_used_today', (select count(*) from app.notification_outbox where status = 'sent' and provider = 'ses' and sent_at >= date_trunc('day', now())),
    'resend_used_today', (select count(*) from app.notification_outbox where status = 'sent' and provider = 'resend' and sent_at >= date_trunc('day', now())),
    'settings', jsonb_build_object(
      'from_name', app.setting_text('email_from_name'), 'from_address', app.setting_text('email_from_address'),
      'ses_enabled', app.setting_bool('ses_enabled', true), 'ses_daily_cap', app.setting_int('ses_daily_cap', 200), 'resend_daily_cap', app.setting_int('resend_daily_cap', 100),
      'quiet_from', app.setting_int('marketing_quiet_from', 21), 'quiet_until', app.setting_int('marketing_quiet_until', 8)));
end $$;

create function app.outbox_result(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  for r in select * from jsonb_array_elements(coalesce(p -> 'outcomes', '[]'::jsonb)) loop
    update app.notification_outbox o set
      status = case r ->> 'status' when 'sent' then 'sent' when 'suppressed' then 'suppressed' when 'failed' then 'failed' else 'queued' end,
      attempts = o.attempts + case when r ->> 'status' in ('sent', 'retry', 'failed') then 1 else 0 end,
      provider = coalesce(r ->> 'provider', o.provider),
      message_id = coalesce(r ->> 'message_id', o.message_id),
      last_error = case when r ->> 'status' in ('retry', 'failed') then left(r ->> 'error', 300) else o.last_error end,
      sent_at = case when r ->> 'status' = 'sent' then now() else o.sent_at end,
      send_after = case r ->> 'status' when 'retry' then to_timestamp((r ->> 'retry_at')::double precision / 1000) when 'held' then now() + interval '5 minutes' else o.send_after end,
      subject = coalesce(r ->> 'subject', o.subject)
    where o.id = (r ->> 'id')::uuid;
  end loop;
end $$;

-- A bounce or complaint from the provider, or a person unsubscribing: the address gets no more mail.
create function app.suppress(p_address text, p_reason text) returns void language sql security definer set search_path = '' as $$
  insert into app.email_suppression (address, reason) values (lower(btrim(p_address)), p_reason) on conflict (address) do nothing $$;

create function app.unsubscribe(p_token text) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_address text;
begin
  if p_token !~ '^[0-9a-f-]{36}$' then return false; end if;
  select address into v_address from app.unsubscribe_token where token = p_token::uuid;
  if v_address is null then return false; end if;
  perform app.suppress(v_address, 'unsubscribe');
  insert into app.contact_consent (email, brand_id, channel, status, basis) values (v_address, 'cleanguys', 'email', 'withdrawn', 'express');
  update app.notification_outbox set status = 'suppressed' where to_address = v_address and status = 'queued' and category = 'marketing';
  return true;
end $$;

insert into app.brand (id, name, hours_line) values ('cleanguys', 'CleanGuys', 'Monday to Saturday, 8 am to 6 pm');
create index contact_consent_email on app.contact_consent (email, brand_id, channel, at desc);
create index contact_consent_brand on app.contact_consent (brand_id);

revoke all on function app.notify(text, text, jsonb, text, timestamptz), app.notify_staff(text, text[], text, text, jsonb, text, text), app.outbox_claim(integer),
  app.outbox_result(jsonb), app.suppress(text, text), app.unsubscribe(text) from public, anon, authenticated;

update app.schema_marker set version = 10, applied_at = now();
