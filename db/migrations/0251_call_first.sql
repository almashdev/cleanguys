-- 0251 Call before you write: an Admin can ask staff to take a lead with a phone number and call it before the first email or quote. Off by default. See docs/changes/0251_call_first.md.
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
  ('lead_call_first', 'false', 'leads', 'Call a lead before the first email or quote', 'On: when a lead left a phone number, staff take it and log a call before they email it or send its quote. Somebody who cannot call writes why, and the reason is kept on the lead. Leads without a phone number, agents and automatic answers are not stopped.');
alter table app.lead add column called_at timestamptz, add column call_skip_at timestamptz, add column call_skip_by uuid references app.staff (id) on delete set null,
  add column call_skip_why text check (length(call_skip_why) between 3 and 300);
create index lead_call_skip_by on app.lead (call_skip_by) where call_skip_by is not null;
update app.lead l set called_at = n.at from (select lead_id, max(at) as at from app.lead_note where staff_id is not null and body like 'Called: %' group by lead_id) n where n.lead_id = l.id;

-- what is left to do before this person may write to this lead: take, call, or null
create function app.lead_call_left(p_staff uuid, l app.lead) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_staff is null or not app.setting_bool('lead_call_first') or app.is_agent(p_staff) or l.id is null or l.phone is null or l.call_skip_at is not null then null
    when l.status not in ('new', 'contacted', 'qualified') then null
    -- a person wrote to them before: this is no first message
    when exists (select 1 from app.lead_email_sent e where e.lead_id = l.id::text and e.staff_id is not null and not app.is_agent(e.staff_id)) then null
    -- Dispatch has no leads of its own
    when l.owner_id is null and app._inbox_role(p_staff) in ('admin', 'sales') then 'take'
    when l.called_at is null and not exists (select 1 from app.phone_thread t join app.phone_call c on c.thread_id = t.id where t.phone = l.phone and c.started_at >= l.created_at and (c.direction = 'out' or not c.missed)) then 'call' end $$;
create function app.lead_call_check(p_staff uuid, p_lead uuid) returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text := (select app.lead_call_left(p_staff, l) from app.lead l where l.id = p_lead);
begin
  if v is not null then raise exception '%', case v when 'take' then 'Take this lead and call them first. Then write or send the quote.' else 'Call them first and save how the call went on the lead. If you cannot call, write why there.' end using errcode = 'P0001'; end if;
end $$;
create function app.lead_call_skip(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v_why text := btrim(coalesce(p ->> 'why', ''));
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid for update;
  if l.id is null or not app.lead_seen(l.owner_id) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if app.is_agent(app.actor()) then raise exception 'A person decides this.' using errcode = '42501'; end if;
  if app.lead_call_left(app.actor(), l) is null then raise exception 'You can write to this lead already.' using errcode = 'P0001'; end if;
  if l.owner_id is null then raise exception 'Take this lead first.' using errcode = 'P0001'; end if;
  if length(v_why) not between 3 and 300 then raise exception 'Write why you do not call, in up to 300 characters.' using errcode = 'P0001'; end if;
  update app.lead set call_skip_at = now(), call_skip_by = app.actor(), call_skip_why = v_why, updated_at = now() where id = l.id;
  perform app.lead_note_add(jsonb_build_object('id', l.id, 'body', 'Not called first: ' || v_why));
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'lead.call_skipped', l.id::text, jsonb_build_object('why', v_why));
  return jsonb_build_object('ok', true);
end $$;
do $$ begin
  perform pg_temp.patch_fn('app.lead_outcome(jsonb)'::regprocedure, $o$  update app.lead set last_contact_at = now(),$o$, $n$  update app.lead set called_at = now(), last_contact_at = now(),$n$);
  -- from the lead and from the inbox: the lead of that conversation
  perform pg_temp.patch_fn('app.lead_email_send(uuid,jsonb)'::regprocedure, $o$  if p ->> 'to' is not null and$o$, $n$  perform app.lead_call_check(p_staff, l.id) from app.lead l where l.id::text = case when v_id like 'inbox:%' then (select max(a.lead) from app._inbox_thread(substr(v_id, 7)) a where a.conv = substr(v_id, 7)) else v_id end;
  if p ->> 'to' is not null and$n$);
  perform pg_temp.patch_fn('app.lead_finish_link(jsonb)'::regprocedure, $o$  if app.notify('client_continue_request'$o$, $n$  perform app.lead_call_check(app.actor(), l.id);
  if app.notify('client_continue_request'$n$);
  -- a first sending only: a quote that was sent once may be sent again
  perform pg_temp.patch_fn('app.quote_send(jsonb)'::regprocedure, $o$  -- the first sending always reaches the client$o$, $n$  if q.status = 'pending' and q.quote_request_id is not null then perform app.lead_call_check(app.actor(), r.lead_id) from app.quote_request r where r.id = q.quote_request_id; end if;
  -- the first sending always reaches the client$n$);
  perform pg_temp.patch_fn('app.lead_get(jsonb)'::regprocedure, $o$    'hot',$o$, $n$    'call_left', app.lead_call_left(app.actor(), l), 'call_skipped', case when l.call_skip_at is not null then jsonb_build_object('why', l.call_skip_why, 'by', (select name from app.staff where id = l.call_skip_by), 'at', l.call_skip_at) end,
    'hot',$n$);
  perform pg_temp.patch_fn('app.lead_merge(jsonb)'::regprocedure, $o$visitor = coalesce(visitor, d.visitor),$o$, $n$visitor = coalesce(visitor, d.visitor), called_at = coalesce(called_at, d.called_at),$n$);
  perform pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:lead_status' then$o$, $new$    when 'staff_do:lead_call_skip' then perform app.require_role('sales'); return app.lead_call_skip(p);
    when 'staff_do:lead_status' then$new$);
end $$;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('lead_call_left', 'lead_call_check', 'lead_call_skip') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
update app.schema_marker set version = 251, applied_at = now();
