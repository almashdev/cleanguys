-- Release 4, part 1: the CarmaCars release 48 port that fits CleanGuys (owner port map 2026-11-20).
--   * Texts that cannot go: a text the shared line refuses is marked "the email of the same notice went" (every urgent
--     text has its email); out of credits pauses texts (one retry every 30 minutes, one alert a day to Admin); a text
--     waiting past 2 hours, or one about a job that was cancelled meanwhile, is dropped, never sent late.
--   * Staff access: 5 days in a row without using the portal suspends a staff account (warned on day 3; Admins never).
--     A suspended person sees only "You no longer have access" with the restore request; an Admin restores it.
--   * Onboarding: academy reminders on days 1, 2 and 4 without progress; the Work chats step with the WhatsApp group
--     links, the member tag written for the person ("Name - Role") and both ticks (joined, tag set).
--   * One-press referral between roles: a quote lead that is really a contractor gets the subcontractor application
--     with their details filled in; the application records who referred it and which listing it came from.
--   * Evidence for every fee: no-show, lockout, extra time and damage fees need their evidence (photos, what happened,
--     the clock record, the damage claim) before they can go on an invoice. A fee without it is blocked and opens a
--     To do naming what is missing; an Admin may override with a reason (audit log).
--   * Damage claims: opened by staff or by a crew's damage report, with photos, who is liable and the outcome.
--   * The dispute kit: card disputes, e-transfer and cash disputes and small claims, with the evidence pack, a cover
--     letter per reason, deadlines and alerts.
--   * Leads: the source (Google, ChatGPT and the rest), the search terms and the landing page on every lead; a repeat
--     from the same person is marked and Sales merge it in one step.
--   * Recruiting and listings: ads and marketplace listings per service, to find contractors and to find clients, each
--     with a tracked link so its leads and applications are counted.
--   * Data checks: a registry of checks on a company's or a client's record (address outside Ontario, insurance or
--     WSIB missing, payouts account missing, phone not valid), shown as a pop-up to staff and to the company.
-- From CarmaCars 3110_r48cm_comms, 3190_r48fe_return_charges_evidence, 3191_r48fe_hiring_onboarding,
-- 3192_r48fe_dispute_kit, 3197_r48fe_data_checks and the r48 lead source work.
-- Car-only parts (renders, trackers, agreement car charges, deposits, owner splits) are not ported. Tips (0046) and the
-- books (0048) were already here. Phone alerts (push) are not in this build yet, so the push re-subscribe is not ported.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ settings
insert into app.settings (key, value, section, label, hint, is_public) values
  ('text_stale_minutes', '120', 'texts', 'Drop a text not sent within (minutes)', 'A text that waited this long is dropped, never sent late. The email of the same notice always goes.', false),
  ('text_retry_paused_minutes', '30', 'texts', 'While texts are paused, try again every (minutes)', 'Texts pause when the shared line is out of credits. One text tries the line again this often.', false),
  ('staff_inactive_days', '5', 'staff', 'Suspend a staff account after (days without the portal)', 'Days in a row. Admins are never suspended.', false),
  ('staff_inactive_warn_day', '3', 'staff', 'Warn on day', 'The day without use on which the person is warned by email.', false),
  ('staff_inactive_grace_from', to_jsonb(current_date::text), 'staff', 'Inactivity counts from', 'Nobody is suspended for days before this date.', false),
  ('academy_nudge_days', '[1, 2, 4]', 'staff', 'Academy reminders on days', 'Days without academy progress on which a reminder goes.', false),
  ('whatsapp_team_group_url', '""', 'staff', 'Team WhatsApp group invite link', 'Shown in the Work chats step.', false),
  ('whatsapp_sales_group_url', '""', 'staff', 'Sales WhatsApp group invite link', 'Shown to Sales and to anyone who passed the Sales academy path.', false),
  ('fee_evidence_gate', 'true', 'fees', 'A fee needs its evidence', 'A no-show, lockout, extra time or damage fee stays off every invoice until its evidence is attached or an Admin overrides with a reason.', false),
  ('fee_no_show_cents', '7500', 'fees', 'No-show fee (cents, before tax)', 'The crew arrived and nobody was there. 7500 is $75.', false),
  ('fee_lockout_cents', '5000', 'fees', 'Lockout fee (cents, before tax)', 'The crew could not get in (gate locked, no key, no water or power where it was promised).', false),
  ('fee_damage_photo_min', '2', 'fees', 'Photos needed on a damage claim', 'Before anyone is held liable.', false),
  ('dispute_warn_days', '[5, 2, 1]', 'disputes', 'Dispute deadline alerts (days before)', 'Finance is alerted this many days before a dispute answer is due.', false),
  ('lead_duplicate_days', '30', 'leads', 'Repeat lead window (days)', 'A new lead with the email or phone of an open lead from these days is marked a repeat.', false),
  ('listing_renew_days', '7', 'listings', 'Renew a posted listing after (days)', 'Marketplaces push old listings down. Staff get a To do to renew.', false),
  ('listing_min_crews', '2', 'listings', 'Active crews wanted per service', 'A service with fewer active crews is marked as needing contractors.', false),
  ('data_check_later_hours', '24', 'staff', 'Remind me later lasts (hours)', 'How long a data check pop-up stays closed after Remind me later.', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ texts: fall back, pause, drop
alter table app.text_outbox drop constraint text_outbox_status_check;
alter table app.text_outbox add constraint text_outbox_status_check check (status in ('queued', 'sent', 'failed', 'dropped', 'fell_back'));
alter table app.text_outbox add column outcome text check (outcome is null or length(outcome) <= 200);
create table app.text_line_state (
  id            boolean primary key default true check (id),
  paused_at     timestamptz,
  paused_reason text,
  last_try_at   timestamptz,
  alerted_on    date
);
insert into app.text_line_state default values;

-- A text that cannot go. Every urgent text rides on a notice whose email goes by itself, so the text is marked as
-- fallen back to that email; when the email itself did not go, the text is failed and says so.
create function app.text_fall_back(p_id uuid, p_why text) returns void language plpgsql security definer set search_path = '' as $$
declare t app.text_outbox; v_email text;
begin
  select * into t from app.text_outbox where id = p_id for update;
  if t.id is null or t.status not in ('queued', 'failed') then return; end if;
  select status into v_email from app.notification_outbox where id = t.outbox_id;
  if v_email in ('queued', 'sending', 'sent') then
    update app.text_outbox set status = 'fell_back', outcome = left('Not sent (' || p_why || '): the email of the same notice went', 200) where id = t.id;
  else
    update app.text_outbox set status = 'failed', outcome = left('Not sent (' || p_why || ') and no email went with it', 200) where id = t.id;
  end if;
end $$;

-- Before texts are taken: one that waited too long, or one about a job cancelled meanwhile, is dropped.
create function app.texts_tidy() returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; m integer;
begin
  update app.text_outbox set status = 'dropped', outcome = 'Dropped: not sent in time, so it would have gone late'
   where status = 'queued' and created_at < now() - make_interval(mins => greatest(app.setting_int('text_stale_minutes', 120), 10));
  get diagnostics n = row_count;
  update app.text_outbox t set status = 'dropped', outcome = 'Dropped: the job was cancelled'
    from public.cleanguys_jobs j
   where t.status = 'queued' and j.job_number = t.vars ->> 'job_number' and j.status = 'cancelled' and t.template not like '%cancel%' and t.template not like '%removed%';
  get diagnostics m = row_count;
  return n + m;
end $$;

create or replace function app.text_claim(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb; st app.text_line_state; q record; v_limit integer := 20;
begin
  perform app.texts_tidy();
  select * into st from app.text_line_state where id for update;
  if st.paused_at is not null then
    if st.last_try_at is not null and st.last_try_at >= now() - make_interval(mins => greatest(app.setting_int('text_retry_paused_minutes', 30), 5)) then
      for q in select id from app.text_outbox where status = 'queued' order by created_at loop perform app.text_fall_back(q.id, 'texts are paused'); end loop;
      return '[]'::jsonb;
    end if;
    -- one text tries the line again; the first that goes ends the pause
    update app.text_line_state set last_try_at = now() where id;
    v_limit := 1;
  end if;
  with due as (select id from app.text_outbox where status = 'queued' and attempts < 5 order by created_at limit v_limit for update skip locked),
  held as (update app.text_outbox t set attempts = t.attempts + 1 from due where t.id = due.id returning t.id, t.to_phone, t.template, t.vars)
  select coalesce(jsonb_agg(to_jsonb(held)), '[]'::jsonb) into v from held;
  return v;
end $$;

create or replace function app.text_result(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb; t app.text_outbox; v_paused text;
begin
  for r in select * from jsonb_array_elements(coalesce(p -> 'outcomes', '[]'::jsonb)) loop
    select * into t from app.text_outbox where id = (r ->> 'id')::uuid for update;
    continue when t.id is null or t.status <> 'queued';
    update app.text_outbox set last_error = left(r ->> 'error', 300) where id = t.id;
    if r ->> 'status' = 'sent' then
      update app.text_outbox set status = 'sent', sent_at = now(), last_error = null where id = t.id;
      update app.text_line_state set paused_at = null, paused_reason = null where id and paused_at is not null;
    elsif r ->> 'status' = 'paused' then
      v_paused := coalesce(nullif(left(r ->> 'error', 120), ''), 'out of text credits');
      update app.text_line_state set paused_at = coalesce(paused_at, now()), paused_reason = v_paused, last_try_at = now() where id;
      perform app.text_fall_back(t.id, 'the line is out of text credits');
    elsif r ->> 'status' = 'failed' then
      perform app.text_fall_back(t.id, 'the line refused it');
    elsif t.attempts >= 5 then
      perform app.text_fall_back(t.id, 'the line did not answer');
    end if;
  end loop;
  if v_paused is not null and (select alerted_on is distinct from current_date from app.text_line_state where id) then
    update app.text_line_state set alerted_on = current_date where id;
    perform app.notify_staff('staff_texts_not_sending', array['admin'], 'Texts are not sending: clients get the emails only', '/admin/settings',
      jsonb_build_object('reason', v_paused, 'retry_minutes', app.setting_int('text_retry_paused_minutes', 30)::text), 'urgent', 'texts-paused:' || current_date);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ staff: last seen, suspension after inactivity
alter table app.staff add column last_seen_at timestamptz, add column suspended_at timestamptz, add column suspended_reason text,
  add column restore_requested_at timestamptz, add column inactive_warned_at timestamptz;

-- Each signed-in request: is the session revoked, is the person active, are they suspended; marks them seen (at most
-- every 5 minutes). One definition (0015); it writes now, so it is no longer a plain read.
create or replace function app.session_state(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.staff;
begin
  select * into s from app.staff where id::text = p ->> 'staff_id';
  if s.id is not null and s.active and s.suspended_at is null and (s.last_seen_at is null or s.last_seen_at < now() - interval '5 minutes') then
    update app.staff set last_seen_at = now() where id = s.id;
  end if;
  return jsonb_build_object(
    'revoked', exists (select 1 from app.revoked_sessions r where r.sid = p ->> 'sid' or (r.sid = 'staff:' || (p ->> 'staff_id') and r.revoked_at >= to_timestamp(coalesce((p ->> 'since')::bigint, 0)))),
    'active', coalesce(s.active, false), 'role', s.role, 'suspended', s.suspended_at is not null);
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$from app.staff where id = p_staff and active;$o$,
  $n$from app.staff where id = p_staff and active and suspended_at is null;$n$);
select pg_temp.patch_fn('app.notify_staff(text, text[], text, text, jsonb, text, text)'::regprocedure,
  $o$from app.staff where active and (role = any (p_roles)$o$,
  $n$from app.staff where active and suspended_at is null and (role = any (p_roles)$n$);

create function app.first_name(p text) returns text language sql immutable set search_path = '' as $$ select split_part(btrim(coalesce(p, '')), ' ', 1) $$;

create function app.job_staff_inactivity() returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.staff; v_days integer := greatest(app.setting_int('staff_inactive_days', 5), 2); v_warn integer := app.setting_int('staff_inactive_warn_day', 3);
  v_from timestamptz := coalesce(nullif(app.setting_text('staff_inactive_grace_from', ''), '')::date, current_date)::timestamptz; v_since timestamptz; v_idle numeric; n_s integer := 0; n_w integer := 0;
begin
  for s in select * from app.staff where active and suspended_at is null and role <> 'admin' and not owner for update skip locked loop
    v_since := greatest(coalesce(s.last_seen_at, s.last_sign_in_at, s.created_at), v_from);
    v_idle := extract(epoch from now() - v_since) / 86400;
    if v_idle >= v_days then
      update app.staff set suspended_at = now(), suspended_reason = 'No use of the portal for ' || v_days || ' days in a row' where id = s.id;
      insert into app.audit_log (actor, action, subject, detail) values ('system', 'staff_suspended', s.id::text, jsonb_build_object('days', v_days, 'since', v_since));
      perform app.notify('staff_suspended', s.email, jsonb_build_object('first_name', app.first_name(s.name), 'days', v_days::text, 'restore_url', app.setting_text('site_origin') || '/staff-restore'), 'staff-suspended:' || s.id || ':' || current_date);
      perform app.notify_staff('staff_member_suspended', array['admin'], s.name || ' was suspended after ' || v_days || ' days without the portal', '/admin/staff-access',
        jsonb_build_object('staff_name', s.name, 'days', v_days::text), 'normal', 'staff-suspended-admin:' || s.id || ':' || current_date);
      n_s := n_s + 1;
    elsif v_idle >= v_warn and (s.inactive_warned_at is null or s.inactive_warned_at < v_since) then
      update app.staff set inactive_warned_at = now() where id = s.id;
      perform app.notify('staff_inactive_warning', s.email, jsonb_build_object('first_name', app.first_name(s.name), 'days', v_days::text, 'days_left', greatest(v_days - floor(v_idle)::integer, 1)::text,
        'url', app.setting_text('site_origin') || '/staff'), 'staff-inactive:' || s.id || ':' || current_date);
      n_w := n_w + 1;
    end if;
  end loop;
  -- the Work chats step needs its links: one Admin To do stays open while either is empty
  if (app.setting_text('whatsapp_team_group_url', '') = '' or app.setting_text('whatsapp_sales_group_url', '') = '')
     and not exists (select 1 from app.todo where source = 'whatsapp_links_missing' and done_at is null) then
    insert into app.todo (title, detail, priority, source, kind, role, due, url)
    values ('Paste the WhatsApp group invite links', 'Settings, section staff: the team group and the Sales group. New staff cannot finish the Work chats step without them.', 2, 'whatsapp_links_missing', 'setup', 'admin',
            (now() at time zone 'America/Toronto')::date, '/admin/settings');
  elsif app.setting_text('whatsapp_team_group_url', '') <> '' and app.setting_text('whatsapp_sales_group_url', '') <> '' then
    update app.todo set done_at = now(), closed_by = 'system' where source = 'whatsapp_links_missing' and done_at is null;
  end if;
  return jsonb_build_object('suspended', n_s, 'warned', n_w);
end $$;

-- The suspended person asks for access back (from /staff-restore; the door is closed to them, so the server passes the
-- id from their signed session).
create function app.staff_restore_request(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.staff;
begin
  select * into s from app.staff where id = (p ->> 'staff_id')::uuid and active for update;
  if s.id is null or s.suspended_at is null then return jsonb_build_object('ok', true, 'suspended', false); end if;
  if coalesce((p ->> 'ask')::boolean, false) and (s.restore_requested_at is null or s.restore_requested_at < now() - interval '1 day') then
    update app.staff set restore_requested_at = now() where id = s.id returning * into s;
    perform app.notify_staff('staff_restore_requested', array['admin'], s.name || ' asks for portal access back', '/admin/staff-access', jsonb_build_object('staff_name', s.name), 'urgent', 'staff-restore:' || s.id || ':' || current_date);
  end if;
  return jsonb_build_object('ok', true, 'suspended', true, 'reason', s.suspended_reason, 'requested_at', s.restore_requested_at);
end $$;

create function app.staff_restore(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.staff;
begin
  select * into s from app.staff where id = (p ->> 'staff_id')::uuid for update;
  if s.id is null or s.suspended_at is null then raise exception 'That person is not suspended.' using errcode = 'P0001'; end if;
  update app.staff set suspended_at = null, suspended_reason = null, restore_requested_at = null, inactive_warned_at = null, last_seen_at = now() where id = s.id;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'staff_restored', s.id::text, jsonb_build_object('was', s.suspended_reason));
  perform app.notify('staff_access_restored', s.email, jsonb_build_object('first_name', app.first_name(s.name), 'url', app.setting_text('site_origin') || '/staff'), 'staff-restored:' || s.id || ':' || now()::date);
  return jsonb_build_object('ok', true);
end $$;

create table app.academy_nudge (
  staff_id uuid not null references app.staff (id) on delete cascade,
  since    date not null,
  day      integer not null,
  sent_at  timestamptz not null default now(),
  primary key (staff_id, since, day)
);
create table app.staff_chat_join (
  staff_id  uuid not null references app.staff (id) on delete cascade,
  grp       text not null check (grp in ('team', 'sales')),
  tag       text not null,
  joined_at timestamptz not null default now(),
  primary key (staff_id, grp)
);

create function app.staff_access_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('days', app.setting_int('staff_inactive_days', 5), 'rows', coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role, 'owner', s.owner,
    'last_seen_at', coalesce(s.last_seen_at, s.last_sign_in_at), 'suspended_at', s.suspended_at, 'reason', s.suspended_reason, 'restore_requested_at', s.restore_requested_at,
    'chats', (select coalesce(jsonb_agg(j.grp order by j.grp), '[]'::jsonb) from app.staff_chat_join j where j.staff_id = s.id)) order by s.suspended_at desc nulls last, s.name), '[]'::jsonb))
  from app.staff s where s.active $$;

-- ------------------------------------------------------------------ academy reminders and the Work chats step
-- Staff whose path is not passed get a reminder on each listed day without progress (a lesson opened or a quiz taken).
create function app.job_academy_nudges() returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; d integer; n integer := 0;
  v_days integer[] := array(select x::integer from jsonb_array_elements_text(coalesce((select value from app.settings where key = 'academy_nudge_days'), '[1,2,4]')) x order by 1 desc);
begin
  for r in
    select s.id, s.email, s.name, x.left_n, greatest(s.created_at, (select max(viewed_at) from app.academy_lesson_view v where v.staff_id = s.id), (select max(created_at) from app.academy_attempt a where a.staff_id = s.id)) last_at
      from app.staff s cross join lateral (
        select count(*) left_n from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code
         where s.role = any (p.roles) and not exists (select 1 from app.academy_attempt a where a.staff_id = s.id and a.section_id = ps.section_id and a.passed)) x
     where s.active and s.suspended_at is null and s.role <> 'admin' and not s.owner and x.left_n > 0
  loop
    foreach d in array v_days loop
      if now() - r.last_at >= make_interval(days => d) and not exists (select 1 from app.academy_nudge where staff_id = r.id and since = r.last_at::date and day >= d) then
        insert into app.academy_nudge (staff_id, since, day) values (r.id, r.last_at::date, d);
        perform app.notify('staff_academy_nudge', r.email, jsonb_build_object('first_name', app.first_name(r.name), 'sections_left', r.left_n::text, 'url', app.setting_text('site_origin') || '/staff/academy'),
          'academy-nudge:' || r.id || ':' || r.last_at::date || ':' || d);
        insert into app.alert (staff_id, code, tier, title, url, grp) values (r.id, 'staff_academy_nudge', 'normal', r.left_n || ' academy sections to go: pick up where you left off', '/staff/academy', 'academy');
        n := n + 1;
        exit;
      end if;
    end loop;
  end loop;
  if n > 0 then perform app.live_bump(array['alerts']); end if;
  return jsonb_build_object('n', n);
end $$;

create function app.role_label(p_role text) returns text language sql immutable set search_path = '' as $$
  select case p_role when 'sales' then 'Sales' when 'dispatch' then 'Dispatch' when 'finance' then 'Finance' when 'admin' then 'Admin' else initcap(p_role) end $$;

-- The Work chats step: the groups this person joins, the member tag written for them, and what they have confirmed.
create function app.work_chats(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s app.staff; v_sales boolean;
begin
  select * into s from app.staff where id = app.actor();
  v_sales := s.role in ('sales', 'admin') or s.owner or (exists (select 1 from app.academy_path_section ps where ps.path_code = 'sales')
    and not exists (select 1 from app.academy_path_section ps where ps.path_code = 'sales'
      and not exists (select 1 from app.academy_attempt a where a.staff_id = s.id and a.section_id = ps.section_id and a.passed)));
  return jsonb_build_object('tag', app.first_name(s.name) || ' - ' || app.role_label(s.role), 'admin', s.role = 'admin' or s.owner,
    'groups', (select jsonb_agg(jsonb_build_object('grp', g.grp, 'title', g.title, 'url', nullif(app.setting_text(g.k, ''), ''),
        'joined_at', (select joined_at from app.staff_chat_join j where j.staff_id = s.id and j.grp = g.grp)) order by g.o)
      from (values ('team', 'Team group', 'whatsapp_team_group_url', 1), ('sales', 'Sales group', 'whatsapp_sales_group_url', 2)) g (grp, title, k, o) where g.grp = 'team' or v_sales));
end $$;

create function app.work_chat_confirm(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.staff; v_grp text := p ->> 'grp';
begin
  select * into s from app.staff where id = app.actor();
  if v_grp is null or v_grp not in ('team', 'sales') then raise exception 'Choose the group.' using errcode = 'P0001'; end if;
  if not coalesce((p ->> 'joined')::boolean, false) or not coalesce((p ->> 'tag_set')::boolean, false) then
    raise exception 'Tick both: you joined the group, and you set your member tag in it.' using errcode = 'P0001';
  end if;
  insert into app.staff_chat_join (staff_id, grp, tag) values (s.id, v_grp, app.first_name(s.name) || ' - ' || app.role_label(s.role))
  on conflict (staff_id, grp) do update set tag = excluded.tag, joined_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ leads: source, search terms, landing page, repeats
alter table app.lead add column source_detail text, add column search_terms text check (length(search_terms) <= 200), add column landing text check (length(landing) <= 300),
  add column referrer text check (length(referrer) <= 300), add column campaign text check (length(campaign) <= 80),
  add column duplicate_of uuid references app.lead (id) on delete set null, add column merged_into uuid references app.lead (id) on delete set null;
create index lead_duplicate_of on app.lead (duplicate_of) where duplicate_of is not null;
create index lead_merged_into on app.lead (merged_into) where merged_into is not null;
create index lead_campaign on app.lead (campaign) where campaign is not null;

-- Where a visit came from, in plain words: the tagged source of a link first, then the site that sent the visitor.
create function app.lead_source_of(p_referrer text, p_utm jsonb) returns text language sql immutable set search_path = '' as $$
  select case
    when x.s ~ 'kijiji' then 'Kijiji listing' when x.s ~ 'marketplace' then 'Facebook Marketplace listing' when x.s ~ 'craigslist' then 'Craigslist listing'
    when x.s ~ 'nextdoor' then 'Nextdoor' when x.s ~ 'indeed' then 'Indeed' when x.s ~ 'homestars' then 'HomeStars'
    when x.s ~ 'chatgpt|openai' then 'ChatGPT' when x.s ~ 'perplexity' then 'Perplexity' when x.s ~ 'claude|anthropic' then 'Claude' when x.s ~ 'gemini|bard' then 'Gemini' when x.s ~ 'copilot' then 'Copilot'
    when x.s ~ 'google' and (x.m ~ 'cpc|ppc|paid|ads' or x.gclid) then 'Google ad' when x.s ~ 'google' then 'Google search'
    when x.s ~ 'bing' then 'Bing search' when x.s ~ 'duckduckgo' then 'DuckDuckGo search' when x.s ~ 'yahoo' then 'Yahoo search'
    when x.s ~ 'facebook|fb\.|^fb$|instagram|meta' and x.m ~ 'cpc|ppc|paid|ads' then 'Meta ad' when x.s ~ 'instagram' then 'Instagram' when x.s ~ 'facebook|fb\.|^fb$' then 'Facebook'
    when x.s ~ 'tiktok' then 'TikTok' when x.s ~ 'youtube' then 'YouTube' when x.s ~ 'linkedin' then 'LinkedIn'
    when x.s <> '' then left(x.s, 60) else 'Direct' end
  from (select lower(coalesce(nullif(p_utm ->> 'utm_source', ''), nullif(p_utm ->> 'source', ''), substring(coalesce(p_referrer, '') from '^(?:https?://)?(?:www\.)?([^/?#]+)'), '')) s,
               lower(coalesce(p_utm ->> 'utm_medium', p_utm ->> 'medium', '')) m, coalesce(p_utm ->> 'gclid', '') <> '' gclid) x $$;

-- Fill a lead's source from what the form sent, or from the visitor's first visit; mark a repeat of an open lead.
create function app.lead_source_fill(p_lead uuid, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare l app.lead; v record; v_utm jsonb; v_ref text; v_land text; v_dup uuid;
begin
  select * into l from app.lead where id = p_lead;
  if l.id is null then return; end if;
  if l.source_detail is null then
    select s.landing, s.referrer, s.utm into v from app.visitor_session s where l.visitor is not null and s.vid::text = l.visitor order by s.first_at limit 1;
    v_utm := coalesce(nullif(case when jsonb_typeof(p -> 'utm') = 'object' then p -> 'utm' end, '{}'::jsonb), v.utm, '{}'::jsonb);
    v_ref := coalesce(nullif(left(p ->> 'referrer', 300), ''), v.referrer);
    v_land := coalesce(nullif(left(p ->> 'landing', 300), ''), v.landing, l.path);
    update app.lead set source_detail = app.lead_source_of(v_ref, v_utm), referrer = v_ref, landing = v_land,
      search_terms = nullif(left(coalesce(nullif(p ->> 'search_terms', ''), v_utm ->> 'utm_term', v_utm ->> 'term', substring(coalesce(v_ref, '') from '[?&]q=([^&#]+)')), 200), ''),
      campaign = nullif(left(coalesce(v_utm ->> 'utm_campaign', v_utm ->> 'campaign'), 80), '') where id = l.id;
  end if;
  if l.duplicate_of is null and l.merged_into is null then
    select d.id into v_dup from app.lead d
     where d.id <> l.id and d.merged_into is null and d.duplicate_of is null and d.status in ('new', 'contacted', 'qualified', 'quoted') and d.created_at < l.created_at
       and d.created_at > now() - make_interval(days => app.setting_int('lead_duplicate_days', 30))
       and ((l.email is not null and d.email = l.email) or (l.phone is not null and d.phone = l.phone))
     order by d.created_at limit 1;
    if v_dup is not null then update app.lead set duplicate_of = v_dup where id = l.id; end if;
  end if;
end $$;

select pg_temp.patch_fn('app.lead_upsert(jsonb, text)'::regprocedure, $o$  returning id into v_id;$o$, $n$  returning id into v_id;
  perform app.lead_source_fill(v_id, p);$n$);

select pg_temp.patch_fn('app.lead_row(app.lead)'::regprocedure, $o$'message', l.message,$o$,
  $n$'message', l.message, 'source_detail', l.source_detail, 'search_terms', l.search_terms, 'landing', l.landing, 'campaign', l.campaign, 'merged_into', l.merged_into,
    'duplicate_of', case when l.duplicate_of is not null then (select jsonb_build_object('id', d.id, 'name', d.name, 'created_at', d.created_at, 'status', d.status) from app.lead d where d.id = l.duplicate_of) end,
    'repeats', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'created_at', d.created_at, 'form', d.form) order by d.created_at), '[]'::jsonb) from app.lead d where d.duplicate_of = l.id and d.merged_into is null),$n$);
select pg_temp.patch_fn('app.leads_list(jsonb)'::regprocedure, $o$       and app.lead_seen(l.owner_id)$o$, $n$       and app.lead_seen(l.owner_id) and l.merged_into is null$n$);

-- Merge a repeat into the lead it repeats: its requests, notes, To dos and visits move over, missing details are filled.
create function app.lead_merge(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d app.lead; k app.lead;
begin
  select * into d from app.lead where id = (p ->> 'id')::uuid for update;
  if d.id is null or d.merged_into is not null then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  select * into k from app.lead where id = coalesce((p ->> 'into')::uuid, d.duplicate_of) and merged_into is null for update;
  if k.id is null or k.id = d.id then raise exception 'Choose the lead to keep.' using errcode = 'P0001'; end if;
  if not (app.lead_seen(d.owner_id) and app.lead_seen(k.owner_id)) then raise exception 'One of these leads belongs to someone else.' using errcode = '42501'; end if;
  update app.quote_request set lead_id = k.id where lead_id = d.id;
  update app.lead_note set lead_id = k.id where lead_id = d.id;
  update app.todo set lead_id = k.id, url = '/staff/leads/' || k.id where lead_id = d.id;
  update app.visitor_session set lead_id = k.id where lead_id = d.id;
  update app.lead set name = coalesce(name, d.name), email = coalesce(email, d.email), phone = coalesce(phone, d.phone), city = coalesce(city, d.city), postal = coalesce(postal, d.postal),
    service_slug = coalesce(service_slug, d.service_slug), area_slug = coalesce(area_slug, d.area_slug), message = coalesce(message, d.message), visitor = coalesce(visitor, d.visitor),
    consent_marketing = consent_marketing or d.consent_marketing, updated_at = now() where id = k.id;
  update app.lead set merged_into = k.id, duplicate_of = k.id, status = 'lost', dedupe_key = null, updated_at = now() where id = d.id;
  update app.lead set duplicate_of = k.id where duplicate_of = d.id and id <> k.id;
  insert into app.lead_note (lead_id, staff_id, body) values (k.id, app.actor(), 'Merged a repeat from ' || to_char(d.created_at at time zone 'America/Toronto', 'FMMonth FMDD') || coalesce(' (' || d.source_detail || ')', ''));
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'lead.merge', k.id::text, jsonb_build_object('merged', d.id));
  perform app.live_bump(array['leads', 'todos']);
  return jsonb_build_object('ok', true, 'id', k.id);
end $$;

-- ------------------------------------------------------------------ one-press referral: a lead that is a contractor
alter table public.cleanguys_fleets add column source text check (length(source) <= 60), add column source_campaign text check (length(source_campaign) <= 80),
  add column referred_by text check (length(referred_by) <= 160);
create table app.role_referral (
  token      uuid primary key default gen_random_uuid(),
  lead_id    uuid not null references app.lead (id) on delete cascade,
  created_by uuid references app.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  used_at    timestamptz
);
create index role_referral_lead on app.role_referral (lead_id);
create index role_referral_by on app.role_referral (created_by);

-- Sales: this lead is a contractor looking for work. One press emails them the application with their details in it.
create function app.lead_refer_sub(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare l app.lead; r app.role_referral;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid and app.lead_seen(owner_id) for update;
  if l.id is null then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.email is null then raise exception 'This lead has no email address. Ask for one, then send the application.' using errcode = 'P0001'; end if;
  insert into app.role_referral (lead_id, created_by) values (l.id, app.actor()) returning * into r;
  perform app.notify('subcontractor_referral_invite', l.email, jsonb_build_object('first_name', app.first_name(l.name),
    'apply_url', app.setting_text('site_origin') || '/become-a-subcontractor?from=' || r.token::text), 'sub-referral:' || l.id);
  insert into app.lead_note (lead_id, staff_id, body) values (l.id, app.actor(), 'Sent the subcontractor application with their details filled in');
  update app.lead set status = 'lost', next_step = 'Referred to the subcontractor application', updated_at = now() where id = l.id and status in ('new', 'contacted', 'qualified');
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;

-- The application page reads what to fill in (good for 30 days, until it is used).
create function app.sub_referral_prefill(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('contact', l.name, 'email', l.email, 'phone', l.phone, 'city', l.city, 'service', l.service_slug, 'area', l.area_slug)
    from app.role_referral r join app.lead l on l.id = r.lead_id
   where coalesce(p ->> 'token', '') ~ '^[0-9a-f-]{36}$' and r.token = (p ->> 'token')::uuid and r.used_at is null and r.created_at > now() - interval '30 days' $$;

select pg_temp.patch_fn('app.sub_apply(jsonb)'::regprocedure, $o$  returning * into f;$o$, $n$  returning * into f;
  -- where the application came from (0050): a listing's tracked link, a referral from Sales, or what the applicant wrote
  update public.cleanguys_fleets set source = nullif(left(app.lead_source_of(p ->> 'referrer', coalesce(case when jsonb_typeof(p -> 'utm') = 'object' then p -> 'utm' end, '{}'::jsonb)), 60), ''),
    source_campaign = nullif(left(p #>> '{utm,utm_campaign}', 80), ''),
    referred_by = coalesce((select 'Sales: ' || coalesce(s.name, 'staff') from app.role_referral r left join app.staff s on s.id = r.created_by
        where coalesce(p ->> 'from', '') ~ '^[0-9a-f-]{36}$' and r.token = (p ->> 'from')::uuid), nullif(left(btrim(p ->> 'referred_by'), 160), ''))
   where id = f.id;
  update app.role_referral set used_at = now() where coalesce(p ->> 'from', '') ~ '^[0-9a-f-]{36}$' and token = (p ->> 'from')::uuid and used_at is null;$n$);

-- ------------------------------------------------------------------ recruiting and listings
create sequence app.listing_number start 1001;
create table app.listing (
  id           uuid primary key default gen_random_uuid(),
  number       text not null unique default 'CG-L-' || nextval('app.listing_number'),
  audience     text not null check (audience in ('contractor', 'customer')),
  service_slug text not null references app.service (slug),
  area_slug    text references app.service_area (slug),
  channel      text not null check (channel in ('kijiji', 'facebook_marketplace', 'facebook_group', 'craigslist', 'nextdoor', 'indeed', 'google_business', 'homestars', 'instagram', 'google_ads', 'meta_ads', 'other')),
  title        text not null check (length(btrim(title)) between 5 and 120),
  body         text not null check (length(btrim(body)) between 20 and 4000),
  link         text not null,
  status       text not null default 'draft' check (status in ('draft', 'posted', 'ended')),
  posted_url   text check (posted_url is null or posted_url ~ '^https://[^[:space:]]{4,255}$'),
  posted_at    timestamptz,
  renew_at     timestamptz,
  ended_at     timestamptz,
  created_by   uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index listing_service on app.listing (service_slug);
create index listing_area on app.listing (area_slug);
create index listing_created_by on app.listing (created_by);

-- A draft written from the service and the area, with the tracked link that counts what it brings in.
create function app.listing_draft(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.service; a app.service_area; v_aud text := p ->> 'audience'; v_ch text := p ->> 'channel'; v_place text; v_title text; v_body text; r app.listing; v_path text;
  v_name text := app.setting_text('business_name', 'CleanGuys'); v_phone text := app.setting_text('support_phone', '');
begin
  select * into s from app.service where slug = p ->> 'service' and active;
  if s.slug is null then raise exception 'Choose the service.' using errcode = 'P0001'; end if;
  if v_aud is null or v_aud not in ('contractor', 'customer') then raise exception 'Choose who the listing is for: contractors or clients.' using errcode = 'P0001'; end if;
  if v_ch is null or v_ch not in ('kijiji', 'facebook_marketplace', 'facebook_group', 'craigslist', 'nextdoor', 'indeed', 'google_business', 'homestars', 'instagram', 'google_ads', 'meta_ads', 'other') then
    raise exception 'Choose where it will be posted.' using errcode = 'P0001';
  end if;
  select * into a from app.service_area where slug = p ->> 'area' and active;
  v_place := coalesce(a.name, 'the Greater Toronto Area');
  if v_aud = 'contractor' then
    v_title := left(s.name || ' crews wanted in ' || v_place || ': steady paid jobs', 120);
    v_body := v_name || ' is looking for insured ' || lower(s.name) || ' crews in ' || v_place || '.' || E'\n\n'
      || 'What you get: booked, paid jobs near you, your price agreed before you accept, payouts a few days after each job, and tips paid out in full.' || E'\n'
      || 'What we ask: liability insurance, WSIB clearance, your own equipment, and before and after photos on every job.' || E'\n\n'
      || 'Apply in 5 minutes. We answer within one business day.';
    v_path := '/become-a-subcontractor';
  else
    v_title := left(s.name || ' in ' || v_place || ': free quote today', 120);
    v_body := 'Need ' || lower(s.name) || ' in ' || v_place || '? ' || v_name || ' sends insured local crews, with a written quote before any work and before and after photos when it is done.' || E'\n\n'
      || 'Ask for a free quote online in 2 minutes' || case when v_phone <> '' then ', or call ' || v_phone else '' end || '. Pay by card or e-transfer after the job.';
    v_path := '/services/' || s.slug || coalesce('/' || a.slug, '');
  end if;
  insert into app.listing (audience, service_slug, area_slug, channel, title, body, link, created_by)
  values (v_aud, s.slug, a.slug, v_ch, v_title, v_body, '', app.actor()) returning * into r;
  update app.listing set link = app.setting_text('site_origin') || v_path || '?utm_source=' || v_ch || '&utm_medium=' || case when v_ch like '%\_ads' then 'cpc' else 'listing' end || '&utm_campaign=' || r.number
   where id = r.id returning * into r;
  perform app.live_bump(array['listings']);
  return jsonb_build_object('ok', true, 'id', r.id, 'number', r.number);
end $$;

create function app.listing_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r app.listing; v_to text := p ->> 'status';
begin
  select * into r from app.listing where id = (p ->> 'id')::uuid for update;
  if r.id is null then raise exception 'That listing was not found.' using errcode = 'P0001'; end if;
  if p ? 'title' or p ? 'body' then
    if length(btrim(coalesce(p ->> 'title', ''))) < 5 or length(btrim(coalesce(p ->> 'body', ''))) < 20 then raise exception 'Write a title and the text of the listing.' using errcode = 'P0001'; end if;
    update app.listing set title = left(btrim(p ->> 'title'), 120), body = left(btrim(p ->> 'body'), 4000) where id = r.id;
  end if;
  if v_to = 'posted' then
    if coalesce(p ->> 'posted_url', '') !~ '^https://[^[:space:]]{4,255}$' then raise exception 'Paste the address of the live listing (it starts with https://).' using errcode = 'P0001'; end if;
    update app.listing set status = 'posted', posted_url = p ->> 'posted_url', posted_at = coalesce(posted_at, now()), ended_at = null,
      renew_at = now() + make_interval(days => greatest(app.setting_int('listing_renew_days', 7), 1)) where id = r.id;
    update app.todo set done_at = now(), closed_by = 'system' where source = 'listing_renew:' || r.id and done_at is null;
  elsif v_to = 'renewed' then
    if r.status <> 'posted' then raise exception 'Only a posted listing is renewed.' using errcode = 'P0001'; end if;
    update app.listing set renew_at = now() + make_interval(days => greatest(app.setting_int('listing_renew_days', 7), 1)) where id = r.id;
    update app.todo set done_at = now(), closed_by = app.actor()::text where source = 'listing_renew:' || r.id and done_at is null;
  elsif v_to = 'ended' then
    update app.listing set status = 'ended', ended_at = now(), renew_at = null where id = r.id;
    update app.todo set done_at = now(), closed_by = 'system' where source = 'listing_renew:' || r.id and done_at is null;
  elsif v_to is not null then raise exception 'That step is not available.' using errcode = 'P0001';
  end if;
  perform app.live_bump(array['listings', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

-- The listings with what each brought in, and per service how many crews are active (where contractors are needed).
create function app.listings_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'number', r.number, 'audience', r.audience, 'service', s.name, 'service_slug', r.service_slug,
        'area', (select name from app.service_area a where a.slug = r.area_slug), 'channel', r.channel, 'title', r.title, 'body', r.body, 'link', r.link, 'status', r.status,
        'posted_url', r.posted_url, 'posted_at', r.posted_at, 'renew_at', r.renew_at, 'renew_due', r.status = 'posted' and r.renew_at <= now(),
        'leads', (select count(*) from app.lead l where l.campaign = r.number), 'applications', (select count(*) from public.cleanguys_fleets f where f.source_campaign = r.number))
      order by (r.status = 'ended'), r.created_at desc), '[]'::jsonb) from app.listing r join app.service s on s.slug = r.service_slug),
    'services', (select coalesce(jsonb_agg(jsonb_build_object('slug', s.slug, 'name', s.name,
        'crews', (select count(*) from public.cleanguys_fleets f where f.status = 'active' and s.slug = any (f.services)),
        'needs_contractors', (select count(*) from public.cleanguys_fleets f where f.status = 'active' and s.slug = any (f.services)) < app.setting_int('listing_min_crews', 2),
        'contractor_listings', (select count(*) from app.listing r where r.service_slug = s.slug and r.audience = 'contractor' and r.status = 'posted'),
        'customer_listings', (select count(*) from app.listing r where r.service_slug = s.slug and r.audience = 'customer' and r.status = 'posted')) order by s.sort), '[]'::jsonb) from app.service s where s.active),
    'areas', (select coalesce(jsonb_agg(jsonb_build_object('slug', a.slug, 'name', a.name) order by a.sort), '[]'::jsonb) from app.service_area a where a.active)) $$;

create function app.job_listings() returns jsonb language plpgsql security definer set search_path = '' as $$
declare r app.listing; n integer := 0;
begin
  for r in select * from app.listing l where l.status = 'posted' and l.renew_at <= now() and not exists (select 1 from app.todo t where t.source = 'listing_renew:' || l.id and t.done_at is null) loop
    insert into app.todo (title, detail, priority, source, kind, role, due, url)
    values ('Renew listing ' || r.number || ' on ' || replace(r.channel, '_', ' '), r.title, 3, 'listing_renew:' || r.id, 'listing', 'sales', (now() at time zone 'America/Toronto')::date, '/staff/listings');
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['todos']); end if;
  return jsonb_build_object('n', n);
end $$;

-- ------------------------------------------------------------------ damage claims
create sequence app.damage_claim_number start 1001;
create table app.damage_claim (
  id           uuid primary key default gen_random_uuid(),
  number       text not null unique default 'CG-D-' || nextval('app.damage_claim_number'),
  job_id       uuid not null references public.cleanguys_jobs (id) on delete cascade,
  issue_id     uuid references app.job_issue (id) on delete set null,
  reported_by  text not null check (reported_by in ('client', 'crew', 'staff')),
  description  text not null check (length(btrim(description)) between 10 and 2000),
  amount_cents integer check (amount_cents >= 0),
  liable       text not null default 'unknown' check (liable in ('unknown', 'client', 'crew', 'company', 'nobody')),
  status       text not null default 'open' check (status in ('open', 'decided', 'closed')),
  resolution   text check (length(resolution) <= 1000),
  override_reason text check (length(override_reason) <= 500),
  created_by   uuid references app.staff (id) on delete set null,
  decided_by   uuid references app.staff (id) on delete set null,
  decided_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index damage_claim_job on app.damage_claim (job_id);
create index damage_claim_issue on app.damage_claim (issue_id);
create index damage_claim_created_by on app.damage_claim (created_by);
create index damage_claim_decided_by on app.damage_claim (decided_by);

-- ------------------------------------------------------------------ evidence for every fee
alter table app.job_charge drop constraint job_charge_kind_check;
alter table app.job_charge add constraint job_charge_kind_check check (kind in ('extra', 'added_hours', 'no_show', 'lockout', 'extra_time', 'damage'));
alter table app.job_charge add column evidence_status text not null default 'not_required' check (evidence_status in ('not_required', 'ok', 'needs_evidence', 'overridden')),
  add column note text check (length(note) <= 1000), add column override_reason text check (length(override_reason) <= 500),
  add column overridden_by uuid references app.staff (id) on delete set null, add column claim_id uuid references app.damage_claim (id) on delete set null,
  add column notified_at timestamptz;
create index job_charge_overridden_by on app.job_charge (overridden_by);
create index job_charge_claim on app.job_charge (claim_id);
update app.job_charge set notified_at = created_at;

-- The registry: for each kind of fee, the evidence it needs before it can be billed, and who captures what is missing.
create table app.fee_rule (
  kind        text primary key,
  label       text not null,
  photos_min  integer not null default 0,
  needs_note  boolean not null default false,
  needs_clock boolean not null default false,
  needs_claim boolean not null default false,
  amount_key  text,
  role        text not null default 'dispatch',
  how         text not null
);
insert into app.fee_rule (kind, label, photos_min, needs_note, needs_clock, needs_claim, amount_key, role, how) values
  ('extra', 'Extra work', 0, false, false, false, null, 'dispatch', 'Agreed with the client before the work: the label says what it is.'),
  ('added_hours', 'Added hours', 0, false, false, false, null, 'dispatch', 'Asked for by the client and approved as a change.'),
  ('no_show', 'No-show fee', 1, true, false, false, 'fee_no_show_cents', 'dispatch', 'A photo taken at the address at the booked time, and what happened: who was called, when, and how long the crew waited.'),
  ('lockout', 'Lockout fee', 1, true, false, false, 'fee_lockout_cents', 'dispatch', 'A photo of what stopped the crew (the locked gate, no water or power), and who was called.'),
  ('extra_time', 'Extra time', 0, true, true, false, 'added_hour_cents', 'dispatch', 'The crew''s clock record for the job, and why the job ran over.'),
  ('damage', 'Damage', 0, false, false, true, null, 'dispatch', 'A damage claim with its photos and description, decided as the client''s liability.');

create table app.evidence (
  id          uuid primary key default gen_random_uuid(),
  charge_id   uuid references app.job_charge (id) on delete cascade,
  claim_id    uuid references app.damage_claim (id) on delete cascade,
  kind        text not null check (kind in ('photo', 'job_photo', 'note')),
  storage_key text check (storage_key is null or storage_key ~ '^evidence/[a-z0-9/-]+\.(jpg|png|webp|pdf)$'),
  photo_id    uuid references public.cleanguys_job_photos (id) on delete cascade,
  note        text check (length(note) <= 1000),
  added_by    uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  check ((charge_id is null) <> (claim_id is null)),
  check ((kind = 'photo' and storage_key is not null) or (kind = 'job_photo' and photo_id is not null) or (kind = 'note' and length(btrim(note)) >= 5))
);
create index evidence_charge on app.evidence (charge_id);
create index evidence_claim on app.evidence (claim_id);
create index evidence_photo on app.evidence (photo_id);
create index evidence_added_by on app.evidence (added_by);
create unique index evidence_job_photo_once on app.evidence (coalesce(charge_id, claim_id), photo_id) where photo_id is not null;

create function app.claim_photos(p_claim uuid) returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from app.evidence where claim_id = p_claim and kind in ('photo', 'job_photo') $$;

-- What a fee has and what it still needs.
create function app.fee_evidence(p_charge uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  with c as (select * from app.job_charge where id = p_charge),
  r as (select fr.* from app.fee_rule fr, c where fr.kind = c.kind),
  have as (select
      (select count(*)::integer from app.evidence e where e.charge_id = p_charge and e.kind in ('photo', 'job_photo')) + coalesce((select app.claim_photos(c.claim_id) from c), 0) photos,
      (select coalesce(nullif(btrim(c.note), ''), '') <> '' from c) or exists (select 1 from app.evidence e where e.charge_id = p_charge and e.kind = 'note') note,
      exists (select 1 from public.cleanguys_time_entries t, c where t.job_id = c.job_id and t.clock_in is not null and t.clock_out is not null) clock,
      exists (select 1 from app.damage_claim d, c where d.id = c.claim_id and d.liable = 'client' and d.status in ('decided', 'closed')
        and (d.override_reason is not null or app.claim_photos(d.id) >= app.setting_int('fee_damage_photo_min', 2))) claim),
  m as (select array_remove(array[
      case when have.photos < r.photos_min then (r.photos_min - have.photos) || ' more photo' || case when r.photos_min - have.photos > 1 then 's' else '' end end,
      case when r.needs_note and not have.note then 'what happened, in words' end,
      case when r.needs_clock and not have.clock then 'the crew''s clock record (in and out) for this job' end,
      case when r.needs_claim and not have.claim then 'a damage claim decided as the client''s liability, with its photos' end], null) needs from r, have)
  select jsonb_build_object('photos', have.photos, 'photos_needed', r.photos_min, 'note', have.note, 'clock', have.clock, 'claim', have.claim, 'how', r.how, 'role', r.role,
    'missing', to_jsonb(m.needs), 'complete', cardinality(m.needs) = 0,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'key', coalesce(e.storage_key, (select storage_key from public.cleanguys_job_photos jp where jp.id = e.photo_id)), 'note', e.note,
        'by', (select name from app.staff where id = e.added_by), 'at', e.created_at) order by e.created_at), '[]'::jsonb) from app.evidence e where e.charge_id = p_charge))
  from r, have, m $$;

-- Keep a fee's state in step with its evidence: blocked while something is missing (a To do says what), billable and
-- the client told once it is all there.
create function app.fee_evidence_sync(p_charge uuid) returns text language plpgsql security definer set search_path = '' as $$
declare c app.job_charge; j public.cleanguys_jobs; v jsonb; v_to text; r app.fee_rule;
begin
  select * into c from app.job_charge where id = p_charge for update;
  if c.id is null or c.evidence_status in ('not_required', 'overridden') or c.invoice_id is not null then return c.evidence_status; end if;
  select * into j from public.cleanguys_jobs where id = c.job_id;
  select * into r from app.fee_rule where kind = c.kind;
  v := app.fee_evidence(c.id);
  v_to := case when (v ->> 'complete')::boolean or not app.setting_bool('fee_evidence_gate', true) then 'ok' else 'needs_evidence' end;
  if v_to is distinct from c.evidence_status then update app.job_charge set evidence_status = v_to where id = c.id; end if;
  if v_to = 'needs_evidence' then
    if not exists (select 1 from app.todo where source = 'fee_evidence:' || c.id and done_at is null) then
      insert into app.todo (title, detail, priority, source, kind, role, due, job_id, url)
      values ('Attach the evidence for the ' || lower(r.label) || ' on job ' || j.job_number, (select string_agg(x, '; ') from jsonb_array_elements_text(v -> 'missing') x), 1, 'fee_evidence:' || c.id, 'fee_evidence', r.role,
              (now() at time zone 'America/Toronto')::date, j.id, '/staff/jobs/' || j.id);
      perform app.notify_staff('staff_fee_evidence', array[r.role], 'A ' || lower(r.label) || ' on job ' || j.job_number || ' waits for its evidence', '/staff/jobs/' || j.id,
        jsonb_build_object('job_number', j.job_number, 'fee', r.label, 'amount', app.money(c.amount_cents), 'missing', (select string_agg(x, '; ') from jsonb_array_elements_text(v -> 'missing') x)), 'normal', 'staff_fee_evidence:' || c.id);
    else
      update app.todo set detail = (select string_agg(x, '; ') from jsonb_array_elements_text(v -> 'missing') x) where source = 'fee_evidence:' || c.id and done_at is null;
    end if;
  else
    update app.todo set done_at = now(), closed_by = 'system' where source = 'fee_evidence:' || c.id and done_at is null;
    perform app.fee_released(c.id);
  end if;
  perform app.live_bump(array['jobs', 'todos']);
  return v_to;
end $$;

-- A fee that may be billed now: the client is told once, and after the invoice it becomes its own invoice at once.
create function app.fee_released(p_charge uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c app.job_charge; j public.cleanguys_jobs;
begin
  select * into c from app.job_charge where id = p_charge;
  if c.id is null or c.notified_at is not null or c.evidence_status = 'needs_evidence' then return; end if;
  select * into j from public.cleanguys_jobs where id = c.job_id;
  update app.job_charge set notified_at = now() where id = c.id;
  perform app.notify('client_extra_charge', j.customer_email, jsonb_build_object('first_name', (select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where id = j.customer_id),
    'job_number', j.job_number, 'label', c.label, 'amount', app.money(c.amount_cents + c.tax_cents), 'later', j.status not in ('invoiced', 'paid')), 'client_extra_charge:' || c.id);
  if j.status in ('invoiced', 'paid') and not exists (select 1 from public.cleanguys_invoices where job_id = j.id and status not in ('paid', 'void')) then
    perform app.invoice_make(jsonb_build_object('job_id', j.id));
  end if;
end $$;

-- The database refuses to bill a blocked fee, whatever the entry point.
create function app.job_charge_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.invoice_id is not null and old.invoice_id is null and new.evidence_status = 'needs_evidence' then
    raise exception 'This fee is blocked until its evidence is attached.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger job_charge_guard before update of invoice_id on app.job_charge for each row execute function app.job_charge_guard();

create function app.evidence_sync_trg() returns trigger language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  if tg_table_name = 'evidence' then
    if new.charge_id is not null then perform app.fee_evidence_sync(new.charge_id); end if;
    for c in select id from app.job_charge where new.claim_id is not null and claim_id = new.claim_id and evidence_status = 'needs_evidence' loop perform app.fee_evidence_sync(c.id); end loop;
  elsif tg_table_name = 'cleanguys_time_entries' then
    for c in select id from app.job_charge where job_id = new.job_id and evidence_status = 'needs_evidence' loop perform app.fee_evidence_sync(c.id); end loop;
  else
    for c in select id from app.job_charge where claim_id = new.id and evidence_status = 'needs_evidence' loop perform app.fee_evidence_sync(c.id); end loop;
  end if;
  return null;
end $$;
create trigger evidence_sync after insert on app.evidence for each row execute function app.evidence_sync_trg();
create trigger time_entry_evidence after insert or update of clock_out on public.cleanguys_time_entries for each row execute function app.evidence_sync_trg();
create trigger damage_claim_evidence after update of liable, status, override_reason on app.damage_claim for each row execute function app.evidence_sync_trg();

-- job money leaves a blocked fee out of the total and the balance, and says which fees wait for evidence
select pg_temp.patch_fn('app.job_money(uuid)'::regprocedure,
  $o$from app.job_charge where job_id = p_job),$o$, $n$from app.job_charge where job_id = p_job and evidence_status <> 'needs_evidence'),$n$);
select pg_temp.patch_fn('app.job_money(uuid)'::regprocedure,
  $o$'invoiced', c.invoice_id is not null, 'created_at', c.created_at)$o$,
  $n$'invoiced', c.invoice_id is not null, 'created_at', c.created_at, 'evidence_status', c.evidence_status, 'note', c.note, 'override_reason', c.override_reason,
        'evidence', case when c.evidence_status <> 'not_required' then app.fee_evidence(c.id) end)$n$);
