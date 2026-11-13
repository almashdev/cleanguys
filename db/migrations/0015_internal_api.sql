-- internal API v1: the read models the Almash hub calls over a signed request (spec section 7). Each returns the
-- documented fields; summaries and titles carry no contact details. The hub never reads tables directly.
create function app.api_page(p jsonb) returns integer language sql immutable set search_path = '' as $$
  select least(greatest(coalesce(nullif(p ->> 'limit', '')::integer, 50), 1), 200) + 1 $$;

create function app.api_leads(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id::text, 'created_at', l.created_at, 'status', l.status, 'source', l.form, 'name', l.name,
      'has_email', l.email is not null, 'has_phone', l.phone is not null, 'assignee_staff_id', l.owner_id::text, 'last_contact_at', l.last_contact_at, 'next_step', l.next_step,
      'value_cents', null, 'currency', 'CAD', 'customer_id', null, 'url', '/staff/leads/' || l.id::text) order by l.created_at desc, l.id desc), '[]'::jsonb)
    from (select * from app.lead l
           where (nullif(p ->> 'status', '') is null or l.status = p ->> 'status')
             and (nullif(p ->> 'assignee', '') is null or l.owner_id::text = p ->> 'assignee')
             and (p -> 'cursor' is null or p -> 'cursor' = 'null'::jsonb or (l.created_at, l.id) < ((p -> 'cursor' ->> 0)::timestamptz, (p -> 'cursor' ->> 1)::uuid))
           order by l.created_at desc, l.id desc limit app.api_page(p)) l $$;

create function app.api_lead(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', l.id::text, 'created_at', l.created_at, 'status', l.status, 'source', l.form, 'name', l.name, 'has_email', l.email is not null, 'has_phone', l.phone is not null,
      'assignee_staff_id', l.owner_id::text, 'last_contact_at', l.last_contact_at, 'next_step', l.next_step, 'value_cents', null, 'currency', 'CAD', 'customer_id', null,
      'url', '/staff/leads/' || l.id::text, 'email', l.email, 'phone', l.phone,
      'notes', (select coalesce(jsonb_agg(jsonb_build_object('at', n.at, 'staff_id', n.staff_id::text, 'text', n.body) order by n.at desc), '[]'::jsonb) from app.lead_note n where n.lead_id = l.id))
    from app.lead l where l.id::text = p ->> 'id' $$;

create function app.api_todo_row(t app.todo) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id::text, 'kind', t.kind, 'title', t.title, 'detail', t.detail, 'priority', case t.priority when 1 then 'high' when 3 then 'low' else 'normal' end,
    'due_at', t.due_at, 'role', t.role, 'assignee_staff_id', t.assignee::text,
    'status', case when t.done_at is not null then 'done' when t.snoozed_until > now() then 'snoozed' else 'open' end, 'url', t.url, 'opened_at', t.created_at, 'closed_at', t.done_at) $$;

create function app.api_todos(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app.api_todo_row(t) order by t.created_at desc, t.id desc), '[]'::jsonb)
    from (select * from app.todo t
           where (coalesce(p ->> 'status', '') <> 'open' or t.done_at is null)
             and (nullif(p ->> 'assignee', '') is null or t.assignee::text = p ->> 'assignee')
             and (nullif(p ->> 'role', '') is null or t.role = p ->> 'role')
             and (p -> 'cursor' is null or p -> 'cursor' = 'null'::jsonb or (t.created_at, t.id) < ((p -> 'cursor' ->> 0)::timestamptz, (p -> 'cursor' ->> 1)::uuid))
           order by t.created_at desc, t.id desc limit app.api_page(p)) t $$;

-- An alert in the hub's shape. The same event raised for several people is one alert there (by code and url).
create function app.api_alerts(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id::text, 'severity', a.tier, 'title', a.title, 'detail', a.body, 'role', (select role from app.staff where id = a.staff_id),
      'url', a.url, 'raised_at', a.created_at, 'cleared_at', a.read_at) order by a.created_at desc, a.id desc), '[]'::jsonb)
    from (select distinct on (a.code, a.url, date_trunc('minute', a.created_at)) a.* from app.alert a
           where (coalesce(p ->> 'open', '') <> '1' or a.read_at is null)
           order by a.code, a.url, date_trunc('minute', a.created_at), a.created_at desc) a
   where (p -> 'cursor' is null or p -> 'cursor' = 'null'::jsonb or (a.created_at, a.id) < ((p -> 'cursor' ->> 0)::timestamptz, (p -> 'cursor' ->> 1)::uuid))
   limit app.api_page(p) $$;

