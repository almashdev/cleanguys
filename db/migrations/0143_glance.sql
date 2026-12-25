-- 0143 Glance (kit 0.66.0, REQ-120): what the phone app shows outside the app: the Home and Lock Screen widget, and the Lock
-- Screen and Dynamic Island card of the visit or job in progress. The first part is the kit's sql/glance.sql.tmpl; the
-- second is this business's: who a phone belongs to, the facts of a client, a crew company and a staff member, and the
-- triggers that make the next minute tick look at their phones. The words are the server's (src/features/mobile/glance-view.ts) and never carry
-- a name, an address or an amount. The site reaches the functions through public.server only.
create table app.glance_phone (
  token          text primary key check (length(token) between 20 and 4096 and token !~ '\s'),
  who            text not null check (who ~ '^[a-z][a-z_]{1,19}:\S.{0,199}$'),
  platform       text not null check (platform in ('ios', 'android')),
  app            text check (length(app) <= 40),
  start_token    text check (start_token ~ '^[0-9a-f]{20,}$' and length(start_token) <= 600),
  activity       text check (length(activity) between 1 and 80),
  activity_token text check (activity_token ~ '^[0-9a-f]{20,}$' and length(activity_token) <= 600),
  activity_at    timestamptz,
  key            text check (length(key) <= 100),
  said           text check (length(said) <= 4096),
  checked_at     timestamptz,
  opened_at      timestamptz not null default now(),
  created_at     timestamptz not null default now()
);
create index glance_phone_who on app.glance_phone (who);
create index glance_phone_due on app.glance_phone (checked_at nulls first) where platform = 'ios';
create table app.glance_card (
  token    text not null references app.glance_phone (token) on delete cascade,
  key      text not null check (key ~ '^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$'),
  given_at timestamptz not null default now(),
  ended_at timestamptz,
  ended    text check (ended in ('done', 'swiped', 'eight_hours', 'refused')),
  primary key (token, key)
);
create table app.glance_send (
  id      bigint generated always as identity primary key,
  token   text not null references app.glance_phone (token) on delete cascade,
  event   text not null check (event in ('start', 'update', 'end')),
  key     text not null,
  outcome text not null check (outcome in ('sent', 'gone', 'refused', 'retry')),
  error   text check (length(error) <= 300),
  at      timestamptz not null default now()
);
create index glance_send_token on app.glance_send (token);
create index glance_send_at on app.glance_send (at);
alter table app.glance_phone enable row level security;
alter table app.glance_card enable row level security;
alter table app.glance_send enable row level security;
revoke all on app.glance_phone, app.glance_card, app.glance_send from public, anon, authenticated, service_role;

-- the running card of a phone is over: why goes on the card, the phone's slot is free
create function app.glance_over(p_token text, p_why text) returns void
language sql security definer set search_path = app, pg_temp as $$
  update app.glance_card c set ended_at = now(), ended = p_why from app.glance_phone g where g.token = p_token and c.token = g.token and c.key = g.key and c.ended_at is null;
  update app.glance_phone set activity = null, activity_token = null, activity_at = null, key = null, said = null where token = p_token;
$$;