select pg_temp.patch_fn('app.invoice_make(jsonb)'::regprocedure,
  $o$update app.job_charge set invoice_id = i.id where job_id = j.id and invoice_id is null;$o$,
  $n$update app.job_charge set invoice_id = i.id where job_id = j.id and invoice_id is null and evidence_status <> 'needs_evidence';$n$);

-- A fee on a job: no-show, lockout, extra time. (Damage comes from a decided claim.) It is billable only with its evidence.
create function app.job_fee_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; r app.fee_rule; v_cents integer := app.cents(p ->> 'amount'); c app.job_charge; v_min integer; k text; v_state text;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  select * into r from app.fee_rule where kind = p ->> 'kind' and kind in ('no_show', 'lockout', 'extra_time');
  if r.kind is null then raise exception 'Choose the fee: no-show, lockout or extra time.' using errcode = 'P0001'; end if;
  if r.kind = 'extra_time' and v_cents is null then
    v_min := case when coalesce(p ->> 'minutes', '') ~ '^[0-9]{1,3}$' then (p ->> 'minutes')::integer end;
    if v_min is null or v_min < 15 then raise exception 'Enter the extra minutes (15 or more), or the amount.' using errcode = 'P0001'; end if;
    v_cents := round(app.setting_int('added_hour_cents', 7500) * v_min / 60.0)::integer;
  end if;
  v_cents := coalesce(v_cents, app.setting_int(r.amount_key, 0));
  if v_cents is null or v_cents <= 0 then raise exception 'Enter the amount in dollars, before tax.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.job_charge where job_id = j.id and kind = r.kind and kind in ('no_show', 'lockout')) then raise exception 'This job already has that fee.' using errcode = 'P0001'; end if;
  insert into app.job_charge (job_id, kind, label, amount_cents, tax_cents, added_by, evidence_status, note)
  values (j.id, r.kind, r.label || case when v_min is not null then ' (' || v_min || ' minutes)' else '' end, v_cents, round(v_cents * app.setting_int('tax_rate_bp', 1300) / 10000.0)::integer, app.actor(),
          'needs_evidence', nullif(left(btrim(p ->> 'note'), 1000), '')) returning * into c;
  for k in select jsonb_array_elements_text(coalesce(p -> 'photo_ids', '[]'::jsonb)) loop
    insert into app.evidence (charge_id, kind, photo_id, added_by) select c.id, 'job_photo', jp.id, app.actor() from public.cleanguys_job_photos jp where jp.id::text = k and jp.job_id = j.id on conflict do nothing;
  end loop;
  v_state := app.fee_evidence_sync(c.id);
  insert into app.activity (kind, summary, url) values ('job', r.label || ' ' || app.money(c.amount_cents) || ' added to ' || j.job_number || case when v_state = 'needs_evidence' then ' (waiting for evidence)' else '' end, '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'activity']);
  return jsonb_build_object('id', c.id, 'evidence_status', v_state, 'evidence', app.fee_evidence(c.id));
end $$;

create function app.fee_evidence_attach(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c app.job_charge; d app.damage_claim; k text; n integer := 0; v_job uuid;
begin
  if p ->> 'claim_id' is not null then
    select * into d from app.damage_claim where id = (p ->> 'claim_id')::uuid for update;
    if d.id is null then raise exception 'That claim was not found.' using errcode = 'P0001'; end if;
    v_job := d.job_id;
  else
    select * into c from app.job_charge where id = (p ->> 'charge_id')::uuid for update;
    if c.id is null then raise exception 'That fee was not found.' using errcode = 'P0001'; end if;
    if c.invoice_id is not null then raise exception 'This fee is already on an invoice.' using errcode = 'P0001'; end if;
    v_job := c.job_id;
  end if;
  for k in select jsonb_array_elements_text(coalesce(p -> 'keys', '[]'::jsonb)) loop
    if k !~ ('^evidence/' || v_job::text || '/[a-z0-9/-]+\.(jpg|png|webp|pdf)$') then raise exception 'The file did not save. Try again.' using errcode = 'P0001'; end if;
    insert into app.evidence (charge_id, claim_id, kind, storage_key, added_by) values (c.id, d.id, 'photo', k, app.actor()); n := n + 1;
  end loop;
  for k in select jsonb_array_elements_text(coalesce(p -> 'photo_ids', '[]'::jsonb)) loop
    insert into app.evidence (charge_id, claim_id, kind, photo_id, added_by) select c.id, d.id, 'job_photo', jp.id, app.actor() from public.cleanguys_job_photos jp where jp.id::text = k and jp.job_id = v_job on conflict do nothing;
    n := n + 1;
  end loop;
  if coalesce(p ->> 'all_job_photos', '') = 'true' then
    insert into app.evidence (charge_id, claim_id, kind, photo_id, added_by) select c.id, d.id, 'job_photo', jp.id, app.actor() from public.cleanguys_job_photos jp where jp.job_id = v_job on conflict do nothing;
    get diagnostics n = row_count;
  end if;
  if length(btrim(coalesce(p ->> 'note', ''))) >= 5 then
    insert into app.evidence (charge_id, claim_id, kind, note, added_by) values (c.id, d.id, 'note', left(btrim(p ->> 'note'), 1000), app.actor()); n := n + 1;
  end if;
  if n = 0 then raise exception 'Add a photo, or write what happened (5 letters or more).' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'evidence', case when c.id is not null then app.fee_evidence(c.id) end,
    'evidence_status', (select evidence_status from app.job_charge where id = c.id), 'photos', case when d.id is not null then app.claim_photos(d.id) end);
end $$;

create function app.fee_evidence_override(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c app.job_charge;
begin
  select * into c from app.job_charge where id = (p ->> 'charge_id')::uuid for update;
  if c.id is null then raise exception 'That fee was not found.' using errcode = 'P0001'; end if;
  if c.evidence_status <> 'needs_evidence' then raise exception 'This fee is not waiting for evidence.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 10 then raise exception 'Write the reason (10 letters or more). It is kept in the audit log.' using errcode = 'P0001'; end if;
  update app.job_charge set evidence_status = 'overridden', override_reason = left(btrim(p ->> 'reason'), 500), overridden_by = app.actor() where id = c.id;
  update app.todo set done_at = now(), closed_by = app.actor()::text where source = 'fee_evidence:' || c.id and done_at is null;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'fee.evidence_override', c.id::text, jsonb_build_object('kind', c.kind, 'amount_cents', c.amount_cents, 'reason', left(btrim(p ->> 'reason'), 500)));
  perform app.fee_released(c.id);
  perform app.live_bump(array['jobs', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

-- A fee that should not have been added (blocked fees only: nothing was billed and the client was never told).
create function app.job_fee_remove(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c app.job_charge;
begin
  select * into c from app.job_charge where id = (p ->> 'charge_id')::uuid for update;
  if c.id is null or c.evidence_status <> 'needs_evidence' or c.invoice_id is not null then raise exception 'Only a fee waiting for evidence can be removed.' using errcode = 'P0001'; end if;
  delete from app.job_charge where id = c.id;
  update app.todo set done_at = now(), closed_by = app.actor()::text where source = 'fee_evidence:' || c.id and done_at is null;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'fee.removed', c.id::text, jsonb_build_object('kind', c.kind, 'amount_cents', c.amount_cents, 'job_id', c.job_id));
  perform app.live_bump(array['jobs', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ damage claims: open, decide
create function app.damage_claim_open_do(p_job uuid, p_by text, p_description text, p_cents integer, p_issue uuid, p_staff uuid) returns app.damage_claim
language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; d app.damage_claim;
begin
  select * into j from public.cleanguys_jobs where id = p_job;
  if j.id is null then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p_description, ''))) < 10 then raise exception 'Describe the damage: what, where, and how it was noticed (10 letters or more).' using errcode = 'P0001'; end if;
  insert into app.damage_claim (job_id, issue_id, reported_by, description, amount_cents, created_by)
  values (j.id, p_issue, p_by, left(btrim(p_description), 2000), p_cents, p_staff) returning * into d;
  insert into app.todo (title, detail, priority, source, kind, role, due, job_id, fleet_id, url)
  values ('Decide damage claim ' || d.number || ' on job ' || j.job_number, left(d.description, 200), 1, 'damage_claim:' || d.id, 'damage_claim', 'dispatch', (now() at time zone 'America/Toronto')::date, j.id, j.fleet_id, '/staff/jobs/' || j.id);
  insert into app.activity (kind, summary, url) values ('job', 'Damage claim ' || d.number || ' opened on job ' || j.job_number, '/staff/jobs/' || j.id);
  perform app.notify_staff('staff_damage_claim', array['dispatch'], 'Damage claim ' || d.number || ' on job ' || j.job_number || ' to decide', '/staff/jobs/' || j.id,
    jsonb_build_object('number', d.number, 'job_number', j.job_number, 'reported_by', case p_by when 'crew' then 'the crew' when 'client' then 'the client' else 'staff' end, 'description', left(d.description, 300)), 'urgent', 'staff_damage_claim:' || d.id);
  perform app.live_bump(array['jobs', 'todos', 'activity']);
  return d;
end $$;

create function app.damage_claim_open(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d app.damage_claim;
begin
  d := app.damage_claim_open_do((p ->> 'job_id')::uuid, case when p ->> 'reported_by' in ('client', 'crew') then p ->> 'reported_by' else 'staff' end, p ->> 'description', app.cents(p ->> 'amount'), null, app.actor());
  return jsonb_build_object('ok', true, 'id', d.id, 'number', d.number);
end $$;

-- a crew's damage report on the job day opens the claim by itself
create function app.job_issue_claim() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'damage' then perform app.damage_claim_open_do(new.job_id, 'crew', case when length(btrim(new.body)) >= 10 then new.body else 'Crew report: ' || new.body end, null, new.id, null); end if;
  return null;
end $$;
create trigger job_issue_claim after insert on app.job_issue for each row execute function app.job_issue_claim();

create function app.damage_claim_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d app.damage_claim; j public.cleanguys_jobs; v_liable text := p ->> 'liable'; v_cents integer := app.cents(p ->> 'amount'); v_need integer := app.setting_int('fee_damage_photo_min', 2);
  v_reason text := nullif(btrim(coalesce(p ->> 'override_reason', '')), ''); c app.job_charge;
begin
  select * into d from app.damage_claim where id = (p ->> 'id')::uuid for update;
  if d.id is null then raise exception 'That claim was not found.' using errcode = 'P0001'; end if;
  if d.status <> 'open' then raise exception 'This claim is already decided.' using errcode = 'P0001'; end if;
  if v_liable is null or v_liable not in ('client', 'crew', 'company', 'nobody') then raise exception 'Choose who is liable: the client, the crew, CleanGuys or nobody.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'resolution', ''))) < 10 then raise exception 'Write the outcome in a sentence (10 letters or more).' using errcode = 'P0001'; end if;
  if v_liable in ('client', 'crew') then
    if v_cents is null or v_cents <= 0 then raise exception 'Enter the cost of the damage in dollars.' using errcode = 'P0001'; end if;
    if app.claim_photos(d.id) < v_need then
      if v_reason is null then raise exception 'Add % photos of the damage before anyone is held liable.', v_need using errcode = 'P0001'; end if;
      if current_setting('app.staff_role', true) <> 'admin' then raise exception 'Only an Admin can decide a claim without its photos.' using errcode = '42501'; end if;
      if length(v_reason) < 10 then raise exception 'Write the reason (10 letters or more). It is kept in the audit log.' using errcode = 'P0001'; end if;
      insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'claim.evidence_override', d.id::text, jsonb_build_object('reason', left(v_reason, 500), 'liable', v_liable));
    else v_reason := null;
    end if;
  else v_reason := null;
  end if;
  select * into j from public.cleanguys_jobs where id = d.job_id;
  update app.damage_claim set liable = v_liable, amount_cents = coalesce(v_cents, amount_cents), resolution = left(btrim(p ->> 'resolution'), 1000), status = 'decided', decided_by = app.actor(), decided_at = now(),
    override_reason = left(v_reason, 500) where id = d.id;
  update app.todo set done_at = now(), closed_by = app.actor()::text where source = 'damage_claim:' || d.id and done_at is null;
  if v_liable = 'client' then
    insert into app.job_charge (job_id, kind, label, amount_cents, tax_cents, added_by, evidence_status, note, claim_id)
    values (j.id, 'damage', 'Damage (claim ' || d.number || ')', v_cents, 0, app.actor(), 'needs_evidence', left(d.description, 1000), d.id) returning * into c;
    perform app.fee_evidence_sync(c.id);
  elsif v_liable = 'crew' and j.fleet_id is not null then
    insert into app.todo (title, detail, priority, source, kind, role, due, job_id, fleet_id, url)
    values ('Recover ' || app.money(v_cents) || ' from the crew for claim ' || d.number, 'Job ' || j.job_number || ': ' || left(btrim(p ->> 'resolution'), 200), 2, 'damage_recover:' || d.id, 'damage_claim', 'finance',
            (now() at time zone 'America/Toronto')::date, j.id, j.fleet_id, '/staff/subcontractors/' || j.fleet_id);
    perform app.sub_tell(j.fleet_id, 'subcontractor_damage_claim', 'Damage claim ' || d.number || ' on job ' || j.job_number, '/subcontractor/jobs/' || j.id,
      jsonb_build_object('job_number', j.job_number, 'claim_number', d.number, 'amount', app.money(v_cents), 'resolution', left(btrim(p ->> 'resolution'), 500)), 'subcontractor_damage_claim:' || d.id);
  end if;
  insert into app.activity (kind, summary, url) values ('job', 'Damage claim ' || d.number || ' decided: ' || v_liable, '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'todos', 'activity']);
  return jsonb_build_object('ok', true, 'charge_id', c.id);
end $$;

create function app.job_claims(p_job uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'number', d.number, 'reported_by', d.reported_by, 'description', d.description, 'amount_cents', d.amount_cents, 'liable', d.liable,
    'status', d.status, 'resolution', d.resolution, 'override_reason', d.override_reason, 'created_at', d.created_at, 'decided_at', d.decided_at, 'photos', app.claim_photos(d.id),
    'photos_needed', app.setting_int('fee_damage_photo_min', 2),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'key', coalesce(e.storage_key, (select storage_key from public.cleanguys_job_photos jp where jp.id = e.photo_id)), 'note', e.note, 'at', e.created_at) order by e.created_at), '[]'::jsonb)
              from app.evidence e where e.claim_id = d.id)) order by d.created_at desc), '[]'::jsonb)
  from app.damage_claim d where d.job_id = p_job $$;

