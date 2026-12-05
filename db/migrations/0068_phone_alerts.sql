-- 0068 Phone alerts for the native app (REQ-070). A client's phone gets an alert for each transactional client email the site
-- queues (quote ready, job confirmed, invoice, receipt: the catalogue label is the title); a crew company's phones get an alert
-- for each portal notice (offer, assigned job, payout) with a fixed title. The words never carry a name, address, job number or
-- amount: the email and the portal hold those. The minute tick sends what is due through Firebase (src/server/push.ts) and records
-- the outcome; a removed app forgets its phone. Without the Firebase key in production the queue waits (docs/apps/native-publish.md).
create table app.push_device (
  token        text primary key check (length(token) between 20 and 4096 and token !~ '\s'),
  kind         text not null check (kind in ('client', 'crew')),
  email        text check (email = lower(email)),
  fleet_id     uuid references public.cleanguys_fleets (id) on delete cascade,
  platform     text not null check (platform in ('ios', 'android')),
  device       text check (length(device) <= 80),
  fails        integer not null default 0,
  last_sent_at timestamptz,
  created_at   timestamptz not null default now(),
  check ((kind = 'client' and email is not null and fleet_id is null) or (kind = 'crew' and fleet_id is not null and email is null))
);
create index push_device_email on app.push_device (email) where kind = 'client';
create index push_device_fleet on app.push_device (fleet_id) where kind = 'crew';

create table app.push_outbox (
  id         bigint generated always as identity primary key,
  token      text not null references app.push_device (token) on delete cascade,
  urgent     boolean not null default false,
  payload    jsonb not null,
  status     text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempts   integer not null default 0,
  send_after timestamptz not null default now(),
  created_at timestamptz not null default now(),
  sent_at    timestamptz,
  error      text
);
create index push_outbox_due on app.push_outbox (send_after) where status = 'queued';
create index push_outbox_token on app.push_outbox (token);
alter table app.push_device enable row level security;
alter table app.push_outbox enable row level security;
revoke all on app.push_device, app.push_outbox from public, anon, authenticated, service_role;

-- a client email that is a transactional client notice also reaches the client's phones (the label is the title)
create function app.push_on_email() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  insert into app.push_outbox (token, payload)
    select d.token, jsonb_build_object('title', c.label, 'body', 'Open CleanGuys to see it.', 'url', '/account', 'tag', left(new.template, 64), 'code', new.template)
      from app.notification_catalogue c join app.push_device d on d.kind = 'client' and d.email = lower(new.to_address)
     where c.code = new.template and c.audience = 'client' and c.category = 'transactional' and c.enabled and c.code <> 'client_continue_request';
  return new;
end $$;
create trigger notification_outbox_push after insert on app.notification_outbox for each row when (new.template is not null) execute function app.push_on_email();

-- a crew portal notice also reaches the company's phones, with a fixed title for its kind (the portal bell and the email carry the details)
create function app.push_title(p_code text) returns text language sql immutable set search_path = '' as $$
  select case split_part(p_code, ':', 1)
    when 'subcontractor_job_offer' then 'A new job offer'
    when 'subcontractor_job_assigned' then 'A job was assigned to you'
    when 'subcontractor_job_confirmed' then 'Your job is confirmed'
    when 'subcontractor_job_removed' then 'A job was taken back'
    when 'subcontractor_payout_approved' then 'A payout was approved'
    when 'subcontractor_payout_sent' then 'A payout was sent'
    when 'subcontractor_paused' then 'Your offers are paused'
    when 'subcontractor_resumed' then 'Your offers are back on'
    when 'subcontractor_issue_answered' then 'Dispatch answered your report'
    else 'An update from CleanGuys' end $$;
create function app.push_on_sub_notice() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  insert into app.push_outbox (token, payload)
    select d.token, jsonb_build_object('title', app.push_title(new.code), 'body', 'Open CleanGuys to see it.', 'url', new.url, 'tag', left(new.code, 64), 'code', split_part(new.code, ':', 1))
      from app.push_device d where d.kind = 'crew' and d.fleet_id = new.fleet_id;
  return new;
end $$;
create trigger sub_notice_push after insert on app.sub_notice for each row execute function app.push_on_sub_notice();

