-- 0157 (almash REQ-112): photos and files go to the server behind the person. A photo sent twice (a lost answer, a retry) is stored and
-- recorded once, only for the account that sent it; what is sent and never saved is removed after 9 days.
-- Test: db/tests/99_uploads.sql.
-- From here to the next numbered part: @almash/kit sql/uploads.sql.tmpl.
-- Uploads sent in the background (kit uploads): what was already stored for a key the device made, so a retry stores nothing
-- twice. After platform. One table behind the server role; storeOnce in @almash/kit/uploads/server calls the functions.
--   upload_claim(owner, place, key)          {"state":"new","try":n}, {"state":"busy"} or {"state":"done","answer":{...}}
--   upload_done(owner, place, key, answer)   keeps the answer; the first one kept wins and is given back
--   upload_release(owner, place, key, try)   the try failed: the next one starts clean
-- Owner is the account's id. A device keeps a file for 7 days, so a key is kept for 14. A try with no answer after 5 minutes
-- (the server stopped) may be taken over.
create table app.upload_receipt (
  owner      text not null check (length(owner) between 1 and 160 and owner !~ '[@[:space:]]'),
  place      text not null check (place ~ '^[a-z0-9][a-z0-9_-]{0,59}$'),
  key        uuid not null,
  tries      int not null default 1,
  claimed_at timestamptz not null default now(),
  answer     jsonb check (pg_column_size(answer) <= 8192),
  created_at timestamptz not null default now(),
  primary key (owner, place, key)
);
create index upload_receipt_created on app.upload_receipt (created_at);
alter table app.upload_receipt enable row level security;
revoke all on app.upload_receipt from public, anon, authenticated, service_role;
grant select on app.upload_receipt to service_role;

