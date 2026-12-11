-- 0078 Staff sign-in in the native app (REQ-094). The app has no cookie: after the hub sign-in with its second step, the
-- server gives the phone an opaque token of 32 random bytes and keeps only its SHA-256 here, with the hub session id
-- (sid), the second-step facts (aal, sfa, mv) and an expiry. Every app request reads the row: an expired token, a
-- revoked hub session, a person revoked since the sign-in or a person no longer active ends it at once (the row is
-- deleted). A suspended person keeps the row so the restore request still works, and the door refuses everything else,
-- the same as on the website. The lifetime is a setting with the website's 12 hours as the default.
create table app.staff_app_session (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  staff_id     uuid not null references app.staff (id) on delete cascade,
  sid          text not null check (length(sid) between 1 and 200),
  aal          text not null check (aal = 'aal2'),
  sfa          bigint not null,
  mv           integer not null,
  device       text check (length(device) <= 80),
  checked_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  created_at   timestamptz not null default now()
);
create index staff_app_session_staff on app.staff_app_session (staff_id);
create index staff_app_session_expires on app.staff_app_session (expires_at);
alter table app.staff_app_session enable row level security;
revoke all on app.staff_app_session from public, anon, authenticated, service_role;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('staff_app_session_hours', '12', 'staff', 'Staff app sign-in lasts (hours)', 'Then the person signs in again with the second step. The website uses 12 hours.', false);

-- a sign-in the site has verified (assertion checked, role mapped, person synced): keep the token's hash
create function app.staff_app_session_start(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_hours integer := least(greatest(app.setting_int('staff_app_session_hours', 12), 1), 720); s app.staff; v_exp timestamptz;
begin
  if coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' or coalesce(p ->> 'sid', '') = '' or coalesce(p ->> 'staff_id', '') !~ '^[0-9a-f-]{36}$' then
    raise exception 'That sign-in could not be confirmed. Start again.' using errcode = '22023';
  end if;
  if p ->> 'aal' is distinct from 'aal2' then
    raise exception 'Staff sign-in needs your second step. Turn it on in Almash, then sign in again.' using errcode = '42501';
  end if;
  select * into s from app.staff where id = (p ->> 'staff_id')::uuid;
  if s.id is null or not s.active then raise exception 'Your Almash account has no CleanGuys role yet. Ask an Admin to add you.' using errcode = '42501'; end if;
  delete from app.staff_app_session where expires_at <= now();
  -- at most 5 phones per person: the oldest sign-in ends
  delete from app.staff_app_session where token_sha256 in (select token_sha256 from app.staff_app_session where staff_id = s.id order by created_at desc offset 4);
  v_exp := now() + make_interval(hours => v_hours);
  insert into app.staff_app_session (token_sha256, staff_id, sid, aal, sfa, mv, device, expires_at)
    values (p ->> 'token_sha256', s.id, p ->> 'sid', 'aal2', coalesce((p ->> 'sfa')::bigint, 0), coalesce((p ->> 'mv')::integer, 0), left(nullif(btrim(coalesce(p ->> 'device', '')), ''), 80), v_exp);
  insert into app.audit_log (actor, action, subject, detail) values (s.id::text, 'staff_app_sign_in', s.id::text, jsonb_build_object('device', left(nullif(btrim(coalesce(p ->> 'device', '')), ''), 80)));
  return jsonb_build_object('expires_at', v_exp, 'hours', v_hours, 'role', s.role, 'name', s.name);
end $$;

-- each app request: the person behind a token, or null when the token is unknown, expired, revoked or the person left
create function app.staff_app_session_state(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a app.staff_app_session; s app.staff;
begin
  select * into a from app.staff_app_session where token_sha256 = p ->> 'token_sha256';
  if a.token_sha256 is null then return null; end if;
  select * into s from app.staff where id = a.staff_id;
  if a.expires_at <= now() or s.id is null or not s.active
     or exists (select 1 from app.revoked_sessions r where r.sid = a.sid or (r.sid = 'staff:' || a.staff_id::text and r.revoked_at >= a.created_at)) then
    delete from app.staff_app_session where token_sha256 = a.token_sha256;
    return null;
  end if;
  if s.suspended_at is null and (s.last_seen_at is null or s.last_seen_at < now() - interval '5 minutes') then
    update app.staff set last_seen_at = now() where id = s.id;
  end if;
  return jsonb_build_object('staff_id', s.id, 'sid', a.sid, 'aal', a.aal, 'role', s.role, 'name', s.name, 'sfa', a.sfa, 'mv', a.mv,
    'checked_at', floor(extract(epoch from a.checked_at))::bigint, 'expires_at', floor(extract(epoch from a.expires_at))::bigint, 'suspended', s.suspended_at is not null);
end $$;

-- the 5 minute hub check passed: remember when, and the hub's latest second-step time
create function app.staff_app_session_checked(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update app.staff_app_session set checked_at = now(), sfa = coalesce((p ->> 'sfa')::bigint, sfa), mv = coalesce((p ->> 'mv')::integer, mv)
   where token_sha256 = p ->> 'token_sha256' and expires_at > now();
  return jsonb_build_object('ok', found);
end $$;

-- sign out on the phone: the token ends and its hub session is revoked, as the website's sign-out does
create function app.staff_app_session_end(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a app.staff_app_session;
begin
  delete from app.staff_app_session where token_sha256 = p ->> 'token_sha256' returning * into a;
  if a.token_sha256 is not null then
    insert into app.revoked_sessions (sid, staff_id, reason) values (a.sid, a.staff_id, 'app sign-out') on conflict (sid) do nothing;
  end if;
  return jsonb_build_object('ok', a.token_sha256 is not null);
end $$;
revoke all on function app.staff_app_session_start(jsonb), app.staff_app_session_state(jsonb), app.staff_app_session_checked(jsonb), app.staff_app_session_end(jsonb) from public, anon, authenticated, service_role;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'session_state' then return app.session_state(p);$old$,
  $new$    when 'session_state' then return app.session_state(p);
    when 'staff_app_session_start' then return app.staff_app_session_start(p);
    when 'staff_app_session_state' then return app.staff_app_session_state(p);
    when 'staff_app_session_checked' then return app.staff_app_session_checked(p);
    when 'staff_app_session_end' then return app.staff_app_session_end(p);$new$);

update app.schema_marker set version = 78, applied_at = now();