-- a phone registers itself: p has kind, token, platform, device, and the client's verified email or the crew session (the site checked both)
create function app.push_register(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_kind text := p ->> 'kind'; v_fleet uuid; v_email text := lower(nullif(btrim(coalesce(p ->> 'email', '')), '')); v_token text := btrim(coalesce(p ->> 'token', ''));
begin
  if v_kind not in ('client', 'crew') or coalesce(p ->> 'platform', '') not in ('ios', 'android') or length(v_token) < 20 or v_token ~ '\s' then
    raise exception 'This phone could not be set up for alerts. Update the app and try again.' using errcode = '22023';
  end if;
  if v_kind = 'crew' then v_fleet := (app.sub_of(p)).id; v_email := null;
  elsif v_email is null then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  if (select count(*) from app.push_device where (kind = 'client' and email = v_email) or (kind = 'crew' and fleet_id = v_fleet)) >= 10 then
    delete from app.push_device where token = (select token from app.push_device where (kind = 'client' and email = v_email) or (kind = 'crew' and fleet_id = v_fleet) order by coalesce(last_sent_at, created_at) limit 1);
  end if;
  -- a token moves with the phone: it belongs to whoever signed in on it last
  insert into app.push_device (token, kind, email, fleet_id, platform, device) values (v_token, v_kind, v_email, v_fleet, p ->> 'platform', left(nullif(btrim(coalesce(p ->> 'device', '')), ''), 80))
    on conflict (token) do update set kind = excluded.kind, email = excluded.email, fleet_id = excluded.fleet_id, platform = excluded.platform, device = excluded.device, fails = 0;
  return jsonb_build_object('ok', true);
end $$;
create function app.push_remove(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_fleet uuid; v_email text := lower(nullif(btrim(coalesce(p ->> 'email', '')), '')); n integer;
begin
  if p ->> 'kind' = 'crew' then v_fleet := (app.sub_of(p)).id; end if;
  delete from app.push_device where ((p ->> 'kind' = 'client' and kind = 'client' and email = v_email) or (p ->> 'kind' = 'crew' and kind = 'crew' and fleet_id = v_fleet))
     and (nullif(p ->> 'token', '') is null or token = p ->> 'token');
  get diagnostics n = row_count;
  return jsonb_build_object('n', n);
end $$;
create function app.push_test(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_fleet uuid; v_email text := lower(nullif(btrim(coalesce(p ->> 'email', '')), '')); n integer;
begin
  if p ->> 'kind' = 'crew' then v_fleet := (app.sub_of(p)).id; end if;
  insert into app.push_outbox (token, payload)
    select d.token, jsonb_build_object('title', 'CleanGuys alerts are on', 'body', 'This is how an update to your jobs will reach you.', 'url', case when d.kind = 'crew' then '/subcontractor' else '/account' end, 'tag', 'test', 'code', 'test')
      from app.push_device d where (p ->> 'kind' = 'client' and d.kind = 'client' and d.email = v_email) or (p ->> 'kind' = 'crew' and d.kind = 'crew' and d.fleet_id = v_fleet);
  get diagnostics n = row_count;
  return jsonb_build_object('n', n);
end $$;

-- the sender's side (the minute tick)
create function app.push_due(p jsonb) returns jsonb language sql security definer set search_path = pg_catalog, pg_temp as $$
  with due as (select o.id from app.push_outbox o join app.push_device d on d.token = o.token where o.status = 'queued' and o.send_after <= now()
                order by o.id limit least(greatest(coalesce((p ->> 'limit')::integer, 50), 1), 200) for update of o skip locked),
       u as (update app.push_outbox o set attempts = o.attempts + 1, send_after = now() + interval '5 minutes' from due where o.id = due.id returning o.id, o.token, o.urgent, o.payload)
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'token', u.token, 'platform', d.platform, 'urgent', u.urgent, 'payload', u.payload) order by u.id), '[]'::jsonb)
                                      from u join app.push_device d on d.token = u.token)) $$;
create function app.push_result(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r jsonb; o app.push_outbox; n integer := 0;
begin
  for r in select * from jsonb_array_elements(coalesce(p -> 'results', '[]'::jsonb)) loop
    select * into o from app.push_outbox where id = (r ->> 'id')::bigint and status = 'queued';
    continue when o.id is null;
    if r ->> 'outcome' = 'sent' then
      update app.push_outbox set status = 'sent', sent_at = now(), error = null where id = o.id;
      update app.push_device set last_sent_at = now(), fails = 0 where token = o.token;
    elsif r ->> 'outcome' = 'gone' then
      delete from app.push_device where token = o.token;     -- the app was removed: its queue goes with it
    elsif r ->> 'outcome' = 'refused' then
      update app.push_outbox set status = 'failed', error = left(r ->> 'error', 300) where id = o.id;
      update app.push_device set fails = fails + 1 where token = o.token;
      delete from app.push_device where token = o.token and fails >= 3;
    else
      update app.push_outbox set status = case when o.attempts >= 5 then 'failed' else 'queued' end, error = left(r ->> 'error', 300) where id = o.id;
    end if;
    n := n + 1;
  end loop;
  delete from app.push_outbox where created_at < now() - interval '14 days';
  return jsonb_build_object('n', n);
end $$;
revoke all on function app.push_on_email(), app.push_on_sub_notice(), app.push_title(text), app.push_register(jsonb), app.push_remove(jsonb), app.push_test(jsonb), app.push_due(jsonb), app.push_result(jsonb) from public, anon, authenticated, service_role;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'cancel_policy' then return app.cancel_policy();$old$,
  $new$    when 'cancel_policy' then return app.cancel_policy();
    when 'push_register' then return app.push_register(p);
    when 'push_remove' then return app.push_remove(p);
    when 'push_test' then return app.push_test(p);
    when 'push_due' then return app.push_due(p);
    when 'push_result' then return app.push_result(p);$new$);

update app.schema_marker set version = 68, applied_at = now();
