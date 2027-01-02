-- 0261_agreement_texts: an Admin writes the text of each agreement, reads it filled in, and publishes it as a new version. A signed copy
-- keeps the version it was signed on: versions are never changed (0031). See docs/changes.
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

-- what each agreement is and the fields its text may name. The site fills them when a person signs.
create table app.agreement_kind (
  kind   text primary key,
  name   text not null,
  about  text not null,
  fields jsonb not null check (jsonb_typeof(fields) = 'array'),
  sort   integer not null default 0
);
alter table app.agreement_kind enable row level security;
revoke all on app.agreement_kind from public, anon, authenticated, service_role;
insert into app.agreement_kind (kind, name, about, sort, fields) values
  ('service_agreement', 'Service agreement', 'A client signs it when they accept a CleanGuys quote.', 1, '[
    {"key":"client_name","label":"The client''s name","example":"Dana Sample"},
    {"key":"service","label":"The services","example":"Window cleaning"},
    {"key":"address","label":"The address of the job","example":"1 Test Road, Oakville"},
    {"key":"quote_number","label":"The quote''s number","example":"CG-Q-1001"},
    {"key":"total","label":"The total with HST","example":"$565.00"},
    {"key":"deposit","label":"The deposit","example":"$113.00"},
    {"key":"date","label":"The day the client asked for","example":"Monday, June 7, 2027"},
    {"key":"due_days","label":"Days to pay the invoice","example":"14"},
    {"key":"free_hours","label":"Hours before the visit to cancel at no charge","example":"48"},
    {"key":"late_hours","label":"Hours before the visit that count as late","example":"24"},
    {"key":"mid_pct","label":"Percent kept for a cancellation in between","example":"25"},
    {"key":"late_pct","label":"Percent kept for a late cancellation","example":"50"}]'),
  ('partner_service_agreement', 'Service agreement of a partner site', 'The client of a company''s own site signs it. It is in that company''s name, so leave CleanGuys out of the text.', 2, '[
    {"key":"company","label":"The company that does the work","example":"Example Exterior"},
    {"key":"client_name","label":"The client''s name","example":"Dana Sample"},
    {"key":"service","label":"The services","example":"Window cleaning"},
    {"key":"address","label":"The address of the job","example":"1 Test Road, Oakville"},
    {"key":"quote_number","label":"The quote''s number","example":"CG-Q-1001"},
    {"key":"total","label":"The total with HST","example":"$565.00"},
    {"key":"deposit","label":"The deposit","example":"$113.00"},
    {"key":"date","label":"The day the client asked for","example":"Monday, June 7, 2027"},
    {"key":"due_days","label":"Days to pay the invoice","example":"14"},
    {"key":"free_hours","label":"Hours before the visit to cancel at no charge","example":"48"},
    {"key":"late_hours","label":"Hours before the visit that count as late","example":"24"},
    {"key":"mid_pct","label":"Percent kept for a cancellation in between","example":"25"},
    {"key":"late_pct","label":"Percent kept for a late cancellation","example":"50"}]'),
  ('subcontractor_agreement', 'Subcontractor agreement', 'A crew company signs it before it gets job offers.', 3, '[
    {"key":"company","label":"The company''s legal name","example":"Example Exterior Inc."},
    {"key":"signer","label":"The person who signs","example":"Dana Sample"},
    {"key":"hold_days","label":"Days between the approval and the payout","example":"3"}]');

create table app.agreement_draft (
  kind       text primary key references app.agreement_kind (kind),
  title      text not null check (length(title) between 3 and 120),
  body       text not null check (length(body) between 20 and 60000),
  updated_by uuid references app.staff (id) on delete set null,
  updated_at timestamptz not null default clock_timestamp()
);
create index agreement_draft_updated_by on app.agreement_draft (updated_by);
alter table app.agreement_draft enable row level security;
revoke all on app.agreement_draft from public, anon, authenticated, service_role;

