-- tracking: the first-party beacon, live visitors, signals and the intent score. No third-party tracker.
-- from CarmaCars 0060_live_visitors_chat, 0086_live_visitor_signals, 0103_live_visitors_heartbeat, 0118/0121 (history
-- and retention), 0814 (signal alerts on their own); the rules are service rules (a service page seen, the quote form
-- started), not car rules. Nothing a visitor types is stored; the network address never reaches the database.
create table app.visitor_session (
  sid        uuid primary key,
  vid        uuid not null,
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  ended_at   timestamptz,
  landing    text,
  last_path  text,
  device     text,
  referrer   text,
  utm        jsonb not null default '{}'::jsonb,
  from_ad    boolean not null default false,
  consent    text not null default 'essential' check (consent in ('essential', 'analytics')),
  pages      integer not null default 0,
  score      integer not null default 0,
  level      text not null default 'cold' check (level in ('cold', 'warm', 'hot')),
  top        text[] not null default '{}',
  hot_at     timestamptz,
  alerted_at timestamptz,
  live_name  text,
  lead_id    uuid references app.lead (id) on delete set null
);
create index visitor_session_last on app.visitor_session (last_at desc);
create index visitor_session_vid on app.visitor_session (vid);
create index visitor_session_lead on app.visitor_session (lead_id);
alter table app.visitor_signal add column sid uuid references app.visitor_session (sid) on delete cascade;
create index visitor_signal_sid on app.visitor_signal (sid);
create index visitor_signal_brand on app.visitor_signal (brand_id);

create table app.signal_rule (
  kind    text primary key,
  label   text not null,
  why     text not null,
  points  integer not null check (points between -50 and 100),
  cap     integer not null default 3 check (cap between 1 and 20),
  enabled boolean not null default true
);
insert into app.signal_rule (kind, label, why, points) values
  ('page_view', 'Viewed a page', 'Browsing the site.', 1),
  ('browse', 'Read a service page', 'Looking at what a service includes.', 4),
  ('search', 'Looked up a city or service', 'Checking that we work where they live.', 3),
  ('quote_seen', 'Saw the quote form', 'Reached the form.', 12),
  ('step', 'Moved through the quote form', 'Filling in the request.', 8),
  ('form_started', 'Started the quote form', 'Typed into the request.', 15),
  ('form_abandoned', 'Left the quote form unfinished', 'A call may finish it.', 10),
  ('contact_click', 'Tapped to call or message', 'Wants to talk now.', 25),
  ('cta_click', 'Pressed Get a quote', 'Asked for the form.', 6),
  ('help_open', 'Opened a question', 'Reading the answers.', 4),
  ('email_link_opened', 'Opened a link from our email', 'Came back from a message.', 10),
  ('friction', 'Had trouble with a form', 'An error stopped them.', -3);

alter table app.visitor_session enable row level security;
alter table app.signal_rule enable row level security;
revoke all on app.visitor_session, app.signal_rule from public, anon, authenticated;