-- p: who, token, platform, app, start (or null), draws (false: the phone does not keep the card's drawing code, so none is started)
create function app.glance_phone_put(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_token text := btrim(coalesce(p ->> 'token', ''));
  v_who   text := p ->> 'who';
  v_draws boolean := coalesce((p ->> 'draws')::boolean, true);
  v_start text := lower(nullif(p ->> 'start', ''));
  v_old   text;
  g       app.glance_phone;
begin
  if coalesce(p ->> 'platform', '') not in ('ios', 'android') or length(v_token) < 20 or v_token ~ '\s' or coalesce(v_who, '') !~ '^[a-z][a-z_]{1,19}:\S' then
    raise exception 'This phone could not be set up. Update the app and try again.' using errcode = '22023';
  end if;
  if v_start !~ '^[0-9a-f]{20,}$' or length(v_start) > 600 then v_start := null; end if;
  select who into v_old from app.glance_phone where token = v_token for update;
  -- another person signed in on the phone: the cards of the one before are not theirs
  if v_old is distinct from v_who then delete from app.glance_phone where token = v_token; end if;
  insert into app.glance_phone as t (token, who, platform, app, start_token) values (v_token, v_who, p ->> 'platform', left(p ->> 'app', 40), case when v_draws then v_start end)
  on conflict (token) do update set platform = excluded.platform, app = excluded.app, opened_at = now(),
    -- the app hands the start token over when Apple gives it, which is not at every open
    start_token = case when v_draws then coalesce(excluded.start_token, t.start_token) end
  returning * into g;
  if g.activity_at < now() - interval '8 hours' then perform app.glance_over(v_token, 'eight_hours'); g.key := null; end if;
  return jsonb_build_object('showing', g.key, 'seen', (select coalesce(jsonb_agg(c.key order by c.given_at), '[]'::jsonb) from app.glance_card c where c.token = v_token));
end $$;

-- p: who, token, and either {key, activity, live} (the card runs; `live` is Apple's token, which can come later) or {over: 'swiped'} (it is not on
-- the phone any more) or {over: 'done'} (the app ended it: nothing is in progress)
create function app.glance_card_put(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  g      app.glance_phone;
  v_key  text := p ->> 'key';
  v_id   text := left(p ->> 'activity', 80);
  v_live text := lower(nullif(p ->> 'live', ''));
begin
  select * into g from app.glance_phone where token = p ->> 'token' and who = p ->> 'who' for update;
  if g.token is null then return jsonb_build_object('ok', false); end if;
  if p ->> 'over' in ('swiped', 'done') then
    perform app.glance_over(g.token, p ->> 'over');
    return jsonb_build_object('ok', true);
  end if;
  if coalesce(v_key, '') !~ '^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$' or coalesce(v_id, '') = '' or v_live !~ '^[0-9a-f]{20,}$' or length(v_live) > 600 then
    raise exception 'This card could not be kept.' using errcode = '22023';
  end if;
  insert into app.glance_card (token, key) values (g.token, v_key) on conflict do nothing;
  update app.glance_phone set key = v_key, said = case when key = v_key and activity = v_id then said end, activity = v_id,
    activity_token = coalesce(v_live, case when activity = v_id then activity_token end),
    -- a card the server started has no token until the app has seen it: its 8 hours began when it was sent
    activity_at = case when activity = v_id or (activity is null and key = v_key) then coalesce(activity_at, now()) else now() end
  where token = g.token;
  return jsonb_build_object('ok', true);
end $$;

create function app.glance_phone_drop(p_who text, p_token text) returns void
language sql security definer set search_path = app, pg_temp as $$ delete from app.glance_phone where token = p_token and who = coalesce(p_who, who) $$;

create function app.glance_nudge(p_who text) returns void
language sql security definer set search_path = app, pg_temp as $$ update app.glance_phone set checked_at = null where who = p_who and platform = 'ios' and checked_at is not null $$;

create function app.glance_due(p_limit integer default 100) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  delete from app.glance_phone where opened_at < now() - interval '90 days';
  delete from app.glance_send where at < now() - interval '14 days';
  perform app.glance_over(token, 'eight_hours') from app.glance_phone where activity_at < now() - interval '8 hours';
  with due as (
    select token from app.glance_phone
     where platform = 'ios' and (start_token is not null or activity_token is not null) and (checked_at is null or checked_at < now() - interval '5 minutes')
     order by checked_at nulls first limit least(greatest(coalesce(p_limit, 100), 1), 500) for update skip locked),
  u as (update app.glance_phone g set checked_at = now() from due where g.token = due.token returning g.*)
  select coalesce(jsonb_agg(jsonb_build_object('token', u.token, 'who', u.who, 'app', u.app, 'start', u.start_token, 'activity', u.activity_token, 'activity_at', u.activity_at,
           'key', u.key, 'hash', u.said, 'seen', (select coalesce(jsonb_agg(c.key), '[]'::jsonb) from app.glance_card c where c.token = u.token)) order by u.token), '[]'::jsonb)
    into v from u;
  return v;
end $$;

-- p: [{token, event, key, hash, outcome, error}] (kit glance runLive)
create function app.glance_result(p jsonb) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb; n integer := 0; v_token text; v_event text; v_out text;
begin
  for r in select * from jsonb_array_elements(coalesce(p, '[]'::jsonb)) loop
    v_token := r ->> 'token'; v_event := r ->> 'event'; v_out := r ->> 'outcome';
    continue when not exists (select 1 from app.glance_phone where token = v_token);
    insert into app.glance_send (token, event, key, outcome, error) values (v_token, v_event, left(coalesce(r ->> 'key', ''), 100), v_out, left(r ->> 'error', 300));
    n := n + 1;
    continue when v_out = 'retry'; -- our side or an outage: nothing changed, the next look tries again
    if v_event = 'start' then
      -- a refused start is not repeated either; the phone's start token goes only when Apple no longer knows it
      insert into app.glance_card (token, key, ended_at, ended) values (v_token, r ->> 'key', case when v_out <> 'sent' then now() end, case when v_out <> 'sent' then 'refused' end) on conflict do nothing;
      if v_out = 'sent' then update app.glance_phone set key = r ->> 'key', said = r ->> 'hash', activity = null, activity_token = null, activity_at = now() where token = v_token;
      elsif v_out = 'gone' then update app.glance_phone set start_token = null where token = v_token; end if;
    elsif v_out <> 'sent' then
      perform app.glance_over(v_token, 'swiped'); -- Apple no longer knows the card: it was swiped away or it ended
    elsif v_event = 'end' then
      perform app.glance_over(v_token, 'done');
    else
      insert into app.glance_card (token, key) values (v_token, r ->> 'key') on conflict do nothing;
      update app.glance_phone set key = r ->> 'key', said = r ->> 'hash' where token = v_token;
    end if;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------ whose phone it is (the route has checked who is signed in)
create function app.glance_who(p jsonb) returns text language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_email text := lower(nullif(btrim(coalesce(p ->> 'email', '')), ''));
begin
  if p ->> 'kind' = 'crew' then
    -- a paused or declined company gets the same answer as an ended sign-in: the app then forgets the phone
    begin return 'crew:' || (app.sub_of(p)).id; exception when insufficient_privilege then null; end;
  end if;
  if p ->> 'kind' = 'client' and v_email is not null then return 'client:' || v_email; end if;
  if p ->> 'kind' = 'staff' and exists (select 1 from app.staff s where s.id = (p ->> 'staff_id')::uuid and s.active and s.suspended_at is null) then return 'staff:' || (p ->> 'staff_id'); end if;
  raise exception 'Sign in again to continue.' using errcode = '42501';
end $$;

-- the app opened: keep the phone (one with no Firebase token is only read) and answer what it shows
create function app.glance_open(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_who text := app.glance_who(p); v jsonb := '{"showing": null, "seen": []}';
begin
  -- a staff phone has the widget and no card, so the tick has nothing to look at
  if length(coalesce(p ->> 'token', '')) >= 20 then v := app.glance_phone_put(p || jsonb_build_object('who', v_who, 'start', case when p ->> 'kind' <> 'staff' then p ->> 'start' end));
    -- ten phones a person, the ones opened longest ago go
    delete from app.glance_phone where token in (select g.token from app.glance_phone g where g.who = v_who order by g.opened_at desc, g.token = p ->> 'token' desc offset 10);
  end if;
  return v || jsonb_build_object('facts', app.glance_facts(jsonb_build_object('who', v_who)));
end $$;
create function app.glance_card_of(p jsonb) returns jsonb language sql security definer set search_path = pg_catalog, pg_temp as $$
  select app.glance_card_put((p - 'who') || jsonb_build_object('who', app.glance_who(p))) $$;
-- nobody is signed in on the phone any more. Its Firebase token is the only proof it can still give, and all this does is forget it
create function app.glance_forget(p jsonb) returns jsonb language sql security definer set search_path = pg_catalog, pg_temp as $$
  with n as (select count(*) c from app.glance_phone where token = p ->> 'token'), d as (select app.glance_phone_drop(null, p ->> 'token')) select jsonb_build_object('n', n.c) from n, d $$;

-- ------------------------------------------------------------------ what a person's phone may know: numbers, times, states
create function app.glance_job(j public.cleanguys_jobs) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('id', j.id, 'number', j.job_number, 'service', initcap(replace(j.service_type, '_', ' ')), 'status', j.status,
    'at', (j.scheduled_date + coalesce(j.scheduled_time_start, time '12:00')) at time zone 'America/Toronto', 'timed', j.scheduled_time_start is not null,
    -- when it became what it is now, or the crew clocked in
    'since', coalesce((select t.clock_in from public.cleanguys_time_entries t where t.job_id = j.id and t.clock_out is null),
                      (select max(h.at) from app.status_history h where h.kind = 'job' and h.subject_id = j.id and h.to_status = j.status)),
    'clocked', exists (select 1 from public.cleanguys_time_entries t where t.job_id = j.id and t.clock_out is null)) $$;
create function app.glance_facts(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_kind text := split_part(p ->> 'who', ':', 1); v_id text := substr(p ->> 'who', length(split_part(p ->> 'who', ':', 1)) + 2);
  v_today date := (now() at time zone 'America/Toronto')::date; v_open text[] := array['scheduled', 'assigned', 'en_route', 'in_progress'];
begin
  if v_kind = 'client' then
    return jsonb_build_object('kind', 'client',
      'jobs', (select coalesce(jsonb_agg(app.glance_job(j) order by n), '[]'::jsonb) from (select j, row_number() over (order by j.status = 'in_progress' desc, j.status = 'en_route' desc, j.scheduled_date, j.scheduled_time_start nulls last, j.id) n
                 from public.cleanguys_jobs j where lower(j.customer_email) = v_id and j.status = any (v_open) and j.scheduled_date >= v_today - case when j.status in ('en_route', 'in_progress') then 1 else 0 end order by n limit 4) x),
      'quotes', (select coalesce(jsonb_agg(jsonb_build_object('number', q.number, 'expires_at', q.expires_at) order by q.expires_at), '[]'::jsonb)
                 from (select * from public.cleanguys_quotes where lower(customer_email) = v_id and status = 'sent' and expires_at > now() order by expires_at limit 3) q));
  -- the tick asks with no session to stop it: a company or a staff member whose access ended is shown nothing
  elsif v_kind = 'crew' and not exists (select 1 from public.cleanguys_fleets f where f.id = v_id::uuid and f.status not in ('declined', 'suspended'))
     or v_kind = 'staff' and not exists (select 1 from app.staff s where s.id = v_id::uuid and s.active and s.suspended_at is null) then
    return '{"kind": "none"}';
  elsif v_kind = 'crew' then
    return jsonb_build_object('kind', 'crew',
      'jobs', (select coalesce(jsonb_agg(app.glance_job(j) order by n), '[]'::jsonb) from (select j, row_number() over (order by j.status = 'in_progress' desc, j.status = 'en_route' desc, j.scheduled_date, j.scheduled_time_start nulls last, j.id) n
                 from public.cleanguys_jobs j where j.fleet_id = v_id::uuid and j.status = any (v_open) and j.scheduled_date >= v_today - case when j.status in ('en_route', 'in_progress') then 1 else 0 end order by n limit 4) x),
      'offers', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'job_id', o.job_id, 'expires_at', o.expires_at, 'service', o.service) order by o.expires_at), '[]'::jsonb)
                 from (select o.id, o.job_id, o.expires_at, initcap(replace(j.service_type, '_', ' ')) service from app.job_offer o join public.cleanguys_jobs j on j.id = o.job_id
                        where o.fleet_id = v_id::uuid and o.status = 'open' and o.expires_at > now() order by o.expires_at limit 3) o));
  elsif v_kind = 'staff' then
    return jsonb_build_object('kind', 'staff', 'role', (select role from app.staff where id = v_id::uuid),
      'jobs', (select coalesce(jsonb_agg(app.glance_job(j) order by n), '[]'::jsonb) from (select j, row_number() over (order by j.scheduled_date, j.scheduled_time_start nulls last, j.id) n
                 from public.cleanguys_jobs j where j.status = any (array['scheduled', 'assigned']) and (j.scheduled_date + coalesce(j.scheduled_time_start, time '23:59')) at time zone 'America/Toronto' >= now() order by n limit 3) x),
      'today', (select count(*) from public.cleanguys_jobs where scheduled_date = v_today and status <> 'cancelled'),
      'running', (select count(*) from public.cleanguys_jobs where status in ('en_route', 'in_progress') and scheduled_date = v_today),
      'requests', (select count(*) from app.quote_request where status = 'requested'),
      'no_crew', (select count(*) from public.cleanguys_jobs where fleet_id is null and status in ('scheduled', 'assigned') and scheduled_date between v_today and v_today + 7),
      'payouts', (select count(*) from app.sub_payout where status = 'waiting'));
  end if;
  raise exception 'glance: nobody' using errcode = '22023';
end $$;

create index cleanguys_jobs_customer_lower on public.cleanguys_jobs (lower(customer_email));
create index cleanguys_quotes_customer_lower on public.cleanguys_quotes (lower(customer_email));

-- ------------------------------------------------------------------ a change here is looked at on the next minute, not in five
create function app.glance_on_job() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform app.glance_nudge('client:' || lower(new.customer_email));
  if new.fleet_id is not null then perform app.glance_nudge('crew:' || new.fleet_id); end if;
  if tg_op = 'UPDATE' and old.fleet_id is distinct from new.fleet_id and old.fleet_id is not null then perform app.glance_nudge('crew:' || old.fleet_id); end if;
  return null;
end $$;
create trigger job_glance after insert or update of status, fleet_id, scheduled_date, scheduled_time_start on public.cleanguys_jobs for each row execute function app.glance_on_job();
create function app.glance_on_crew() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform app.glance_nudge('crew:' || new.fleet_id);
  return null;
end $$;
create trigger clock_glance after insert or update of clock_out on public.cleanguys_time_entries for each row when (new.fleet_id is not null) execute function app.glance_on_crew();
create trigger offer_glance after insert or update of status on app.job_offer for each row execute function app.glance_on_crew();
revoke all on function app.glance_over(text, text), app.glance_phone_put(jsonb), app.glance_card_put(jsonb), app.glance_phone_drop(text, text), app.glance_nudge(text), app.glance_due(integer), app.glance_result(jsonb),
  app.glance_who(jsonb), app.glance_open(jsonb), app.glance_card_of(jsonb), app.glance_forget(jsonb), app.glance_job(public.cleanguys_jobs), app.glance_facts(jsonb), app.glance_on_job(), app.glance_on_crew()
  from public, anon, authenticated, service_role;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'push_register' then return app.push_register(p);$old$,
  $new$    when 'push_register' then return app.push_register(p);
    when 'glance_open' then return app.glance_open(p);
    when 'glance_card' then return app.glance_card_of(p);
    when 'glance_forget' then return app.glance_forget(p);
    when 'glance_facts' then return app.glance_facts(p);
    when 'glance_due' then return app.glance_due((p ->> 'limit')::integer);
    when 'glance_result' then return to_jsonb(app.glance_result(p -> 'results'));$new$);