-- the first thing wrong with a text, in plain words, or null. The words themselves are the Admin's: only the fields are checked.
create function app.agreement_problem(p_kind text, p_body text) returns text
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare m text; v_rest text;
begin
  for m in select r[1] from regexp_matches(p_body, '\{\{([^{}]*)\}\}', 'g') r loop
    if not exists (select 1 from app.agreement_kind k, jsonb_array_elements(k.fields) f where k.kind = p_kind and f ->> 'key' = btrim(m)) then
      return format('This agreement has no field called "%s". Use one of the fields in the list.', left(btrim(m), 60));
    end if;
  end loop;
  v_rest := regexp_replace(p_body, '\{\{[^{}]*\}\}', '', 'g');
  if v_rest ~ '\{\{|\}\}' then return 'A field is not closed. Write it like {{' || (select k.fields #>> '{0,key}' from app.agreement_kind k where k.kind = p_kind) || '}}.'; end if;
  return null;
end $$;

-- Kept word for word. A browser sends each line end as two characters: that is the one thing made the same.
create function app.agreement_draft_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare k app.agreement_kind; d app.agreement_draft; v_title text := btrim(coalesce(p ->> 'title', '')); v_body text := replace(replace(coalesce(p ->> 'body', ''), E'\r\n', E'\n'), E'\r', E'\n'); v_why text;
begin
  select * into k from app.agreement_kind where kind = p ->> 'kind' for update;
  if not found then raise exception 'That agreement was not found.' using errcode = 'P0001'; end if;
  if length(v_title) not between 3 and 120 then raise exception 'Write the title, in up to 120 characters.' using errcode = 'P0001'; end if;
  if length(btrim(v_body)) < 20 then raise exception 'Write the text of the agreement.' using errcode = 'P0001'; end if;
  if length(v_body) > 60000 then raise exception 'The text is longer than 60,000 characters.' using errcode = 'P0001'; end if;
  v_why := app.agreement_problem(k.kind, v_body);
  if v_why is not null then raise exception '%', v_why using errcode = 'P0001'; end if;
  select * into d from app.agreement_draft where kind = k.kind;
  if d.kind is not null and d.updated_by is distinct from app.actor() and d.updated_at::text is distinct from nullif(p ->> 'seen', '') then
    raise exception '% saved this draft while you were writing. Copy your text, open the page again and compare.', coalesce((select name from app.staff where id = d.updated_by), 'Someone') using errcode = 'P0001';
  end if;
  insert into app.agreement_draft (kind, title, body, updated_by) values (k.kind, v_title, v_body, app.actor())
  on conflict (kind) do update set title = excluded.title, body = excluded.body, updated_by = excluded.updated_by, updated_at = clock_timestamp();
  perform app.live_bump(array['agreements']);
  return jsonb_build_object('ok', true);
end $$;
create function app.agreement_draft_drop(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  delete from app.agreement_draft where kind = p ->> 'kind';
  if not found then raise exception 'There is no draft.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['agreements']);
  return jsonb_build_object('ok', true);
end $$;
-- The draft an Admin read becomes the version everyone signs from now on. "seen" is the draft on their screen: another one is refused.
create function app.agreement_draft_publish(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare d app.agreement_draft; r jsonb; v_why text;
begin
  select * into d from app.agreement_draft where kind = p ->> 'kind' for update;
  if not found then raise exception 'Save your text first.' using errcode = 'P0001'; end if;
  if not coalesce((p ->> 'read')::boolean, false) then raise exception 'Tick that you read the filled-in text.' using errcode = 'P0001'; end if;
  if d.updated_at::text is distinct from p ->> 'seen' then raise exception 'The draft changed after you opened this page. Read it again, then publish.' using errcode = 'P0001'; end if;
  v_why := app.agreement_problem(d.kind, d.body);
  if v_why is not null then raise exception '%', v_why using errcode = 'P0001'; end if;
  r := app.agreement_publish(p_staff, jsonb_build_object('kind', d.kind, 'title', d.title, 'body', d.body));
  if coalesce((r ->> 'unchanged')::boolean, false) then raise exception 'This is the text people sign already.' using errcode = 'P0001'; end if;
  delete from app.agreement_draft where kind = d.kind;
  insert into app.activity (kind, summary, url) values ('agreement', (select name from app.agreement_kind where kind = d.kind) || ': version ' || (r ->> 'version') || ' published', '/admin/agreements?kind=' || d.kind);
  perform app.live_bump(array['agreements', 'activity']);
  return r;
end $$;

create function app.agreements_read(p jsonb) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object(
    'list', (select jsonb_agg(jsonb_build_object('kind', k.kind, 'name', k.name, 'about', k.about, 'version', a.version, 'published_at', a.published_at, 'draft', exists (select 1 from app.agreement_draft d where d.kind = k.kind)) order by k.sort)
             from app.agreement_kind k left join lateral (select * from app.agreement_version v where v.kind = k.kind order by v.version desc limit 1) a on true),
    'one', (select jsonb_build_object('kind', k.kind, 'name', k.name, 'about', k.about,
        -- what the site would fill in today, where it is a setting
        'fields', (select jsonb_agg(f || jsonb_build_object('example', case f ->> 'key' when 'hold_days' then app.setting_int('sub_payout_hold_days', 3)::text when 'free_hours' then app.setting_int('cancel_free_hours', 48)::text
          when 'late_hours' then app.setting_int('cancel_late_hours', 24)::text when 'mid_pct' then app.setting_int('cancel_mid_fee_pct', 25)::text when 'late_pct' then app.setting_int('cancel_late_fee_pct', 50)::text
          when 'due_days' then app.setting_int('invoice_due_days', 14)::text else f ->> 'example' end) order by n) from jsonb_array_elements(k.fields) with ordinality x(f, n)),
        'draft', (select jsonb_build_object('title', d.title, 'body', d.body, 'by', (select name from app.staff where id = d.updated_by), 'at', d.updated_at, 'seen', d.updated_at::text) from app.agreement_draft d where d.kind = k.kind),
        'versions', (select coalesce(jsonb_agg(jsonb_build_object('version', v.version, 'title', v.title, 'body', v.body, 'at', v.published_at, 'by', (select name from app.staff where id = v.published_by),
            'signed', (select count(*) from app.sign_request q where q.agreement_version_id = v.id and q.status = 'signed')) order by v.version desc), '[]'::jsonb) from app.agreement_version v where v.kind = k.kind))
      from app.agreement_kind k where k.kind = coalesce(nullif(p ->> 'kind', ''), 'subcontractor_agreement'))) $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'admin_do:crew_first' then$old$, $new$    when 'admin_read:agreements' then return app.agreements_read(p);
    when 'admin_do:agreement_draft_save' then return app.agreement_draft_save(p);
    when 'admin_do:agreement_draft_drop' then return app.agreement_draft_drop(p);
    when 'admin_do:agreement_publish' then return app.agreement_draft_publish(p_staff, p);
    when 'admin_do:crew_first' then$new$);
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('agreement_problem', 'agreement_draft_save', 'agreement_draft_drop', 'agreement_draft_publish', 'agreements_read') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 261, applied_at = now();
