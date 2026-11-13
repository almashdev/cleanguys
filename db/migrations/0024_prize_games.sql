-- prize_games: the lead-capture prize games (owner rule: every business copies CarmaCars' games). A visitor plays one
-- of eleven games; the database has already drawn the prize, the game only shows it. To get the code the visitor gives
-- a first name and an email (mobile optional): that is a lead with a follow-up To-do, and the code is emailed in the
-- CleanGuys brand. The code comes off the first clean (applied by staff on the quote; R2 applies it on the quote page).
-- from CarmaCars 0069_discount_games, 0081 (timing, prize table, card pack), 0100 (eleven games, never the same twice
-- in a row), 0170 (saved claim), 0171 (another go), 0172 (again after a claim), 0176 (play again keeps the better
-- prize), 0353 (every visit). Booking nouns became quote nouns; the prize is a discount on the first clean.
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

insert into app.settings (key, value, section, label, hint, is_public) values
  ('game_on', 'true', 'games', 'Prize games on', 'Off hides the games on the whole site at once.', false),
  ('game_first_pages', '2', 'games', 'First game after this many pages', 'Any page of the visit. 0 leaves this rule out.', false),
  ('game_first_seconds', '30', 'games', 'Or after this many seconds', '0 leaves this rule out.', false),
  ('game_exit', 'true', 'games', 'Also when a computer visitor moves to leave', null, false),
  ('game_reshow_pages', '3', 'games', 'After a close: again after this many pages', '0 leaves this rule out.', false),
  ('game_reshow_seconds', '120', 'games', 'After a close: or after this many seconds', '0 leaves this rule out.', false),
  ('game_max_per_visit', '1', 'games', 'Most games in one visit', null, false),
  ('game_max_per_day', '0', 'games', 'Most games in one day in one browser', '0 means no daily limit.', false),
  ('game_visit_gap_minutes', '30', 'games', 'Minutes away that start a new visit', null, false),
  ('game_code_days', '30', 'games', 'Days a code stays good', null, false),
  ('game_saved_days', '14', 'games', 'Days a prize won and not claimed is kept', null, false),
  ('game_again_after_claim_days', '1', 'games', 'Days after a claim before the games come back', '0 means one code per person ever.', false),
  ('game_saved_again_days', '1', 'games', 'Play again on a saved prize: once in this many days', null, false),
  ('game_plays_per_day', '8', 'games', 'Most plays one browser may start in a day', 'Stops scripted plays.', false),
  ('game_kinds', '["wheel","scratch","blackjack","cups","plinko","pack","coin","dice","slots","drop","mystery"]', 'games', 'Games on', 'Any of: wheel, scratch, blackjack, cups, plinko, pack, coin, dice, slots, drop, mystery.', false),
  ('game_average_job_cents', '25000', 'games', 'Average first job (cents)', 'Compares a percentage prize with an amount prize when play again keeps the better one.', false),
  ('game_terms', '"One code per person, good on your first CleanGuys job in our service area. Not with other offers. Chances differ by prize."', 'games', 'Prize terms (short)', 'Shown under every game.', false);

create table app.game_prize (
  key          text primary key check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  label        text not null check (length(label) between 2 and 40),
  short        text not null check (length(short) between 1 and 8),
  percent_bps  integer check (percent_bps between 1 and 5000),
  amount_cents integer check (amount_cents between 1 and 100000),
  replay       boolean not null default false,
  rare         boolean not null default false,
  weight       integer not null default 0 check (weight between 0 and 1000),
  active       boolean not null default true,
  sort         integer not null default 0,
  check (replay or (percent_bps is null) <> (amount_cents is null))
);
insert into app.game_prize (key, label, short, percent_bps, amount_cents, replay, rare, weight, sort) values
  ('pct5', '5% off', '5%', 500, null, false, false, 40, 1),
  ('pct10', '10% off', '10%', 1000, null, false, false, 28, 2),
  ('amt25', '$25 off', '$25', null, 2500, false, false, 15, 3),
  ('pct15', '15% off', '15%', 1500, null, false, false, 8, 4),
  ('again', 'another go', 'AGAIN', null, null, true, false, 5, 5),
  ('amt50', '$50 off', '$50', null, 5000, false, true, 4, 6);

create table app.game_play (
  id            uuid primary key default gen_random_uuid(),
  token         text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  visitor       uuid not null,
  session       uuid,
  game          text not null,
  prize_key     text not null references app.game_prize (key) on update cascade,
  revealed_at   timestamptz,
  closed_at     timestamptz,
  closed_reason text check (closed_reason in ('replayed', 'kept_other', 'claimed')),
  again_of      uuid references app.game_play (id) on delete set null,
  replay_of     uuid references app.game_play (id) on delete set null,
  path          text,
  device        text,
  created_at    timestamptz not null default now()
);
create index game_play_visitor on app.game_play (visitor, created_at desc);
create index game_play_prize on app.game_play (prize_key);
create index game_play_again_of on app.game_play (again_of);
create index game_play_replay_of on app.game_play (replay_of);

create table app.game_claim (
  id         uuid primary key default gen_random_uuid(),
  play_id    uuid not null unique references app.game_play (id) on delete cascade,
  code       text not null unique,
  first_name text not null,
  email      text not null,
  phone      text,
  visitor    uuid not null,
  lead_id    uuid references app.lead (id) on delete set null,
  prize_key  text not null references app.game_prize (key) on update cascade,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index game_claim_email on app.game_claim (lower(email), created_at desc);
create index game_claim_visitor on app.game_claim (visitor, created_at desc);
create index game_claim_lead on app.game_claim (lead_id);
create index game_claim_prize on app.game_claim (prize_key);

do $$
declare t text;
begin
  foreach t in array array['game_prize', 'game_play', 'game_claim'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('client_game_code', 'client', 'transactional', 'Your prize code', 'A visitor claims the code of a prize game.'),
  ('client_game_code_reminder', 'client', 'marketing', 'Your prize code ends soon', 'Three days before an unused prize code ends.');

-- The browser's settings (the names GameGate reads).
create function app.game_cfg() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'on', app.setting_bool('game_on', true) and exists (select 1 from app.game_prize where active and not replay and weight > 0),
    'car_pages', app.setting_int('game_first_pages', 2), 'seconds', app.setting_int('game_first_seconds', 30), 'exit', app.setting_bool('game_exit', true),
    'reshow_pages', app.setting_int('game_reshow_pages', 3), 'reshow_seconds', app.setting_int('game_reshow_seconds', 120),
    'per_visit', greatest(1, app.setting_int('game_max_per_visit', 1)), 'per_day', nullif(app.setting_int('game_max_per_day', 0), 0),
    'booking', false, 'visit_gap', greatest(5, app.setting_int('game_visit_gap_minutes', 30)))
$$;

create function app.game_kinds_on() returns text[] language sql stable security definer set search_path = '' as $$
  -- a list, or the same names typed in Settings as one line with commas
  select coalesce(array_agg(k), array['wheel'])
    from (select btrim(x) k from unnest(case when jsonb_typeof(app.setting('game_kinds')) = 'array'
                                             then array(select jsonb_array_elements_text(app.setting('game_kinds')))
                                             else string_to_array(coalesce(app.setting('game_kinds') #>> '{}', ''), ',') end) x) n
   where k in ('wheel', 'scratch', 'blackjack', 'cups', 'plinko', 'pack', 'coin', 'dice', 'slots', 'drop', 'mystery')
$$;

-- The next game: one not shown in this round, never the last one shown (one visitor never gets the same game twice in a row).
create function app.game_next_kind(p_seen text[], p_last text) returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_on text[] := app.game_kinds_on();
  v_left text[];
  v_fresh text[];
begin
  select coalesce(array_agg(k), '{}') into v_left from unnest(v_on) k where not (k = any (coalesce(p_seen, '{}')));
  if cardinality(v_left) = 0 then v_left := v_on; end if;
  select coalesce(array_agg(k), '{}') into v_fresh from unnest(v_left) k where k is distinct from p_last;
  if cardinality(v_fresh) > 0 then v_left := v_fresh; end if;
  return v_left[1 + floor(random() * cardinality(v_left))::integer];
end $$;

-- One prize by weight. p_no_replay: a second game (or play again) never draws another go.
create function app.game_draw(p_no_replay boolean) returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_total integer;
  v_x double precision;
  r record;
begin
  select sum(weight) into v_total from app.game_prize where active and weight > 0 and not (p_no_replay and replay);
  if coalesce(v_total, 0) = 0 then return null; end if;
  v_x := random() * v_total;
  for r in select key, weight from app.game_prize where active and weight > 0 and not (p_no_replay and replay) order by sort, key loop
    v_x := v_x - r.weight;
    if v_x < 0 then return r.key; end if;
  end loop;
  return r.key;
end $$;

-- What a prize is worth in cents on the average first job, to keep the better of two.
create function app.game_prize_value(p_key text) returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(amount_cents, round(coalesce(percent_bps, 0)::numeric * app.setting_int('game_average_job_cents', 25000) / 10000)::integer)
    from app.game_prize where key = p_key
$$;

create function app.game_prize_words(p_key text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('key', key, 'short', short, 'label', label, 'replay', replay, 'rare', rare, 'min_days', null) from app.game_prize where key = p_key
$$;

create function app.game_play_json(g app.game_play, p_extra jsonb default '{}'::jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ok', true, 'token', g.token, 'game', g.game, 'prize', app.game_prize_words(g.prize_key),
    'prizes', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'short', short, 'label', label, 'replay', replay) order by weight desc, sort), '[]'::jsonb)
                 from app.game_prize where active and weight > 0),
    'terms', app.setting_text('game_terms'), 'consent', '', 'revealed', g.revealed_at is not null, 'second', g.replay_of is not null) || p_extra
$$;

-- Start a play, or hand back the one this browser already has. Called by the server only.
create function app.game_start(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_vid uuid;
  v_seen text[];
  v_last text;
  v_claim timestamptz;
  v_wait integer := app.setting_int('game_again_after_claim_days', 1);
  o app.game_play;
  g app.game_play;
  v_key text;
  v_again_ok boolean;
begin
  if not (app.game_cfg() ->> 'on')::boolean then return jsonb_build_object('ok', false, 'reason', 'off'); end if;
  if coalesce((p ->> 'signed_in')::boolean, false) then return jsonb_build_object('ok', false, 'reason', 'signed_in'); end if;
  if coalesce(p ->> 'vid', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('ok', false, 'reason', 'bad ids'); end if;
  v_vid := (p ->> 'vid')::uuid;
  -- a claim: no game until the wait after it ends (0 days: one code ever)
  select max(created_at) into v_claim from app.game_claim where visitor = v_vid;
  if v_claim is not null and (v_wait = 0 or v_claim > now() - make_interval(days => v_wait)) then
    return jsonb_build_object('ok', false, 'reason', 'claimed', 'again_after', case when v_wait > 0 then v_claim + make_interval(days => v_wait) end);
  end if;
  select coalesce(array_agg(x), '{}') into v_seen from jsonb_array_elements_text(coalesce(p -> 'seen', '[]'::jsonb)) x where x ~ '^[a-z]{3,12}$';
  select game into v_last from app.game_play where visitor = v_vid order by created_at desc limit 1;

  -- Play again on a saved prize: a new game, the better of the two prizes is kept, the other closed
  if nullif(p ->> 'again_of', '') is not null then
    select * into o from app.game_play where token = p ->> 'again_of' and visitor = v_vid and closed_at is null and revealed_at is not null;
    if not found or (select replay from app.game_prize where key = o.prize_key) then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
    if exists (select 1 from app.game_play where visitor = v_vid and again_of is not null and created_at > now() - make_interval(days => greatest(1, app.setting_int('game_saved_again_days', 1)))) then
      return jsonb_build_object('ok', false, 'reason', 'again_limited');
    end if;
    if not app.rate_limit('game:' || v_vid::text, app.setting_int('game_plays_per_day', 8), interval '1 day') then return jsonb_build_object('ok', false, 'reason', 'limited'); end if;
    v_key := app.game_draw(true);
    insert into app.game_play (visitor, session, game, prize_key, again_of, path, device)
    values (v_vid, nullif(p ->> 'sid', '')::uuid, app.game_next_kind(v_seen, v_last), v_key, o.id, left(p ->> 'path', 300), left(p ->> 'device', 10)) returning * into g;
    if app.game_prize_value(g.prize_key) > app.game_prize_value(o.prize_key) then
      update app.game_play set closed_at = now(), closed_reason = 'kept_other' where id = o.id;
      return app.game_play_json(g, jsonb_build_object('keep', jsonb_build_object('from', 'new', 'token', g.token, 'prize', app.game_prize_words(g.prize_key), 'other', (select label from app.game_prize where key = o.prize_key))));
    end if;
    update app.game_play set closed_at = now(), closed_reason = 'kept_other' where id = g.id;
    return app.game_play_json(g, jsonb_build_object('keep', jsonb_build_object('from', 'saved', 'token', o.token, 'prize', app.game_prize_words(o.prize_key), 'other', (select label from app.game_prize where key = g.prize_key))));
  end if;

  -- another go: the second game, drawn from the prizes that are a discount
  if nullif(p ->> 'replay_of', '') is not null then
    select * into o from app.game_play where token = p ->> 'replay_of' and visitor = v_vid and closed_at is null;
    if not found or not (select replay from app.game_prize where key = o.prize_key) then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
    update app.game_play set closed_at = now(), closed_reason = 'replayed', revealed_at = coalesce(revealed_at, now()) where id = o.id;
    insert into app.game_play (visitor, session, game, prize_key, replay_of, path, device)
    values (v_vid, nullif(p ->> 'sid', '')::uuid, app.game_next_kind(v_seen, o.game), app.game_draw(true), o.id, left(p ->> 'path', 300), left(p ->> 'device', 10)) returning * into g;
    return app.game_play_json(g);
  end if;

  -- the play this browser already has (kept for the saved days): a revealed one is a saved prize, never a new win
  select * into o from app.game_play
   where visitor = v_vid and closed_at is null and created_at > now() - make_interval(days => app.setting_int('game_saved_days', 14))
   order by created_at desc limit 1;
  if found then
    v_again_ok := not exists (select 1 from app.game_play where visitor = v_vid and again_of is not null
                               and created_at > now() - make_interval(days => greatest(1, app.setting_int('game_saved_again_days', 1))));
    return app.game_play_json(o, case when o.revealed_at is not null then jsonb_build_object('saved', true, 'again', jsonb_build_object('ok', v_again_ok)) else '{}'::jsonb end);
  end if;

  if not app.rate_limit('game:' || v_vid::text, app.setting_int('game_plays_per_day', 8), interval '1 day') then return jsonb_build_object('ok', false, 'reason', 'limited'); end if;
  v_key := app.game_draw(false);
  if v_key is null then return jsonb_build_object('ok', false, 'reason', 'off'); end if;
  insert into app.game_play (visitor, session, game, prize_key, path, device)
  values (v_vid, nullif(p ->> 'sid', '')::uuid, app.game_next_kind(v_seen, v_last), v_key, left(p ->> 'path', 300), left(p ->> 'device', 10)) returning * into g;
  return app.game_play_json(g);
end $$;

create function app.game_reveal(p jsonb) returns jsonb language sql security definer set search_path = '' as $$
  with u as (update app.game_play set revealed_at = coalesce(revealed_at, now()) where token = p ->> 'token' and closed_at is null returning 1)
  select jsonb_build_object('ok', exists (select 1 from u))
$$;

-- The claim: a lead, a follow-up To-do, the code by email (and a reminder three days before it ends).
create function app.game_claim(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  g app.game_play;
  z app.game_prize;
  v_first text := nullif(left(btrim(coalesce(p ->> 'first_name', '')), 60), '');
  v_email text := lower(nullif(btrim(coalesce(p ->> 'email', '')), ''));
  v_digits text := regexp_replace(coalesce(p ->> 'phone', ''), '\D', '', 'g');
  v_phone text;
  v_wait integer := app.setting_int('game_again_after_claim_days', 1);
  v_used timestamptz;
  v_code text;
  v_lead uuid;
  v_claim app.game_claim;
  v_expires timestamptz := now() + make_interval(days => greatest(1, app.setting_int('game_code_days', 30)));
begin
  select * into g from app.game_play where token = p ->> 'token';
  if not found or g.closed_at is not null then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'message', 'This game has ended. Reload the page.');
  end if;
  select * into z from app.game_prize where key = g.prize_key;
  if z.replay then return jsonb_build_object('ok', false, 'error', 'not_found', 'message', 'This prize is another go: play again to get a code.'); end if;
  if v_first is null then return jsonb_build_object('ok', false, 'error', 'first_name', 'message', 'Enter your first name.'); end if;
  if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then
    return jsonb_build_object('ok', false, 'error', 'email', 'message', 'Enter an email address like name@example.com.');
  end if;
  if v_digits <> '' then
    v_phone := case when length(v_digits) = 10 then '+1' || v_digits
                    when length(v_digits) = 11 and v_digits like '1%' then '+' || v_digits
                    when btrim(p ->> 'phone') like '+%' and length(v_digits) between 8 and 15 then '+' || v_digits end;
    if v_phone is null then return jsonb_build_object('ok', false, 'error', 'phone', 'message', 'Enter a mobile number with area code, or leave it empty.'); end if;
  end if;
  select max(created_at) into v_used from app.game_claim where lower(email) = v_email;
  if v_used is not null and (v_wait = 0 or v_used > now() - make_interval(days => v_wait)) then
    return jsonb_build_object('ok', false, 'error', 'email_used', 'message', 'This email already has a prize code. Check your inbox for it.',
      'again_after', case when v_wait > 0 then v_used + make_interval(days => v_wait) end);
  end if;
  if nullif(p ->> 'rate_key', '') is not null and not app.rate_limit('game_claim:' || (p ->> 'rate_key'), app.setting_int('visitor_write_per_hour', 10), interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'limited', 'message', 'Several codes were asked for from here in a short time. Call us and we will help.');
  end if;
  loop
    v_code := 'CG' || upper(substr(translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=01OIl', ''), 1, 6));
    exit when length(v_code) = 8 and not exists (select 1 from app.game_claim where code = v_code);
  end loop;
  v_lead := app.lead_upsert(jsonb_build_object('name', v_first, 'email', v_email, 'phone', v_phone, 'source', 'website', 'path', g.path, 'visitor', g.visitor::text,
    'consent_marketing', coalesce((p ->> 'marketing')::boolean, false), 'message', 'Won ' || z.label || ' in the prize game (code ' || v_code || ').'), 'game');
  update app.game_play set revealed_at = coalesce(revealed_at, now()), closed_at = now(), closed_reason = 'claimed' where id = g.id;
  insert into app.game_claim (play_id, code, first_name, email, phone, visitor, lead_id, prize_key, expires_at)
  values (g.id, v_code, v_first, v_email, v_phone, g.visitor, v_lead, z.key, v_expires) returning * into v_claim;
  if not exists (select 1 from app.todo where lead_id = v_lead and kind = 'lead_followup' and done_at is null) then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, lead_id, url)
    values ('Call the prize winner', z.label || ' with code ' || v_code, 2, 'game', 'lead_followup', 'sales',
            now() + make_interval(mins => app.setting_int('quote_followup_minutes', 60)), (now() at time zone 'America/Toronto')::date, v_lead, '/staff/leads/' || v_lead::text);
  end if;
  insert into app.activity (kind, summary, url) values ('lead', 'Prize game: ' || z.label || ' claimed', '/staff/leads/' || v_lead::text);
  perform app.notify('client_game_code', v_email,
    jsonb_build_object('first_name', v_first, 'code', v_code, 'prize', z.label, 'expires', to_char(v_expires at time zone 'America/Toronto', 'FMMonth FMDD, YYYY'),
                       'quote_url', app.setting_text('site_origin') || '/quote?code=' || v_code),
    'client_game_code:' || v_claim.id::text);
  if v_expires - now() > interval '4 days' then
    perform app.notify('client_game_code_reminder', v_email,
      jsonb_build_object('first_name', v_first, 'code', v_code, 'prize', z.label, 'expires', to_char(v_expires at time zone 'America/Toronto', 'FMMonth FMDD, YYYY'),
                         'quote_url', app.setting_text('site_origin') || '/quote?code=' || v_code),
      'client_game_code_reminder:' || v_claim.id::text, v_expires - interval '3 days');
  end if;
  perform app.live_bump(array['leads', 'todos', 'activity']);
  return jsonb_build_object('ok', true, 'code', v_code, 'prize_label', z.label, 'applies_to', 'off your first clean',
    'expires', to_char(v_expires at time zone 'America/Toronto', 'FMMonth FMDD, YYYY'), 'email', v_email,
    'again_after', case when v_wait > 0 then now() + make_interval(days => v_wait) end);
end $$;

-- A code used on a job: no reminder after that.
create function app.game_code_use(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v app.game_claim;
begin
  update app.game_claim set used_at = now() where code = upper(btrim(p ->> 'code')) and used_at is null and expires_at > now() returning * into v;
  if not found then raise exception 'That code is not valid, already used or ended.' using errcode = 'P0001'; end if;
  update app.notification_outbox set status = 'suppressed' where dedupe_key = 'client_game_code_reminder:' || v.id::text and status = 'queued';
  return jsonb_build_object('ok', true, 'code', v.code, 'prize', (select label from app.game_prize where key = v.prize_key));
end $$;

-- Staff: the codes claimed (Sales), and the prize table (Admin).
create function app.game_claims_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'first_name', c.first_name, 'email', c.email, 'phone', c.phone, 'prize', z.label,
           'claimed_at', c.created_at, 'expires_at', c.expires_at, 'used_at', c.used_at, 'lead_id', c.lead_id) order by c.created_at desc), '[]'::jsonb)
    from (select * from app.game_claim order by created_at desc limit least(coalesce((p ->> 'limit')::integer, 200), 500)) c join app.game_prize z on z.key = c.prize_key
$$;
create function app.game_prizes_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('prizes', coalesce((select jsonb_agg(to_jsonb(z) order by z.sort, z.key) from app.game_prize z), '[]'::jsonb),
    'plays_30d', (select count(*) from app.game_play where created_at > now() - interval '30 days'),
    'claims_30d', (select count(*) from app.game_claim where created_at > now() - interval '30 days'))
$$;
create function app.game_prize_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update app.game_prize set
    label = coalesce(nullif(btrim(p ->> 'label'), ''), label), short = coalesce(nullif(btrim(p ->> 'short'), ''), short),
    weight = coalesce((p ->> 'weight')::integer, weight), active = coalesce((p ->> 'active')::boolean, active), rare = coalesce((p ->> 'rare')::boolean, rare)
   where key = p ->> 'key';
  if not found then raise exception 'That prize does not exist.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.game_prize where active and not replay and weight > 0) then
    raise exception 'Keep at least one discount prize on with a chance above 0, or turn the games off in Settings.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Retention: plays never claimed go after 90 days; a claim stays with its lead.
create function app.game_purge() returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from app.game_play g where g.created_at < now() - interval '90 days' and not exists (select 1 from app.game_claim c where c.play_id = g.id);
  get diagnostics n = row_count;
  return n;
end $$;

-- wiring: the server's calls and the staff door
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure,
  $old$    when 'submit_contact' then return app.submit_contact(p);$old$,
  $new$    when 'submit_contact' then return app.submit_contact(p);
    when 'game_cfg' then return app.game_cfg();
    when 'game_start' then return app.game_start(p);
    when 'game_reveal' then return app.game_reveal(p);
    when 'game_claim' then return app.game_claim(p);
    when 'job_game_purge' then return jsonb_build_object('n', app.game_purge());$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $old$    when 'staff_do:lead_claim' then$old$,
  $new$    when 'staff_read:game_claims' then perform app.require_role('sales'); return app.game_claims_list(p);
    when 'staff_do:game_code_use' then perform app.require_role('sales'); return app.game_code_use(p);
    when 'admin_read:game_prizes' then return app.game_prizes_list(p);
    when 'admin_do:game_prize_save' then return app.game_prize_save(p);
    when 'staff_do:lead_claim' then$new$);

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f' and p.proname like 'game\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 24, applied_at = now();