create function app.api_activity(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id::text, 'at', a.at, 'actor_staff_id', case when a.actor ~ '^[0-9a-f-]{36}$' then a.actor end,
      'actor_label', coalesce((select name from app.staff s where s.id::text = a.actor), 'Website'), 'verb', 'created', 'object_kind', a.kind, 'object_id', a.id::text,
      'summary', a.summary, 'url', a.url) order by a.id desc), '[]'::jsonb)
    from (select * from app.activity a where (p -> 'cursor' is null or p -> 'cursor' = 'null'::jsonb or a.id < (p -> 'cursor' ->> 0)::bigint) order by a.id desc limit app.api_page(p)) a $$;

create function app.job_status_group(p_status text) returns text language sql immutable set search_path = '' as $$
  select case p_status when 'requested' then 'new' when 'quoted' then 'new' when 'quote_accepted' then 'waiting' when 'scheduled' then 'waiting' when 'assigned' then 'waiting'
    when 'en_route' then 'active' when 'in_progress' then 'active' when 'completed' then 'waiting' when 'done' then 'waiting' when 'invoiced' then 'waiting'
    when 'paid' then 'done' when 'cancelled' then 'cancelled' else 'active' end $$;

-- The main work item for the hub is the job.
create function app.api_orders(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', j.id::text, 'kind', 'job', 'number', coalesce(j.job_number, left(j.id::text, 8)), 'status', j.status,
      'status_group', app.job_status_group(j.status), 'placed_at', j.created_at,
      'starts_at', case when j.scheduled_date is not null then (j.scheduled_date + coalesce(j.scheduled_time_start, time '08:00')) at time zone 'America/Toronto' end,
      'ends_at', case when j.scheduled_date is not null and j.scheduled_time_end is not null then (j.scheduled_date + j.scheduled_time_end) at time zone 'America/Toronto' end,
      'customer_id', j.customer_id::text, 'customer_name', (select c.name from public.cleanguys_customers c where c.id = j.customer_id),
      'total_cents', coalesce(round(coalesce(j.final_amount_cad, j.quoted_amount_cad) * 100), 0)::integer,
      'paid_cents', case when j.status = 'paid' then coalesce(round(coalesce(j.final_amount_cad, j.quoted_amount_cad) * 100), 0)::integer else 0 end,
      'balance_cents', case when j.status = 'paid' then 0 else coalesce(round(coalesce(j.final_amount_cad, j.quoted_amount_cad) * 100), 0)::integer end,
      'currency', 'CAD', 'assignee_staff_id', null, 'url', '/admin/jobs/' || j.id::text) order by j.created_at desc, j.id desc), '[]'::jsonb)
    from (select * from public.cleanguys_jobs j
           where (nullif(p ->> 'status', '') is null or j.status = p ->> 'status')
             and (nullif(p ->> 'customer_id', '') is null or j.customer_id::text = p ->> 'customer_id')
             and (p -> 'cursor' is null or p -> 'cursor' = 'null'::jsonb or (j.created_at, j.id) < ((p -> 'cursor' ->> 0)::timestamptz, (p -> 'cursor' ->> 1)::uuid))
           order by j.created_at desc, j.id desc limit app.api_page(p)) j $$;

create function app.api_staff(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('staff_id', s.id::text, 'role', s.role, 'functions', jsonb_build_array(s.role), 'last_active_at', s.last_sign_in_at,
      'open_todos', (select count(*) from app.todo t where t.assignee = s.id and t.done_at is null)::integer, 'on_shift', false) order by s.id), '[]'::jsonb)
    from (select * from app.staff s where s.active and (p -> 'cursor' is null or p -> 'cursor' = 'null'::jsonb or s.id > (p -> 'cursor' ->> 0)::uuid) order by s.id limit app.api_page(p)) s $$;

