-- Put at the top of any migration that changes a function in place. Migrations are history (spec section 4): an applied
-- migration is never edited, so a change to a function is a new migration that wraps or patches it. patch_fn stops the
-- migration when the old text is not found, so a change another migration made to the same function is noticed instead
-- of overwritten.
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

-- A new function that must be callable by the same roles as the one it replaces.
create function pg_temp.copy_grants(p_new regprocedure, p_old regprocedure) returns void
language plpgsql as $$
declare g text;
begin
  execute format('revoke all on function %s from public, anon, authenticated', p_new);
  foreach g in array array['anon', 'authenticated', 'service_role'] loop
    if has_function_privilege(g, p_old, 'execute') then execute format('grant execute on function %s to %I', p_new, g); end if;
  end loop;
end $$;

-- 0025: what the reference platform's release 44 changed that applies to CleanGuys (ported in shape from the reference platform's 2790:
-- Sales reads only their own leads, two restrictive policies; here the door's read models and the hub's list, since staff
-- reach the data only through the door). A Sales person sees the leads they own and the open pool they may take, never a
-- lead someone else owns; they give a lead only to themselves. Calls go out on the shared line in the hub's browser phone
-- (kit 0.1.4 requestHubCall): lead_call reads the number on the server.

create function app.lead_seen(p_owner uuid) returns boolean language sql stable set search_path = '' as $$
  select current_setting('app.staff_role', true) is distinct from 'sales' or p_owner is null or p_owner = app.actor() $$;

select pg_temp.patch_fn('app.leads_list(jsonb)'::regprocedure, $old$     order by l.created_at desc limit least(coalesce((p ->> 'limit')::integer, 100), 500)) l $old$,
  $new$       and app.lead_seen(l.owner_id)
     order by l.created_at desc limit least(coalesce((p ->> 'limit')::integer, 100), 500)) l $new$);
select pg_temp.patch_fn('app.lead_get(jsonb)'::regprocedure, $old$from app.lead l where l.id = (p ->> 'id')::uuid $old$, $new$from app.lead l where l.id = (p ->> 'id')::uuid and app.lead_seen(l.owner_id) $new$);
select pg_temp.patch_fn('app.lead_assign(jsonb)'::regprocedure, $old$  update app.lead set owner_id = (p ->> 'staff_id')::uuid, claimed_at$old$,
  $new$  if current_setting('app.staff_role', true) = 'sales' and ((p ->> 'staff_id')::uuid is distinct from app.actor()
     or not exists (select 1 from app.lead where id = (p ->> 'id')::uuid and (owner_id is null or owner_id = app.actor()))) then
    raise exception 'Sales take an open lead for themselves; an Admin gives leads to others.' using errcode = '42501';
  end if;
  update app.lead set owner_id = (p ->> 'staff_id')::uuid, claimed_at$new$);
select pg_temp.patch_fn('app.lead_status(jsonb)'::regprocedure, $old$select status into v_old from app.lead where id = (p ->> 'id')::uuid for update;$old$,
  $new$select status into v_old from app.lead where id = (p ->> 'id')::uuid and app.lead_seen(owner_id) for update;$new$);
select pg_temp.patch_fn('app.lead_note_add(jsonb)'::regprocedure, $old$  if length(btrim(coalesce(p ->> 'body', ''))) = 0 then$old$,
  $new$  if not exists (select 1 from app.lead where id = (p ->> 'id')::uuid and app.lead_seen(owner_id)) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'body', ''))) = 0 then$new$);
-- the hub reads leads for the person looking: only_owner for a Sales actor (their own and the open pool)
select pg_temp.patch_fn('app.api_leads(jsonb)'::regprocedure, $old$             and (nullif(p ->> 'assignee', '') is null or l.owner_id::text = p ->> 'assignee')$old$,
  $new$             and (nullif(p ->> 'assignee', '') is null or l.owner_id::text = p ->> 'assignee')
             and (nullif(p ->> 'only_owner', '') is null or l.owner_id is null or l.owner_id::text = p ->> 'only_owner')$new$);
select pg_temp.patch_fn('app.api_lead(jsonb)'::regprocedure, $old$from app.lead l where l.id::text = p ->> 'id' $old$,
  $new$from app.lead l where l.id::text = p ->> 'id' and (nullif(p ->> 'only_owner', '') is null or l.owner_id is null or l.owner_id::text = p ->> 'only_owner') $new$);

-- A Call: the number of a lead the person owns (Admin: any), read on the server; the browser never sends one.
create function app.lead_call(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare l app.lead;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid and app.lead_seen(owner_id);
  if l.id is null then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if current_setting('app.staff_role', true) = 'sales' and l.owner_id is distinct from app.actor() then raise exception 'Take the lead first, then call.' using errcode = 'P0001'; end if;
  if l.phone is null then raise exception 'There is no phone number to call.' using errcode = 'P0001'; end if;
  return jsonb_build_object('phone', l.phone, 'name', l.name, 'about', jsonb_build_object('kind', 'lead', 'id', l.id));
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_read:lead' then perform app.require_role('sales'); return app.lead_get(p);$old$,
  $new$    when 'staff_read:lead' then perform app.require_role('sales'); return app.lead_get(p);
    when 'staff_read:lead_call' then perform app.require_role('sales'); return app.lead_call(p);$new$);

revoke all on function app.lead_seen(uuid), app.lead_call(jsonb) from public, anon, authenticated;
update app.schema_marker set version = 25, applied_at = now();
