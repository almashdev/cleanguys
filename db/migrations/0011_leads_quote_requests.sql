-- leads and quote requests: every form becomes a lead; a quote request is the main one (service, property, address,
-- preferred date, photos optional). A follow-up To-do opens with it and closes itself when staff act.
-- from CarmaCars 0016/0019 (request to book, here a quote request: no dates engine), 0011_status_flows,
-- 0090_contact_capture, 0950_r35y_sales_leads, 1152 (open pool, no auto-assign), 1153 (unassigned alerts),
-- 0020/0235 (To do, tasks close themselves), 0850 (activity log).
alter table app.lead drop constraint lead_status_check;
alter table app.lead add constraint lead_status_check check (status in ('new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'));
alter table app.lead
  add column form text not null default 'contact',
  add column service_slug text references app.service (slug),
  add column area_slug text references app.service_area (slug),
  add column city text,
  add column postal text,
  add column in_service_area boolean,
  add column consent_marketing boolean not null default false,
  add column dedupe_key text unique,
  add column last_contact_at timestamptz,
  add column next_step text,
  add column claimed_at timestamptz,
  add column waiting_alert_at timestamptz,
  add column updated_at timestamptz not null default now();
create index lead_owner on app.lead (owner_id);
create index lead_service on app.lead (service_slug);
create index lead_area on app.lead (area_slug);
create index lead_phone on app.lead (phone);
create index lead_email on app.lead (email);
create index lead_created on app.lead (created_at desc);

create table app.lead_note (
  id       uuid primary key default gen_random_uuid(),
  lead_id  uuid not null references app.lead (id) on delete cascade,
  staff_id uuid references app.staff (id) on delete set null,
  body     text not null check (length(body) between 1 and 2000),
  at       timestamptz not null default now()
);
create index lead_note_lead on app.lead_note (lead_id, at desc);
create index lead_note_staff on app.lead_note (staff_id);