-- ------------------------------------------------------------------ the dispute kit
create sequence app.dispute_case_number start 1001;
create table app.dispute_case (
  id           uuid primary key default gen_random_uuid(),
  number       text not null unique default 'CG-X-' || nextval('app.dispute_case_number'),
  variant      text not null check (variant in ('card', 'etransfer_cash', 'small_claims', 'payout')),
  dispute_id   text unique references app.payment_dispute (dispute_id),
  job_id       uuid not null references public.cleanguys_jobs (id) on delete cascade,
  reason       text not null default 'general',
  amount_cents bigint,
  due_at       timestamptz,
  status       text not null default 'open' check (status in ('open', 'submitted', 'won', 'lost')),
  notes        text check (length(notes) <= 4000),
  warned       integer[] not null default '{}',
  created_by   uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  submitted_at timestamptz
);
create index dispute_case_job on app.dispute_case (job_id);
create index dispute_case_created_by on app.dispute_case (created_by);

create function app.job_of_reference(p_ref text) returns uuid language sql stable security definer set search_path = '' as $$
  select coalesce((select id from public.cleanguys_jobs where job_number = p_ref), (select job_id from public.cleanguys_quotes where number = p_ref),
    (select job_id from public.cleanguys_invoices where number = p_ref), (select job_id from app.tip where number = p_ref)) $$;

