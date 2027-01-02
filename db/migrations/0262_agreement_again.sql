-- 0262_agreement_again: when the subcontractor agreement gets a new version, an Admin can ask the companies that signed an older one to
-- sign again, with a date and reminders. Off until an Admin turns it on. See docs/changes.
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

insert into app.settings (key, value, section, label, hint) values
  ('sub_resign_on', 'false', 'subcontractors', 'Ask companies to sign a new agreement', 'Off until you turn it on. When on, an Admin can ask the companies that signed an older version to sign again, on Admin, Agreements. Turning it off stops the reminders and what happens after the date.'),
  ('sub_resign_reminders', '[7, 2]', 'subcontractors', 'Remind them this many days before the date', 'One email and one alert for each number, in the daytime. Nobody is reminded after signing.'),
  ('sub_resign_pause', 'false', 'subcontractors', 'Stop offers when the date passes', 'Off: Dispatch get a To-do to call the company and nothing else changes. On: the company also gets no new offers until it signs. Jobs it accepted stay its own.');

create table app.sub_resign (
  id           uuid primary key default gen_random_uuid(),
  version      integer not null,
  what         text not null check (length(what) between 10 and 1000),
  due_on       date not null,
  asked_by     uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  cancelled_at timestamptz
);
create unique index sub_resign_one_open on app.sub_resign ((true)) where cancelled_at is null;
create index sub_resign_asked_by on app.sub_resign (asked_by);
-- what was done once for a company after the date
create table app.sub_resign_late (
  resign_id uuid not null references app.sub_resign (id) on delete cascade,
  fleet_id  uuid not null references public.cleanguys_fleets (id) on delete cascade,
  paused_at timestamptz,
  primary key (resign_id, fleet_id)
);
create index sub_resign_late_fleet on app.sub_resign_late (fleet_id);
alter table app.sub_resign enable row level security;
alter table app.sub_resign_late enable row level security;
revoke all on app.sub_resign, app.sub_resign_late from public, anon, authenticated, service_role;

-- what the company signed last. The request a company has open now is not a signature.
create function app.sub_signed_request(p_fleet uuid) returns uuid
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select q.id from app.sign_request q join app.agreement_version a on a.id = q.agreement_version_id
   where q.subject = 'sub:' || p_fleet and q.status = 'signed' and a.kind = 'subcontractor_agreement' order by a.version desc limit 1 $$;
create function app.sub_signed_version(p_fleet uuid) returns integer
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when f.agreement_signed_at is not null then coalesce((select a.version from app.sign_request q join app.agreement_version a on a.id = q.agreement_version_id where q.id = app.sub_signed_request(f.id)), 0) end
    from public.cleanguys_fleets f where f.id = p_fleet $$;
-- the request a company still has to answer, or null
create function app.sub_resign_open(p_fleet uuid) returns app.sub_resign
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select r from app.sub_resign r where r.cancelled_at is null and app.setting_bool('sub_resign_on', false) and app.sub_signed_version(p_fleet) < r.version $$;
create function app.sub_resign_reason() returns text language sql immutable set search_path = pg_catalog, pg_temp as $$ select 'The new agreement is not signed yet' $$;
-- the companies it is about
create function app.sub_resign_who(p_version integer) returns setof public.cleanguys_fleets
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select f.* from public.cleanguys_fleets f where f.status in ('onboarding', 'active', 'paused') and not f.is_cleanguys and app.sub_signed_version(f.id) < p_version $$;

