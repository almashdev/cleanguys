-- 0056 the hub's admin bridge (kit internal/bridge.ts and sql/hub-bridge.sql.tmpl): approvals, the door catalogue and
-- door calls for the Almash hub, as the signed-in staff member through this business's own door and role rules.
-- CleanGuys feeds: reschedule requests and subcontractor applications (decided in the hub); added hours, refunds, subcontractor payouts, damage claims and document checks (listed; decided here).


create table app.hub_door_allow (
  call  text not null check (call in ('staff_read', 'staff_do', 'ops_read', 'ops_do', 'admin_read', 'admin_do')),
  name  text not null check (name ~ '^[a-z][a-z0-9_]{1,59}$'),
  area  text not null check (area ~ '^[a-z][a-z_]{1,30}$'),
  label text not null check (length(label) between 2 and 80),
  path  text check (path ~ '^/[a-z0-9/_-]*$'),
  primary key (call, name)
);
alter table app.hub_door_allow enable row level security;
revoke all on app.hub_door_allow from public, anon, authenticated;

-- one door call for the hub: on the list, as the staff member, second step passed at the hub (the actor token is only
-- issued to a session with it)
create function app._hub_door(p_staff uuid, p_call text, p_name text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not exists (select 1 from app.hub_door_allow a where a.call = p_call and a.name = p_name) then
    raise exception 'The hub cannot do that here. Open it in this business''s portal.' using errcode = '42883';
  end if;
  return coalesce(app.door(p_staff, 'aal2', p_call, p_name, (coalesce(p, '{}'::jsonb) - '_via') || jsonb_build_object('_via', 'hub')), 'null'::jsonb);
end $$;

create function app.hub_door(p_staff uuid, p_call text, p_name text, p jsonb, p_request text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v jsonb; v_audit bigint;
begin
  v := app._hub_door(p_staff, p_call, p_name, p);
  if p_call like '%\_do' then
    insert into app.audit_log (actor, action, subject, detail)
    values (p_staff::text, 'hub_door', p_name, jsonb_build_object('via', 'hub', 'call', p_call, 'request_id', left(p_request, 80), 'target', left(p ->> 'id', 80)))
    returning id into v_audit;
  end if;
  return jsonb_build_object('result', v, 'audit_id', v_audit);
end $$;

create function app.hub_catalog() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('call', a.call, 'name', a.name, 'area', a.area, 'label', a.label, 'path', a.path) order by a.area, a.label), '[]'::jsonb)
    from app.hub_door_allow a $$;