create function app.dispute_case_open_do(p_job uuid, p_variant text, p_reason text, p_cents bigint, p_due timestamptz, p_dispute text, p_staff uuid) returns app.dispute_case
language plpgsql security definer set search_path = '' as $$
declare x app.dispute_case; j public.cleanguys_jobs;
begin
  select * into j from public.cleanguys_jobs where id = p_job;
  if j.id is null then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  insert into app.dispute_case (variant, dispute_id, job_id, reason, amount_cents, due_at, created_by)
  values (p_variant, p_dispute, j.id, coalesce(nullif(left(btrim(p_reason), 60), ''), 'general'), p_cents, p_due, p_staff) returning * into x;
  insert into app.todo (title, detail, priority, source, kind, role, due, job_id, url)
  values ('Answer dispute ' || x.number || ' on job ' || j.job_number, 'The evidence pack is ready to print. ' || coalesce('Due ' || to_char(x.due_at at time zone 'America/Toronto', 'FMMonth FMDD') || '.', ''), 1,
          'dispute:' || x.id, 'dispute', 'finance', coalesce((x.due_at at time zone 'America/Toronto')::date - 2, (now() at time zone 'America/Toronto')::date), j.id, '/staff/disputes/' || x.id);
  perform app.notify_staff('staff_dispute_opened', array['finance'], 'Dispute ' || x.number || ' on job ' || j.job_number || ': the pack is ready', '/staff/disputes/' || x.id,
    jsonb_build_object('number', x.number, 'job_number', j.job_number, 'amount', app.money(coalesce(x.amount_cents, 0)), 'due', coalesce(to_char(x.due_at at time zone 'America/Toronto', 'FMMonth FMDD'), 'not set')), 'urgent', 'staff_dispute_opened:' || x.id);
  perform app.live_bump(array['disputes', 'todos']);
  return x;