-- ------------------------------------------------------------------ the phone alerts of 0070, put right
-- 1. An alert waits for its email's time: "Your crew comes tomorrow" reached the phone the moment the job was booked, and stayed
--    when the job was cancelled. 2. A job's alert opens that job, not only the account. 3. Every crew notice has its own title.
alter table app.push_outbox add column email_id uuid references app.notification_outbox (id) on delete cascade;
create index push_outbox_email on app.push_outbox (email_id) where email_id is not null;
create or replace function app.push_on_email() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_job text := split_part(coalesce(new.dedupe_key, ''), ':', 2); v_url text := '/account';
begin
  if (new.template like 'client\_job\_%' or new.template = 'client_review_request')
     and exists (select 1 from public.cleanguys_jobs j where j.id::text = v_job and lower(j.customer_email) = lower(new.to_address)) then v_url := '/account/jobs/' || v_job; end if;
  insert into app.push_outbox (token, payload, send_after, email_id)
    select d.token, jsonb_build_object('title', c.label, 'body', 'Open CleanGuys to see it.', 'url', v_url, 'tag', left(new.template, 64), 'code', new.template), greatest(new.send_after, now()), new.id
      from app.notification_catalogue c join app.push_device d on d.kind = 'client' and d.email = lower(new.to_address)
     where c.code = new.template and c.audience = 'client' and c.category = 'transactional' and c.enabled and c.code <> 'client_continue_request';
  return new;