create function app.api_customers_changes(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id::text, 'kind', 'client', 'name', c.name, 'email', c.email, 'email_verified', c.auth_user_id is not null, 'phone', c.phone,
      'phone_verified', false, 'updated_at', coalesce(c.created_at, now()), 'deleted', false) order by c.created_at, c.id), '[]'::jsonb)
    from (select * from public.cleanguys_customers c
           where (p -> 'cursor' is null or p -> 'cursor' = 'null'::jsonb or (c.created_at, c.id) > ((p -> 'cursor' ->> 0)::timestamptz, (p -> 'cursor' ->> 1)::uuid))
           order by c.created_at, c.id limit app.api_page(p)) c $$;

create function app.digits(p text) returns text language sql immutable set search_path = '' as $$ select right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10) $$;

-- Who is this number or address? Used by the shared phone line: the hub asks every business and routes the caller by
-- which database knows them. Returns null when CleanGuys does not know the person.
create function app.api_customer_lookup(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_digits text := app.digits(p ->> 'phone');
  v_email text := lower(nullif(btrim(p ->> 'email'), ''));
  c public.cleanguys_customers;
  l app.lead;
  v_items jsonb;
begin
  select * into c from public.cleanguys_customers x
   where (p ->> 'id' is not null and x.id::text = p ->> 'id') or (v_email is not null and lower(x.email) = v_email) or (length(v_digits) = 10 and app.digits(x.phone) = v_digits)
   order by x.created_at desc limit 1;
  select * into l from app.lead x
   where (p ->> 'id' is not null and x.id::text = p ->> 'id') or (v_email is not null and x.email = v_email) or (length(v_digits) = 10 and app.digits(x.phone) = v_digits)
   order by x.created_at desc limit 1;
  if c.id is null and l.id is null then return null; end if;
  select coalesce(jsonb_agg(i order by (i ->> 'at') desc), '[]'::jsonb) into v_items from (
    select jsonb_build_object('kind', 'lead', 'id', x.id::text, 'label', coalesce((select name from app.service where slug = x.service_slug), 'Message') || ' enquiry', 'brand', 'cleanguys',
             'status', x.status, 'at', x.created_at, 'open', x.status in ('new', 'contacted', 'qualified', 'quoted'), 'url', '/staff/leads/' || x.id::text) as i
      from app.lead x where (l.email is not null and x.email = l.email) or (l.phone is not null and x.phone = l.phone)
    union all
    select jsonb_build_object('kind', 'job', 'id', j.id::text, 'label', j.service_type || ' job ' || coalesce(j.job_number, ''), 'brand', 'cleanguys', 'status', j.status, 'at', j.created_at,
             'open', j.status not in ('paid', 'cancelled'), 'url', '/admin/jobs/' || j.id::text)
      from public.cleanguys_jobs j where c.id is not null and (j.customer_id = c.id or lower(j.customer_email) = lower(c.email))) q;
  return jsonb_build_object('id', coalesce(c.id, l.id)::text, 'kind', case when c.id is not null then 'client' else 'lead' end, 'name', coalesce(c.name, l.name),
    'since', coalesce(c.created_at, l.created_at),
    'orders_count', (select count(*) from public.cleanguys_jobs j where c.id is not null and j.customer_id = c.id)::integer,
    'lifetime_cents', (select coalesce(sum(round(coalesce(j.final_amount_cad, j.quoted_amount_cad) * 100)), 0) from public.cleanguys_jobs j where c.id is not null and j.customer_id = c.id and j.status = 'paid')::integer,
    'currency', 'CAD',
    'last_order_at', (select max(j.created_at) from public.cleanguys_jobs j where c.id is not null and j.customer_id = c.id),
    'open_orders', (select count(*) from public.cleanguys_jobs j where c.id is not null and j.customer_id = c.id and j.status not in ('paid', 'cancelled'))::integer,
    'consent', jsonb_build_object(
      'email', coalesce((select cc.status from app.contact_consent cc where cc.brand_id = 'cleanguys' and cc.channel = 'email' and cc.email = lower(coalesce(c.email, l.email)) order by cc.at desc limit 1), 'none'),
      'text', coalesce((select cc.status from app.contact_consent cc where cc.brand_id = 'cleanguys' and cc.channel = 'text' and app.digits(cc.phone) = app.digits(coalesce(c.phone, l.phone)) order by cc.at desc limit 1), 'none')),
    'flags', '[]'::jsonb, 'items', v_items,
    'url', case when c.id is not null then '/admin/customers' else '/staff/leads/' || l.id::text end);
end $$;

create function app.api_counts() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'open_todos', (select count(*) from app.todo where done_at is null),
    'open_leads', (select count(*) from app.lead where status in ('new', 'contacted', 'qualified', 'quoted')),
    'unassigned_leads', (select count(*) from app.lead where status = 'new' and owner_id is null),
    'quotes_open', (select count(*) from app.quote_request where status in ('requested', 'quoted')),
    'open_orders', (select count(*) from public.cleanguys_jobs where status not in ('paid', 'cancelled')),
    'jobs_today', (select count(*) from public.cleanguys_jobs where scheduled_date = (now() at time zone 'America/Toronto')::date and status <> 'cancelled'),
    'unanswered', (select count(*) from app.lead where status = 'new' and created_at < now() - make_interval(mins => app.setting_int('quote_followup_minutes', 60))),
    'visitors_now', (select count(*) from app.visitor_session where ended_at is null and last_at > now() - make_interval(mins => app.setting_int('visitor_live_minutes', 5)))) $$;