end $$;

create function app.dispute_case_open(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare x app.dispute_case; v_due timestamptz;
begin
  if p ->> 'variant' is null or p ->> 'variant' not in ('etransfer_cash', 'small_claims', 'payout', 'card') then raise exception 'Choose the kind of dispute.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'due', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_due := ((p ->> 'due')::date + time '17:00') at time zone 'America/Toronto'; end if;
  x := app.dispute_case_open_do((p ->> 'job_id')::uuid, p ->> 'variant', p ->> 'reason', app.cents(p ->> 'amount'), v_due, null, app.actor());
  return jsonb_build_object('ok', true, 'id', x.id, 'number', x.number);
end $$;

-- a card dispute from the processor opens its case by itself, and its result closes it
create function app.payment_dispute_case() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_job uuid;
begin
  if new.status in ('won', 'lost') then
    update app.dispute_case set status = new.status where dispute_id = new.dispute_id and status in ('open', 'submitted');
    update app.todo set done_at = now(), closed_by = 'system' where source = 'dispute:' || (select id from app.dispute_case where dispute_id = new.dispute_id) and done_at is null;
    return null;
  end if;
  if exists (select 1 from app.dispute_case where dispute_id = new.dispute_id) then
    update app.dispute_case set due_at = coalesce(new.evidence_due_at, due_at), amount_cents = coalesce(new.amount_cents, amount_cents) where dispute_id = new.dispute_id;
    return null;
  end if;
  select app.job_of_reference(y.reference) into v_job from app.payment y where y.id = new.payment_id;
  if v_job is not null then perform app.dispute_case_open_do(v_job, 'card', new.reason, new.amount_cents, new.evidence_due_at, new.dispute_id, null); end if;
  return null;
end $$;
create trigger payment_dispute_case after insert or update on app.payment_dispute for each row execute function app.payment_dispute_case();

create function app.dispute_letter(p_reason text, p_variant text) returns text language sql immutable set search_path = '' as $$
  select case
    when p_variant = 'small_claims' then 'This bundle sets out the agreement signed by the client, the work done with dated photos and the crew''s clock record, every charge with its evidence and the notices sent, and the payments received.'
    when p_reason ~ 'not_received|not received|service' then 'The service was delivered. The pack shows the signed agreement, the date and time the crew clocked in and out at the address, the before and after photos taken on site, and the job-done notice sent to the cardholder.'
    when p_reason ~ 'fraud|unrecogni' then 'The cardholder ordered this service. The pack shows the quote request from their own email and phone, the agreement they signed with the time, device and network address, the service address, and the notices delivered to them before and after the job.'
    when p_reason ~ 'duplicate' then 'Each charge is for a different item. The pack lists every payment with its invoice and what it paid for.'
    when p_reason ~ 'credit|refund|cancel' then 'No refund was owed beyond what was paid back. The pack shows the cancellation terms the client agreed to, the dates, and every refund already sent.'
    when p_reason ~ 'unacceptable|quality|not_as_described' then 'The work matched the signed quote. The pack shows the quote lines, the after photos, the job-done notice, and that no problem was reported before the dispute.'
    else 'The pack shows the signed agreement, the work done with dated photos and the clock record, every charge with its evidence, the notices sent and the payments received.' end $$;

-- The evidence pack of a case: everything about the job that proves the work, the agreement, the charges and the notices.
create function app.dispute_pack(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'case', jsonb_build_object('id', x.id, 'number', x.number, 'variant', x.variant, 'reason', x.reason, 'amount_cents', x.amount_cents, 'due_at', x.due_at, 'status', x.status, 'notes', x.notes,
      'created_at', x.created_at, 'submitted_at', x.submitted_at, 'processor_id', x.dispute_id),
    'letter', app.dispute_letter(lower(x.reason), x.variant),
    'business', jsonb_build_object('name', app.setting_text('business_name', 'CleanGuys'), 'legal_name', app.setting_text('legal_name', ''), 'address', app.setting_text('mailing_address', ''), 'phone', app.setting_text('support_phone', ''), 'email', app.setting_text('support_email', '')),
    'job', jsonb_build_object('id', j.id, 'job_number', j.job_number, 'status', j.status, 'service', initcap(replace(j.service_type, '_', ' ')), 'address', j.service_address, 'date', j.scheduled_date,
      'start', j.scheduled_time_start, 'end', j.scheduled_time_end, 'created_at', j.created_at, 'crew', (select name from public.cleanguys_fleets where id = j.fleet_id), 'done_at', j.sub_done_at),
    'client', (select jsonb_build_object('name', c.name, 'email', c.email, 'phone', c.phone) from public.cleanguys_customers c where c.id = j.customer_id),
    'request', (select jsonb_build_object('number', r.number, 'created_at', r.created_at, 'source', l.source_detail, 'landing', l.landing) from public.cleanguys_quotes q join app.quote_request r on r.id = q.quote_request_id join app.lead l on l.id = r.lead_id where q.id = j.quote_id),
    'quote', (select jsonb_build_object('number', q.number, 'total_cents', q.total_cents, 'signed_at', q.signed_at, 'deposit_cents', q.deposit_cents, 'deposit_paid_at', q.deposit_paid_at) from public.cleanguys_quotes q where q.id = j.quote_id),
    'signatures', (select coalesce(jsonb_agg(jsonb_build_object('signed_at', s.signed_at, 'name', s.signed_name, 'method', s.method, 'ip', s.ip, 'device', s.user_agent, 'content_sha256', s.content_sha256, 'subject', r.subject) order by s.signed_at), '[]'::jsonb)
                   from app.sign_request r join app.signature s on s.sign_request_id = r.id where r.party_id = j.customer_id or r.subject = any (app.job_refs(j.id))),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('label', i.description, 'quantity', i.quantity, 'total_cents', round(i.total_cad * 100)::integer)), '[]'::jsonb) from public.cleanguys_job_items i where i.job_id = j.id),
    'money', app.job_money(j.id),
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', jp.id, 'kind', jp.photo_type, 'at', jp.uploaded_at) order by jp.uploaded_at), '[]'::jsonb) from public.cleanguys_job_photos jp where jp.job_id = j.id),
    'clock', (select coalesce(jsonb_agg(jsonb_build_object('in', t.clock_in, 'out', t.clock_out, 'minutes', t.duration_mins, 'place_in', t.gps_location_start, 'place_out', t.gps_location_end) order by t.clock_in), '[]'::jsonb) from public.cleanguys_time_entries t where t.job_id = j.id),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('body', n.body, 'at', n.created_at, 'crew', n.fleet_id is not null) order by n.created_at), '[]'::jsonb) from app.job_note n where n.job_id = j.id),
    'claims', app.job_claims(j.id),
    'changes', (select coalesce(jsonb_agg(jsonb_build_object('kind', c.kind, 'note', c.note, 'status', c.status, 'at', c.created_at) order by c.created_at), '[]'::jsonb) from app.job_change c where c.job_id = j.id),
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('template', o.template, 'subject', o.subject, 'status', o.status, 'sent_at', o.sent_at, 'provider', o.provider, 'message_id', o.message_id, 'created_at', o.created_at) order by o.created_at), '[]'::jsonb)
                from app.notification_outbox o where o.to_address = lower(j.customer_email) and o.created_at >= j.created_at - interval '60 days'
                  and (o.vars ->> 'job_number' = j.job_number or o.vars ->> 'number' = any (app.job_refs(j.id)) or o.vars ->> 'quote_number' = any (app.job_refs(j.id)))),
    'texts', (select coalesce(jsonb_agg(jsonb_build_object('template', t.template, 'status', t.status, 'sent_at', t.sent_at, 'outcome', t.outcome) order by t.created_at), '[]'::jsonb) from app.text_outbox t where t.vars ->> 'job_number' = j.job_number),
    'history', (select jsonb_build_object('jobs', count(*), 'paid', count(*) filter (where o.status = 'paid')) from public.cleanguys_jobs o where o.customer_email = j.customer_email and o.id <> j.id))
  from app.dispute_case x join public.cleanguys_jobs j on j.id = x.job_id where x.id = (p ->> 'id')::uuid $$;

