-- 0257 A lead or an applicant company books a call (meeting-booking).
-- An Admin sets weekly hours for each person who takes calls, and who they take them from. Until then nothing is offered: no link in an email, no card
-- on a page. The link in the email and on their own page books, moves and cancels. One person never has two calls at one time: the database refuses it.
-- New emails: booked, moved, cancelled, reminder and the link itself, for a client and for a company, and the same to the person who calls.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_meetings.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint) values
  ('meeting_minutes', '15', 'scheduling', 'Length of a booked call (minutes)', 'From 10 to 120. Calls are offered one after the other inside the hours set on Schedule, Call hours.'),
  ('meeting_notice_hours', '4', 'scheduling', 'Book a call at least (hours) ahead', 'The first time that is offered is this many hours from now.'),
  ('meeting_days_ahead', '14', 'scheduling', 'Book a call at most (days) ahead', 'From 1 to 60.'),
  ('meeting_reminder_minutes', '60', 'scheduling', 'Reminder before a booked call (minutes)', 'One email to the person we call and one to the person who calls. 0 turns it off.');

create table app.meeting_hours (
  staff_id uuid not null references app.staff(id) on delete cascade,
  weekday  smallint not null check (weekday between 0 and 6),   -- 0 is Sunday
  starts   time not null,
  ends     time not null check (ends > starts),
  takes    text not null check (takes in ('lead', 'crew', 'both')),
  primary key (staff_id, weekday)
);
create table app.meeting_off (
  staff_id uuid not null references app.staff(id) on delete cascade,
  day      date not null,
  primary key (staff_id, day)
);
-- One private link for each lead or company: it books, moves and cancels.
create table app.meeting_link (
  id         uuid primary key default gen_random_uuid(),
  token      uuid not null unique default gen_random_uuid(),
  lead_id    uuid unique references app.lead(id) on delete cascade,
  fleet_id   uuid unique references public.cleanguys_fleets(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(lead_id, fleet_id) = 1)
);
create table app.meeting (
  id            uuid primary key default gen_random_uuid(),
  link_id       uuid not null references app.meeting_link(id) on delete cascade,
  staff_id      uuid references app.staff(id) on delete set null,
  starts_at     timestamptz not null,
  ends_at       timestamptz not null check (ends_at > starts_at),
  status        text not null default 'booked' check (status in ('booked', 'done', 'missed', 'cancelled')),
  phone         text not null check (phone ~ '^\+[0-9]{8,15}$'),
  topic         text check (length(topic) <= 500),
  seq           integer not null default 0,
  reminded_at   timestamptz,
  cancelled_by  text check (cancelled_by in ('them', 'staff')),
  cancel_reason text check (length(cancel_reason) <= 300),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index meeting_one_open on app.meeting (link_id) where status = 'booked';
create unique index meeting_one_start on app.meeting (staff_id, starts_at) where status = 'booked';
create index meeting_link_of on app.meeting (link_id, starts_at desc);
create index meeting_staff on app.meeting (staff_id, starts_at);
create index meeting_due on app.meeting (starts_at) where status = 'booked';
comment on table app.meeting is 'A call a lead or an applicant company booked with one of us.';
alter table app.meeting_hours enable row level security; alter table app.meeting_off enable row level security; alter table app.meeting_link enable row level security; alter table app.meeting enable row level security;
revoke all on app.meeting_hours, app.meeting_off, app.meeting_link, app.meeting from public, anon, authenticated, service_role;

-- Two calls of one person never overlap, whoever writes the row. The lock makes two bookings of the same minute wait for each other.
create function app.meeting_guard() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.status <> 'booked' or new.staff_id is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('meeting:' || new.staff_id, 0));
  if exists (select 1 from app.meeting m where m.staff_id = new.staff_id and m.status = 'booked' and m.id <> new.id and m.starts_at < new.ends_at and m.ends_at > new.starts_at) then
    raise exception 'That time was just taken. Choose another one.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger meeting_guard before insert or update of staff_id, starts_at, ends_at, status on app.meeting for each row execute function app.meeting_guard();

create function app.meeting_when(p timestamptz) returns text
language sql stable set search_path = pg_catalog, pg_temp as $$
  select to_char(p at time zone 'America/Toronto', 'FMDay, FMMonth FMDD') || ' at ' || app.clock_words((p at time zone 'America/Toronto')::time) $$;
-- who takes calls of this kind: hours set, active, not suspended, not an agent
create function app.meeting_people(p_kind text) returns setof uuid
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select distinct h.staff_id from app.meeting_hours h join app.staff s on s.id = h.staff_id where h.takes in (p_kind, 'both') and s.active and s.suspended_at is null and not app.is_agent(s.id) $$;
-- a company books while it is joining; a lead while it is open
create function app.meeting_allowed(k app.meeting_link) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when k.lead_id is not null then exists (select 1 from app.lead where id = k.lead_id and status in ('new', 'contacted', 'qualified', 'quoted'))
    else exists (select 1 from public.cleanguys_fleets where id = k.fleet_id and status in ('pending', 'applied', 'onboarding')) end
    and exists (select 1 from app.meeting_people(case when k.lead_id is not null then 'lead' else 'crew' end)) $$;

-- The times that can be booked, with who would call. A lead that somebody owns is called by its owner when the owner has hours.
create function app.meeting_slots(k app.meeting_link) returns table (starts_at timestamptz, staff_id uuid)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with s as (select make_interval(mins => least(greatest(app.setting_int('meeting_minutes', 15), 10), 120)) len, now() + make_interval(hours => greatest(app.setting_int('meeting_notice_hours', 4), 0)) from_at,
      (now() at time zone 'America/Toronto')::date today, least(greatest(app.setting_int('meeting_days_ahead', 14), 1), 60) days, case when k.lead_id is not null then 'lead' else 'crew' end kind),
  who as (select p id from s, app.meeting_people(s.kind) p),
  mine as (select w.id from who w join app.lead l on l.id = k.lead_id and l.owner_id = w.id)
  select t.at, h.staff_id from s
    cross join lateral (select s.today + i as day from generate_series(0, s.days) i) d
    join app.meeting_hours h on h.weekday = extract(dow from d.day) and h.takes in (s.kind, 'both') and h.staff_id in (select id from mine union all select id from who where not exists (select 1 from mine))
    cross join lateral (select g at time zone 'America/Toronto' as at from generate_series(d.day + h.starts, d.day + h.ends - s.len, s.len) g) t
   where t.at >= s.from_at
     and not exists (select 1 from app.meeting_off o where o.staff_id = h.staff_id and o.day = d.day)
     and not exists (select 1 from app.meeting m where m.staff_id = h.staff_id and m.status = 'booked' and m.link_id <> k.id and m.starts_at < t.at + s.len and m.ends_at > t.at) $$;

