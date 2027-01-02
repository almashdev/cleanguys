-- 0278_staff_list: staff access follows the hub's list (platform REQ-150). See docs/changes. Tests: db/tests/03_internal_api.sql.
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

-- what a person does in the hub is for active staff whose access is not paused, as at the door
select pg_temp.patch_fn('app.api_action(jsonb)'::regprocedure, $o$where id::text = p ->> 'staff_id' and active)$o$, $n$where id::text = p ->> 'staff_id' and active and suspended_at is null)$n$);
select pg_temp.patch_fn('app.bug_report_staff(uuid)'::regprocedure, 'where s.id = p_by and s.active', 'where s.id = p_by and s.active and s.suspended_at is null');

-- The hub counts mv up with every change: a message with a lower one is old and is skipped. An end changes only that the person is active.
alter table app.staff add column hub_mv integer;
select pg_temp.patch_fn('app.staff_sync(jsonb)'::regprocedure, $o$  insert into app.staff as st (id, email, name, role, owner, active, last_sign_in_at)
  values ((p ->> 'staff_id')::uuid, lower(p ->> 'email'), coalesce(nullif(p ->> 'name', ''), split_part(p ->> 'email', '@', 1)), coalesce(nullif(p ->> 'role', ''), 'sales'),
          coalesce((p ->> 'owner')::boolean, false), coalesce(p ->> 'status', 'active') <> 'ended', case when (p ->> 'signed_in')::boolean then now() end)
  on conflict (id) do update set email = excluded.email, name = excluded.name, role = case when excluded.active then excluded.role else st.role end,
    owner = excluded.owner, active = excluded.active, last_sign_in_at = coalesce(excluded.last_sign_in_at, st.last_sign_in_at);
$o$, $n$  -- one at a time for a person, also while they have no row yet: a sign-in and an end cannot pass each other
  perform pg_advisory_xact_lock(hashtext('staff_sync:' || (p ->> 'staff_id')));
  -- a sign-in that was under way when the hub ended the person, or changed their role, opens nothing
  if (p ->> 'signed_in')::boolean and not coalesce((p ->> 'owner')::boolean, false) and exists (select 1 from app.staff where id = (p ->> 'staff_id')::uuid
      and ((p ->> 'mv')::integer < hub_mv or ((p ->> 'mv')::integer = hub_mv and not active))) then return jsonb_build_object('refused', true); end if;
  -- an owner signs in without a membership (mv 0): that is never an old message
  if not (coalesce((p ->> 'signed_in')::boolean, false) and coalesce((p ->> 'owner')::boolean, false))
    and exists (select 1 from app.staff where id = (p ->> 'staff_id')::uuid and (p ->> 'mv')::integer < hub_mv) then return jsonb_build_object('ok', true); end if;
  if p ->> 'status' = 'ended' then
    update app.staff set active = false, hub_mv = coalesce((p ->> 'mv')::integer, hub_mv) where id = (p ->> 'staff_id')::uuid;
    -- nobody here yet: kept as ended, with no access, so that the rule above knows them
    if not found and nullif(p ->> 'email', '') is not null then
      insert into app.staff (id, email, name, role, active, hub_mv) values ((p ->> 'staff_id')::uuid, lower(p ->> 'email'), coalesce(nullif(p ->> 'name', ''), split_part(p ->> 'email', '@', 1)),
        case when p ->> 'role' in ('admin', 'sales', 'dispatch', 'finance') then p ->> 'role' else 'sales' end, false, (p ->> 'mv')::integer) on conflict do nothing;
    end if;
  else
    insert into app.staff as st (id, email, name, role, owner, active, hub_mv, last_sign_in_at)
    values ((p ->> 'staff_id')::uuid, lower(p ->> 'email'), coalesce(nullif(p ->> 'name', ''), split_part(p ->> 'email', '@', 1)), coalesce(nullif(p ->> 'role', ''), 'sales'),
            coalesce((p ->> 'owner')::boolean, false), true, (p ->> 'mv')::integer, case when (p ->> 'signed_in')::boolean then now() end)
    on conflict (id) do update set email = excluded.email, name = excluded.name, role = excluded.role, owner = case when p ? 'owner' then excluded.owner else st.owner end,
      active = true, hub_mv = greatest(excluded.hub_mv, st.hub_mv), last_sign_in_at = coalesce(excluded.last_sign_in_at, st.last_sign_in_at);
  end if;
$n$);
-- a revoke with a moment (a new authenticator) ends the sessions from before it only
select pg_temp.patch_fn('app.staff_revoke(jsonb)'::regprocedure, $o$(sid, staff_id, reason) values ('staff:' || (p ->> 'staff_id'), (p ->> 'staff_id')::uuid, 'hub')
    on conflict (sid) do update set revoked_at = now();$o$, $n$as r (sid, staff_id, reason, revoked_at) values ('staff:' || (p ->> 'staff_id'), (p ->> 'staff_id')::uuid, 'hub', least((p ->> 'before')::timestamptz, now()))
    on conflict (sid) do update set revoked_at = greatest(r.revoked_at, excluded.revoked_at);$n$);

update app.schema_marker set version = 278, applied_at = now();