create function app.disputes_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'number', x.number, 'variant', x.variant, 'reason', x.reason, 'amount_cents', x.amount_cents, 'due_at', x.due_at, 'status', x.status,
    'job_id', x.job_id, 'job_number', j.job_number, 'client', j.customer_email, 'created_at', x.created_at) order by (x.status in ('won', 'lost')), x.due_at nulls last, x.created_at desc), '[]'::jsonb)
  from app.dispute_case x join public.cleanguys_jobs j on j.id = x.job_id $$;

create function app.dispute_case_set(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare x app.dispute_case; v_to text := p ->> 'status';
begin
  select * into x from app.dispute_case where id = (p ->> 'id')::uuid for update;
  if x.id is null then raise exception 'That dispute was not found.' using errcode = 'P0001'; end if;
  if v_to is not null and v_to not in ('open', 'submitted', 'won', 'lost') then raise exception 'That step is not available.' using errcode = 'P0001'; end if;
  update app.dispute_case set status = coalesce(v_to, status), notes = case when p ? 'notes' then nullif(left(btrim(p ->> 'notes'), 4000), '') else notes end,
    submitted_at = case when v_to = 'submitted' then now() else submitted_at end where id = x.id;
  if v_to in ('submitted', 'won', 'lost') then update app.todo set done_at = now(), closed_by = app.actor()::text where source = 'dispute:' || x.id and done_at is null; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'dispute.set', x.number, jsonb_build_object('status', v_to));
  perform app.live_bump(array['disputes', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

-- Deadline alerts while a case is open: on each listed day before the answer is due, once.
create function app.job_disputes() returns jsonb language plpgsql security definer set search_path = '' as $$
declare x record; d integer; n integer := 0;
  v_days integer[] := array(select y::integer from jsonb_array_elements_text(coalesce((select value from app.settings where key = 'dispute_warn_days'), '[5,2,1]')) y order by 1);
begin
  for x in select c.*, j.job_number from app.dispute_case c join public.cleanguys_jobs j on j.id = c.job_id where c.status = 'open' and c.due_at is not null and c.due_at > now() loop
    foreach d in array v_days loop
      if x.due_at - now() <= make_interval(days => d) and not (d = any (x.warned)) then
        update app.dispute_case set warned = warned || (select array_agg(y) from unnest(v_days) y where y >= d and not (y = any (warned))) where id = x.id;
        perform app.notify_staff('staff_dispute_due', array['finance'], 'Dispute ' || x.number || ' is due in ' || d || case when d = 1 then ' day' else ' days' end, '/staff/disputes/' || x.id,
          jsonb_build_object('number', x.number, 'job_number', x.job_number, 'days', d::text, 'due', to_char(x.due_at at time zone 'America/Toronto', 'FMMonth FMDD')), 'urgent', 'staff_dispute_due:' || x.id || ':' || d);
        n := n + 1;
        exit;
      end if;
    end loop;
  end loop;
  return jsonb_build_object('n', n);
end $$;

-- ------------------------------------------------------------------ data checks: the registry and the pop-up
create table app.data_check (
  key      text primary key check (key ~ '^[a-z][a-z0-9_]{2,40}$'),
  subject  text not null check (subject in ('sub', 'client')),
  severity text not null check (severity in ('blocking', 'warning')),
  label    text not null,
  sort     integer not null default 0,
  active   boolean not null default true
);
create table app.data_check_answer (
  key         text not null references app.data_check (key) on delete cascade,
  subject_id  uuid not null,
  answer      text not null check (answer in ('later', 'correct')),
  reason      text check (length(reason) <= 300),
  fingerprint text not null,
  until       timestamptz,
  by_staff    uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (key, subject_id)
);
create index data_check_answer_by on app.data_check_answer (by_staff);

-- One function per check: null when the record is fine, or what is wrong, how to fix it, and a fingerprint of the value
-- (an "It is correct" answer holds until the value changes).
create function app.dc_sub_address_region(p uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select case when coalesce(btrim(f.postal), '') <> '' and upper(btrim(f.postal)) !~ '^[KLMNP][0-9][A-Z] ?[0-9][A-Z][0-9]$' then
    jsonb_build_object('message', 'The company address (' || coalesce(f.city || ', ', '') || f.postal || ') is not in Ontario. Crews work in person in the GTA.', 'fix', 'Correct the address, or confirm the company really is based there.', 'fingerprint', md5(coalesce(f.address, '') || '|' || f.postal))
    end from public.cleanguys_fleets f where f.id = p and not f.is_cleanguys and f.status in ('onboarding', 'active', 'paused') $$;
create function app.dc_sub_insurance(p uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select case when not app.sub_doc_ok(f.id, 'insurance') then
    jsonb_build_object('message', 'No liability insurance certificate on file that is approved and in date.', 'fix', 'Upload the current certificate in the portal, step Insurance.', 'fingerprint', 'insurance:' || coalesce((select max(expires_on)::text from app.sub_document d where d.fleet_id = f.id and d.kind = 'insurance'), 'none'))
    end from public.cleanguys_fleets f where f.id = p and not f.is_cleanguys and f.status in ('active', 'paused') $$;
create function app.dc_sub_wsib(p uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select case when not app.sub_doc_ok(f.id, 'wsib') then
    jsonb_build_object('message', 'No WSIB clearance on file that is approved and in date.', 'fix', 'Upload the current clearance certificate in the portal, step WSIB.', 'fingerprint', 'wsib:' || coalesce((select max(expires_on)::text from app.sub_document d where d.fleet_id = f.id and d.kind = 'wsib'), 'none'))
    end from public.cleanguys_fleets f where f.id = p and not f.is_cleanguys and f.status in ('active', 'paused') $$;
create function app.dc_sub_banking(p uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select case when not exists (select 1 from app.connect_account a where a.party_id = f.id and a.payouts_enabled) then
    jsonb_build_object('message', 'No payouts account is ready, so this company cannot be paid.', 'fix', 'Finish the payouts step in the portal (bank details go to the payment processor, never to us).', 'fingerprint', 'banking:none')
    end from public.cleanguys_fleets f where f.id = p and not f.is_cleanguys and f.status in ('active', 'paused') $$;
create function app.dc_sub_phone(p uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select case when app.phone_e164(f.phone) is null then
    jsonb_build_object('message', 'The company phone number' || coalesce(' (' || nullif(btrim(f.phone), '') || ')', '') || ' is missing or not a valid number.', 'fix', 'Enter a 10 digit number with the area code.', 'fingerprint', md5(coalesce(f.phone, '')))
    end from public.cleanguys_fleets f where f.id = p and not f.is_cleanguys and f.status in ('applied', 'onboarding', 'active', 'paused') $$;
create function app.dc_client_phone(p uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select case when coalesce(btrim(c.phone), '') = '' or app.phone_e164(c.phone) is null then
    jsonb_build_object('message', 'The client''s phone number' || coalesce(' (' || nullif(btrim(c.phone), '') || ')', '') || ' is missing or not a valid number, so the crew cannot call on the day.', 'fix', 'Ask the client for a number with the area code and save it on their profile.', 'fingerprint', md5(coalesce(c.phone, '')))
    end from public.cleanguys_customers c where c.id = p $$;
create function app.dc_client_address_region(p uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('message', 'Job ' || j.job_number || ' is at an address outside the service area (' || coalesce(nullif(j.service_address ->> 'city', ''), 'no city') || coalesce(', ' || nullif(j.service_address ->> 'postal', ''), '') || ').',
      'fix', 'Check the address with the client before a crew is sent.', 'fingerprint', md5(j.id::text || coalesce(j.service_address ->> 'city', '') || coalesce(j.service_address ->> 'postal', '')))
    from public.cleanguys_jobs j
   where j.customer_id = p and j.status not in ('cancelled', 'completed', 'invoiced', 'paid')
     and ((coalesce(j.service_address ->> 'postal', '') <> '' and upper(btrim(j.service_address ->> 'postal')) !~ '^[KLMNP]')
       or (coalesce(j.service_address ->> 'city', '') <> '' and app.area_of(j.service_address ->> 'city', j.service_address ->> 'postal') is null))
   order by j.created_at desc limit 1 $$;

insert into app.data_check (key, severity, subject, label, sort) values
  ('sub_address_region', 'warning', 'sub', 'Company address outside Ontario', 1),
  ('sub_insurance', 'blocking', 'sub', 'Insurance missing or expired', 2),
  ('sub_wsib', 'blocking', 'sub', 'WSIB clearance missing or expired', 3),
  ('sub_banking', 'blocking', 'sub', 'Payouts account missing', 4),
  ('sub_phone', 'warning', 'sub', 'Company phone not valid', 5),
  ('client_phone', 'warning', 'client', 'Client phone not valid', 6),
  ('client_address_region', 'warning', 'client', 'Job address outside the service area', 7);

-- Every open issue on one record. An answered warning stays closed until its time runs out or the value changes.
create function app.data_issues_of(p_subject text, p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare k app.data_check; v jsonb; out jsonb := '[]'::jsonb; a app.data_check_answer;
begin
  for k in select * from app.data_check where subject = p_subject and active order by sort loop
    execute format('select app.%I($1)', 'dc_' || k.key) into v using p_id;
    continue when v is null;
    select * into a from app.data_check_answer where key = k.key and subject_id = p_id;
    continue when a.key is not null and k.severity = 'warning' and a.fingerprint = v ->> 'fingerprint' and (a.answer = 'correct' or a.until > now());
    out := out || jsonb_build_object('key', k.key, 'severity', k.severity, 'label', k.label, 'message', v ->> 'message', 'fix', v ->> 'fix', 'fingerprint', v ->> 'fingerprint');
  end loop;
  return out;
end $$;

create function app.data_issues(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'subs', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'status', f.status, 'issues', x.i) order by f.name), '[]'::jsonb)
             from public.cleanguys_fleets f cross join lateral (select app.data_issues_of('sub', f.id) i) x where not f.is_cleanguys and f.status in ('applied', 'onboarding', 'active', 'paused') and jsonb_array_length(x.i) > 0),
    'clients', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', coalesce(c.name, c.email), 'issues', x.i,
               'job_id', (select j.id from public.cleanguys_jobs j where j.customer_id = c.id and j.status not in ('cancelled', 'completed', 'invoiced', 'paid') order by j.created_at desc limit 1)) order by c.name), '[]'::jsonb)
             from public.cleanguys_customers c cross join lateral (select app.data_issues_of('client', c.id) i) x
             where exists (select 1 from public.cleanguys_jobs j where j.customer_id = c.id and j.status not in ('cancelled', 'completed', 'invoiced', 'paid')) and jsonb_array_length(x.i) > 0)) $$;

create function app.data_check_answer_do(p_key text, p_subject uuid, p_answer text, p_reason text, p_staff uuid) returns void language plpgsql security definer set search_path = '' as $$
declare k app.data_check; v jsonb;
begin
  select * into k from app.data_check where key = p_key and active;
  if k.key is null then raise exception 'That check was not found.' using errcode = 'P0001'; end if;
  if k.severity = 'blocking' then raise exception 'This one cannot be put off: it has to be fixed.' using errcode = 'P0001'; end if;
  if p_answer is null or p_answer not in ('later', 'correct') then raise exception 'Choose Remind me later or It is correct.' using errcode = 'P0001'; end if;
  if p_answer = 'correct' and length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Say why it is correct, in a few words.' using errcode = 'P0001'; end if;
  execute format('select app.%I($1)', 'dc_' || k.key) into v using p_subject;
  if v is null then return; end if;
  insert into app.data_check_answer (key, subject_id, answer, reason, fingerprint, until, by_staff)
  values (k.key, p_subject, p_answer, nullif(left(btrim(coalesce(p_reason, '')), 300), ''), v ->> 'fingerprint', case when p_answer = 'later' then now() + make_interval(hours => greatest(app.setting_int('data_check_later_hours', 24), 1)) end, p_staff)
  on conflict (key, subject_id) do update set answer = excluded.answer, reason = excluded.reason, fingerprint = excluded.fingerprint, until = excluded.until, by_staff = excluded.by_staff, created_at = now();
end $$;

create function app.data_check_answer_staff(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform app.data_check_answer_do(p ->> 'key', (p ->> 'subject_id')::uuid, p ->> 'answer', p ->> 'reason', app.actor());
  return jsonb_build_object('ok', true);
end $$;

-- Staff: send the company a reminder naming what to fix (once a day at most); a closed warning comes back at once.
create function app.data_check_remind(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets; v jsonb;
begin
  select * into f from public.cleanguys_fleets where id = (p ->> 'subject_id')::uuid;
  if f.id is null then raise exception 'That company was not found.' using errcode = 'P0001'; end if;
  delete from app.data_check_answer where subject_id = f.id and answer = 'later';
  v := app.data_issues_of('sub', f.id);
  if jsonb_array_length(v) = 0 then raise exception 'Nothing is open on this company.' using errcode = 'P0001'; end if;
  perform app.sub_tell(f.id, 'subcontractor_fix_details', 'Please fix ' || jsonb_array_length(v) || case when jsonb_array_length(v) = 1 then ' detail' else ' details' end || ' on your company record', '/subcontractor',
    jsonb_build_object('company', f.name, 'items', (select string_agg(x ->> 'message', E'\n') from jsonb_array_elements(v) x)), 'subcontractor_fix_details:' || f.id || ':' || current_date);
  return jsonb_build_object('ok', true, 'n', jsonb_array_length(v));
end $$;

-- The company's own pop-up in its portal.
create function app.sub_data_checks(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p);
begin
  if p ->> 'later' is not null then perform app.data_check_answer_do(p ->> 'later', f.id, 'later', null, null); end if;
  return jsonb_build_object('issues', app.data_issues_of('sub', f.id));
end $$;

select pg_temp.patch_fn('app.job_get(jsonb)'::regprocedure, $o$    'money', app.job_money(j.id), 'cancel', app.cancel_terms(j.id),$o$,
  $n$    'money', app.job_money(j.id), 'cancel', app.cancel_terms(j.id), 'claims', app.job_claims(j.id),
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', jp.id, 'kind', jp.photo_type, 'at', jp.uploaded_at) order by jp.uploaded_at), '[]'::jsonb) from public.cleanguys_job_photos jp where jp.job_id = j.id),
    'fee_defaults', jsonb_build_object('no_show', app.setting_int('fee_no_show_cents', 7500), 'lockout', app.setting_int('fee_lockout_cents', 5000), 'hour', app.setting_int('added_hour_cents', 7500)),
    'data_checks', case when j.customer_id is not null then app.data_issues_of('client', j.customer_id) else '[]'::jsonb end,
    'disputes', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'number', x.number, 'status', x.status, 'due_at', x.due_at) order by x.created_at desc), '[]'::jsonb) from app.dispute_case x where x.job_id = j.id),$n$);