-- The score of one visitor: each kind counts up to its cap, signals of the last 7 days, capped at 100.
create function app.visitor_score(p_vid uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  with per as (
    select s.kind, least(count(*), r.cap) * r.points as pts
      from app.visitor_signal s join app.signal_rule r on r.kind = s.kind and r.enabled
     where s.visitor = p_vid::text and s.at > now() - interval '7 days'
     group by s.kind, r.cap, r.points
  ), tot as (select greatest(0, least(100, coalesce(sum(pts), 0)))::integer as score from per)
  select jsonb_build_object('score', tot.score,
    'level', case when tot.score >= app.setting_int('intent_hot_score', 60) then 'hot' when tot.score >= app.setting_int('intent_warm_score', 30) then 'warm' else 'cold' end,
    'top', (select coalesce(jsonb_agg(kind), '[]'::jsonb) from (select kind from per where pts > 0 order by pts desc limit 3) t))
    from tot $$;

-- One batch from the beacon. The server cleans it first (kit track/shared.ts cleanBeacon) and passes a salted rate key.
create function app.track_ingest(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sid uuid := (p ->> 'sid')::uuid;
  v_vid uuid := (p ->> 'vid')::uuid;
  v_analytics boolean := p ->> 'consent' = 'analytics';
  e jsonb;
  v_path text;
  v_views integer := 0;
  v_score jsonb;
  v_prev text;
  s record;
begin
  if nullif(p ->> 'rate_key', '') is not null and not app.rate_limit('beacon:' || (p ->> 'rate_key'), app.setting_int('beacon_per_minute', 60), interval '1 minute') then
    return jsonb_build_object('ok', false, 'reason', 'rate');
  end if;
  insert into app.visitor_session as vs (sid, vid, landing, device, referrer, utm, from_ad, consent)
  values (v_sid, v_vid, left(p ->> 'landing', 300), left(p ->> 'device', 12), left(p ->> 'ref', 120), coalesce(p -> 'utm', '{}'::jsonb), coalesce(p ->> 'ad' = '1', false), case when v_analytics then 'analytics' else 'essential' end)
  on conflict (sid) do update set last_at = now(), ended_at = null, consent = excluded.consent;
  select level into v_prev from app.visitor_session where sid = v_sid;
  for e in select * from jsonb_array_elements(coalesce(p -> 'events', '[]'::jsonb)) loop
    v_path := coalesce(nullif(split_part(e ->> 'path', '?', 1), ''), '/');
    if v_path !~ '^/[^ ]*$' or length(v_path) > 500 then continue; end if;
    -- without analytics consent only the page count is kept (essential: live visitors and abuse limits)
    if not v_analytics and e ->> 'k' <> 'page_view' then continue; end if;
    if not exists (select 1 from app.signal_rule where kind = e ->> 'k') and e ->> 'k' <> 'page_leave' then continue; end if;
    insert into app.visitor_signal (visitor, sid, kind, path, referrer, utm, detail, brand_id)
    values (v_vid::text, v_sid, e ->> 'k', v_path, left(p ->> 'ref', 120), coalesce(p -> 'utm', '{}'::jsonb), case when v_analytics then coalesce(e -> 'd', '{}'::jsonb) else '{}'::jsonb end, 'cleanguys');
    if e ->> 'k' = 'page_view' then v_views := v_views + 1; end if;
  end loop;
  v_score := app.visitor_score(v_vid);
  update app.visitor_session set last_at = now(), pages = pages + v_views, last_path = coalesce(v_path, last_path),
         score = (v_score ->> 'score')::integer, level = v_score ->> 'level', top = array(select jsonb_array_elements_text(v_score -> 'top')),
         hot_at = case when v_score ->> 'level' = 'hot' then coalesce(hot_at, now()) else hot_at end,
         lead_id = coalesce(lead_id, (select id from app.lead where visitor = v_vid::text order by created_at desc limit 1))
   where sid = v_sid;
  -- a visitor who turns hot is flagged once to Sales in the bell (no email: the bell is enough for a live moment)
  if v_score ->> 'level' = 'hot' and v_prev is distinct from 'hot' and not exists (select 1 from app.visitor_session where vid = v_vid and alerted_at > now() - interval '1 day') then
    update app.visitor_session set alerted_at = now() where sid = v_sid;
    for s in select id from app.staff where active and role in ('sales', 'admin') loop
      insert into app.alert (staff_id, code, tier, title, url, grp) values (s.id, 'visitor_hot', 'normal', 'A visitor looks ready to ask for a quote', '/staff/visitors', 'visitors');
    end loop;
    perform app.live_bump(array['alerts']);
  end if;
  perform app.live_bump(array['visitors']);
  return jsonb_build_object('ok', true);
end $$;

-- The heartbeat of an open page: one cheap update, no event.
create function app.track_beat(p jsonb) returns void language sql security definer set search_path = '' as $$
  update app.visitor_session set last_at = now(), last_path = coalesce(nullif(p ->> 'path', ''), last_path), ended_at = case when p ->> 'end' = '1' then now() else null end
   where sid = (p ->> 'sid')::uuid and vid = (p ->> 'vid')::uuid $$;

create function app.visitors_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'live_minutes', app.setting_int('visitor_live_minutes', 5),
    'on_site_now', (select count(*) from app.visitor_session where ended_at is null and last_at > now() - make_interval(mins => app.setting_int('visitor_live_minutes', 5))),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('sid', v.sid, 'first_at', v.first_at, 'last_at', v.last_at, 'landing', v.landing, 'last_path', v.last_path, 'device', v.device,
        'referrer', v.referrer, 'from_ad', v.from_ad, 'pages', v.pages, 'score', v.score, 'level', v.level,
        'reasons', (select coalesce(jsonb_agg(r.label), '[]'::jsonb) from app.signal_rule r where r.kind = any (v.top)),
        'live', v.ended_at is null and v.last_at > now() - make_interval(mins => app.setting_int('visitor_live_minutes', 5)),
        'lead_id', v.lead_id, 'name', coalesce(v.live_name, (select split_part(l.name, ' ', 1) from app.lead l where l.id = v.lead_id))) order by v.last_at desc), '[]'::jsonb)
      from (select * from app.visitor_session
             where case when coalesce(p ->> 'view', 'live') = 'live' then ended_at is null and last_at > now() - make_interval(mins => app.setting_int('visitor_live_minutes', 5))
                        else last_at > now() - interval '30 days' end
             order by last_at desc limit 200) v)) $$;

create function app.job_visitor_purge() returns integer language sql security definer set search_path = '' as $$
  with d as (delete from app.visitor_session where last_at < now() - make_interval(days => app.setting_int('visitor_history_days', 90)) returning 1),
       e as (delete from app.visitor_signal where at < now() - make_interval(days => app.setting_int('visitor_history_days', 90)) returning 1)
  select ((select count(*) from d) + (select count(*) from e))::integer $$;

revoke all on function app.visitor_score(uuid), app.track_ingest(jsonb), app.track_beat(jsonb), app.visitors_list(jsonb), app.job_visitor_purge() from public, anon, authenticated;

update app.schema_marker set version = 12, applied_at = now();