-- The audit row of a decision made from the hub, and its id for the hub's own audit row.
create function app._hub_decided(p_staff uuid, p_id text, p_approve boolean, p_reason text, p_request text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v bigint;
begin
  insert into app.audit_log (actor, action, subject, detail)
  values (p_staff::text, case when p_approve then 'hub_approve' else 'hub_decline' end, left(p_id, 90),
          jsonb_build_object('via', 'hub', 'request_id', left(p_request, 80), 'reason', left(p_reason, 500)))
  returning id into v;
  return jsonb_build_object('ok', true, 'audit_id', v::text);
end $$;

-- An approval that moves money: listed in the hub, decided in the portal.
create function app._hub_money() returns void language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  raise exception 'This moves money, so it is decided in this business''s portal.' using errcode = 'P0001';
end $$;

insert into app.hub_door_allow (call, name, area, label, path) values
  ('admin_read', 'audit', 'running', 'Audit', '/admin/audit'),
  ('admin_read', 'game_prizes', 'running', 'Game prizes', '/staff/games'),
  ('admin_read', 'legal', 'running', 'Legal', '/admin'),
  ('admin_read', 'logs', 'running', 'Logs', '/admin/logs'),
  ('admin_read', 'promos', 'running', 'Promos', '/staff/promos'),
  ('admin_read', 'settings', 'running', 'Settings', '/admin/settings'),
  ('admin_read', 'staff', 'people', 'Staff', '/admin'),
  ('admin_read', 'staff_access', 'people', 'Staff access', '/admin/staff-access'),
  ('admin_read', 'wl_sites', 'running', 'Wl sites', '/admin'),
  ('staff_do', 'job_change_decide', 'approvals', 'Job change decide', '/staff/jobs'),
  ('staff_do', 'sub_decide', 'approvals', 'Sub decide', '/staff'),
  ('staff_read', 'accounting', 'money', 'Accounting', '/staff/accounting'),
  ('staff_read', 'activity', 'running', 'Activity', '/staff'),
  ('staff_read', 'alerts', 'running', 'Alerts', '/staff/alerts'),
  ('staff_read', 'approvals', 'approvals', 'Approvals', '/staff/approvals'),
  ('staff_read', 'data_issues', 'work', 'Data issues', '/staff'),
  ('staff_read', 'dispute_pack', 'money', 'Dispute pack', '/staff/disputes'),
  ('staff_read', 'disputes', 'money', 'Disputes', '/staff/disputes'),
  ('staff_read', 'game_claims', 'work', 'Game claims', '/staff/games'),
  ('staff_read', 'job', 'work', 'Job', '/staff/jobs'),
  ('staff_read', 'job_subs', 'work', 'Job subs', '/staff/jobs'),
  ('staff_read', 'jobs', 'work', 'Jobs', '/staff/jobs'),
  ('staff_read', 'lead', 'leads', 'Lead', '/staff/leads'),
  ('staff_read', 'lead_call', 'leads', 'Lead call', '/staff/leads'),
  ('staff_read', 'leads', 'leads', 'Leads', '/staff/leads'),
  ('staff_read', 'listings', 'running', 'Listings', '/staff/listings'),
  ('staff_read', 'notice_prefs', 'running', 'Notice prefs', '/staff'),
  ('staff_read', 'overview', 'running', 'Overview', '/staff'),
  ('staff_read', 'payments', 'money', 'Payments', '/staff/payments'),
  ('staff_read', 'quote', 'work', 'Quote', '/staff/quotes'),
  ('staff_read', 'quote_for_request', 'work', 'Quote for request', '/staff/quotes'),
  ('staff_read', 'quotes', 'work', 'Quotes', '/staff/quotes'),
  ('staff_read', 'sched_board', 'running', 'Sched board', '/staff'),
  ('staff_read', 'sched_free', 'running', 'Sched free', '/staff'),
  ('staff_read', 'sub', 'people', 'Sub', '/staff'),
  ('staff_read', 'sub_payouts', 'money', 'Sub payouts', '/staff'),
  ('staff_read', 'subs', 'people', 'Subs', '/staff'),
  ('staff_read', 'tips', 'money', 'Tips', '/staff/tips'),
  ('staff_read', 'todos', 'running', 'Todos', '/staff/todos'),
  ('staff_read', 'visitors', 'visitors', 'Visitors', '/staff/visitors'),
  ('staff_read', 'work_chats', 'inbox', 'Work chats', '/staff/work-chats');

-- Everything waiting for an Admin decision, newest first, in the bridge shape (at most 200).
create function app.internal_approvals() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(x order by x ->> 'raised_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', 'change:' || c.id, 'kind', 'change', 'title', case c.kind when 'reschedule' then 'Move ' || j.job_number || ' to ' || to_char(c.new_date, 'FMMon FMDD') else c.hours || ' added hours on ' || j.job_number end,
             'detail', left(c.note, 280), 'amount_cents', null, 'currency', null, 'money', c.kind = 'add_hours', 'decide', case when c.kind = 'add_hours' then 'portal' else 'hub' end,
             'role', 'admin', 'requested_by', 'Client', 'url', '/staff/jobs/' || j.id, 'raised_at', c.created_at, 'due_at', null)
      from app.job_change c join public.cleanguys_jobs j on j.id = c.job_id where c.status = 'waiting'
    union all
    select jsonb_build_object('id', 'application:' || f.id, 'kind', 'application', 'title', f.name || ' applied as a subcontractor', 'detail', null,
             'amount_cents', null, 'currency', null, 'money', false, 'decide', 'hub', 'role', 'admin', 'requested_by', f.name,
             'url', '/staff/subcontractors/' || f.id, 'raised_at', coalesce(f.created_at, now()), 'due_at', null)
      from public.cleanguys_fleets f where f.status in ('applied', 'pending')
    union all
    select jsonb_build_object('id', 'other:' || d.id, 'kind', 'other', 'title', case d.kind when 'insurance' then 'Insurance' else 'WSIB' end || ' document from ' || f.name, 'detail', 'Open it to check the document.',
             'amount_cents', null, 'currency', null, 'money', false, 'decide', 'portal', 'role', 'admin', 'requested_by', f.name,
             'url', '/staff/subcontractors/' || f.id, 'raised_at', d.created_at, 'due_at', null)
      from app.sub_document d join public.cleanguys_fleets f on f.id = d.fleet_id where d.status = 'waiting'
    union all
    select jsonb_build_object('id', 'refund:' || r.id, 'kind', 'refund', 'title', 'Refund on ' || j.job_number, 'detail', left(r.reason, 280),
             'amount_cents', r.amount_cents, 'currency', 'CAD', 'money', true, 'decide', 'portal', 'role', 'admin', 'requested_by', coalesce(st.name, 'Client cancellation'),
             'url', '/staff/approvals', 'raised_at', r.created_at, 'due_at', null)
      from app.refund_ask r join public.cleanguys_jobs j on j.id = r.job_id left join app.staff st on st.id = r.asked_by where r.status = 'waiting'
    union all
    select jsonb_build_object('id', 'payout:' || p.id, 'kind', 'payout', 'title', 'Subcontractor payout for ' || j.job_number || ' to ' || f.name, 'detail', p.note,
             'amount_cents', p.payout_cents, 'currency', 'CAD', 'money', true, 'decide', 'portal', 'role', 'finance', 'requested_by', f.name,
             'url', '/staff/payouts', 'raised_at', p.created_at, 'due_at', null)
      from app.sub_payout p join public.cleanguys_jobs j on j.id = p.job_id join public.cleanguys_fleets f on f.id = p.fleet_id where p.status in ('waiting', 'held')
    union all
    select jsonb_build_object('id', 'claim:' || c.id, 'kind', 'claim', 'title', 'Damage claim on ' || j.job_number, 'detail', null,
             'amount_cents', c.amount_cents, 'currency', 'CAD', 'money', true, 'decide', 'portal', 'role', 'admin', 'requested_by', 'Client',
             'url', '/staff/jobs/' || j.id, 'raised_at', c.created_at, 'due_at', null)
      from app.damage_claim c join public.cleanguys_jobs j on j.id = c.job_id where c.status = 'open'
    limit 200) q(x) $$;

