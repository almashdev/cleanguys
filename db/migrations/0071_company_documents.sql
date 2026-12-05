-- 0071 Company documents desk (REQ-068, gap row D11). From CarmaCars Admin > Company documents, reduced to what CleanGuys
-- needs: the company's own papers (articles, insurance, WSIB, licences, agreements, lease) kept as versions of a file, each
-- with an optional end date. Admin only. Files sit in the private store under company-documents/. The daily job tells
-- every Admin 30, 7 and 0 days before a document ends (an alert and an email).

create table app.company_document (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('articles', 'insurance', 'wsib', 'licence', 'agreement', 'lease', 'tax', 'other')),
  title           text not null check (length(btrim(title)) between 3 and 120),
  notes           text check (notes is null or length(notes) <= 2000),
  expires_on      date,
  current_version integer not null default 0 check (current_version >= 0),
  archived_at     timestamptz,
  created_by      uuid references app.staff (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index company_document_kind on app.company_document (kind, title);
create index company_document_expiry on app.company_document (expires_on) where archived_at is null and expires_on is not null;
create index company_document_created_by on app.company_document (created_by);
create table app.company_document_version (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references app.company_document (id) on delete cascade,
  version      integer not null check (version >= 1),
  file_key     text not null check (file_key ~ '^company-documents/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(pdf|png|jpg)$'),
  content_type text not null check (content_type in ('application/pdf', 'image/png', 'image/jpeg')),
  size_bytes   integer not null check (size_bytes between 1 and 20971520),
  sha256       text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  note         text check (note is null or length(note) <= 500),
  uploaded_by  uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (document_id, version)
);
create index company_document_version_by on app.company_document_version (uploaded_by);
alter table app.company_document enable row level security;
alter table app.company_document_version enable row level security;
revoke all on app.company_document, app.company_document_version from public, anon, authenticated;

insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('staff_company_document_due', 'staff', 'staff', 'A company document is ending', 'Daily: a company document ends in 30, 7 or 0 days.', false)
on conflict (code) do nothing;

create function app.company_documents_desk(p jsonb) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'title', d.title, 'notes', d.notes, 'expires_on', d.expires_on,
      'archived', d.archived_at is not null, 'version', d.current_version,
      'days_left', case when d.expires_on is null then null else d.expires_on - (now() at time zone 'America/Toronto')::date end,
      'current', (select jsonb_build_object('id', v.id, 'size_bytes', v.size_bytes, 'created_at', v.created_at, 'note', v.note) from app.company_document_version v where v.document_id = d.id and v.version = d.current_version),
      'history', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'version', h.version, 'created_at', h.created_at, 'note', h.note) order by h.version desc), '[]'::jsonb)
                   from app.company_document_version h where h.document_id = d.id))
    order by d.archived_at is not null, d.expires_on nulls last, d.title) from app.company_document d), '[]'::jsonb)) $$;

create function app.company_document_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid; v_exp date; v_by uuid := nullif(current_setting('app.staff_id', true), '')::uuid;
begin
  v_exp := nullif(btrim(coalesce(p ->> 'expires_on', '')), '')::date;
  if v_id is null then
    insert into app.company_document (kind, title, notes, expires_on, created_by)
    values (coalesce(p ->> 'kind', 'other'), btrim(coalesce(p ->> 'title', '')), nullif(btrim(coalesce(p ->> 'notes', '')), ''), v_exp, v_by) returning id into v_id;
  else
    update app.company_document set kind = coalesce(p ->> 'kind', kind), title = btrim(coalesce(p ->> 'title', title)), notes = nullif(btrim(coalesce(p ->> 'notes', '')), ''), expires_on = v_exp, updated_at = now(),
      archived_at = case when (p ->> 'archived') = 'true' then coalesce(archived_at, now()) when (p ->> 'archived') = 'false' then null else archived_at end where id = v_id;
    if not found then raise exception 'That document does not exist.' using errcode = 'P0001'; end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
exception when check_violation or invalid_datetime_format or datetime_field_overflow then
  raise exception 'Check the title (3 to 120 characters), the kind and the end date (like 2027-06-30).' using errcode = 'P0001';
end $$;

create function app.company_document_file_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare d app.company_document; v_n integer; v_by uuid := nullif(current_setting('app.staff_id', true), '')::uuid;
begin
  select * into d from app.company_document where id = (p ->> 'document')::uuid for update;
  if d.id is null then raise exception 'That document does not exist.' using errcode = 'P0001'; end if;
  v_n := d.current_version + 1;
  insert into app.company_document_version (document_id, version, file_key, content_type, size_bytes, sha256, note, uploaded_by)
  values (d.id, v_n, p ->> 'key', p ->> 'content_type', (p ->> 'size')::integer, p ->> 'sha256', nullif(btrim(coalesce(p ->> 'note', '')), ''), v_by);
  update app.company_document set current_version = v_n, updated_at = now() where id = d.id;
  return jsonb_build_object('ok', true, 'version', v_n);
exception when check_violation then raise exception 'That file could not be saved. Check its type and size (PDF, PNG or JPEG, up to 20 MB).' using errcode = 'P0001';
end $$;

create function app.company_document_file(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v app.company_document_version; d app.company_document;
begin
  select * into v from app.company_document_version where id = (p ->> 'id')::uuid;
  if v.id is null then raise exception 'That file does not exist.' using errcode = 'P0001'; end if;
  select * into d from app.company_document where id = v.document_id;
  return jsonb_build_object('key', v.file_key, 'content_type', v.content_type, 'title', d.title, 'version', v.version);
end $$;

-- daily: 30, 7 and 0 days before a document ends
create function app.company_documents_job() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare d record; v_n integer := 0; v_today date := (now() at time zone 'America/Toronto')::date; v_days integer;
begin
  for d in select id, title, expires_on from app.company_document where archived_at is null and expires_on is not null and expires_on - v_today in (30, 7, 0) loop
    v_days := d.expires_on - v_today;
    perform app.notify_staff('staff_company_document_due', array['admin'], case when v_days = 0 then d.title || ' ends today' else d.title || ' ends in ' || v_days || ' days' end,
      '/staff/company-documents', jsonb_build_object('title', d.title, 'on', to_char(d.expires_on, 'FMMonth FMDD, YYYY'), 'days', v_days), case when v_days <= 7 then 'urgent' else 'normal' end, 'cdoc:' || d.id || ':' || v_days);
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('due', v_n);
end $$;

do $$
declare f text;
begin
  foreach f in array array['app.company_documents_desk(jsonb)', 'app.company_document_save(jsonb)', 'app.company_document_file_add(jsonb)', 'app.company_document_file(jsonb)', 'app.company_documents_job()'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_recurring' then return app.job_recurring();$old$,
  $new$    when 'job_recurring' then return app.job_recurring();
    when 'job_company_documents' then return app.company_documents_job();$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'admin_read:company_documents' then return app.company_documents_desk(p);
    when 'admin_read:company_document_file' then return app.company_document_file(p);
    when 'admin_do:company_document_save' then return app.company_document_save(p);
    when 'admin_do:company_document_file_add' then return app.company_document_file_add(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);

update app.schema_marker set version = 71, applied_at = now();