end $$;
-- an email called back before its time (the job moved or was cancelled) takes its alert with it
create function app.push_off_email() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  delete from app.push_outbox where email_id = new.id and status = 'queued' and send_after > now();
  return new;
end $$;
create trigger notification_outbox_push_off after update of status on app.notification_outbox for each row when (new.status = 'suppressed' and old.status = 'queued') execute function app.push_off_email();
revoke all on function app.push_off_email() from public, anon, authenticated, service_role;
create or replace function app.push_title(p_code text) returns text language sql immutable set search_path = '' as $$
  select case split_part(p_code, ':', 1)
    when 'subcontractor_job_offer' then 'A new job offer'
    when 'subcontractor_job_assigned' then 'A job was assigned to you'
    when 'subcontractor_job_confirmed' then 'Your job is confirmed'
    when 'subcontractor_job_moved' then 'A job moved'
    when 'subcontractor_job_cancelled' then 'A job was cancelled'
    when 'subcontractor_job_removed' then 'A job was taken back'
    when 'subcontractor_payout_approved' then 'A payout was approved'
    when 'subcontractor_payout_sent' then 'A payout was sent'
    when 'subcontractor_tip' then 'You got a tip'
    when 'subcontractor_paused' then 'Your offers are paused'
    when 'subcontractor_resumed' then 'Your offers are back on'
    when 'subcontractor_issue_answered' then 'Dispatch answered your report'
    when 'subcontractor_damage_claim' then 'A damage claim on a job'
    when 'subcontractor_onboarding' then 'You are approved'
    when 'subcontractor_agreement_signed' then 'Your agreement is signed'
    when 'subcontractor_document_approved' then 'Your document is approved'
    when 'subcontractor_document_rejected' then 'Your document needs another look'
    when 'subcontractor_document_due' then 'Your document expires soon'
    when 'subcontractor_fix_details' then 'Details to fix on your company record'
    when 'subcontractor_new_lead' then 'A new request from your site'
    when 'subcontractor_site_booking' then 'A booking from your site'
    when 'subcontractor_site_live' then 'Your site is live'
    when 'subcontractor_site_paused' then 'Your site was paused'
    when 'subcontractor_photos_missing' then 'A job needs its photos'
    when 'subcontractor_plan_on' then 'Pro is on for your site'
    when 'subcontractor_plan_receipt' then 'Your Pro plan renewed'
    when 'subcontractor_plan_payment_failed' then 'Your Pro payment did not go through'
    when 'subcontractor_plan_ending' then 'Pro ends soon'
    when 'subcontractor_plan_ended' then 'Your site is on the free plan'
    when 'subcontractor_domain_on' then 'Your own domain is on'
    when 'subcontractor_domain_payment_failed' then 'Your domain payment failed'
    when 'subcontractor_domain_ending' then 'Your own domain ends soon'
    when 'subcontractor_domain_ended' then 'Your site is back on its free address'
    else 'An update from CleanGuys' end $$;