create function app.api_changes(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('todos', app.api_todos(jsonb_build_object('status', 'open', 'limit', 100)), 'alerts', app.api_alerts(jsonb_build_object('open', '1', 'limit', 100)),
    'activity', app.api_activity(jsonb_build_object('limit', 50)), 'counts', app.api_counts()) $$;

-- Money by day from paid invoices (the imported invoice table until invoices move in R4).
create function app.api_money_days(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', to_char(d.day, 'YYYY-MM-DD'), 'currency', 'CAD', 'gross_cents', d.gross, 'refunds_cents', 0, 'fees_cents', 0, 'net_cents', d.gross,
      'payouts_cents', 0, 'outstanding_cents', 0, 'orders_count', d.n, 'average_order_cents', case when d.n > 0 then (d.gross / d.n) else 0 end,
      'by_method', jsonb_build_object('card', d.gross)) order by d.day), '[]'::jsonb)
    from (select (i.paid_at at time zone 'America/Toronto')::date as day, sum(round(i.amount_cad * 100))::integer as gross, count(*)::integer as n
            from public.cleanguys_invoices i
           where i.status = 'paid' and i.paid_at is not null
             and (i.paid_at at time zone 'America/Toronto')::date between coalesce(nullif(p ->> 'from', '')::date, current_date - 30) and coalesce(nullif(p ->> 'to', '')::date, current_date)
           group by 1 order by 1 limit 400) d $$;

create function app.api_money_summary(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('currency', 'CAD', 'gross_cents', coalesce(sum((d ->> 'gross_cents')::integer), 0)::integer, 'refunds_cents', 0, 'fees_cents', 0,
      'net_cents', coalesce(sum((d ->> 'gross_cents')::integer), 0)::integer, 'payouts_cents', 0,
      'outstanding_cents', (select coalesce(sum(round(amount_cad * 100)), 0)::integer from public.cleanguys_invoices where status <> 'paid'),
      'orders_count', coalesce(sum((d ->> 'orders_count')::integer), 0)::integer,
      'average_order_cents', case when coalesce(sum((d ->> 'orders_count')::integer), 0) > 0 then (sum((d ->> 'gross_cents')::integer) / sum((d ->> 'orders_count')::integer))::integer else 0 end,
      'by_method', jsonb_build_object('card', coalesce(sum((d ->> 'gross_cents')::integer), 0)::integer))
    from jsonb_array_elements(app.api_money_days(p)) d $$;

-- The hub keeps staff in step: a person added, changed or ended there is upserted here; a revoked session ends at once.
create function app.staff_sync(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p ->> 'role', '') not in ('admin', 'sales', 'dispatch', 'finance') and coalesce(p ->> 'status', 'active') <> 'ended' then
    raise exception 'Unknown role.' using errcode = 'P0001';
  end if;
  insert into app.staff as st (id, email, name, role, owner, active, last_sign_in_at)
  values ((p ->> 'staff_id')::uuid, lower(p ->> 'email'), coalesce(nullif(p ->> 'name', ''), split_part(p ->> 'email', '@', 1)), coalesce(nullif(p ->> 'role', ''), 'sales'),
          coalesce((p ->> 'owner')::boolean, false), coalesce(p ->> 'status', 'active') <> 'ended', case when (p ->> 'signed_in')::boolean then now() end)
  on conflict (id) do update set email = excluded.email, name = excluded.name, role = case when excluded.active then excluded.role else st.role end,
    owner = excluded.owner, active = excluded.active, last_sign_in_at = coalesce(excluded.last_sign_in_at, st.last_sign_in_at);
  if coalesce(p ->> 'status', 'active') = 'ended' then
    update app.todo set assignee = null where assignee = (p ->> 'staff_id')::uuid and done_at is null;
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p ->> 'staff_id', case when (p ->> 'signed_in')::boolean then 'sign_in' else 'staff_sync' end, p ->> 'staff_id',
    jsonb_build_object('role', p ->> 'role', 'status', coalesce(p ->> 'status', 'active')));
  return jsonb_build_object('ok', true);