create function app.upload_claim(p_owner text, p_place text, p_key uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.upload_receipt;
begin
  delete from app.upload_receipt where created_at < now() - interval '14 days';
  insert into app.upload_receipt as u (owner, place, key) values (p_owner, p_place, p_key)
    on conflict (owner, place, key) do update set tries = u.tries + 1, claimed_at = now()
      where u.answer is null and u.claimed_at < now() - interval '5 minutes'
    returning * into r;
  if found then return jsonb_build_object('state', 'new', 'try', r.tries); end if;
  select * into r from app.upload_receipt where owner = p_owner and place = p_place and key = p_key;
  if r.answer is null then return jsonb_build_object('state', 'busy'); end if;
  return jsonb_build_object('state', 'done', 'answer', r.answer);
end $$;
create function app.upload_done(p_owner text, p_place text, p_key uuid, p_answer jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v jsonb;
begin
  update app.upload_receipt set answer = coalesce(answer, p_answer) where owner = p_owner and place = p_place and key = p_key returning answer into v;
  return coalesce(v, p_answer);
end $$;
create function app.upload_release(p_owner text, p_place text, p_key uuid, p_try int) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  delete from app.upload_receipt where owner = p_owner and place = p_place and key = p_key and answer is null and tries = p_try
$$;
revoke all on function app.upload_claim(text, text, uuid), app.upload_done(text, text, uuid, jsonb), app.upload_release(text, text, uuid, int) from public, anon, authenticated;
grant execute on function app.upload_claim(text, text, uuid), app.upload_done(text, text, uuid, jsonb), app.upload_release(text, text, uuid, int) to service_role;

-- 2. CleanGuys
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- The signed-in crew company (its session, or the verified email of its web sign-in) and, when a job is named, that the job is theirs:
-- asked before a file is stored.
create function app.upload_company(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f public.cleanguys_fleets := app.fleet_caller(p);
begin
  if p ? 'id' and not exists (select 1 from public.cleanguys_jobs where id = (p ->> 'id')::uuid and fleet_id = f.id) then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  return jsonb_build_object('company', f.id);
end $$;

-- A photo that waits for its save (evidence, a problem report): the cleanup of unfinished uploads (0123) removes it when no save came.
-- A device keeps a save for 7 days, so the photo has 9.
alter table app.quote_upload drop constraint quote_upload_key_check;
alter table app.quote_upload add constraint quote_upload_key_check check (key ~ '^(quote-photos|evidence|sub-docs)/[a-z0-9/-]+\.(jpg|png|webp|pdf)$');
create function app.upload_hold(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if coalesce(p ->> 'key', '') !~ '^(evidence|sub-docs)/[0-9a-f-]{36}/[0-9a-f]{40}\.(jpg|png|pdf)$' then raise exception 'The file did not save. Try again.' using errcode = 'P0001'; end if;
  insert into app.quote_upload (key, request_id, created_at) values (p ->> 'key', null, now() + interval '8 days') on conflict (key) do update set created_at = excluded.created_at;
  return jsonb_build_object('ok', true);
end $$;

-- What this account sent under these upload ids, in their order, for the job or company it was sent for. The browser and the phone name
-- uploads, never a place in the storage. One id that is not theirs, or is gone, gives nothing for it.
create function app.upload_answers(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(r.answer ->> 'key' order by k.n), '[]'::jsonb)
    from jsonb_array_elements_text(p -> 'keys') with ordinality k(v, n)
    join app.upload_receipt r on r.owner = p ->> 'owner' and r.place = p ->> 'place' and r.key::text = k.v and r.answer ->> 'about' = p ->> 'about'
$$;
revoke all on function app.upload_company(jsonb), app.upload_hold(jsonb), app.upload_answers(jsonb) from public, anon, authenticated, service_role;
-- the server calls every one of them through public.server
revoke all on function app.upload_claim(text, text, uuid), app.upload_done(text, text, uuid, jsonb), app.upload_release(text, text, uuid, int) from service_role;
revoke all on app.upload_receipt from service_role;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'push_register' then return app.push_register(p);$old$, $new$    when 'push_register' then return app.push_register(p);
    when 'upload_claim' then return app.upload_claim(p ->> 'p_owner', p ->> 'p_place', (p ->> 'p_key')::uuid);
    when 'upload_done' then return app.upload_done(p ->> 'p_owner', p ->> 'p_place', (p ->> 'p_key')::uuid, p -> 'p_answer');
    when 'upload_release' then perform app.upload_release(p ->> 'p_owner', p ->> 'p_place', (p ->> 'p_key')::uuid, (p ->> 'p_try')::int); return null;
    when 'upload_company' then return app.upload_company(p);
    when 'upload_hold' then return app.upload_hold(p);
    when 'upload_answers' then return app.upload_answers(p);$new$);

-- 3. The same photo recorded twice is one photo (a photo sent with an upload id has a name of 40 letters and digits made from it), and the new kind of file name is accepted for the older crew portal
select pg_temp.patch_fn('app.sub_photo_add(jsonb)'::regprocedure, $old$  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
$old$, $new$  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if p ->> 'key' ~ '/[0-9a-f]{40}\.[a-z]+$' and exists (select 1 from public.cleanguys_job_photos where job_id = j.id and storage_key = p ->> 'key') then return jsonb_build_object('ok', true); end if;
$new$);
select pg_temp.patch_fn('app.fleet_app(jsonb)'::regprocedure, $old$[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(jpg|png)$') then raise exception 'The photo did not save. Try again.' using errcode = 'P0001'; end if;
$old$, $new$([0-9]{4}/[0-9]{2}/[0-9a-f-]{36}|[0-9a-f]{40})\.(jpg|png)$') then raise exception 'The photo did not save. Try again.' using errcode = 'P0001'; end if;
    select * into ph from public.cleanguys_job_photos where job_id = j.id and storage_key = v_key;
    if found then return jsonb_build_object('id', ph.id, 'photo_type', ph.photo_type, 'uploaded_at', ph.uploaded_at, 'key', ph.storage_key); end if;
$new$);
select pg_temp.patch_fn('app.quote_photo_begin(jsonb)'::regprocedure, $old$  if r.status not in ('requested', 'quoted') then$old$, $new$  if p ->> 'key' = any (r.photo_keys) then return jsonb_build_object('ok', true); end if;
  if r.status not in ('requested', 'quoted') then$new$);
select pg_temp.patch_fn('app.quote_photo_begin(jsonb)'::regprocedure, $old$where request_id = r.id and created_at$old$, $new$where request_id = r.id and key <> p ->> 'key' and created_at$new$);
select pg_temp.patch_fn('app.quote_photo_begin(jsonb)'::regprocedure, $old$values (p ->> 'key', r.id);$old$, $new$values (p ->> 'key', r.id)
    on conflict (key) do update set created_at = now() where quote_upload.request_id = excluded.request_id;$new$);
select pg_temp.patch_fn('app.quote_photo_done(jsonb)'::regprocedure, $old$  if not found then raise exception 'The photo did not save. Try again.' using errcode = 'P0001'; end if;
$old$, $new$  if not found then
    select * into r from app.quote_request where view_token::text = p ->> 'token' and p ->> 'key' = any (photo_keys);
    if found then return jsonb_build_object('ok', true, 'photos', cardinality(r.photo_keys)); end if;
    raise exception 'The photo did not save. Try again.' using errcode = 'P0001';
  end if;
$new$);
-- a save keeps its photos: the cleanup lets go of them
select pg_temp.patch_fn('app.fee_evidence_attach(jsonb)'::regprocedure, $old$values (c.id, d.id, 'photo', k, app.actor()); n := n + 1;$old$, $new$values (c.id, d.id, 'photo', k, app.actor()); n := n + 1;
    delete from app.quote_upload where key = k and request_id is null;$new$);
select pg_temp.patch_fn('app.client_problem_add(jsonb)'::regprocedure, $old$left(btrim(p ->> 'body'), 2000), v_keys) returning * into i;$old$, $new$left(btrim(p ->> 'body'), 2000), v_keys) returning * into i;
  delete from app.quote_upload where key = any (v_keys) and request_id is null;$new$);
select pg_temp.patch_fn('app.sub_document_add(jsonb)'::regprocedure, $old$p ->> 'file_key', v_exp) returning * into d;$old$, $new$p ->> 'file_key', v_exp) returning * into d;
  delete from app.quote_upload where key = d.file_key and request_id is null;$new$);

update app.schema_marker set version = 157, applied_at = now();