create sequence app.quote_request_number start 1001;
create table app.quote_request (
  id              uuid primary key default gen_random_uuid(),
  number          text not null unique,
  view_token      uuid not null unique default gen_random_uuid(),
  lead_id         uuid not null references app.lead (id) on delete cascade,
  status          text not null default 'requested' check (status in ('requested', 'quoted', 'accepted', 'expired', 'declined')),
  service_slug    text not null references app.service (slug),
  property_type   text not null default 'house' check (property_type in ('house', 'townhouse', 'condo', 'commercial', 'other')),
  name            text,
  email           text,
  phone           text,
  address_line    text,
  city            text,
  postal          text,
  area_slug       text references app.service_area (slug),
  in_service_area boolean,
  preferred_date  date,
  notes           text check (notes is null or length(notes) <= 2000),
  photo_keys      text[] not null default '{}',
  path            text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index quote_request_lead on app.quote_request (lead_id);
create index quote_request_status on app.quote_request (status, created_at desc);
create index quote_request_service on app.quote_request (service_slug);
create index quote_request_area on app.quote_request (area_slug);
create index quote_request_email on app.quote_request (email);

-- Which status may follow which, as data. Quotes and jobs use the flows named in the build plan.
create table app.status_flow (
  kind        text not null,
  from_status text not null,
  to_status   text not null,
  primary key (kind, from_status, to_status)
);
insert into app.status_flow (kind, from_status, to_status) values
  ('lead', 'new', 'contacted'), ('lead', 'new', 'qualified'), ('lead', 'new', 'quoted'), ('lead', 'new', 'lost'), ('lead', 'new', 'spam'),
  ('lead', 'contacted', 'qualified'), ('lead', 'contacted', 'quoted'), ('lead', 'contacted', 'won'), ('lead', 'contacted', 'lost'), ('lead', 'contacted', 'spam'),
  ('lead', 'qualified', 'quoted'), ('lead', 'qualified', 'won'), ('lead', 'qualified', 'lost'),
  ('lead', 'quoted', 'won'), ('lead', 'quoted', 'lost'), ('lead', 'lost', 'contacted'), ('lead', 'spam', 'new'),
  ('quote', 'requested', 'quoted'), ('quote', 'requested', 'declined'), ('quote', 'requested', 'expired'),
  ('quote', 'quoted', 'accepted'), ('quote', 'quoted', 'declined'), ('quote', 'quoted', 'expired'),
  ('job', 'scheduled', 'in_progress'), ('job', 'scheduled', 'cancelled'), ('job', 'in_progress', 'done'), ('job', 'in_progress', 'cancelled'),
  ('job', 'done', 'invoiced'), ('job', 'invoiced', 'paid');
create table app.status_history (
  id          bigint generated always as identity primary key,
  kind        text not null,
  subject_id  uuid not null,
  from_status text,
  to_status   text not null,
  staff_id    uuid references app.staff (id) on delete set null,
  at          timestamptz not null default now()
);
create index status_history_subject on app.status_history (subject_id, at desc);
create index status_history_staff on app.status_history (staff_id);

alter table app.todo
  add column kind text not null default 'task',
  add column detail text,
  add column role text,
  add column assignee uuid references app.staff (id) on delete set null,
  add column due_at timestamptz,
  add column lead_id uuid references app.lead (id) on delete cascade,
  add column quote_request_id uuid references app.quote_request (id) on delete cascade,
  add column url text,
  add column closed_by text;
create index todo_open on app.todo (created_at desc) where done_at is null;
create index todo_assignee on app.todo (assignee);
create index todo_lead on app.todo (lead_id);
create index todo_quote_request on app.todo (quote_request_id);

do $$
declare t text;
begin
  foreach t in array array['lead_note', 'quote_request', 'status_flow', 'status_history'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on sequence app.quote_request_number from public, anon, authenticated;

create function app.actor() returns uuid language sql stable set search_path = '' as $$ select nullif(current_setting('app.staff_id', true), '')::uuid $$;

-- Status change with the flow table as the rule.
create function app.assert_flow(p_kind text, p_from text, p_to text) returns void language plpgsql stable set search_path = '' as $$
begin
  if p_from = p_to then return; end if;
  if not exists (select 1 from app.status_flow where kind = p_kind and from_status = p_from and to_status = p_to) then
    raise exception 'This cannot go from % to %.', replace(p_from, '_', ' '), replace(p_to, '_', ' ') using errcode = 'P0001';
  end if;
end $$;

-- Tasks close themselves: when a lead leaves "new" or its quote request leaves "requested", the follow-up is done.
create function app.todo_autoclose() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'lead' and old.status = 'new' and new.status <> 'new' then
    update app.todo set done_at = now(), closed_by = 'rule' where lead_id = new.id and done_at is null and kind in ('quote_followup', 'lead_followup');
    perform app.live_bump(array['todos']);
  elsif tg_table_name = 'quote_request' and old.status = 'requested' and new.status <> 'requested' then
    update app.todo set done_at = now(), closed_by = 'rule' where quote_request_id = new.id and done_at is null;
    perform app.live_bump(array['todos']);
  end if;
  return new;
end $$;
create trigger lead_todo_autoclose after update of status on app.lead for each row execute function app.todo_autoclose();
create trigger quote_request_todo_autoclose after update of status on app.quote_request for each row execute function app.todo_autoclose();

-- One lead per person, form and day, however many times they press send.
create function app.lead_upsert(p jsonb, p_form text) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(nullif(btrim(p ->> 'email'), ''));
  v_phone text := nullif(btrim(p ->> 'phone'), '');
  v_area text := app.area_of(p ->> 'city', p ->> 'postal');
  v_known boolean := nullif(btrim(coalesce(p ->> 'city', '') || coalesce(p ->> 'postal', '')), '') is not null;
  v_id uuid;
begin
  if v_email is null and v_phone is null then raise exception 'Add an email address or a phone number so we can reach you.' using errcode = 'P0001'; end if;
  if v_email is not null and v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'That email address does not look right. Check it and try again.' using errcode = 'P0001'; end if;
  if v_phone is not null and v_phone !~ '^\+[0-9]{8,15}$' then raise exception 'That phone number does not look right. Include the area code.' using errcode = 'P0001'; end if;
  insert into app.lead as l (name, email, phone, message, source, path, visitor, brand_id, form, service_slug, area_slug, city, postal, in_service_area, consent_marketing, dedupe_key)
  values (nullif(left(btrim(p ->> 'name'), 120), ''), v_email, v_phone, nullif(left(btrim(p ->> 'message'), 2000), ''), coalesce(nullif(p ->> 'source', ''), 'website'),
          nullif(left(p ->> 'path', 300), ''), nullif(p ->> 'visitor', ''), 'cleanguys', p_form,
          (select slug from app.service where slug = p ->> 'service' and active), v_area, nullif(left(btrim(p ->> 'city'), 80), ''), nullif(upper(left(btrim(p ->> 'postal'), 10)), ''),
          case when v_known then v_area is not null end, coalesce((p ->> 'consent_marketing')::boolean, false),
          coalesce(v_email, v_phone) || '|' || p_form || '|' || to_char(now() at time zone 'America/Toronto', 'YYYY-MM-DD'))
  on conflict (dedupe_key) do update set
    name = coalesce(excluded.name, l.name), phone = coalesce(excluded.phone, l.phone), email = coalesce(excluded.email, l.email),
    message = coalesce(excluded.message, l.message), service_slug = coalesce(excluded.service_slug, l.service_slug),
    area_slug = coalesce(excluded.area_slug, l.area_slug), city = coalesce(excluded.city, l.city), postal = coalesce(excluded.postal, l.postal),
    in_service_area = coalesce(excluded.in_service_area, l.in_service_area), consent_marketing = l.consent_marketing or excluded.consent_marketing, updated_at = now()
  returning id into v_id;
  -- consent is recorded for CleanGuys only: express when the box was ticked, implied by the enquiry otherwise
  if v_email is not null then
    insert into app.contact_consent (email, phone, brand_id, channel, status, basis)
    values (v_email, v_phone, 'cleanguys', 'email', 'granted', case when coalesce((p ->> 'consent_marketing')::boolean, false) then 'express' else 'implied' end);
  end if;
  return v_id;
end $$;

-- The public quote request. Called by the server only, with input already cleaned (the rules are checked again here).
create function app.submit_quote_request(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_service app.service;
  v_lead uuid;
  v_q app.quote_request;
  v_area_name text;
  v_title text;
  v_pref date;
begin
  select * into v_service from app.service where slug = p ->> 'service' and active;
  if not found then raise exception 'Choose a service so we know what to quote.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'rate_key', '') is not null and not app.rate_limit('quote:' || (p ->> 'rate_key'), app.setting_int('visitor_write_per_hour', 10), interval '1 hour') then
    raise exception 'You have sent several requests in a short time. Call us and we will help right away.' using errcode = 'P0001';
  end if;
  if coalesce(p ->> 'preferred_date', '') ~ '^\d{4}-\d{2}-\d{2}$' then
    v_pref := (p ->> 'preferred_date')::date;
    if v_pref < (now() at time zone 'America/Toronto')::date then raise exception 'Choose a preferred date from today on.' using errcode = 'P0001'; end if;
  end if;
  v_lead := app.lead_upsert(p, 'quote');
  insert into app.quote_request (number, lead_id, service_slug, property_type, name, email, phone, address_line, city, postal, area_slug, in_service_area, preferred_date, notes, photo_keys, path)
  select 'CG-Q-' || nextval('app.quote_request_number'), l.id, v_service.slug,
         case when p ->> 'property_type' in ('house', 'townhouse', 'condo', 'commercial', 'other') then p ->> 'property_type' else 'house' end,
         l.name, l.email, l.phone, nullif(left(btrim(p ->> 'address'), 200), ''), l.city, l.postal, l.area_slug, l.in_service_area, v_pref,
         nullif(left(btrim(p ->> 'message'), 2000), ''),
         coalesce((select array_agg(k) from jsonb_array_elements_text(coalesce(p -> 'photo_keys', '[]'::jsonb)) k where k ~ '^quote-photos/[a-z0-9/-]+\.(jpg|png|webp)$'), '{}'),
         nullif(left(p ->> 'path', 300), '')
    from app.lead l where l.id = v_lead
  returning * into v_q;
  select name into v_area_name from app.service_area where slug = v_q.area_slug;
  v_title := v_service.name || coalesce(' in ' || v_area_name, '');
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, lead_id, quote_request_id, url)
  values ('Follow up quote request ' || v_q.number, v_title, 1, 'quote_request', 'quote_followup', 'sales',
          now() + make_interval(mins => app.setting_int('quote_followup_minutes', 60)), (now() at time zone 'America/Toronto')::date, v_lead, v_q.id, '/staff/leads/' || v_lead::text);
  insert into app.status_history (kind, subject_id, to_status) values ('quote', v_q.id, 'requested');
  insert into app.activity (kind, summary, url) values ('quote_request', 'Quote request ' || v_q.number || ' for ' || v_title, '/staff/leads/' || v_lead::text);
  perform app.notify('client_request_received', v_q.email,
    jsonb_build_object('number', v_q.number, 'service', v_service.name, 'first_name', split_part(coalesce(v_q.name, ''), ' ', 1), 'in_service_area', v_q.in_service_area,
                       'area', v_area_name, 'request_url', app.setting_text('site_origin') || '/my-request/' || v_q.view_token::text),
    'client_request_received:' || v_q.id::text);
  perform app.notify_staff('staff_quote_request_new', array['sales'], 'New quote request: ' || v_title, '/staff/leads/' || v_lead::text,
    jsonb_build_object('number', v_q.number, 'service', v_service.name, 'area', v_area_name, 'in_service_area', v_q.in_service_area), 'urgent', 'staff_quote_request_new:' || v_q.id::text);
  perform app.live_bump(array['leads', 'todos', 'activity']);
  return jsonb_build_object('ok', true, 'number', v_q.number, 'token', v_q.view_token, 'lead_id', v_lead, 'in_service_area', v_q.in_service_area, 'area', v_area_name, 'service', v_service.name);
end $$;

-- Any other form (contact, a city page callback): a lead with a follow-up To-do.
create function app.submit_contact(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_lead uuid;
  v_new boolean;
begin
  if nullif(p ->> 'rate_key', '') is not null and not app.rate_limit('contact:' || (p ->> 'rate_key'), app.setting_int('visitor_write_per_hour', 10), interval '1 hour') then
    raise exception 'You have sent several messages in a short time. Call us and we will help right away.' using errcode = 'P0001';
  end if;
  v_lead := app.lead_upsert(p, coalesce(nullif(p ->> 'form', ''), 'contact'));
  select not exists (select 1 from app.todo where lead_id = v_lead and kind = 'lead_followup') into v_new;
  if v_new then
    insert into app.todo (title, priority, source, kind, role, due_at, due, lead_id, url)
    values ('Reply to a new message', 2, 'contact', 'lead_followup', 'sales', now() + make_interval(mins => app.setting_int('quote_followup_minutes', 60)),
            (now() at time zone 'America/Toronto')::date, v_lead, '/staff/leads/' || v_lead::text);
    insert into app.activity (kind, summary, url) values ('lead', 'New message from the ' || coalesce(nullif(p ->> 'form', ''), 'contact') || ' form', '/staff/leads/' || v_lead::text);
    perform app.notify_staff('staff_quote_request_new', array['sales'], 'New message from the website', '/staff/leads/' || v_lead::text, '{}'::jsonb, 'normal', 'lead_new:' || v_lead::text);
  end if;
  perform app.live_bump(array['leads', 'todos', 'activity']);
  return jsonb_build_object('ok', true, 'lead_id', v_lead);
end $$;

-- What a client sees on their request page, by the private link in the email.
create function app.my_request(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('number', q.number, 'status', q.status, 'service', s.name, 'city', q.city, 'in_service_area', q.in_service_area,
                            'preferred_date', q.preferred_date, 'created_at', q.created_at, 'first_name', split_part(coalesce(q.name, ''), ' ', 1))
    from app.quote_request q join app.service s on s.slug = q.service_slug
   where (p ->> 'token') ~ '^[0-9a-f-]{36}$' and q.view_token = (p ->> 'token')::uuid $$;

-- ------------------------------------------------------------------ staff reads and actions (reached through the door)
create function app.lead_row(l app.lead) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'created_at', l.created_at, 'updated_at', l.updated_at, 'status', l.status, 'form', l.form, 'source', l.source, 'name', l.name,
    'email', l.email, 'phone', l.phone, 'city', l.city, 'postal', l.postal, 'in_service_area', l.in_service_area, 'service', (select name from app.service where slug = l.service_slug),
    'owner_id', l.owner_id, 'owner_name', (select name from app.staff where id = l.owner_id), 'last_contact_at', l.last_contact_at, 'next_step', l.next_step, 'message', l.message,
    'request_number', (select number from app.quote_request q where q.lead_id = l.id order by q.created_at desc limit 1)) $$;

create function app.leads_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app.lead_row(l) order by l.created_at desc), '[]'::jsonb) from (
    select * from app.lead l
     where (coalesce(p ->> 'status', 'open') = 'all' or (p ->> 'status' = 'open' or p ->> 'status' is null) and l.status in ('new', 'contacted', 'qualified', 'quoted') or l.status = p ->> 'status')
       and (coalesce(p ->> 'who', 'all') = 'all' or p ->> 'who' = 'mine' and l.owner_id = app.actor() or p ->> 'who' = 'unassigned' and l.owner_id is null)
     order by l.created_at desc limit least(coalesce((p ->> 'limit')::integer, 100), 500)) l $$;

create function app.lead_get(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select app.lead_row(l) || jsonb_build_object(
    'requests', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'number', q.number, 'status', q.status, 'service', (select name from app.service where slug = q.service_slug),
        'property_type', q.property_type, 'address', q.address_line, 'city', q.city, 'postal', q.postal, 'in_service_area', q.in_service_area, 'preferred_date', q.preferred_date,
        'notes', q.notes, 'photos', q.photo_keys, 'created_at', q.created_at) order by q.created_at desc), '[]'::jsonb) from app.quote_request q where q.lead_id = l.id),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'at', n.at, 'by', (select name from app.staff where id = n.staff_id)) order by n.at desc), '[]'::jsonb) from app.lead_note n where n.lead_id = l.id),
    'todos', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'due_at', t.due_at, 'done_at', t.done_at) order by t.created_at desc), '[]'::jsonb) from app.todo t where t.lead_id = l.id),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('from', h.from_status, 'to', h.to_status, 'at', h.at, 'by', (select name from app.staff where id = h.staff_id)) order by h.at desc), '[]'::jsonb) from app.status_history h where h.subject_id = l.id),
    'visits', (select coalesce(jsonb_agg(jsonb_build_object('at', v.at, 'kind', v.kind, 'path', v.path) order by v.at desc), '[]'::jsonb) from (select * from app.visitor_signal v where l.visitor is not null and v.visitor = l.visitor order by v.at desc limit 40) v))
    from app.lead l where l.id = (p ->> 'id')::uuid $$;

