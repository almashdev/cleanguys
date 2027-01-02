-- 0273_files_kept: how long private files are kept, per kind, and a list of what would be deleted. See docs/changes/0273_files_kept.md.
-- NOTHING IS DELETED BY THIS MIGRATION. The switch files_delete_on is off. It can only be put on from the page Files kept, for the
-- number of files that page shows at that moment, and it goes off again by itself when a keep time changes.
-- A file is kept past its time while its job (or a visit that made it right) is not finished, disputed, has an open claim or problem, a
-- refund on its way, money to pay, a crew payout to decide, or a legal hold that a person put on it.
-- Signed agreements, invoices, receipts, company papers and the books are not in this list: they are never deleted here.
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
  ('files_keep_job_photos_months', '24', 'files', 'Before and after photos of a job (months)', 'Counted from the day the job was done or cancelled. 0: kept for ever. Else 6 to 120.', false),
  ('files_keep_problem_photos_months', '36', 'files', 'Photos of a problem, a fee or a damage claim (months)', 'Counted from the day it was closed. 0: kept for ever. Else 6 to 120.', false),
  ('files_keep_quote_photos_months', '12', 'files', 'Photos sent with a quote request (months)', 'Counted from the request, or from the day its job was done. 0: kept for ever. Else 6 to 120.', false),
  ('files_keep_crew_documents_months', '36', 'files', 'Old insurance and WSIB proof of a crew company (months)', 'Counted from the day it ended. Proof that is still valid is always kept. 0: kept for ever. Else 6 to 120.', false),
  ('files_keep_supplier_quotes_months', '24', 'files', 'Files of supplier prices (months)', 'Counted from the last change of the price. 0: kept for ever. Else 6 to 120.', false),
  ('files_delete_on', 'false', 'files', 'Delete files after their time', 'Put this on from Admin, Files kept, after you looked at the list of files that would go. Here it can only be put off.', false)
on conflict (key) do nothing;

-- ---- the numbers an Admin may write, in one list: every number setting since 0240. A new one goes here (db/tests/99_setting_types.sql)
create function app.setting_range() returns table (key text, lo integer, hi integer, zero boolean, unit text)
language sql immutable set search_path = pg_catalog, pg_temp as $$ values
  ('notice_day_hour', 0, 23, false, null::text), ('digest_evening_hour', 0, 23, false, null), ('digest_week_hour', 0, 23, false, null), ('digest_week_day', 1, 7, false, null),
  ('lead_text_first_minutes', 0, 1440, false, 'minutes'), ('lead_text_from_hour', 0, 23, false, null), ('lead_text_until_hour', 1, 24, false, null),
  ('view_as_minutes', 5, 60, false, 'minutes'),
  ('lead_wave_size', 1, 20, false, 'people'), ('lead_wave_minutes', 1, 120, false, 'minutes'), ('lead_claim_minutes', 10, 600, true, 'minutes'), ('lead_answer_minutes', 1, 30, true, 'minutes'),
  ('crew_finder_fee_cents', 0, 1000000, false, 'cents'), ('address_suggest_per_hour', 0, 10000, false, 'times'),
  ('meeting_minutes', 10, 120, false, 'minutes'), ('meeting_notice_hours', 0, 168, false, 'hours'), ('meeting_days_ahead', 1, 60, false, 'days'), ('meeting_reminder_minutes', 0, 1440, false, 'minutes'),
  ('sub_tier_days', 1, 999, false, 'days'), ('outreach_daily_cap', 0, 50, false, null), ('outreach_gap_days', 1, 999, false, 'days'),
  ('statement_day', 1, 28, false, null), ('expense_reminder_day', 1, 28, false, null),
  ('step_backdate_days', 0, 365, false, 'days'), ('job_unfinished_hour', 0, 23, false, null),
  ('files_keep_job_photos_months', 6, 120, true, 'months'), ('files_keep_problem_photos_months', 6, 120, true, 'months'), ('files_keep_quote_photos_months', 6, 120, true, 'months'),
  ('files_keep_crew_documents_months', 6, 120, true, 'months'), ('files_keep_supplier_quotes_months', 6, 120, true, 'months') $$;