-- The link of a lead or a company, made the first time. Null while nobody takes calls.
create function app.meeting_url(p_lead uuid, p_fleet uuid) returns text
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare k app.meeting_link;
begin
  if num_nonnulls(p_lead, p_fleet) <> 1 or not exists (select 1 from app.meeting_people(case when p_lead is not null then 'lead' else 'crew' end)) then return null; end if;
  insert into app.meeting_link (lead_id, fleet_id) values (p_lead, p_fleet) on conflict do nothing;
  select * into k from app.meeting_link where lead_id = p_lead or fleet_id = p_fleet;
  return case when app.meeting_allowed(k) then app.setting_text('site_origin') || '/call/' || k.token end;
end $$;

-- who the call is with, for the emails and the pages
create function app.meeting_party(k app.meeting_link) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('kind', 'lead', 'name', l.name, 'first_name', split_part(coalesce(l.name, ''), ' ', 1), 'email', l.email, 'phone', l.phone, 'page', '/staff/leads/' || l.id) from app.lead l where l.id = k.lead_id
  union all
  select jsonb_build_object('kind', 'crew', 'name', f.name, 'first_name', split_part(coalesce(f.contact_name, ''), ' ', 1), 'email', f.owner_email, 'phone', f.phone, 'page', '/staff/subcontractors/' || f.id) from public.cleanguys_fleets f where f.id = k.fleet_id $$;
create function app.meeting_view(m app.meeting) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('id', m.id, 'at', m.starts_at, 'when', app.meeting_when(m.starts_at), 'day', (m.starts_at at time zone 'America/Toronto')::date, 'start', to_char(m.starts_at at time zone 'America/Toronto', 'HH24:MI'),
    'minutes', (extract(epoch from m.ends_at - m.starts_at) / 60)::integer, 'status', m.status, 'topic', m.topic, 'phone_end', right(m.phone, 4), 'with', (select split_part(name, ' ', 1) from app.staff where id = m.staff_id)) $$;

-- The emails. The calendar invite follows the meeting in the vars (app.outbox_calendar).
insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('client_call_invite', 'client', 'transactional', 'Book a call with us', 'Staff email a lead the link to book a call.'),
  ('client_call_booked', 'client', 'transactional', 'Your call is booked', 'A lead books a call from the link in an email or on the request page.'),
  ('client_call_moved', 'client', 'transactional', 'Your call moved', 'A booked call gets another time, by the person or by staff.'),
  ('client_call_cancelled', 'client', 'transactional', 'Your call is cancelled', 'A booked call is cancelled, by the person or by staff.'),
  ('client_call_reminder', 'client', 'transactional', 'Your call is soon', 'The set number of minutes before a booked call, once.'),
  ('subcontractor_call_invite', 'crew', 'transactional', 'Book a call with us', 'Dispatch email a company that is joining the link to book a call.'),
  ('subcontractor_call_booked', 'crew', 'transactional', 'Your call is booked', 'A company that is joining books a call.'),
  ('subcontractor_call_moved', 'crew', 'transactional', 'Your call moved', 'A booked call gets another time.'),
  ('subcontractor_call_cancelled', 'crew', 'transactional', 'Your call is cancelled', 'A booked call is cancelled.'),
  ('subcontractor_call_reminder', 'crew', 'transactional', 'Your call is soon', 'The set number of minutes before a booked call, once.'),
  ('staff_call_booked', 'staff', 'staff', 'A call was booked with you', 'A lead or a company books a call with you, or a call is given to you.'),
  ('staff_call_moved', 'staff', 'staff', 'A call of yours moved', 'A booked call of yours gets another time.'),
  ('staff_call_cancelled', 'staff', 'staff', 'A call of yours is cancelled', 'A booked call of yours is cancelled or given to somebody else.'),
  ('staff_call_reminder', 'staff', 'staff', 'A call of yours is soon', 'The set number of minutes before a booked call.');
-- a call is at a minute: an Admin who takes calls is told at once, not in the daily summary, and a late reminder is no reminder
insert into app.admin_email_rule (template, mode, label) select code, 'now', label from app.notification_catalogue where code like 'staff\_call\_%' on conflict do nothing;
select pg_temp.patch_fn('app.mail_late(app.notification_outbox)'::regprocedure, '    else false end', $new$    when o.template like '%\_call\_reminder' then o.created_at < now() - interval '30 minutes'
    else false end$new$);
select pg_temp.patch_fn('app.push_title(text)'::regprocedure, $old$    when 'subcontractor_week' then$old$, $new$    when 'subcontractor_call_invite' then 'Book a call with us'
    when 'subcontractor_call_booked' then 'Your call is booked'
    when 'subcontractor_call_moved' then 'Your call moved'
    when 'subcontractor_call_cancelled' then 'Your call is cancelled'
    when 'subcontractor_call_reminder' then 'Your call is soon'
    when 'subcontractor_week' then$new$);

