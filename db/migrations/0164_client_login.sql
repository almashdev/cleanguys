-- 0164 A client signs in with our own one-use link or code (REQ-114). The sign-in service has no mail account, so its links were
-- never sent. The site makes the link (the app: a code), our own email carries it, and once it is used the server opens the
-- session at the sign-in service (src/server/almash-login.ts openClientSession). As with app.sub_login only the SHA-256 is kept.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table app.client_login (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  email        text not null check (email = lower(email)),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  used_at      timestamptz
);
create index client_login_expires on app.client_login (expires_at);
alter table app.client_login enable row level security;
revoke all on app.client_login from public, anon, authenticated, service_role;

-- p: email, token_sha256, rate_key, and link (the website) or subject, html, text (the app's code). Anybody may ask for any address,
-- so three limits stand: 10 an hour for one caller, 5 for one address (the same quiet answer), 300 for the whole site.
create function app.client_login_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_email text := lower(nullif(btrim(p ->> 'email'), ''));
begin
  if v_email is null or length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'That email address does not look right.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' or coalesce(nullif(p ->> 'link', ''), nullif(p ->> 'html', '')) is null then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'rate_key', '') is not null and not app.rate_limit('client_login:' || (p ->> 'rate_key'), 10, interval '1 hour') then
    raise exception 'You asked for a sign-in email a few times. Wait a little and try again.' using errcode = 'P0001';
  end if;
  if not app.rate_limit('client_login_email:' || v_email, 5, interval '1 hour') then return jsonb_build_object('ok', true); end if;
  if not app.rate_limit('client_login_all', 300, interval '1 hour') then raise exception 'Sign-in is very busy right now. Try again in a while, or call us.' using errcode = 'P0001'; end if;
  delete from app.client_login where expires_at < now() - interval '1 day';
  insert into app.client_login (token_sha256, email, expires_at) values (p ->> 'token_sha256', v_email, now() + make_interval(mins => app.setting_int('sub_login_minutes', 15)));
  if nullif(p ->> 'link', '') is not null then
    perform app.notify('account_sign_in_link', v_email, jsonb_build_object('link', p ->> 'link'), 'client_login:' || (p ->> 'token_sha256'));
  else
    insert into app.notification_outbox (to_address, subject, html, body_text, category)
    values (v_email, left(coalesce(p ->> 'subject', 'Your CleanGuys sign-in code'), 200), p ->> 'html', coalesce(p ->> 'text', ''), 'account');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- The address a link or code was sent to, once. The caller opens the session for that address and no other.
create function app.client_login_finish(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_email text;
begin
  update app.client_login set used_at = now() where token_sha256 = p ->> 'token_sha256' and used_at is null and expires_at > now() returning email into v_email;
  if not found then raise exception 'This sign-in link has been used or has expired. Ask for a new one.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'email', v_email);
end $$;
revoke all on function app.client_login_begin(jsonb), app.client_login_finish(jsonb) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'sub_login_begin' then return app.sub_login_begin(p);$old$,
  $new$    when 'sub_login_begin' then return app.sub_login_begin(p);
    when 'client_login_begin' then return app.client_login_begin(p);
    when 'client_login_finish' then return app.client_login_finish(p);$new$);

-- "Delete my account" takes the waiting links too, before the sign-in itself goes (0145 has the same line for phones)
select pg_temp.patch_fn('app.client_delete(jsonb)'::regprocedure, $old$  delete from app.glance_phone where who = 'client:' || v_email;$old$,
  $new$  delete from app.client_login where email = v_email;
  delete from app.glance_phone where who = 'client:' || v_email;$new$);

update app.schema_marker set version = 164, applied_at = now();
