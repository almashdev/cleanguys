-- 0080 Native app phone check on the kit (REQ-094). The device checks moved from our own code to @almash/kit/attest
-- (kit-v0.26.2). Four changes:
-- 1. The kit's storage, applied from its template sql/attest.sql.tmpl as written: app.attest_key (an attested iPhone
--    key, its public key and counter) and app.attest_seen (challenge ids already used, so a challenge works once). The
--    template grants its functions to the service role; here they are revoked again and reached through public.server
--    like every other function (the pinned list in db/tests/02_security.sql stays as it is).
-- 2. app.app_attest_failure: each failed check by route, platform and the kit's code (no person, no body, no address),
--    kept 30 days, so the log-only weeks show what enforcing would refuse.
-- 3. Setting `app_attest_mode` (log or enforce, default log): log records a failure and lets the form go on; enforce
--    refuses it. `app_attest_required` (0079) still turns the check off entirely. `app_attest_policy` answers both.
-- 4. public.server gains attest_key_get, attest_key_put, attest_key_bump, attest_seen and app_attest_log.
-- 5. The definer functions of 0078 and 0079 get a search_path ending in pg_temp (db/tests/30_definer_search_path.sql);
--    their bodies name every object with its schema, so nothing else changes.

-- ---------------------------------------------------------------- the kit template sql/attest.sql.tmpl (kit-v0.26.2)
create table app.attest_key (
  key_id       text primary key,
  public_key   text not null,
  counter      bigint not null default 0 check (counter >= 0),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
create table app.attest_seen (
  id         text primary key,
  expires_at timestamptz not null
);
create index attest_seen_expires on app.attest_seen (expires_at);
alter table app.attest_key enable row level security;
alter table app.attest_seen enable row level security;
revoke all on app.attest_key, app.attest_seen from public, anon, authenticated, service_role;

create function app.attest_key_get(p_key_id text) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('public_key', public_key, 'counter', counter) from app.attest_key where key_id = p_key_id
$$;
create function app.attest_key_put(p jsonb) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  insert into app.attest_key (key_id, public_key) values (p ->> 'key_id', p ->> 'public_key') on conflict (key_id) do nothing
$$;
create function app.attest_key_bump(p jsonb) returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.attest_key set counter = (p ->> 'counter')::bigint, last_used_at = now()
   where key_id = p ->> 'key_id' and counter < (p ->> 'counter')::bigint;
  return found;
end $$;
create function app.attest_seen(p_id text) returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  delete from app.attest_seen where expires_at < now();
  insert into app.attest_seen (id, expires_at) values (p_id, now() + interval '1 hour') on conflict do nothing;
  return found;
end $$;
revoke all on function app.attest_key_get(text), app.attest_key_put(jsonb), app.attest_key_bump(jsonb), app.attest_seen(text) from public, anon, authenticated;
grant execute on function app.attest_key_get(text), app.attest_key_put(jsonb), app.attest_key_bump(jsonb), app.attest_seen(text) to service_role;
-- ---------------------------------------------------------------- end of the template

-- reached through public.server only, like every other function here
revoke all on function app.attest_key_get(text), app.attest_key_put(jsonb), app.attest_key_bump(jsonb), app.attest_seen(text) from service_role;

create table app.app_attest_failure (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  route    text not null check (length(route) between 1 and 80),
  platform text not null check (platform in ('ios', 'android', 'none')),
  code     text not null check (code ~ '^[a-z_]{1,40}$')
);
create index app_attest_failure_at on app.app_attest_failure (at);
alter table app.app_attest_failure enable row level security;
revoke all on app.app_attest_failure from public, anon, authenticated, service_role;

create function app.app_attest_log(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  delete from app.app_attest_failure where at < now() - interval '30 days';
  insert into app.app_attest_failure (route, platform, code)
    values (left(coalesce(nullif(p ->> 'route', ''), '?'), 80), case when p ->> 'platform' in ('ios', 'android') then p ->> 'platform' else 'none' end,
            case when coalesce(p ->> 'code', '') ~ '^[a-z_]{1,40}$' then p ->> 'code' else 'other' end);
  return '{}'::jsonb;
end $$;
revoke all on function app.app_attest_log(jsonb) from public, anon, authenticated, service_role;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('app_attest_mode', '"log"', 'security', 'Phone check: log or enforce', 'log: a failed phone check is recorded and the form still goes through. enforce: a failed check is refused. Keep log until the check has passed on real iPhones and Android phones from the stores, then set enforce. Any other word counts as enforce.', false)
on conflict (key) do nothing;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
-- any value but log is enforce (fail closed)
select pg_temp.patch_fn('app.app_attest_policy(jsonb)'::regprocedure,
  $old$jsonb_build_object('required', app.setting_bool('app_attest_required', true))$old$,
  $new$jsonb_build_object('required', app.setting_bool('app_attest_required', true), 'mode', case when app.setting_text('app_attest_mode', 'enforce') = 'log' then 'log' else 'enforce' end)$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'app_attest_policy' then return app.app_attest_policy(p);$old$,
  $new$    when 'app_attest_policy' then return app.app_attest_policy(p);
    when 'app_attest_log' then return app.app_attest_log(p);
    when 'attest_key_get' then return app.attest_key_get(p ->> 'p_key_id');
    when 'attest_key_put' then perform app.attest_key_put(p -> 'p'); return '{}'::jsonb;
    when 'attest_key_bump' then return to_jsonb(app.attest_key_bump(p -> 'p'));
    when 'attest_seen' then return to_jsonb(app.attest_seen(p ->> 'p_id'));$new$);

alter function app.app_attest_policy(jsonb) set search_path = pg_catalog, pg_temp;
alter function app.staff_app_session_start(jsonb) set search_path = pg_catalog, pg_temp;
alter function app.staff_app_session_checked(jsonb) set search_path = pg_catalog, pg_temp;
alter function app.staff_app_session_end(jsonb) set search_path = pg_catalog, pg_temp;
alter function app.staff_app_session_state(jsonb) set search_path = pg_catalog, pg_temp;

update app.schema_marker set version = 80, applied_at = now();
