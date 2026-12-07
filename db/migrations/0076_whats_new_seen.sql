-- 0076 REQ-055 (Almash): "What's new" pop-up for staff, once per person and release (from BuyBack 0074, which came from TokenRocket 0055).
-- The database keeps only who has seen which release; the words live in code (src/features/whats-new/notes.ts). The kit whatsnew module draws the pop-up.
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

create table app.staff_release_seen (
  staff_id uuid not null references app.staff (id) on delete cascade,
  release  text not null check (release ~ '^[a-z0-9][a-z0-9_-]{0,31}$'),
  seen_at  timestamptz not null default now(),
  primary key (staff_id, release)
);
alter table app.staff_release_seen enable row level security;
revoke all on app.staff_release_seen from public, anon, authenticated;

create function app.release_seen(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('seen', coalesce((select jsonb_agg(release order by release) from app.staff_release_seen where staff_id = app.actor()), '[]'::jsonb))
$$;
create function app.release_seen_mark(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if coalesce(p ->> 'release', '') !~ '^[a-z0-9][a-z0-9_-]{0,31}$' then raise exception 'That release name is not valid.' using errcode = 'P0001'; end if;
  insert into app.staff_release_seen (staff_id, release) values (app.actor(), p ->> 'release') on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.release_seen(jsonb), app.release_seen_mark(jsonb) from public, anon, authenticated;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_read:release_seen' then return app.release_seen(p);
    when 'staff_do:release_seen_mark' then return app.release_seen_mark(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);
update app.schema_marker set version = 76, applied_at = now();