-- an alert can now wait for weeks: the clean-up counts from the day it is due, and a phone that changes hands leaves the old person's waiting alerts behind
select pg_temp.patch_fn('app.push_result(jsonb)'::regprocedure, 'created_at < now()', 'greatest(created_at, send_after) < now()');
select pg_temp.patch_fn('app.push_register(jsonb)'::regprocedure, '  insert into app.push_device (token', $new$  delete from app.push_outbox o using app.push_device d where o.token = v_token and o.status = 'queued' and d.token = o.token and (d.email is distinct from v_email or d.fleet_id is distinct from v_fleet);
  insert into app.push_device (token$new$);
-- app.sub_tell puts /subcontractor in front: these two said it twice, so the email, the bell and the alert opened no page
select pg_temp.patch_fn('app.damage_claim_decide(jsonb)'::regprocedure, $old$'/subcontractor/jobs/' || j.id$old$, $new$'/jobs/' || j.id$new$);
select pg_temp.patch_fn('app.data_check_remind(jsonb)'::regprocedure, $old$ on your company record', '/subcontractor',$old$, $new$ on your company record', '',$new$);
update app.sub_notice set url = substr(url, length('/subcontractor') + 1) where url like '/subcontractor/subcontractor%';

update app.schema_marker set version = 143, applied_at = now();