select pg_temp.patch_fn('app.sub_get(jsonb)'::regprocedure, $o$select jsonb_build_object($o$, $n$select jsonb_build_object('data_checks', app.data_issues_of('sub', f.id), 'source', f.source, 'source_campaign', f.source_campaign, 'referred_by', f.referred_by,$n$);

-- ------------------------------------------------------------------ what the client sees of a job's money, and their rating
-- A client never sees a fee that is still blocked, nor staff notes, evidence or override reasons.
create function app.job_money_client(p_job uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select (m - 'refunds') || jsonb_build_object('charges', (select coalesce(jsonb_agg(c - 'evidence' - 'note' - 'override_reason' - 'evidence_status' order by c ->> 'created_at' desc), '[]'::jsonb)
    from jsonb_array_elements(m -> 'charges') c where c ->> 'evidence_status' <> 'needs_evidence'))
  from (select app.job_money(p_job) m) x $$;
select pg_temp.patch_fn('app.client_job(jsonb)'::regprocedure, $o$    'money', app.job_money(j.id) - 'refunds', 'cancel', app.cancel_terms(j.id),$o$,
  $n$    'money', app.job_money_client(j.id), 'cancel', app.cancel_terms(j.id),
    -- the client's own rating of the job (the form on the job page), and where a happy client can leave a public review
    'my_rating', (select jsonb_build_object('stars', r.stars, 'note', r.note) from app.sub_rating r where r.job_id = j.id and r.by_kind = 'client'),
    'can_rate', j.fleet_id is not null and j.status in ('completed', 'invoiced', 'paid'), 'review_url', nullif(app.setting_text('reviews_google_url', ''), ''),$n$);
select pg_temp.patch_fn('app.invoice_view(jsonb)'::regprocedure, $o$    'money', app.job_money(j.id) - 'payments' - 'refunds',$o$, $n$    'money', app.job_money_client(j.id) - 'payments',$n$);

-- ------------------------------------------------------------------ notification preferences (staff)
-- Each staff member chooses which emails they get. The alert in the portal always comes. Money, security and access
-- notices are locked on: nobody can turn those off.
create table app.alert_mute (
  staff_id   uuid not null references app.staff (id) on delete cascade,
  code       text not null references app.notification_catalogue (code) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (staff_id, code)
);
create index alert_mute_code on app.alert_mute (code);
create function app.notice_locked(p_code text) returns boolean language sql immutable set search_path = '' as $$
  select p_code ~ '^staff_(suspended|inactive_warning|access_restored|member_suspended|restore_requested|dispute_|approval_needed|payment_failed|payout_approval|site_alert|site_recovered|job_failed|texts_not_sending|ledger_statement|fee_evidence|damage_claim)' $$;
create function app.notice_prefs(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'label', c.label, 'trigger', c.trigger, 'locked', app.notice_locked(c.code),
    'email', app.notice_locked(c.code) or not exists (select 1 from app.alert_mute m where m.staff_id = app.actor() and m.code = c.code)) order by c.label), '[]'::jsonb)
  from app.notification_catalogue c where c.audience = 'staff' and c.enabled $$;
create function app.notice_pref_set(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from app.notification_catalogue where code = p ->> 'code' and audience = 'staff') then raise exception 'That notice was not found.' using errcode = 'P0001'; end if;
  if app.notice_locked(p ->> 'code') then raise exception 'This notice is about money, security or access. It always comes.' using errcode = 'P0001'; end if;
  if coalesce((p ->> 'email')::boolean, true) then delete from app.alert_mute where staff_id = app.actor() and code = p ->> 'code';
  else insert into app.alert_mute (staff_id, code) values (app.actor(), p ->> 'code') on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.notify_staff(text, text[], text, text, jsonb, text, text)'::regprocedure,
  $o$    perform app.notify(p_code, s.email, p_vars || jsonb_build_object('url', p_url, 'title', p_title), case when p_dedupe is null then null else p_dedupe || ':' || s.id::text end);$o$,
  $n$    -- the email follows the person's preference (0050); the alert in the portal always comes
    if not exists (select 1 from app.alert_mute m where m.staff_id = s.id and m.code = p_code) then
      perform app.notify(p_code, s.email, p_vars || jsonb_build_object('url', p_url, 'title', p_title), case when p_dedupe is null then null else p_dedupe || ':' || s.id::text end);
    end if;$n$);