-- Open pool: a lead belongs to nobody until someone takes it. Taking one that is already taken is refused.
create function app.lead_claim(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v app.lead;
begin
  update app.lead set owner_id = app.actor(), claimed_at = now(), updated_at = now() where id = (p ->> 'id')::uuid and (owner_id is null or owner_id = app.actor()) returning * into v;
  if not found then raise exception 'Someone else has already taken this lead.' using errcode = 'P0001'; end if;
  update app.todo set assignee = app.actor() where lead_id = v.id and done_at is null and assignee is null;
  perform app.live_bump(array['leads', 'todos']);
  return app.lead_row(v);
end $$;

create function app.lead_assign(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v app.lead;
begin
  if p ->> 'staff_id' is not null and not exists (select 1 from app.staff where id = (p ->> 'staff_id')::uuid and active) then raise exception 'That person is not active staff.' using errcode = 'P0001'; end if;
  update app.lead set owner_id = (p ->> 'staff_id')::uuid, claimed_at = now(), updated_at = now() where id = (p ->> 'id')::uuid returning * into v;
  if not found then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  update app.todo set assignee = v.owner_id where lead_id = v.id and done_at is null;
  perform app.live_bump(array['leads', 'todos']);
  return app.lead_row(v);
end $$;

create function app.lead_status(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v app.lead; v_old text;
begin
  select status into v_old from app.lead where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  perform app.assert_flow('lead', v_old, p ->> 'status');
  update app.lead set status = p ->> 'status', updated_at = now(), last_contact_at = case when p ->> 'status' = 'contacted' then now() else last_contact_at end,
         next_step = coalesce(nullif(left(p ->> 'next_step', 200), ''), next_step), owner_id = coalesce(owner_id, app.actor())
   where id = (p ->> 'id')::uuid returning * into v;
  insert into app.status_history (kind, subject_id, from_status, to_status, staff_id) values ('lead', v.id, v_old, v.status, app.actor());
  perform app.live_bump(array['leads']);
  return app.lead_row(v);
end $$;

create function app.lead_note_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if length(btrim(coalesce(p ->> 'body', ''))) = 0 then raise exception 'Write the note first.' using errcode = 'P0001'; end if;
  if length(p ->> 'body') > 2000 then raise exception 'Keep the note under 2,000 characters.' using errcode = 'P0001'; end if;
  insert into app.lead_note (lead_id, staff_id, body) values ((p ->> 'id')::uuid, app.actor(), btrim(p ->> 'body')) returning id into v_id;
  update app.lead set updated_at = now() where id = (p ->> 'id')::uuid;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('id', v_id);
end $$;

create function app.quote_request_status(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v app.quote_request; v_old text;
begin
  select status into v_old from app.quote_request where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That quote request was not found.' using errcode = 'P0001'; end if;
  perform app.assert_flow('quote', v_old, p ->> 'status');
  update app.quote_request set status = p ->> 'status', updated_at = now() where id = (p ->> 'id')::uuid returning * into v;
  insert into app.status_history (kind, subject_id, from_status, to_status, staff_id) values ('quote', v.id, v_old, v.status, app.actor());
  perform app.live_bump(array['leads']);
  return jsonb_build_object('id', v.id, 'status', v.status);
end $$;

create function app.todos_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'title', t.title, 'detail', t.detail, 'priority', t.priority, 'due_at', t.due_at, 'role', t.role,
      'assignee', t.assignee, 'assignee_name', (select name from app.staff where id = t.assignee), 'url', t.url, 'created_at', t.created_at, 'done_at', t.done_at,
      'snoozed_until', t.snoozed_until, 'overdue', t.done_at is null and t.due_at < now()) order by t.created_at desc), '[]'::jsonb)
    from (select * from app.todo t
           where (coalesce(p ->> 'status', 'open') = 'all' or coalesce(p ->> 'status', 'open') = 'open' and t.done_at is null and (t.snoozed_until is null or t.snoozed_until <= now())
                  or p ->> 'status' = 'done' and t.done_at is not null)
             and (coalesce(p ->> 'who', 'all') = 'all' or t.assignee = app.actor())
           order by t.created_at desc limit 300) t $$;

create function app.todo_close(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update app.todo set done_at = now(), closed_by = coalesce(app.actor()::text, 'system') where id = (p ->> 'id')::uuid and done_at is null;
  if not found then raise exception 'That To-do is already closed.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('id', p ->> 'id', 'status', 'done');
end $$;

create function app.todo_snooze(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_until timestamptz := (p ->> 'until')::timestamptz;
begin
  if v_until is null or v_until <= now() then raise exception 'Choose a time from now on.' using errcode = 'P0001'; end if;
  if v_until > now() + interval '7 days' then raise exception 'A To-do can wait 7 days at most.' using errcode = 'P0001'; end if;
  update app.todo set snoozed_until = v_until where id = (p ->> 'id')::uuid and done_at is null;
  if not found then raise exception 'That To-do is already closed.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('id', p ->> 'id', 'snoozed_until', v_until);
end $$;

create function app.todo_assign(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from app.staff where id = (p ->> 'staff_id')::uuid and active) then raise exception 'That person is not active staff.' using errcode = 'P0001'; end if;
  update app.todo set assignee = (p ->> 'staff_id')::uuid where id = (p ->> 'id')::uuid and done_at is null;
  if not found then raise exception 'That To-do is already closed.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('id', p ->> 'id', 'assignee', p ->> 'staff_id');
end $$;

create function app.alerts_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'unread', (select count(*) from app.alert where staff_id = app.actor() and read_at is null),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'code', a.code, 'tier', a.tier, 'title', a.title, 'url', a.url, 'created_at', a.created_at, 'read_at', a.read_at) order by a.created_at desc), '[]'::jsonb)
               from (select * from app.alert where staff_id = app.actor() order by created_at desc limit 100) a)) $$;

create function app.alert_read(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update app.alert set read_at = now() where staff_id = app.actor() and read_at is null and (p ->> 'id' is null or id = (p ->> 'id')::uuid);
  perform app.live_bump(array['alerts']);
  return jsonb_build_object('ok', true);
end $$;

-- Minute job: a lead nobody has taken after the alert time is flagged once to Sales.
create function app.job_request_waiting() returns integer language plpgsql security definer set search_path = '' as $$
declare l record; n integer := 0;
begin
  for l in
    update app.lead set waiting_alert_at = now()
     where status = 'new' and owner_id is null and waiting_alert_at is null
       and created_at <= now() - make_interval(mins => app.setting_int('lead_unassigned_alert_minutes', 10))
    returning id, form
  loop
    perform app.notify_staff('staff_request_waiting', array['sales'], 'A request has waited with no owner', '/staff/leads/' || l.id::text, '{}'::jsonb, 'urgent', 'staff_request_waiting:' || l.id::text);
    n := n + 1;
  end loop;
  return n;
end $$;

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

update app.schema_marker set version = 11, applied_at = now();