create function app.internal_approval_decide(p_staff uuid, p_id text, p_approve boolean, p_reason text, p_request text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_kind text := split_part(p_id, ':', 1); v_ref uuid;
begin
  if not p_approve and length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Say why it is declined.' using errcode = 'P0001'; end if;
  begin v_ref := split_part(p_id, ':', 2)::uuid; exception when others then raise exception 'That item was not found.' using errcode = 'P0001'; end;
  case v_kind
    when 'change' then
      if exists (select 1 from app.job_change where id = v_ref and kind = 'add_hours') then perform app._hub_money(); end if;
      perform app._hub_door(p_staff, 'staff_do', 'job_change_decide', jsonb_build_object('id', v_ref, 'approve', p_approve, 'answer', p_reason));
    when 'application' then
      perform app._hub_door(p_staff, 'staff_do', 'sub_decide', jsonb_build_object('id', v_ref, 'approve', p_approve, 'reason', p_reason));
    when 'other' then raise exception 'Open the document in CleanGuys to check it.' using errcode = 'P0001';
    when 'refund', 'payout', 'claim' then perform app._hub_money();
    else raise exception 'That item was not found.' using errcode = 'P0001';
  end case;
  return app._hub_decided(p_staff, p_id, p_approve, p_reason, p_request);
end $$;

do $$
declare f text;
begin
  foreach f in array array['app._hub_door(uuid, text, text, jsonb)', 'app._hub_decided(uuid, text, boolean, text, text)', 'app._hub_money()'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
  foreach f in array array['app.hub_door(uuid, text, text, jsonb, text)', 'app.hub_catalog()', 'app.internal_approvals()', 'app.internal_approval_decide(uuid, text, boolean, text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);

  end loop;
end $$;

-- The server reaches the bridge through public.server, like every other hub call (the hub API runs as the site's role).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure,
  $old$    when 'api_action' then return app.api_action(p);$old$,
  $new$    when 'api_action' then return app.api_action(p);
    when 'hub_approvals' then return app.internal_approvals();
    when 'hub_approval_decide' then return app.internal_approval_decide((p ->> 'staff_id')::uuid, p ->> 'id', coalesce((p ->> 'approve')::boolean, false), p ->> 'reason', p ->> 'request_id');
    when 'hub_catalog' then return app.hub_catalog();
    when 'hub_door' then return app.hub_door((p ->> 'staff_id')::uuid, p ->> 'call', p ->> 'name', coalesce(p -> 'params', '{}'::jsonb), p ->> 'request_id');$new$);

update app.schema_marker set version = 56, applied_at = now();