-- ------------------------------------------------------------------ security: new tables closed, notices, the door
do $$
declare t text;
begin
  foreach t in array array['text_line_state', 'academy_nudge', 'staff_chat_join', 'role_referral', 'listing', 'damage_claim', 'fee_rule', 'evidence', 'dispute_case', 'data_check', 'data_check_answer', 'alert_mute'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('staff_texts_not_sending', 'staff', 'staff', 'Texts are not sending', 'The shared line is out of text credits: texts pause and clients get the emails only.', false),
  ('staff_suspended', 'staff', 'staff', 'You no longer have access', 'A staff account is suspended after days without the portal.', false),
  ('staff_inactive_warning', 'staff', 'staff', 'Your access ends soon', 'A staff member has not used the portal for the warning number of days.', false),
  ('staff_member_suspended', 'staff', 'staff', 'A staff member was suspended', 'Admins: a staff account was suspended for inactivity.', false),
  ('staff_restore_requested', 'staff', 'staff', 'A staff member asks for access back', 'Admins: a suspended person asks to be restored.', false),
  ('staff_access_restored', 'staff', 'staff', 'Your access is back', 'An Admin restored a suspended staff account.', false),
  ('staff_academy_nudge', 'staff', 'staff', 'Academy reminder', 'Days 1, 2 and 4 without academy progress.', false),
  ('staff_dispute_opened', 'staff', 'staff', 'A dispute was opened', 'Finance: a dispute case was opened and its evidence pack is ready.', false),
  ('staff_dispute_due', 'staff', 'staff', 'A dispute answer is due', 'Finance: 5, 2 and 1 days before a dispute answer is due.', false),
  ('staff_fee_evidence', 'staff', 'staff', 'A fee waits for its evidence', 'A no-show, lockout, extra time or damage fee was added without its evidence.', false),
  ('staff_damage_claim', 'staff', 'staff', 'A damage claim to decide', 'A damage claim was opened on a job.', false),
  ('subcontractor_referral_invite', 'crew', 'transactional', 'Your subcontractor application, filled in', 'Sales refer a lead who is a contractor to the application.', false),
  ('subcontractor_damage_claim', 'crew', 'transactional', 'A damage claim on your job', 'A damage claim was decided as the crew''s liability.', false),
  ('subcontractor_fix_details', 'crew', 'transactional', 'Details to fix on your company record', 'Staff send a reminder of the open data checks.', false);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_read:work_chats' then return app.work_chats(p);
    when 'staff_do:work_chat_confirm' then return app.work_chat_confirm(p);
    when 'admin_read:staff_access' then return app.staff_access_list(p);
    when 'admin_do:staff_restore' then return app.staff_restore(p);
    when 'staff_do:lead_merge' then perform app.require_role('sales'); return app.lead_merge(p);
    when 'staff_do:lead_refer_sub' then perform app.require_role('sales'); return app.lead_refer_sub(p);
    when 'staff_read:listings' then perform app.require_role('sales', 'dispatch'); return app.listings_list(p);
    when 'staff_do:listing_draft' then perform app.require_role('sales', 'dispatch'); return app.listing_draft(p);
    when 'staff_do:listing_save' then perform app.require_role('sales', 'dispatch'); return app.listing_save(p);
    when 'staff_do:job_fee_add' then perform app.require_role('dispatch', 'finance'); return app.job_fee_add(p);
    when 'staff_do:job_fee_remove' then perform app.require_role('dispatch', 'finance'); return app.job_fee_remove(p);
    when 'staff_do:fee_evidence_attach' then perform app.require_role('dispatch', 'finance'); return app.fee_evidence_attach(p);
    when 'admin_do:fee_evidence_override' then return app.fee_evidence_override(p);
    when 'staff_do:damage_claim_open' then perform app.require_role('dispatch', 'finance'); return app.damage_claim_open(p);
    when 'staff_do:damage_claim_decide' then perform app.require_role('dispatch', 'finance'); return app.damage_claim_decide(p);
    when 'staff_read:disputes' then perform app.require_role('finance'); return app.disputes_list(p);
    when 'staff_read:dispute_pack' then perform app.require_role('finance'); return app.dispute_pack(p);
    when 'staff_do:dispute_case_open' then perform app.require_role('finance'); return app.dispute_case_open(p);
    when 'staff_do:dispute_case_set' then perform app.require_role('finance'); return app.dispute_case_set(p);
    when 'staff_read:data_issues' then perform app.require_role('dispatch', 'finance', 'sales'); return app.data_issues(p);
    when 'staff_do:data_check_answer' then perform app.require_role('dispatch', 'finance', 'sales'); return app.data_check_answer_staff(p);
    when 'staff_do:data_check_remind' then perform app.require_role('dispatch', 'finance'); return app.data_check_remind(p);
    when 'staff_read:notice_prefs' then return app.notice_prefs(p);
    when 'staff_do:notice_pref_set' then return app.notice_pref_set(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'live_poll' then return app.live_poll(p);$old$,
  $new$    when 'live_poll' then return app.live_poll(p);
    when 'staff_restore_request' then return app.staff_restore_request(p);
    when 'sub_referral_prefill' then return app.sub_referral_prefill(p);
    when 'sub_data_checks' then return app.sub_data_checks(p);
    when 'job_staff_inactivity' then return app.job_staff_inactivity();
    when 'job_academy_nudges' then return app.job_academy_nudges();
    when 'job_listings' then return app.job_listings();
    when 'job_disputes' then return app.job_disputes();$new$);

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f'
             and p.oid::regprocedure::text not in ('app.gsc_token()', 'app.gsc_token_set(text)') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
revoke all on all sequences in schema app from public, anon, authenticated;

update app.schema_marker set version = 50, applied_at = now();
