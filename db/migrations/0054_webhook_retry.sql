-- Audit finding 14 (docs/security/audit-2026-11.md): the payment webhook recorded an event as seen before applying it,
-- so a failure part way dropped the event for good. Now an event is claimed first, marked done only once every change
-- is applied, and released when applying fails, so the provider's retry applies it again. A delivery that arrives while
-- another copy is being applied waits (the claim lasts two minutes) and is answered non-2xx, so it is retried too.
-- Every change an event makes is keyed by the provider's own id (intent, refund, dispute, account, transfer), so
-- applying an event a second time leaves the same result.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.payment_event
  add column claimed_at timestamptz,
  add column done_at    timestamptz,
  add column attempts   integer not null default 1 check (attempts > 0);
-- every event seen before this change was treated as applied
update app.payment_event set done_at = received_at where done_at is null;
create index payment_event_open on app.payment_event (received_at) where done_at is null;

-- 'apply' (this delivery applies the event), 'done' (already applied: answer 2xx) or 'busy' (another delivery holds it)
create function app.payment_event_claim(p_id text, p_type text) returns text
language plpgsql security definer set search_path = '' as $$
declare r app.payment_event;
begin
  if coalesce(p_id, '') = '' or length(p_id) > 255 then raise exception 'An event needs an id.' using errcode = '22023'; end if;
  insert into app.payment_event (id, type, claimed_at) values (p_id, left(coalesce(p_type, ''), 100), now()) on conflict (id) do nothing;
  if found then return 'apply'; end if;
  select * into r from app.payment_event where id = p_id for update;
  if r.done_at is not null then return 'done'; end if;
  if r.claimed_at is not null and r.claimed_at > now() - interval '2 minutes' then return 'busy'; end if;
  update app.payment_event set claimed_at = now(), attempts = attempts + 1 where id = p_id;
  return 'apply';
end $$;

create function app.payment_event_done(p_id text) returns void
language sql security definer set search_path = '' as $$
  update app.payment_event set done_at = now(), claimed_at = null where id = p_id and done_at is null $$;

create function app.payment_event_release(p_id text) returns void
language sql security definer set search_path = '' as $$
  update app.payment_event set claimed_at = null where id = p_id and done_at is null $$;

-- the old one-step call stays for anything still on it, and now records the event as applied
create or replace function app.payment_event_once(p_id text, p_type text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if coalesce(p_id, '') = '' then raise exception 'An event needs an id.' using errcode = '22023'; end if;
  insert into app.payment_event (id, type, done_at) values (p_id, coalesce(p_type, ''), now());
  return true;
exception when unique_violation then return false;
end $$;

revoke all on function app.payment_event_claim(text, text), app.payment_event_done(text), app.payment_event_release(text) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'kit_payment_event_once' then return to_jsonb(app.payment_event_once(p ->> 'p_id', p ->> 'p_type'));$old$,
  $new$    when 'kit_payment_event_once' then return to_jsonb(app.payment_event_once(p ->> 'p_id', p ->> 'p_type'));
    when 'kit_payment_event_claim' then return to_jsonb(app.payment_event_claim(p ->> 'p_id', p ->> 'p_type'));
    when 'kit_payment_event_done' then perform app.payment_event_done(p ->> 'p_id'); return '{}'::jsonb;
    when 'kit_payment_event_release' then perform app.payment_event_release(p ->> 'p_id'); return '{}'::jsonb;$new$);

update app.schema_marker set version = 54, applied_at = now();