create function app.setting_in_range(p_key text, p_value text) returns void
language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare r record;
begin
  select * into r from app.setting_range() x where x.key = p_key;
  if found and (coalesce(p_value, '') !~ '^[0-9]{1,7}$' or p_value::integer not between r.lo and r.hi and not (r.zero and p_value::integer = 0)) then
    raise exception '%', 'Write a whole number' || coalesce(' of ' || r.unit, '') || ' from ' || r.lo || ' to ' || r.hi || case when r.zero then ', or 0.' else '.' end using errcode = 'P0001'; end if;
end $$;
select pg_temp.patch_fn('app.setting_fit(text, jsonb, jsonb)'::regprocedure, $old$  if p_key in ('wl_domain_price_cents',$old$, $new$  perform app.setting_in_range(p_key, t);
  if p_key in ('wl_domain_price_cents',$new$);

create table app.file_hold (
  id        uuid primary key default gen_random_uuid(),
  job_id    uuid not null references public.cleanguys_jobs (id) on delete cascade,
  reason    text not null check (length(btrim(reason)) between 5 and 300),
  by_staff  uuid references app.staff (id) on delete set null,
  at        timestamptz not null default now(),
  ended_at  timestamptz,
  ended_by  uuid references app.staff (id) on delete set null,
  ended_why text check (length(ended_why) <= 300)
);
create unique index file_hold_one on app.file_hold (job_id) where ended_at is null;
create index file_hold_job on app.file_hold (job_id);
create index file_hold_by on app.file_hold (by_staff);
create index file_hold_ended_by on app.file_hold (ended_by);
-- what was deleted on time: the key only, so a page can say so in place of the picture
create table app.file_gone (
  key      text primary key check (length(key) <= 300),
  kind     text not null,
  job_id   uuid references public.cleanguys_jobs (id) on delete set null,
  dated_on date,
  gone_at  timestamptz not null default now()
);
create index file_gone_job on app.file_gone (job_id);
alter table app.file_hold enable row level security;
alter table app.file_gone enable row level security;
revoke all on app.file_hold, app.file_gone from public, anon, authenticated, service_role;

-- Why the files of a job stay, in plain words; null when nothing keeps them. A visit that makes a job right and that job are one case.
create function app.job_file_hold(p_job uuid) returns text language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_ids uuid[]; v_hold text;
begin
  if p_job is null then return null; end if;
  select array_agg(x.id) into v_ids from public.cleanguys_jobs j join public.cleanguys_jobs x on x.id in (coalesce(j.redo_of, j.id)) or x.redo_of = coalesce(j.redo_of, j.id) where j.id = p_job;
  select 'Legal hold: ' || reason into v_hold from app.file_hold where job_id = any (v_ids) and ended_at is null limit 1;
  if v_hold is not null then return v_hold; end if;
  if exists (select 1 from public.cleanguys_jobs where id = any (v_ids) and status not in ('completed', 'invoiced', 'paid', 'cancelled')) then return 'The job is not finished'; end if;
  select 'Dispute ' || number || ' is not decided' into v_hold from app.dispute_case where job_id = any (v_ids) and status in ('open', 'submitted') limit 1;
  if v_hold is not null then return v_hold; end if;
  if exists (select 1 from app.payment_dispute d join app.payment y on y.id = d.payment_id join unnest(v_ids) i on y.reference = any (app.job_refs(i)) where d.status not in ('won', 'lost', 'warning_closed')) then return 'The client disputes a payment'; end if;
  select 'Claim ' || number || ' is open' into v_hold from app.damage_claim where job_id = any (v_ids) and status = 'open' limit 1;
  if v_hold is not null then return v_hold; end if;
  if exists (select 1 from app.job_issue where job_id = any (v_ids) and status = 'open') then return 'A problem on the job is open'; end if;
  if exists (select 1 from app.refund_ask where job_id = any (v_ids) and status not in ('done', 'declined')) then return 'A refund is not finished'; end if;
  if exists (select 1 from public.cleanguys_invoices where job_id = any (v_ids) and status not in ('paid', 'void'))
    or exists (select 1 from public.cleanguys_jobs j where j.id = any (v_ids) and j.status in ('completed', 'invoiced') and (app.job_money(j.id) ->> 'balance_cents')::integer > 0) then return 'Money is still to be paid'; end if;
  if exists (select 1 from app.sub_payout where job_id = any (v_ids) and status in ('waiting', 'held')) then return 'The crew''s payout is not decided'; end if;
  return null;
end $$;

-- Every private file with a keep time: its kind, its job or company, and the day its time counts from.
create function app.files_all() returns table (kind text, key text, job_id uuid, fleet_id uuid, dated_on date, label text) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with ended as (select j.id, j.job_number, j.status, case when j.status = 'cancelled' then coalesce((j.cancelled_at at time zone 'America/Toronto')::date, app.job_done_on(j)) else app.job_done_on(j) end as day from public.cleanguys_jobs j)
  select case when e.photo_id is null then 'job_photos' else 'problem_photos' end, ph.storage_key, ph.job_id, null::uuid,
      greatest(j.day, (ph.uploaded_at at time zone 'America/Toronto')::date, e.day), upper(left(ph.photo_type, 1)) || substr(ph.photo_type, 2) || ' photo, job ' || j.job_number
    from public.cleanguys_job_photos ph join ended j on j.id = ph.job_id
    left join lateral (select v.photo_id, (max(coalesce(d.decided_at, v.created_at)) at time zone 'America/Toronto')::date as day from app.evidence v left join app.damage_claim d on d.id = v.claim_id where v.photo_id = ph.id group by v.photo_id) e on true
   where ph.storage_key is not null
  union all
  select 'problem_photos', v.storage_key, j.id, null, greatest(j.day, (coalesce(d.decided_at, v.created_at) at time zone 'America/Toronto')::date), case when v.claim_id is null then 'Fee' else 'Claim ' || d.number end || ', job ' || j.job_number
    from app.evidence v left join app.damage_claim d on d.id = v.claim_id left join app.job_charge c on c.id = v.charge_id join ended j on j.id = coalesce(d.job_id, c.job_id) where v.storage_key is not null
  union all
  select 'problem_photos', k.key, j.id, null, greatest(j.day, (coalesce(i.closed_at, i.created_at) at time zone 'America/Toronto')::date), 'Problem, job ' || j.job_number
    from app.job_issue i join ended j on j.id = i.job_id cross join unnest(i.photo_keys) k(key)
  union all
  select 'quote_photos', k.key, j.id, null, greatest((r.created_at at time zone 'America/Toronto')::date, j.day), 'Request ' || r.number
    from app.quote_request r cross join unnest(r.photo_keys) k(key)
    left join lateral (select e.* from public.cleanguys_quotes q join ended e on e.id = q.job_id where q.quote_request_id = r.id order by e.day desc limit 1) j on true
  union all
  select 'crew_documents', d.file_key, null, d.fleet_id, greatest(d.expires_on, (d.created_at at time zone 'America/Toronto')::date), case d.kind when 'wsib' then 'WSIB' else 'Insurance' end || ' proof, ' || f.name
    from app.sub_document d join public.cleanguys_fleets f on f.id = d.fleet_id
  union all
  select 'supplier_quotes', q.file_key, null, null, (greatest(q.updated_at, q.created_at) at time zone 'America/Toronto')::date, 'Supplier price' from app.sourcing_quote q where q.file_key is not null $$;

create function app.file_keep_months(p_kind text) returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select greatest(app.setting_int('files_keep_' || p_kind || '_months', 0), 0) $$;

-- The files past their time, each with what still keeps it (null: it would be deleted). A key in two places goes when both are past.
create function app.files_due() returns table (kind text, key text, job_id uuid, dated_on date, due_on date, label text, held text) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with m as materialized (select k, app.file_keep_months(k) n from unnest(array['job_photos', 'problem_photos', 'quote_photos', 'crew_documents', 'supplier_quotes']) k),
  a as materialized (select f.*, case when m.n > 0 then (f.dated_on + make_interval(months => m.n))::date end due from app.files_all() f join m on m.k = f.kind where not exists (select 1 from app.file_gone g where g.key = f.key)),
  d as materialized (select * from a where a.due <= (now() at time zone 'America/Toronto')::date and not exists (select 1 from a b where b.key = a.key and (b.due is null or b.due > (now() at time zone 'America/Toronto')::date))),
  h as materialized (select x.job_id, app.job_file_hold(x.job_id) why from (select distinct job_id from d where job_id is not null) x),
  c as materialized (select x.fleet_id, (select 'Job ' || j.job_number || ': ' || app.job_file_hold(j.id) from public.cleanguys_jobs j where j.fleet_id = x.fleet_id
      and (exists (select 1 from app.file_hold z where z.job_id = j.id and z.ended_at is null) or exists (select 1 from app.damage_claim z where z.job_id = j.id and z.status = 'open') or exists (select 1 from app.dispute_case z where z.job_id = j.id and z.status in ('open', 'submitted'))) limit 1) why
    from (select distinct fleet_id from d where fleet_id is not null) x)
  select distinct on (d.key) d.kind, d.key, d.job_id, d.dated_on, d.due, d.label, coalesce(h.why, c.why) from d left join h on h.job_id = d.job_id left join c on c.fleet_id = d.fleet_id order by d.key, coalesce(h.why, c.why) nulls last $$;

-- Admin, Files kept: the times, what would go, what is kept and why.
create function app.files_kept(p jsonb default '{}') returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with due as materialized (select * from app.files_due()), t as materialized (select f.kind, count(distinct f.key) n from app.files_all() f where not exists (select 1 from app.file_gone g where g.key = f.key) group by f.kind)
  select jsonb_build_object('on', app.setting_bool('files_delete_on', false),
    'kinds', (select jsonb_agg(jsonb_build_object('kind', substring(s.key from 'files_keep_(.*)_months'), 'key', s.key, 'label', s.label, 'hint', s.hint, 'months', s.value,
        'files', coalesce((select n from t where 'files_keep_' || t.kind || '_months' = s.key), 0), 'due', (select count(*) from due d where 'files_keep_' || d.kind || '_months' = s.key and d.held is null),
        'held', (select count(*) from due d where 'files_keep_' || d.kind || '_months' = s.key and d.held is not null)) order by s.label) from app.settings s where s.key like 'files\_keep\_%'),
    'due', (select count(*) from due where held is null), 'kept', (select count(*) from due where held is not null),
    'would_go', (select coalesce(jsonb_agg(jsonb_build_object('key', x.key, 'kind', x.kind, 'label', x.label, 'job_id', x.job_id, 'dated_on', x.dated_on, 'due_on', x.due_on) order by x.due_on, x.key), '[]'::jsonb) from (select * from due where held is null order by due_on, key limit 100) x),
    'stays', (select coalesce(jsonb_agg(jsonb_build_object('key', x.key, 'label', x.label, 'job_id', x.job_id, 'due_on', x.due_on, 'why', x.held) order by x.due_on, x.key), '[]'::jsonb) from (select * from due where held is not null order by due_on, key limit 100) x),
    'holds', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'job_id', h.job_id, 'job_number', j.job_number, 'reason', h.reason, 'by', s.name, 'at', h.at) order by h.at desc), '[]'::jsonb) from app.file_hold h join public.cleanguys_jobs j on j.id = h.job_id left join app.staff s on s.id = h.by_staff where h.ended_at is null),
    'gone', (select count(*) from app.file_gone), 'last_gone_at', (select max(gone_at) from app.file_gone)) $$;