end $$;

alter table app.revoked_sessions add column staff_id uuid;
create index revoked_sessions_staff on app.revoked_sessions (staff_id);
create function app.staff_revoke(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if nullif(p ->> 'sid', '') is not null then
    insert into app.revoked_sessions (sid, reason) values (p ->> 'sid', 'hub') on conflict (sid) do nothing;
  end if;
  if nullif(p ->> 'staff_id', '') is not null then
    insert into app.revoked_sessions (sid, staff_id, reason) values ('staff:' || (p ->> 'staff_id'), (p ->> 'staff_id')::uuid, 'hub')
    on conflict (sid) do update set revoked_at = now();
  end if;
  return jsonb_build_object('ok', true);
end $$;
-- Is this session still good: not revoked (by session or for the person since it began) and the person still active.
create function app.session_state(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'revoked', exists (select 1 from app.revoked_sessions r where r.sid = p ->> 'sid' or (r.sid = 'staff:' || (p ->> 'staff_id') and r.revoked_at >= to_timestamp(coalesce((p ->> 'since')::bigint, 0)))),
    'active', coalesce((select active from app.staff where id::text = p ->> 'staff_id'), false),
    'role', (select role from app.staff where id::text = p ->> 'staff_id')) $$;

-- Staff actions the hub may send on a person's behalf (spec 7.5). Each answers once per idempotency key.
create table app.api_idempotency (
  key        text primary key,
  answer     jsonb not null,
  created_at timestamptz not null default now()
);
alter table app.api_idempotency enable row level security;
revoke all on app.api_idempotency from public, anon, authenticated;

create function app.api_action(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_prior jsonb;
  v_answer jsonb;
  v_id text := p -> 'target' ->> 'id';
  v_params jsonb := coalesce(p -> 'params', '{}'::jsonb);
begin
  select answer into v_prior from app.api_idempotency where key = p ->> 'idempotency_key' and created_at > now() - interval '24 hours';
  if v_prior is not null then return v_prior; end if;
  if not exists (select 1 from app.staff where id::text = p ->> 'staff_id' and active) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if v_id !~ '^[0-9a-f-]{36}$' then raise exception 'That item was not found.' using errcode = 'P0001'; end if;
  perform set_config('app.staff_id', p ->> 'staff_id', true);
  insert into app.audit_log (actor, action, subject, detail) values (p ->> 'staff_id', 'hub_action', p ->> 'action', jsonb_build_object('target', v_id));
  v_answer := case p ->> 'action'
    when 'todo.close' then app.todo_close(jsonb_build_object('id', v_id))
    when 'todo.assign' then app.todo_assign(jsonb_build_object('id', v_id, 'staff_id', v_params ->> 'staff_id'))
    when 'todo.snooze' then app.todo_snooze(jsonb_build_object('id', v_id, 'until', v_params ->> 'until'))
    when 'lead.assign' then app.lead_assign(jsonb_build_object('id', v_id, 'staff_id', v_params ->> 'staff_id'))
    when 'lead.note' then app.lead_note_add(jsonb_build_object('id', v_id, 'body', v_params ->> 'text'))
    when 'lead.status' then app.lead_status(jsonb_build_object('id', v_id, 'status', v_params ->> 'status'))
    else null end;
  if v_answer is null then raise exception 'That action is not available.' using errcode = '42883'; end if;
  insert into app.api_idempotency (key, answer) values (p ->> 'idempotency_key', v_answer) on conflict (key) do nothing;
  delete from app.api_idempotency where created_at < now() - interval '2 days';
  return v_answer;
end $$;

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

update app.schema_marker set version = 15, applied_at = now();