create function app.sub_resign_ask(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.sub_resign; f public.cleanguys_fleets; v_due date; v_first date := (now() at time zone 'America/Toronto')::date + greatest(app.setting_int('sub_terms_notice_days', 14), 1); v_what text := btrim(coalesce(p ->> 'what', '')); v_version integer; n integer := 0;
begin
  if not app.setting_bool('sub_resign_on', false) then raise exception 'Turn on "Ask companies to sign a new agreement" in Settings first.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('sub_resign'));
  select max(version) into v_version from app.agreement_version where kind = 'subcontractor_agreement';
  if exists (select 1 from app.sub_resign where cancelled_at is null and version = v_version) then raise exception 'The companies were asked to sign this version already.' using errcode = 'P0001'; end if;
  if length(v_what) not between 10 and 1000 then raise exception 'Say what changed, in up to 1,000 characters. The companies read it.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'due_on', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_due := (p ->> 'due_on')::date; end if;
  if v_due is null or v_due < v_first then raise exception 'Choose a date from % on, so every company has time to read it.', to_char(v_first, 'FMMonth FMDD') using errcode = 'P0001'; end if;
  if not exists (select 1 from app.sub_resign_who(v_version)) then raise exception 'Every company signed this version already.' using errcode = 'P0001'; end if;
  update app.sub_resign set cancelled_at = now() where cancelled_at is null;   -- a request for an older version ends here
  insert into app.sub_resign (version, what, due_on, asked_by) values (v_version, v_what, v_due, app.actor()) returning * into r;
  for f in select * from app.sub_resign_who(v_version) loop
    perform app.sub_tell(f.id, 'subcontractor_sign_again', 'Please sign the new agreement by ' || to_char(r.due_on, 'FMMonth FMDD'), '/onboarding', jsonb_build_object('due', to_char(r.due_on, 'FMMonth FMDD, YYYY'), 'what', r.what), r.id::text);
    n := n + 1;
  end loop;
  insert into app.activity (kind, summary, url) values ('agreement', n || case when n = 1 then ' company' else ' companies' end || ' asked to sign version ' || v_version || ' of the subcontractor agreement', '/admin/agreements?kind=subcontractor_agreement');
  perform app.live_bump(array['agreements', 'activity']);
  return jsonb_build_object('ok', true, 'asked', n);
end $$;
create function app.sub_resign_cancel(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.sub_resign;
begin
  update app.sub_resign set cancelled_at = now() where id = (p ->> 'id')::uuid and cancelled_at is null returning * into r;
  if not found then raise exception 'That request is closed already.' using errcode = 'P0001'; end if;
  update app.todo set done_at = now(), closed_by = 'rule' where kind = 'sub_resign' and done_at is null;
  perform app.sub_refresh(f.id) from public.cleanguys_fleets f where f.status = 'paused' and f.paused_reason = app.sub_resign_reason();
  perform app.live_bump(array['agreements', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

-- hourly, in the daytime: the reminders, and after the date what the settings say, once for each company
create function app.sub_resign_tick(p_at timestamptz default now()) returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.sub_resign; f public.cleanguys_fleets; v_today date := (p_at at time zone 'America/Toronto')::date; v_hour integer := extract(hour from p_at at time zone 'America/Toronto'); v_left integer; v_step integer; n integer := 0; v_pause boolean := app.setting_bool('sub_resign_pause', false);
begin
  -- nothing is asked of them any more: the offers come back
  perform app.sub_refresh(x.id) from public.cleanguys_fleets x where x.status = 'paused' and x.paused_reason = app.sub_resign_reason() and (app.sub_resign_open(x.id)).id is null;
  if not app.setting_bool('sub_resign_on', false) or v_hour not between 9 and 19 then return 0; end if;
  select * into r from app.sub_resign where cancelled_at is null;
  if r.id is null then return 0; end if;
  v_left := r.due_on - v_today;
  for f in select * from app.sub_resign_who(r.version) loop
    if v_left >= 0 then
      select min(d::integer) into v_step from jsonb_array_elements_text((select value from app.settings where key = 'sub_resign_reminders')) d where d::integer >= v_left and d::integer < r.due_on - (r.created_at at time zone 'America/Toronto')::date;
      continue when v_step is null or exists (select 1 from app.sub_notice where fleet_id = f.id and code = 'subcontractor_sign_again:' || r.id || ':' || v_step);
      perform app.sub_tell(f.id, 'subcontractor_sign_again', 'Please sign the new agreement by ' || to_char(r.due_on, 'FMMonth FMDD'), '/onboarding',
        jsonb_build_object('due', to_char(r.due_on, 'FMMonth FMDD, YYYY'), 'what', r.what, 'days', v_left, 'reminder', true), r.id || ':' || v_step);
      n := n + 1;
    else
      insert into app.sub_resign_late (resign_id, fleet_id) values (r.id, f.id) on conflict do nothing;
      if found then
        insert into app.todo (title, detail, priority, source, kind, role, due_at, due, fleet_id, url)
        values ('Call ' || f.name || ': the new agreement is not signed', 'The date was ' || to_char(r.due_on, 'FMMonth FMDD') || '. Ask if they have questions.' || case when v_pause then ' New offers are stopped until they sign.' else '' end, 1, 'subcontractor', 'sub_resign', 'dispatch',
          p_at + interval '1 day', v_today, f.id, '/staff/subcontractors/' || f.id);
        perform app.live_bump(array['todos']);
        n := n + 1;
      end if;
      -- once: when a person puts the offers back on, they stay on
      if v_pause and f.status = 'active' then
        update app.sub_resign_late set paused_at = now() where resign_id = r.id and fleet_id = f.id and paused_at is null;
        if found then
          update public.cleanguys_fleets set status = 'paused', paused_at = now(), paused_reason = app.sub_resign_reason(), updated_at = now() where id = f.id;
          update app.job_offer set status = 'withdrawn', decided_at = now() where fleet_id = f.id and status = 'open';
          perform app.sub_tell(f.id, 'subcontractor_paused', 'Offers are paused: the new agreement is not signed yet', '/onboarding', jsonb_build_object('reason', app.sub_resign_reason() || '. Sign it in the portal and offers come back at once'), 'resign:' || r.id);
          perform app.live_bump(array['subs', 'jobs', 'sub:' || f.id::text]);
          n := n + 1;
        end if;
      end if;
    end if;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- signing again
select pg_temp.patch_fn('app.sub_agreement_begin(jsonb)'::regprocedure, $o$  if f.agreement_signed_at is not null then raise$o$, $n$  -- the old signature stands until the new one is there
  if f.agreement_signed_at is not null and (app.sub_resign_open(f.id)).id is null then raise$n$);
select pg_temp.patch_fn('app.sub_agreement_signed()'::regprocedure, $o$    perform app.sub_refresh(f.id);$o$, $n$    update app.todo set done_at = now(), closed_by = 'rule' where kind = 'sub_resign' and fleet_id = f.id and done_at is null;
    perform app.live_bump(array['agreements', 'todos']);
    perform app.sub_refresh(f.id);$n$);
-- a company paused for its signature is active again once nothing is asked of it; expired papers still hold it back
select pg_temp.patch_fn('app.sub_refresh(uuid)'::regprocedure, $o$  elsif f.status = 'paused' and f.paused_reason = 'documents' and v_docs and app.sub_ready(f) then$o$,
  $n$  elsif f.status = 'paused' and f.paused_reason = app.sub_resign_reason() and (app.sub_resign_open(f.id)).id is null then
    if not v_docs then
      update public.cleanguys_fleets set paused_reason = 'documents', updated_at = now() where id = f.id;
      return 'paused';
    end if;
    update public.cleanguys_fleets set status = 'active', paused_at = null, paused_reason = null, updated_at = now() where id = f.id;
    perform app.sub_tell(f.id, 'subcontractor_resumed', 'Offers are back on for your company', '', '{}'::jsonb, 'resumed:' || to_char(now(), 'YYYY-MM-DD HH24:MI'));
    perform app.live_bump(array['subs', 'sub:' || f.id::text]);
    return 'active';
  elsif f.status = 'paused' and f.paused_reason = 'documents' and v_docs and app.sub_ready(f) then$n$);
-- the promise of an older agreement holds while it is the one that is signed
select pg_temp.patch_fn('app.wl_site_save(jsonb)'::regprocedure, $o$where q.id = f.agreement_request_id and$o$, $n$where q.id = app.sub_signed_request(f.id) and$n$);

-- ---------------------------------------------------------------- who reads what
select pg_temp.patch_fn('app.sub_home(jsonb)'::regprocedure, $o$    'unread', (select count(*)$o$, $n$    'sign_again', (select jsonb_build_object('what', r.what, 'due', r.due_on, 'late', r.due_on < v_today) from app.sub_resign_open(f.id) r where r.id is not null),
    'unread', (select count(*)$n$);
select pg_temp.patch_fn('app.sub_get(jsonb)'::regprocedure, $o$    'decided_by', (select name$o$, $n$    'agreement_version', app.sub_signed_version(f.id), 'agreement_current', (select max(version) from app.agreement_version where kind = 'subcontractor_agreement'),
    'sign_again_by', (app.sub_resign_open(f.id)).due_on,
    'decided_by', (select name$n$);
create function app.sub_resign_read() returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('on', app.setting_bool('sub_resign_on', false), 'pause', app.setting_bool('sub_resign_pause', false), 'reminders', (select value from app.settings where key = 'sub_resign_reminders'),
    'first_day', (now() at time zone 'America/Toronto')::date + greatest(app.setting_int('sub_terms_notice_days', 14), 1), 'version', v.n,
    'ask', (select jsonb_build_object('id', r.id, 'version', r.version, 'what', r.what, 'due_on', r.due_on, 'at', r.created_at, 'by', (select name from app.staff where id = r.asked_by), 'late', r.due_on < (now() at time zone 'America/Toronto')::date) from app.sub_resign r where r.cancelled_at is null),
    'companies', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'status', f.status, 'version', s.signed, 'signed_at', f.agreement_signed_at) order by s.signed, f.name), '[]')
      from public.cleanguys_fleets f, lateral (select app.sub_signed_version(f.id) signed) s where f.status in ('onboarding', 'active', 'paused') and not f.is_cleanguys and s.signed is not null))
  from (select max(version) n from app.agreement_version where kind = 'subcontractor_agreement') v $$;
-- the agreement page shows it beside the subcontractor agreement
select pg_temp.patch_fn('app.agreements_read(jsonb)'::regprocedure, $o$  select jsonb_build_object(
    'list',$o$, $n$  select jsonb_build_object(
    'again', case when coalesce(nullif(p ->> 'kind', ''), 'subcontractor_agreement') = 'subcontractor_agreement' then app.sub_resign_read() end,
    'list',$n$);

insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('subcontractor_sign_again', 'client', 'transactional', 'A new agreement to sign', 'An Admin asks the companies to sign a new version, and the reminders before the date');
select pg_temp.patch_fn('app.push_title(text)'::regprocedure, $o$    when 'subcontractor_week' then$o$, $n$    when 'subcontractor_sign_again' then 'A new agreement to sign'
    when 'subcontractor_week' then$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'admin_do:crew_first' then$old$, $new$    when 'admin_do:agreement_again' then return app.sub_resign_ask(p);
    when 'admin_do:agreement_again_cancel' then return app.sub_resign_cancel(p);
    when 'admin_do:crew_first' then$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'hub_approvals' then$old$, $new$    when 'sub_resign_tick' then return to_jsonb(app.sub_resign_tick());
    when 'hub_approvals' then$new$);
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname ~ '^(sub_resign|sub_signed)' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 262, applied_at = now();
