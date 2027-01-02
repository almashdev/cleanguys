-- 0281 A way into the crew pages of the phone app for the app stores' reviewers (almash REQ-120). See docs/changes/2027-01-02-0281_reviewer_demo.md.
-- An Admin makes a code that ends by itself after 30 days. It opens a made-up company that is not in this database: its jobs are
-- written in src/features/mobile/demo-crew.ts, and what the reviewer presses is kept in `state` of their own sign-in. A demo sign-in
-- is no row of app.sub_session, so every real crew function answers it "Sign in again".
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table app.crew_demo_code (
  id          uuid primary key default gen_random_uuid(),
  code_sha256 text not null unique check (code_sha256 ~ '^[0-9a-f]{64}$'),
  made_by     uuid references app.staff (id) on delete set null,
  made_at     timestamptz not null default now(),
  ends_at     timestamptz not null default now() + interval '30 days',
  stopped_at  timestamptz,
  used_at     timestamptz,
  check (ends_at <= made_at + interval '30 days')
);
create index crew_demo_code_made_by on app.crew_demo_code (made_by);
create table app.crew_demo_session (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  code_id      uuid not null references app.crew_demo_code (id) on delete cascade,
  state        jsonb not null default '{}'::jsonb check (length(state::text) <= 20000),
  started_at   timestamptz not null default now()
);
create index crew_demo_session_code on app.crew_demo_session (code_id, started_at);
alter table app.crew_demo_code enable row level security;
alter table app.crew_demo_session enable row level security;
revoke all on app.crew_demo_code, app.crew_demo_session from public, anon, authenticated, service_role;
comment on table app.crew_demo_code is 'Codes an Admin made for the app stores'' reviewers: each opens the made-up crew company for at most 30 days. Only the SHA-256 is kept.';

-- p: code_sha256, token_sha256, rate_key. A wrong code is an answer, not an error: an error would take back the count of tries.
create function app.crew_demo_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c app.crew_demo_code;
begin
  if coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' or coalesce(p ->> 'rate_key', '') = '' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  if not app.rate_limit('crew_demo:' || (p ->> 'rate_key'), 10, interval '1 hour') or not app.rate_limit('crew_demo_all', 300, interval '1 hour') then
    return jsonb_build_object('ok', false, 'busy', true);
  end if;
  select * into c from app.crew_demo_code where code_sha256 = p ->> 'code_sha256' and stopped_at is null and ends_at > now();
  if not found then return jsonb_build_object('ok', false); end if;
  update app.crew_demo_code set used_at = now() where id = c.id;
  insert into app.crew_demo_session (token_sha256, code_id) values (p ->> 'token_sha256', c.id);
  -- the newest 20 sign-ins of a code stay
  delete from app.crew_demo_session where code_id = c.id and token_sha256 in (select s.token_sha256 from app.crew_demo_session s where s.code_id = c.id order by s.started_at desc, s.token_sha256 offset 20);
  return jsonb_build_object('ok', true, 'days', greatest(1, ceil(extract(epoch from c.ends_at - now()) / 86400)::int));
end $$;

-- p: session, and `state` to keep what was pressed. Answers the state.
create function app.crew_demo_state(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.crew_demo_session;
begin
  select x.* into s from app.crew_demo_session x join app.crew_demo_code c on c.id = x.code_id where x.token_sha256 = p ->> 'session' and c.stopped_at is null and c.ends_at > now();
  if not found then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  if p ? 'state' then
    if jsonb_typeof(p -> 'state') <> 'object' or length((p -> 'state')::text) > 20000 then raise exception 'The made-up company is full. Sign out and sign in again to start over.' using errcode = 'P0001'; end if;
    update app.crew_demo_session set state = p -> 'state' where token_sha256 = s.token_sha256 returning state into s.state;
  end if;
  return s.state;
end $$;
create function app.crew_demo_end(p jsonb) returns jsonb language sql security definer set search_path = pg_catalog, pg_temp as $$
  with d as (delete from app.crew_demo_session where token_sha256 = p ->> 'session' returning 1) select jsonb_build_object('ok', true, 'n', (select count(*) from d)) $$;

-- the Admin's side: the codes that work now, one more, and stop
create function app.crew_demo_codes() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'made_at', c.made_at, 'ends_at', c.ends_at, 'used_at', c.used_at, 'by', s.name) order by c.made_at desc), '[]'::jsonb)
    from app.crew_demo_code c left join app.staff s on s.id = c.made_by where c.stopped_at is null and c.ends_at > now() $$;
create function app.crew_demo_make(p_staff uuid, p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare c app.crew_demo_code;
begin
  perform pg_advisory_xact_lock(hashtext('crew_demo_make'));
  if (select count(*) from app.crew_demo_code where stopped_at is null and ends_at > now()) >= 5 then raise exception 'Five codes work already. Stop one first.' using errcode = 'P0001'; end if;
  insert into app.crew_demo_code (code_sha256, made_by) values (p ->> 'code_sha256', p_staff) returning * into c;
  return jsonb_build_object('ok', true, 'ends_at', c.ends_at);
end $$;
create function app.crew_demo_stop(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  update app.crew_demo_code set stopped_at = now() where id::text = p ->> 'id' and stopped_at is null;
  if not found then raise exception 'That code has ended already.' using errcode = 'P0001'; end if;
  delete from app.crew_demo_session where code_id::text = p ->> 'id';
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.crew_demo_begin(jsonb), app.crew_demo_state(jsonb), app.crew_demo_end(jsonb), app.crew_demo_codes(), app.crew_demo_make(uuid, jsonb), app.crew_demo_stop(jsonb) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'sub_bank' then return app.sub_bank(p);$old$, $new$    when 'crew_demo_begin' then return app.crew_demo_begin(p);
    when 'crew_demo_state' then return app.crew_demo_state(p);
    when 'crew_demo_end' then return app.crew_demo_end(p);
    when 'sub_bank' then return app.sub_bank(p);$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'admin_do:crew_first' then$old$, $new$    when 'admin_read:crew_demo_codes' then return app.crew_demo_codes();
    when 'admin_do:crew_demo_make' then return app.crew_demo_make(p_staff, p);
    when 'admin_do:crew_demo_stop' then return app.crew_demo_stop(p);
    when 'admin_do:crew_first' then$new$);

update app.schema_marker set version = 281, applied_at = now();