-- a tap on the phone alert opens the call page
select pg_temp.patch_fn('app.notice_page(text, text, text, jsonb)'::regprocedure, $old$    else coalesce(substring(coalesce(p_vars ->> 'quote_url'$old$, $new$    when p_template like 'client\_call\_%' then coalesce(substring(p_vars ->> 'call_url' from '^https?://[^/]+(/call/[0-9a-f-]+)'), '/account')
    else coalesce(substring(coalesce(p_vars ->> 'quote_url'$new$);

-- p_what: booked, moved, cancelled or reminder
create function app.meeting_tell_them(m app.meeting, p_what text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare k app.meeting_link; w jsonb; v jsonb; v_key text := m.id || ':' || m.seq; v_code text;
begin
  select * into k from app.meeting_link where id = m.link_id;
  v_code := case when k.fleet_id is null then case p_what when 'booked' then 'client_call_booked' when 'moved' then 'client_call_moved' when 'cancelled' then 'client_call_cancelled' else 'client_call_reminder' end
    else case p_what when 'booked' then 'subcontractor_call_booked' when 'moved' then 'subcontractor_call_moved' when 'cancelled' then 'subcontractor_call_cancelled' else 'subcontractor_call_reminder' end end;
  w := app.meeting_party(k);
  v := jsonb_build_object('meeting_id', m.id, 'first_name', w ->> 'first_name', 'when', app.meeting_when(m.starts_at), 'minutes', (extract(epoch from m.ends_at - m.starts_at) / 60)::integer::text, 'phone_end', right(m.phone, 4),
    'with', (select split_part(name, ' ', 1) from app.staff where id = m.staff_id), 'by_us', m.cancelled_by = 'staff', 'reason', m.cancel_reason)
    -- no link to a page where nothing can be booked any more
    || case when p_what <> 'cancelled' or app.meeting_allowed(k) then jsonb_build_object('call_url', app.setting_text('site_origin') || '/call/' || k.token) else '{}'::jsonb end;
  if k.fleet_id is null then perform app.notify(v_code, w ->> 'email', v, v_code || ':' || v_key);
  else perform app.sub_tell(k.fleet_id, v_code, case p_what when 'booked' then 'Your call is booked: ' when 'moved' then 'Your call moved to ' when 'cancelled' then 'Cancelled: your call of ' else 'Soon: your call of ' end || app.meeting_when(m.starts_at), '/onboarding', v, v_key); end if;
end $$;
create function app.meeting_tell_staff(m app.meeting, p_staff uuid, p_what text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare w jsonb; v_code text := case p_what when 'booked' then 'staff_call_booked' when 'moved' then 'staff_call_moved' when 'cancelled' then 'staff_call_cancelled' else 'staff_call_reminder' end; v_title text; s app.staff;
begin
  select * into s from app.staff where id = p_staff and active and suspended_at is null;
  if s.id is null then return; end if;
  select app.meeting_party(k) into w from app.meeting_link k where k.id = m.link_id;
  v_title := case p_what when 'booked' then 'Call booked: ' when 'moved' then 'Call moved: ' when 'cancelled' then 'Call cancelled: ' else 'Call soon: ' end || coalesce(w ->> 'name', 'no name') || ', ' || app.meeting_when(m.starts_at);
  if not exists (select 1 from app.alert_mute x where x.staff_id = s.id and x.code = v_code) then
    perform app.notify(v_code, s.email, jsonb_build_object('meeting_id', m.id, 'title', v_title, 'who', w ->> 'name', 'kind', w ->> 'kind', 'when', app.meeting_when(m.starts_at), 'topic', m.topic, 'reason', m.cancel_reason, 'url', w ->> 'page'), v_code || ':' || m.id || ':' || m.seq || ':' || s.id);
  end if;
  insert into app.alert (staff_id, code, tier, title, url, grp) values (s.id, v_code, case when p_what = 'reminder' then 'urgent' else 'normal' end, v_title, w ->> 'page', 'call');
  perform app.live_bump(array['alerts']);
end $$;

-- The invite of a call: the same rules as the invite of a job (0256).
create function app.meeting_calendar(m app.meeting, p_method text, p_staff boolean) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('method', p_method, 'uid', 'call-' || m.id, 'seq', m.seq, 'day', (m.starts_at at time zone 'America/Toronto')::date, 'start', to_char(m.starts_at at time zone 'America/Toronto', 'YYYY-MM-DD"T"HH24:MI'), 'end', to_char(m.ends_at at time zone 'America/Toronto', 'YYYY-MM-DD"T"HH24:MI'),
    'title', case when p_staff then 'Call ' || coalesce(w ->> 'name', 'a lead') else 'A call with ' || coalesce((select split_part(name, ' ', 1) from app.staff where id = m.staff_id), 'our team') end,
    'about', case when p_staff then 'Open ' || app.setting_text('site_origin') || (w ->> 'page') else 'We call the number that ends in ' || right(m.phone, 4) || '. Move or cancel it: ' || app.setting_text('site_origin') || '/call/' || k.token end)
  from app.meeting_link k, lateral (select app.meeting_party(k) w) x where k.id = m.link_id $$;
select pg_temp.patch_fn('app.outbox_calendar()'::regprocedure, 'declare j public.cleanguys_jobs;', 'declare j public.cleanguys_jobs; m app.meeting;');
select pg_temp.patch_fn('app.outbox_calendar()'::regprocedure, $old$  return new;
exception when others then$old$, $new$  if new.vars ? 'meeting_id' and new.template ~ '_call_(booked|moved|cancelled)$' then
    select * into m from app.meeting where id = (new.vars ->> 'meeting_id')::uuid;
    v_off := new.template like '%\_cancelled';
    if m.id is not null and (not v_off or app.calendar_has('call-' || m.id, new.to_address)) then new.calendar := app.meeting_calendar(m, case when v_off then 'CANCEL' else 'REQUEST' end, new.template like 'staff\_%'); end if;
  end if;
  return new;
exception when others then$new$);

-- One To do for the person who calls. It follows the time and closes when the call was made or cancelled.
create function app.meeting_todo(m app.meeting) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare k app.meeting_link; w jsonb; v_title text;
begin
  if m.status <> 'booked' then update app.todo set done_at = now(), closed_by = 'rule' where source = 'meeting:' || m.id and done_at is null;
  else
    select * into k from app.meeting_link where id = m.link_id; w := app.meeting_party(k);
    v_title := 'Call ' || coalesce(w ->> 'name', 'a new lead') || ', ' || app.meeting_when(m.starts_at);
    update app.todo set title = v_title, assignee = m.staff_id, due_at = m.starts_at, due = (m.starts_at at time zone 'America/Toronto')::date, snoozed_until = null, detail = m.topic where source = 'meeting:' || m.id and done_at is null;
    if not found then insert into app.todo (title, detail, priority, source, kind, role, assignee, due_at, due, lead_id, fleet_id, url)
      values (v_title, m.topic, 1, 'meeting:' || m.id, 'call', case when k.lead_id is not null then 'sales' else 'dispatch' end, m.staff_id, m.starts_at, (m.starts_at at time zone 'America/Toronto')::date, k.lead_id, k.fleet_id, w ->> 'page'); end if;
  end if;
  perform app.live_bump(array['todos', 'meetings', 'leads', 'subs', 'jobs']);
end $$;

-- Book, or move what is booked. p_by: them or staff. Only a time from the list, so the notice, the hours and the days off hold for everybody.
create function app.meeting_put(k app.meeting_link, p_at timestamptz, p_phone text, p_topic text) returns app.meeting
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare m app.meeting; v_old app.meeting; v_staff uuid; v_phone text; v_len interval := make_interval(mins => least(greatest(app.setting_int('meeting_minutes', 15), 10), 120)); w jsonb;
begin
  perform 1 from app.meeting_link where id = k.id for update;
  select * into v_old from app.meeting where link_id = k.id and status = 'booked' for update;
  if not app.meeting_allowed(k) then raise exception 'Calls cannot be booked here right now. Call us or write to us.' using errcode = 'P0001'; end if;
  if v_old.id is not null and v_old.starts_at <= now() then raise exception 'This call has started. Call us if we missed each other.' using errcode = 'P0001'; end if;
  w := app.meeting_party(k);
  v_phone := case when nullif(btrim(coalesce(p_phone, '')), '') is not null then app.phone_e164(p_phone) else coalesce(v_old.phone, app.phone_e164(w ->> 'phone')) end;
  if v_phone is null then raise exception 'Write the phone number we call, with the area code.' using errcode = 'P0001'; end if;
  if v_old.starts_at = p_at then
    update app.meeting set phone = v_phone, topic = coalesce(nullif(left(btrim(coalesce(p_topic, '')), 500), ''), topic), updated_at = now() where id = v_old.id returning * into m;
    perform app.meeting_todo(m);
    return m;
  end if;
  -- the same person when they can, else the one with the fewest calls that day
  select s.staff_id into v_staff from app.meeting_slots(k) s where s.starts_at = p_at
   order by s.staff_id is distinct from v_old.staff_id, (select count(*) from app.meeting x where x.staff_id = s.staff_id and x.status = 'booked' and (x.starts_at at time zone 'America/Toronto')::date = (p_at at time zone 'America/Toronto')::date), s.staff_id limit 1;
  if v_staff is null then raise exception 'That time is not available any more. Choose another one.' using errcode = 'P0001'; end if;
  if v_old.id is null then
    insert into app.meeting (link_id, staff_id, starts_at, ends_at, phone, topic) values (k.id, v_staff, p_at, p_at + v_len, v_phone, nullif(left(btrim(coalesce(p_topic, '')), 500), '')) returning * into m;
  else
    update app.meeting set staff_id = v_staff, starts_at = p_at, ends_at = p_at + v_len, phone = v_phone, topic = coalesce(nullif(left(btrim(coalesce(p_topic, '')), 500), ''), topic), seq = seq + 1, reminded_at = null, updated_at = now() where id = v_old.id returning * into m;
  end if;
  perform app.meeting_todo(m);
  perform app.meeting_tell_them(m, case when v_old.id is null then 'booked' else 'moved' end);
  if v_old.staff_id is not null and v_old.staff_id <> v_staff then perform app.meeting_tell_staff(v_old, v_old.staff_id, 'cancelled'); perform app.meeting_tell_staff(m, v_staff, 'booked');
  else perform app.meeting_tell_staff(m, v_staff, case when v_old.id is null then 'booked' else 'moved' end); end if;
  if k.lead_id is not null then
    update app.lead set phone = coalesce(phone, v_phone), owner_id = coalesce(owner_id, v_staff), claimed_at = coalesce(claimed_at, now()), updated_at = now() where id = k.lead_id;
    update app.todo set assignee = v_staff where lead_id = k.lead_id and done_at is null and assignee is null;
    perform app.lead_say(k.lead_id, case when v_old.id is null then 'Booked a call: ' else 'The call moved to ' end || app.meeting_when(m.starts_at));
  end if;
  insert into app.activity (kind, summary, url) values ('call', case when v_old.id is null then 'Call booked with ' else 'Call moved with ' end || coalesce(w ->> 'name', 'a lead') || ', ' || app.meeting_when(m.starts_at), w ->> 'page');
  return m;
end $$;
-- p_tell: false for spam, where nobody is written to
create function app.meeting_stop(p_id uuid, p_by text, p_reason text, p_tell boolean) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare m app.meeting; w jsonb; k app.meeting_link;
begin
  update app.meeting set status = 'cancelled', cancelled_by = p_by, cancel_reason = nullif(left(btrim(coalesce(p_reason, '')), 300), ''), seq = seq + 1, updated_at = now() where id = p_id and status = 'booked' returning * into m;
  if m.id is null then raise exception 'This call is not booked any more.' using errcode = 'P0001'; end if;
  select * into k from app.meeting_link where id = m.link_id; w := app.meeting_party(k);
  perform app.meeting_todo(m);
  if p_tell then perform app.meeting_tell_them(m, 'cancelled'); end if;
  if m.staff_id is distinct from app.actor() then perform app.meeting_tell_staff(m, m.staff_id, 'cancelled'); end if;
  if k.lead_id is not null then perform app.lead_say(k.lead_id, case p_by when 'them' then 'They cancelled the call of ' else 'We cancelled the call of ' end || app.meeting_when(m.starts_at) || coalesce(' ' || m.cancel_reason, '')); end if;
  insert into app.activity (kind, summary, url) values ('call', 'Call cancelled with ' || coalesce(w ->> 'name', 'a lead') || ', ' || app.meeting_when(m.starts_at), w ->> 'page');
end $$;

-- ------------------------------------------------------------------ the private page
create function app.meeting_link_of(p jsonb) returns app.meeting_link
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select k from app.meeting_link k where (p ->> 'token') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and k.token = (p ->> 'token')::uuid $$;
create function app.meeting_days(k app.meeting_link) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'label', to_char(d.day, 'FMDay, FMMonth FMDD'), 'times', d.times) order by d.day), '[]'::jsonb) from (
    select (x.at at time zone 'America/Toronto')::date as day, jsonb_agg(jsonb_build_object('at', x.at, 'label', app.clock_words((x.at at time zone 'America/Toronto')::time)) order by x.at) times
      from (select distinct s.starts_at as at from app.meeting_slots(k) s) x group by 1) d $$;
create function app.meeting_page(p jsonb) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('kind', w ->> 'kind', 'first_name', w ->> 'first_name', 'open', app.meeting_allowed(k), 'minutes', least(greatest(app.setting_int('meeting_minutes', 15), 10), 120),
    'phone_end', right(nullif(w ->> 'phone', ''), 4), 'call', (select app.meeting_view(m) from app.meeting m where m.link_id = k.id and m.status = 'booked' and m.ends_at > now()),
    'days', case when app.meeting_allowed(k) then app.meeting_days(k) else '[]'::jsonb end)
  from app.meeting_link_of(p) k, lateral (select app.meeting_party(k) w) x where k.id is not null $$;
create function app.meeting_try(p jsonb) returns app.meeting_link
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare k app.meeting_link := app.meeting_link_of(p);
begin
  if k.id is null then raise exception 'This link does not work any more. Call us or write to us.' using errcode = 'P0001'; end if;
  if not app.rate_limit('meeting:' || k.id, 12, interval '1 hour') then raise exception 'That is a lot of changes in a short time. Call us and we will set it with you.' using errcode = 'P0001'; end if;
  return k;
end $$;
create function app.meeting_at(p jsonb) returns timestamptz
language plpgsql stable set search_path = pg_catalog, pg_temp as $$
begin
  if coalesce(p ->> 'at', '') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}' then raise exception 'Choose a time.' using errcode = 'P0001'; end if;
  return (p ->> 'at')::timestamptz;
exception when datetime_field_overflow or invalid_datetime_format then raise exception 'Choose a time.' using errcode = 'P0001';
end $$;
create function app.meeting_book(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare m app.meeting;
begin
  m := app.meeting_put(app.meeting_try(p), app.meeting_at(p), p ->> 'phone', p ->> 'topic');
  return jsonb_build_object('ok', true, 'when', app.meeting_when(m.starts_at));
end $$;
create function app.meeting_cancel(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare k app.meeting_link := app.meeting_try(p); v uuid;
begin
  select id into v from app.meeting where link_id = k.id and status = 'booked' and starts_at > now();
  if v is null then raise exception 'There is no call to cancel.' using errcode = 'P0001'; end if;
  perform app.meeting_stop(v, 'them', p ->> 'reason', true);
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'site_facts' then$old$, $new$    when 'meeting_page' then return app.meeting_page(p);
    when 'meeting_book' then return app.meeting_book(p);
    when 'meeting_cancel' then return app.meeting_cancel(p);
    when 'job_meetings' then return app.meetings_tick();
    when 'site_facts' then$new$);

-- ------------------------------------------------------------------ staff
-- Sales have the calls of leads (not those of a colleague's lead), Dispatch those of companies, a person their own, an Admin all.
create function app.meeting_mine(m app.meeting, k app.meeting_link) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select current_setting('app.staff_role', true) = 'admin' or m.staff_id = app.actor() or (k.fleet_id is not null and current_setting('app.staff_role', true) = 'dispatch')
    or (k.lead_id is not null and current_setting('app.staff_role', true) = 'sales' and app.lead_seen((select owner_id from app.lead where id = k.lead_id))) $$;
create function app.meeting_row(m app.meeting, k app.meeting_link) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.meeting_view(m) || jsonb_build_object('kind', w ->> 'kind', 'who', w ->> 'name', 'page', w ->> 'page', 'phone', m.phone, 'staff', (select name from app.staff where id = m.staff_id), 'mine', m.staff_id = app.actor(), 'past', m.starts_at <= now()) from (select app.meeting_party(k) w) x $$;
-- the calls of a week, for the schedule
create function app.meetings_week(p jsonb) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with d as (select coalesce(case when coalesce(p ->> 'from', '') ~ '^\d{4}-\d{2}-\d{2}$' then (p ->> 'from')::date end, (now() at time zone 'America/Toronto')::date) f)
  select jsonb_build_object('set', exists (select 1 from app.meeting_hours), 'calls', (select coalesce(jsonb_agg(app.meeting_row(m, k) order by m.starts_at), '[]'::jsonb) from app.meeting m join app.meeting_link k on k.id = m.link_id, d
    where m.status <> 'cancelled' and m.starts_at >= d.f::timestamp at time zone 'America/Toronto' and m.starts_at < (d.f + 7)::timestamp at time zone 'America/Toronto' and app.meeting_mine(m, k))) $$;
-- what the page of a lead or a company shows
create function app.meeting_of(p_lead uuid, p_fleet uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('open', exists (select 1 from app.meeting_people(case when p_lead is not null then 'lead' else 'crew' end)),
    'url', (select app.setting_text('site_origin') || '/call/' || k.token from app.meeting_link k where (k.lead_id = p_lead or k.fleet_id = p_fleet) and app.meeting_allowed(k)),
    'call', (select app.meeting_row(m, k) || jsonb_build_object('days', case when m.starts_at > now() and app.meeting_allowed(k) then app.meeting_days(k) else '[]'::jsonb end) from app.meeting m join app.meeting_link k on k.id = m.link_id where (k.lead_id = p_lead or k.fleet_id = p_fleet) and m.status = 'booked'),
    'past', (select coalesce(jsonb_agg(app.meeting_row(m, k) order by m.starts_at desc), '[]'::jsonb) from app.meeting m join app.meeting_link k on k.id = m.link_id where (k.lead_id = p_lead or k.fleet_id = p_fleet) and m.status <> 'booked')) $$;
select pg_temp.patch_fn('app.lead_get(jsonb)'::regprocedure, $old$  select app.lead_row(l) || jsonb_build_object($old$, $new$  select app.lead_row(l) || jsonb_build_object('meeting', app.meeting_of(l.id, null),$new$);
select pg_temp.patch_fn('app.sub_get(jsonb)'::regprocedure, $old$  select jsonb_build_object('data_checks'$old$, $new$  select jsonb_build_object('meeting', app.meeting_of(null, f.id), 'data_checks'$new$);

create function app.meeting_do(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare m app.meeting; k app.meeting_link; v_url text; w jsonb;
begin
  if p ->> 'do' = 'invite' then
    if coalesce(p ->> 'lead_id', '') ~ '^[0-9a-f-]{36}$' then
      perform app.require_role('sales');
      if not exists (select 1 from app.lead l where l.id = (p ->> 'lead_id')::uuid and app.lead_seen(l.owner_id)) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
      v_url := app.meeting_url((p ->> 'lead_id')::uuid, null);
    elsif coalesce(p ->> 'fleet_id', '') ~ '^[0-9a-f-]{36}$' then
      perform app.require_role('dispatch');
      if not exists (select 1 from public.cleanguys_fleets where id = (p ->> 'fleet_id')::uuid) then raise exception 'That company was not found.' using errcode = 'P0001'; end if;
      v_url := app.meeting_url(null, (p ->> 'fleet_id')::uuid);
    end if;
    if v_url is null then raise exception 'No call can be booked here. An Admin sets the hours on Schedule, and a closed lead or a company that has joined gets no link.' using errcode = 'P0001'; end if;
    select * into k from app.meeting_link where lead_id::text = p ->> 'lead_id' or fleet_id::text = p ->> 'fleet_id';
    w := app.meeting_party(k);
    if coalesce(w ->> 'email', '') = '' then raise exception 'There is no email address to send it to. Save one first.' using errcode = 'P0001'; end if;
    if k.fleet_id is null then v_url := app.notify('client_call_invite', w ->> 'email', jsonb_build_object('first_name', w ->> 'first_name', 'call_url', v_url), 'client_call_invite:' || k.id || ':' || (now() at time zone 'America/Toronto')::date)::text;
      if v_url is null then raise exception 'They had this link by email today, or their address takes no email. Call them instead.' using errcode = 'P0001'; end if;
      perform app.lead_say(k.lead_id, 'Emailed the link to book a call.');
    else perform app.sub_tell(k.fleet_id, 'subcontractor_call_invite', 'Book a call with us', '/onboarding', jsonb_build_object('call_url', v_url), k.id || ':' || (now() at time zone 'America/Toronto')::date); end if;
    return jsonb_build_object('ok', true);
  end if;
  select * into m from app.meeting where id::text = p ->> 'id';
  select * into k from app.meeting_link where id = m.link_id;
  if m.id is null or not app.meeting_mine(m, k) then raise exception 'That call was not found.' using errcode = 'P0001'; end if;
  if m.status <> 'booked' then raise exception 'This call is not booked any more.' using errcode = 'P0001'; end if;
  case p ->> 'do'
    when 'move' then m := app.meeting_put(k, app.meeting_at(p), null, null);
    when 'cancel' then
      if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then raise exception 'Write the reason. They read it in the email.' using errcode = 'P0001'; end if;
      select app.meeting_party(k) into w; perform app.contact_out_check(p ->> 'reason', concat_ws(' ', w ->> 'email', w ->> 'phone', m.phone));
      perform app.meeting_stop(m.id, 'staff', p ->> 'reason', true);
    when 'done', 'missed' then
      if m.starts_at > now() then raise exception 'The call has not started. Move it or cancel it.' using errcode = 'P0001'; end if;
      update app.meeting set status = p ->> 'do', updated_at = now() where id = m.id returning * into m;
      perform app.meeting_todo(m);
      if k.lead_id is not null then
        perform app.lead_say(k.lead_id, case p ->> 'do' when 'done' then 'We talked in the booked call.' else 'They did not answer the booked call.' end);
        update app.lead set called_at = now(), last_contact_at = now(), status = case when status = 'new' then 'contacted' else status end, updated_at = now() where id = k.lead_id;
      end if;
    else raise exception 'That action is not available.' using errcode = 'P0001';
  end case;
  return jsonb_build_object('ok', true, 'when', app.meeting_when(m.starts_at));
end $$;

-- ------------------------------------------------------------------ the hours, by an Admin
create function app.meeting_hours_get() returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('people', coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role, 'takes', coalesce((select takes from app.meeting_hours where staff_id = s.id limit 1), case s.role when 'sales' then 'lead' when 'dispatch' then 'crew' else 'both' end),
      'hours', (select coalesce(jsonb_object_agg(h.weekday::text, jsonb_build_array(to_char(h.starts, 'HH24:MI'), to_char(h.ends, 'HH24:MI'))), '{}'::jsonb) from app.meeting_hours h where h.staff_id = s.id),
      'off', (select coalesce(jsonb_agg(o.day order by o.day), '[]'::jsonb) from app.meeting_off o where o.staff_id = s.id and o.day >= (now() at time zone 'America/Toronto')::date)) order by s.name), '[]'::jsonb))
  from app.staff s where s.active and s.suspended_at is null and not app.is_agent(s.id) and s.role in ('admin', 'sales', 'dispatch') $$;
create function app.meeting_hours_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_staff uuid; d integer; v_s text; v_e text; v_takes text := p ->> 'takes'; v_day text; v_n integer := 0; v_old jsonb; v_role text;
begin
  select id, role into v_staff, v_role from app.staff s where s.id::text = p ->> 'staff_id' and s.active and not app.is_agent(s.id) and s.role in ('admin', 'sales', 'dispatch');
  if v_staff is null then raise exception 'Choose the person who takes the calls.' using errcode = 'P0001'; end if;
  if coalesce(v_takes, '') not in ('lead', 'crew', 'both') then raise exception 'Choose who can book a call with them.' using errcode = 'P0001'; end if;
  -- they must be able to open the page of the person they call
  if v_role = 'sales' and v_takes <> 'lead' or v_role = 'dispatch' and v_takes <> 'crew' then raise exception '%', case v_role when 'sales' then 'Sales take calls from clients only.' else 'Dispatch take calls from companies only.' end using errcode = 'P0001'; end if;
  select jsonb_agg(jsonb_build_array(weekday, starts, ends)) into v_old from app.meeting_hours where staff_id = v_staff;
  delete from app.meeting_hours where staff_id = v_staff;
  for d in 0..6 loop
    v_s := coalesce(p -> 'hours' -> d::text ->> 0, ''); v_e := coalesce(p -> 'hours' -> d::text ->> 1, '');
    continue when v_s = '' and v_e = '';
    if v_s !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or v_e !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or v_s >= v_e then
      raise exception 'Check %: give a start and an end, and the end comes after the start.', (array['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'])[d + 1] using errcode = 'P0001'; end if;
    insert into app.meeting_hours (staff_id, weekday, starts, ends, takes) values (v_staff, d, v_s::time, v_e::time, v_takes); v_n := v_n + 1;
  end loop;
  delete from app.meeting_off where staff_id = v_staff and day >= (now() at time zone 'America/Toronto')::date;
  for v_day in select jsonb_array_elements_text(case when jsonb_typeof(p -> 'off') = 'array' then p -> 'off' else '[]'::jsonb end) limit 60 loop
    begin insert into app.meeting_off (staff_id, day) values (v_staff, v_day::date) on conflict do nothing;
    exception when others then raise exception 'Write a day off as a date.' using errcode = 'P0001'; end;
  end loop;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'meeting.hours', v_staff::text, jsonb_build_object('old', v_old, 'new', p -> 'hours', 'takes', v_takes, 'off', p -> 'off'));
  perform app.live_bump(array['meetings', 'jobs']);
  return jsonb_build_object('ok', true, 'days', v_n);
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:lead_claim' then$old$, $new$    when 'staff_read:meetings' then perform app.require_role('sales', 'dispatch'); return app.meetings_week(p);
    when 'staff_do:meeting' then perform app.require_role('sales', 'dispatch'); return app.meeting_do(p);
    when 'admin_read:meeting_hours' then return app.meeting_hours_get();
    when 'admin_do:meeting_hours_save' then return app.meeting_hours_save(p);
    when 'staff_do:lead_claim' then$new$);

-- ------------------------------------------------------------------ every five minutes
-- A reminder once. A call of somebody who left goes to a colleague with the same hours; with nobody, it stays a To do of the whole desk.
create function app.meetings_tick() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare m app.meeting; k app.meeting_link; v_min integer := app.setting_int('meeting_reminder_minutes', 60); v_new uuid; n integer := 0;
begin
  for m in select x.* from app.meeting x left join app.staff s on s.id = x.staff_id where x.status = 'booked' and x.starts_at > now() and x.staff_id is not null and (not s.active or s.suspended_at is not null) for update of x skip locked loop
    select * into k from app.meeting_link where id = m.link_id;
    select p into v_new from app.meeting_people(case when k.lead_id is not null then 'lead' else 'crew' end) p join app.meeting_hours h on h.staff_id = p and h.weekday = extract(dow from m.starts_at at time zone 'America/Toronto')
      and h.starts <= (m.starts_at at time zone 'America/Toronto')::time and h.ends >= (m.ends_at at time zone 'America/Toronto')::time
     where not exists (select 1 from app.meeting y where y.staff_id = p and y.status = 'booked' and y.starts_at < m.ends_at and y.ends_at > m.starts_at) and not exists (select 1 from app.meeting_off o where o.staff_id = p and o.day = (m.starts_at at time zone 'America/Toronto')::date) limit 1;
    update app.meeting set staff_id = v_new, seq = seq + 1, updated_at = now() where id = m.id returning * into m;
    perform app.meeting_todo(m);
    if v_new is not null then perform app.meeting_tell_staff(m, v_new, 'booked'); end if;
  end loop;
  if v_min > 0 then
    for m in update app.meeting set reminded_at = now() where status = 'booked' and reminded_at is null and starts_at > now() and starts_at <= now() + make_interval(mins => least(v_min, 1440)) and created_at < starts_at - make_interval(mins => least(v_min, 1440)) returning * loop
      perform app.meeting_tell_them(m, 'reminder'); perform app.meeting_tell_staff(m, m.staff_id, 'reminder'); n := n + 1;
    end loop;
  end if;
  return jsonb_build_object('reminded', n);
end $$;

-- ------------------------------------------------------------------ what closes a lead or a company closes its call
create function app.meeting_party_closed() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v uuid; v_lead boolean := tg_table_name = 'lead';
begin
  select m.id into v from app.meeting m join app.meeting_link k on k.id = m.link_id where (v_lead and k.lead_id = new.id or not v_lead and k.fleet_id = new.id) and m.status = 'booked' and m.starts_at > now();
  if v is not null then perform app.meeting_stop(v, 'staff', case when new.status = 'declined' then 'Your application is closed.' end, not v_lead); end if;
  return null;
end $$;
create trigger lead_meeting_closed after update of status on app.lead for each row when (new.status = 'spam' and old.status is distinct from 'spam') execute function app.meeting_party_closed();
-- a lead that gets another owner takes its booked call along, unless the new owner has another call then
create function app.meeting_owner_moved() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare m app.meeting; o app.meeting;
begin
  select x.* into o from app.meeting x join app.meeting_link k on k.id = x.link_id where k.lead_id = new.id and x.status = 'booked' and x.starts_at > now();
  if o.id is null or o.staff_id = new.owner_id or exists (select 1 from app.meeting y where y.staff_id = new.owner_id and y.status = 'booked' and y.starts_at < o.ends_at and y.ends_at > o.starts_at) then return null; end if;
  update app.meeting set staff_id = new.owner_id, seq = seq + 1, updated_at = now() where id = o.id returning * into m;
  perform app.meeting_todo(m); perform app.meeting_tell_staff(m, o.staff_id, 'cancelled'); perform app.meeting_tell_staff(m, m.staff_id, 'booked');
  return null;
end $$;
create trigger lead_meeting_owner after update of owner_id on app.lead for each row when (new.owner_id is not null and new.owner_id is distinct from old.owner_id) execute function app.meeting_owner_moved();
create trigger fleet_meeting_closed after update of status on public.cleanguys_fleets for each row when (new.status in ('declined', 'suspended') and old.status is distinct from new.status) execute function app.meeting_party_closed();
-- a claim (0250) does not run out while a booked call with them lies ahead: its time starts again after the call, or when the call is off
create function app.meeting_ends(p_lead uuid) returns timestamptz
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select max(m.ends_at) from app.meeting m join app.meeting_link k on k.id = m.link_id where k.lead_id = p_lead and m.status = 'booked' and m.ends_at > now() $$;
create function app.meeting_claim() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.lead l set claim_until = app.lead_claim_end(greatest(now(), app.meeting_ends(l.id)), least(greatest(app.setting_int('lead_claim_minutes', 0), 10), 600))
    from app.meeting_link k where k.id = new.link_id and l.id = k.lead_id and l.claim_until is not null;
  return null;
end $$;
create trigger meeting_claim after insert or update of status, ends_at on app.meeting for each row execute function app.meeting_claim();
select pg_temp.patch_fn('app.lead_owner_set()'::regprocedure, 'app.lead_claim_end(now(),', 'app.lead_claim_end(greatest(now(), app.meeting_ends(new.id)),');
select pg_temp.patch_fn('app.lead_merge(jsonb)'::regprocedure, $old$  update app.lead_note set lead_id = k.id where lead_id = d.id;$old$, $new$  update app.lead_note set lead_id = k.id where lead_id = d.id;
  update app.meeting_link set lead_id = k.id where lead_id = d.id and not exists (select 1 from app.meeting_link x where x.lead_id = k.id);
  -- both had a link: the calls go along, and a second booked call stays where it is
  update app.meeting m set link_id = x.id from app.meeting_link x, app.meeting_link y where x.lead_id = k.id and y.lead_id = d.id and m.link_id = y.id
    and (m.status <> 'booked' or not exists (select 1 from app.meeting o where o.link_id = x.id and o.status = 'booked'));$new$);
select pg_temp.patch_fn('app.client_delete(jsonb)'::regprocedure, $old$  update app.lead set name = null, phone = null, message = null$old$, $new$  perform app.meeting_stop(m.id, 'them', null, false) from app.meeting m join app.meeting_link x on x.id = m.link_id join app.lead l on l.id = x.lead_id where lower(l.email) = v_email and m.status = 'booked';
  delete from app.meeting_link x using app.lead l where l.id = x.lead_id and lower(l.email) = v_email;
  update app.lead set name = null, phone = null, message = null$new$);

-- ------------------------------------------------------------------ the link in their emails and on their pages
select pg_temp.patch_fn('app.submit_quote_request(jsonb)'::regprocedure, $old$'/my-request/' || v_q.view_token::text),$old$, $new$'/my-request/' || v_q.view_token::text) || app.meeting_var(v_lead, null),$new$);
select pg_temp.patch_fn('app.submit_contact(jsonb)'::regprocedure, $old$p ->> 'email', '{}'::jsonb,$old$, $new$p ->> 'email', app.meeting_var(v_lead, null),$new$);
select pg_temp.patch_fn('app.sub_apply(jsonb)'::regprocedure, $old$split_part(coalesce(f.contact_name, ''), ' ', 1)), 'subcontractor_application_received:'$old$, $new$split_part(coalesce(f.contact_name, ''), ' ', 1)) || app.meeting_var(null, f.id), 'subcontractor_application_received:'$new$);
create function app.meeting_var(p_lead uuid, p_fleet uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v text;
begin
  v := app.meeting_url(p_lead, p_fleet);
  return case when v is null then '{}'::jsonb else jsonb_build_object('call_url', v) end;
exception when others then raise warning 'meeting_var: %', sqlerrm; return '{}'::jsonb;   -- a form is never lost over its link
end $$;
-- Their request page shows it only when this is the one request of the lead: somebody who typed another person's address opens nothing of theirs.
create function app.meeting_card(p_lead uuid, p_fleet uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('url', '/call/' || k.token, 'when', (select app.meeting_when(m.starts_at) from app.meeting m where m.link_id = k.id and m.status = 'booked' and m.ends_at > now())) from app.meeting_link k
   where (k.lead_id = p_lead or k.fleet_id = p_fleet) and (app.meeting_allowed(k) or exists (select 1 from app.meeting m where m.link_id = k.id and m.status = 'booked' and m.ends_at > now())) $$;
select pg_temp.patch_fn('app.my_request(jsonb)'::regprocedure, $old$  select jsonb_build_object('number', q.number,$old$, $new$  select jsonb_build_object('call', case when (select count(*) from app.quote_request x where x.lead_id = q.lead_id) = 1 then app.meeting_card(q.lead_id, null) end, 'number', q.number,$new$);
select pg_temp.patch_fn('app.sub_home(jsonb)'::regprocedure, $old$  return jsonb_build_object(
    'company',$old$, $new$  -- a look at the account (0245) writes nothing: it shows the card only when there is a link already
  perform app.meeting_url(null, f.id) where f.status in ('pending', 'applied', 'onboarding') and current_setting('transaction_read_only') = 'off';
  return jsonb_build_object('call', app.meeting_card(null, f.id),
    'company',$new$);

-- a covered number (0246) of a booked call: Show and Call for who reads the lead or the company
select pg_temp.patch_fn('app.contact_of(uuid, text, jsonb)'::regprocedure, $old$when 'crew_lead' then array['sales', 'dispatch'] end;$old$, $new$when 'crew_lead' then array['sales', 'dispatch'] when 'meeting' then array['sales', 'dispatch', 'finance'] end;$new$);
select pg_temp.patch_fn('app.contact_of(uuid, text, jsonb)'::regprocedure, $old$    when 'chat' then select$old$, $new$    when 'meeting' then select jsonb_build_object('name', app.meeting_party(k) ->> 'name', 'numbers', jsonb_build_array(jsonb_build_object('label', 'Phone', 'phone', m.phone))) into v from app.meeting m join app.meeting_link k on k.id = m.link_id left join app.lead l on l.id = k.lead_id
      where m.id = v_id and (k.fleet_id is not null or p_role in ('admin', 'sales') and app.lead_seen(l.owner_id));
    when 'chat' then select$new$);
select pg_temp.patch_fn('app.audit_about(text)'::regprocedure, $old$      when 'partner' then$old$, $new$      when 'meeting' then (select 'the booked call of ' || coalesce(app.meeting_party(k) ->> 'name', '') from app.meeting m join app.meeting_link k on k.id = m.link_id where m.id = i.id)
      when 'partner' then$new$);

-- a look at an account (0245) gets a stand-in for this link too: it opens the page and books nothing
select pg_temp.patch_fn('app.view_links(app.view_as)'::regprocedure, $old$) k(t) where t is not null$old$, $new$
    union all select m.token::text from app.meeting_link m where case v.kind when 'client' then m.lead_id in (select l.id from app.lead l where lower(l.email) = (select lower(c.email) from public.cleanguys_customers c where c.id = v.subject_id)) else m.fleet_id = v.subject_id end) k(t) where t is not null$new$);

do $$
declare r record;
begin
  for r in select p.oid::regprocedure f from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname ~ '^(meeting_|meetings_)' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', r.f);
  end loop;
end $$;
update app.schema_marker set version = 257, applied_at = now();