-- The switch goes on for the list a person looked at, and only for that list.
create function app.files_switch(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_on boolean := coalesce((p ->> 'on')::boolean, false); v_n integer;
begin
  select count(*) into v_n from app.files_due() where held is null;
  if v_on and (p ->> 'seen') is distinct from v_n::text then raise exception 'The list changed since you opened it: % file(s) would go now. Look at it again, then press once more.', v_n using errcode = 'P0001'; end if;
  perform set_config('app.files_seen', '1', true);
  update app.settings set value = to_jsonb(v_on), updated_at = now(), updated_by = app.actor() where key = 'files_delete_on';
  perform set_config('app.files_seen', '', true);
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.actor()::text, 'system'), 'files.switch', 'files_delete_on', jsonb_build_object('on', v_on, 'files_seen', v_n));
  perform app.live_bump(array['settings']);
  return jsonb_build_object('ok', true, 'on', v_on);
end $$;
create function app.files_settings_guard() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.key = 'files_delete_on' then
    if (new.value #>> '{}') is null or (new.value #>> '{}') not in ('true', 'false') then raise exception 'Choose on or off.' using errcode = 'P0001'; end if;
    new.value := (new.value #>> '{}')::jsonb;
    if new.value = 'true'::jsonb and old.value is distinct from new.value and coalesce(current_setting('app.files_seen', true), '') <> '1' then
      raise exception 'Put this on from Admin, Files kept: there you see the files that would go first.' using errcode = 'P0001'; end if;
  else
    perform app.setting_in_range(new.key, new.value #>> '{}');
    new.value := to_jsonb((new.value #>> '{}')::integer);
    -- another time makes another list: a person looks at it before anything goes
    if new.value is distinct from old.value then update app.settings set value = 'false', updated_at = now() where key = 'files_delete_on' and value = 'true'::jsonb; end if;
  end if;
  return new;
end $$;
create trigger files_settings_guard before update of value on app.settings for each row when (new.key = 'files_delete_on' or new.key like 'files\_keep\_%') execute function app.files_settings_guard();

-- The tick: the next files to delete (none while the switch is off), and the ones that are gone.
create function app.files_to_delete() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when app.setting_bool('files_delete_on', false) then (select coalesce(jsonb_agg(key), '[]'::jsonb) from (select key from app.files_due() where held is null order by due_on, key limit 50) x) else '[]'::jsonb end $$;
create function app.files_gone(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare n integer;
begin
  insert into app.file_gone (key, kind, job_id, dated_on) select distinct on (f.key) f.key, f.kind, f.job_id, f.dated_on from app.files_all() f where f.key in (select jsonb_array_elements_text(p -> 'keys')) order by f.key on conflict (key) do nothing;
  get diagnostics n = row_count;
  if n > 0 then insert into app.audit_log (actor, action, subject, detail) values ('system', 'files.deleted', null, jsonb_build_object('files', n)); end if;
  return jsonb_build_object('ok', true, 'n', n);
end $$;

-- A legal hold: staff put it on, an Admin takes it off.
create function app.file_hold_add(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; v_reason text := btrim(left(coalesce(p ->> 'reason', ''), 300));
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if length(v_reason) < 5 then raise exception 'Write why the files must be kept.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.file_hold where job_id = j.id and ended_at is null) then raise exception 'The files of this job are on hold already.' using errcode = 'P0001'; end if;
  insert into app.file_hold (job_id, reason, by_staff) values (j.id, v_reason, app.actor());
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.actor()::text, 'system'), 'files.hold', j.id::text, jsonb_build_object('job_number', j.job_number, 'reason', v_reason));
  perform app.live_bump(array['jobs']);
  return jsonb_build_object('ok', true);
end $$;
create function app.file_hold_end(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare h app.file_hold; v_why text := btrim(left(coalesce(p ->> 'reason', ''), 300));
begin
  if length(v_why) < 5 then raise exception 'Write why the hold ends.' using errcode = 'P0001'; end if;
  update app.file_hold set ended_at = now(), ended_by = app.actor(), ended_why = v_why where id = (p ->> 'id')::uuid and ended_at is null returning * into h;
  if not found then raise exception 'That hold was not found.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.actor()::text, 'system'), 'files.hold_end', h.job_id::text, jsonb_build_object('reason', v_why));
  perform app.live_bump(array['jobs']);
  return jsonb_build_object('ok', true);
end $$;

select pg_temp.patch_fn('app.job_get(jsonb)'::regprocedure, $o$    || jsonb_build_object('steps',$o$, $n$    || jsonb_build_object('file_hold', (select jsonb_build_object('id', h.id, 'reason', h.reason, 'by', (select name from app.staff where id = h.by_staff), 'at', h.at) from app.file_hold h where h.job_id = j.id and h.ended_at is null),
      'steps',$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:job_step_fix' then$old$, $new$    when 'admin_read:files_kept' then return app.files_kept(p);
    when 'admin_do:files_switch' then return app.files_switch(p);
    when 'staff_do:file_hold' then perform app.require_role('dispatch', 'finance'); return app.file_hold_add(p);
    when 'admin_do:file_hold_end' then return app.file_hold_end(p);
    when 'staff_do:job_step_fix' then$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_unfinished_watch' then$old$, $new$    when 'files_to_delete' then return app.files_to_delete();
    when 'files_gone' then return app.files_gone(p);
    when 'file_is_gone' then return to_jsonb(exists (select 1 from app.file_gone where key = p ->> 'key'));
    when 'job_unfinished_watch' then$new$);

revoke all on function app.setting_range(), app.setting_in_range(text, text), app.job_file_hold(uuid), app.files_all(), app.file_keep_months(text), app.files_due(), app.files_kept(jsonb), app.files_switch(jsonb), app.files_settings_guard(), app.files_to_delete(), app.files_gone(jsonb), app.file_hold_add(jsonb), app.file_hold_end(jsonb)
  from public, anon, authenticated, service_role;
update app.schema_marker set version = 273, applied_at = now();
