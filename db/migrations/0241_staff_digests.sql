-- 0241_staff_digests An evening and a weekly digest for each staff role; every person can mute each digest. See docs/changes/2027-01-02-0241_staff_digests.md.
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

insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('staff_digest_evening', 'staff', 'staff', 'Your evening digest', 'In the evening: what happened today and what waits for tomorrow.'),
  ('staff_digest_week', 'staff', 'staff', 'Your weekly digest', 'Once a week: the last 7 days beside the 7 before.');
-- an Admin gets these two at once: a digest inside the daily summary of the next morning says nothing. Each Admin can still mute them
insert into app.admin_email_rule (template, mode, label) values ('staff_digest_evening', 'now', 'Your evening digest'), ('staff_digest_week', 'now', 'Your weekly digest') on conflict (template) do nothing;
insert into app.settings (key, value, section, label, hint, is_public) values
  ('digest_evening_on', 'true', 'staff', 'Evening digest for staff', 'One email in the evening with today and tomorrow. Nothing goes when there is nothing to say. Each person can mute it under Alerts.', false),
  ('digest_evening_hour', '18', 'staff', 'Evening digest hour', '18 is 6 p.m.', false),
  ('digest_week_on', 'true', 'staff', 'Weekly digest for staff', 'One email a week with the last 7 days beside the 7 before.', false),
  ('digest_week_day', '5', 'staff', 'Weekly digest day', '1 is Monday, 7 is Sunday.', false),
  ('digest_week_hour', '16', 'staff', 'Weekly digest hour', '16 is 4 p.m.', false)
on conflict (key) do nothing;

-- the morning digest had a switch under Alerts that nothing read: muted, it still came
select pg_temp.patch_fn('app.job_staff_digest()'::regprocedure, $o$from app.staff where active and not app.is_agent(id) loop$o$,
  $n$from app.staff where active and suspended_at is null and not app.is_agent(id) and not exists (select 1 from app.alert_mute m where m.staff_id = app.staff.id and m.code = 'staff_digest_morning') loop$n$);

-- what happened between two moments, by role. Sales see their own leads and quotes and those nobody has, as on their pages
create function app.staff_digest_counts(p_staff uuid, p_role text, p_from timestamptz, p_to timestamptz) returns table (sort integer, label text, n bigint, money boolean)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with l as (select x.* from app.lead x where x.merged_into is null and x.status <> 'spam' and (p_role <> 'sales' or x.owner_id is null or x.owner_id = p_staff)),
  q as (select x.* from public.cleanguys_quotes x left join app.quote_request r on r.id = x.quote_request_id left join app.lead o on o.id = r.lead_id where x.site_id is null and (p_role <> 'sales' or o.owner_id is null or o.owner_id = p_staff))
  select v.sort, v.label, v.n, v.money from (values
    (1, 'New leads', array['admin', 'sales'], (select count(*) from l where l.created_at >= p_from and l.created_at < p_to), false),
    (2, 'Quotes sent', array['admin', 'sales'], (select count(*) from q where q.sent_at >= p_from and q.sent_at < p_to), false),
    (3, 'Quotes accepted', array['admin', 'sales'], (select count(*) from q where q.accepted_at >= p_from and q.accepted_at < p_to), false),
    (4, 'Quotes declined', array['sales'], (select count(*) from q where q.declined_at >= p_from and q.declined_at < p_to), false),
    (5, 'Jobs done', array['admin', 'dispatch'], (select count(distinct h.subject_id) from app.status_history h where h.kind = 'job' and h.to_status = 'completed' and h.at >= p_from and h.at < p_to), false),
    (6, 'Jobs cancelled', array['admin', 'dispatch'], (select count(*) from public.cleanguys_jobs j where j.cancelled_at >= p_from and j.cancelled_at < p_to), false),
    (7, 'Problems reported', array['admin', 'dispatch'], (select count(*) from app.job_issue i where i.created_at >= p_from and i.created_at < p_to), false),
    (8, 'Money received', array['admin', 'finance'], (select coalesce(sum(y.amount_cents), 0)::bigint from app.payment y where y.status = 'succeeded' and y.kind in ('charge', 'manual') and y.method <> 'gift_card' and y.created_at >= p_from and y.created_at < p_to), true),
    (9, 'Invoices made', array['finance'], (select count(*) from public.cleanguys_invoices i where i.status <> 'void' and i.created_at >= p_from and i.created_at < p_to), false),
    (10, 'Invoices paid', array['finance'], (select count(*) from public.cleanguys_invoices i where i.status <> 'void' and i.paid_at >= p_from and i.paid_at < p_to), false)) v (sort, label, roles, n, money)
   where p_role = any (v.roles) $$;
-- what waits now, and tomorrow
create function app.staff_digest_waits(p_staff uuid, p_role text, p_tomorrow date) returns table (sort integer, label text, n bigint) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select v.sort, v.label, v.n from (values
    (1, 'Jobs tomorrow', array['admin', 'dispatch'], (select count(*) from public.cleanguys_jobs j where j.scheduled_date = p_tomorrow and j.status in ('quote_accepted', 'scheduled', 'assigned'))),
    (2, 'Jobs tomorrow with no crew', array['admin', 'dispatch'], (select count(*) from public.cleanguys_jobs j where j.scheduled_date = p_tomorrow and j.status in ('quote_accepted', 'scheduled', 'assigned') and j.fleet_id is null)),
    (3, 'Jobs of today still open', array['dispatch'], (select count(*) from public.cleanguys_jobs j where j.scheduled_date = p_tomorrow - 1 and j.status in ('scheduled', 'assigned', 'en_route', 'in_progress'))),
    (4, 'Jobs to schedule', array['admin', 'dispatch'], (select count(*) from public.cleanguys_jobs j where j.status = 'quote_accepted')),
    (5, 'Change requests waiting', array['dispatch'], (select count(*) from app.job_change c where c.status = 'waiting')),
    (6, 'Leads with no answer yet', array['admin', 'sales'], (select count(*) from app.lead l where l.status = 'new' and not app._inbox_lead_done(l.id) and (p_role <> 'sales' or l.owner_id is null or l.owner_id = p_staff))),
    (7, 'Quotes that end by tomorrow', array['admin', 'sales'], (select count(*) from public.cleanguys_quotes q where q.status = 'sent' and q.site_id is null and q.expires_at < (p_tomorrow + 1)::timestamp at time zone 'America/Toronto')),
    (8, 'Refunds to approve', array['admin', 'finance'], (select count(*) from app.refund_ask a where a.status = 'waiting')),
    (9, 'Payouts to approve', array['admin', 'finance'], (select count(*) from app.sub_payout s where s.status = 'waiting')),
    (10, 'Invoices past due', array['admin', 'finance'], (select count(*) from public.cleanguys_invoices i where i.status = 'overdue')),
    (11, 'Your open To-dos', array['admin', 'sales', 'dispatch', 'finance'], (select count(*) from app.todo t where t.done_at is null and (t.snoozed_until is null or t.snoozed_until <= now()) and (t.assignee = p_staff or t.assignee is null and t.role = p_role)))) v (sort, label, roles, n)
   where p_role = any (v.roles) $$;

-- who gets a digest: an active person who did not mute it, never an agent
create function app.staff_digest_people(p_code text) returns table (id uuid, email text, first_name text, role text) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select s.id, s.email, app.first_name(s.name), case when s.owner then 'admin' else s.role end from app.staff s
   where s.active and s.suspended_at is null and not app.is_agent(s.id) and not exists (select 1 from app.alert_mute m where m.staff_id = s.id and m.code = p_code) $$;

create function app.job_staff_digest_evening(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s record; v_did jsonb; v_wait jsonb; n integer := 0; v_local timestamp := p_now at time zone 'America/Toronto'; v_day date := (p_now at time zone 'America/Toronto')::date; v_hour integer := app.setting_int('digest_evening_hour', 18);
begin
  if not app.setting_bool('digest_evening_on', true) or extract(hour from v_local) not between v_hour and greatest(v_hour, 22) then return jsonb_build_object('n', 0); end if;
  for s in select * from app.staff_digest_people('staff_digest_evening') loop
    continue when exists (select 1 from app.notification_outbox o where o.dedupe_key = 'staff_digest_evening:' || s.id || ':' || v_day);
    select coalesce(jsonb_agg(jsonb_build_object('label', c.label, 'value', case when c.money then app.money(c.n) else c.n::text end) order by c.sort) filter (where c.n > 0), '[]') into v_did
      from app.staff_digest_counts(s.id, s.role, v_day::timestamp at time zone 'America/Toronto', p_now) c;
    select coalesce(jsonb_agg(jsonb_build_object('label', w.label, 'value', w.n::text) order by w.sort) filter (where w.n > 0), '[]') into v_wait from app.staff_digest_waits(s.id, s.role, v_day + 1) w;
    continue when v_did = '[]' and v_wait = '[]';   -- a quiet day sends nothing
    if app.notify('staff_digest_evening', s.email, jsonb_build_object('role', s.role, 'first_name', s.first_name, 'date', to_char(v_day, 'FMDay, FMMonth FMDD'), 'did', v_did, 'waits', v_wait), 'staff_digest_evening:' || s.id || ':' || v_day) is not null then n := n + 1; end if;
  end loop;
  return jsonb_build_object('n', n);
end $$;

create function app.job_staff_digest_week(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s record; v_did jsonb; v_wait jsonb; n integer := 0; v_local timestamp := p_now at time zone 'America/Toronto'; v_day date := (p_now at time zone 'America/Toronto')::date; v_hour integer := app.setting_int('digest_week_hour', 16); v_any boolean;
begin
  if not app.setting_bool('digest_week_on', true) or extract(isodow from v_local) <> app.setting_int('digest_week_day', 5) or extract(hour from v_local) not between v_hour and greatest(v_hour, 22) then return jsonb_build_object('n', 0); end if;
  for s in select * from app.staff_digest_people('staff_digest_week') loop
    continue when exists (select 1 from app.notification_outbox o where o.dedupe_key = 'staff_digest_week:' || s.id || ':' || v_day);
    select jsonb_agg(jsonb_build_object('label', a.label, 'value', case when a.money then app.money(a.n) else a.n::text end || ', the week before ' || case when b.money then app.money(b.n) else b.n::text end) order by a.sort), bool_or(a.n + b.n > 0) into v_did, v_any
      from app.staff_digest_counts(s.id, s.role, (v_local - interval '7 days') at time zone 'America/Toronto', p_now) a
      join app.staff_digest_counts(s.id, s.role, (v_local - interval '14 days') at time zone 'America/Toronto', (v_local - interval '7 days') at time zone 'America/Toronto') b on b.sort = a.sort;
    select coalesce(jsonb_agg(jsonb_build_object('label', w.label, 'value', w.n::text) order by w.sort) filter (where w.n > 0), '[]') into v_wait from app.staff_digest_waits(s.id, s.role, v_day + 1) w;
    continue when not v_any and v_wait = '[]';
    if app.notify('staff_digest_week', s.email, jsonb_build_object('role', s.role, 'first_name', s.first_name, 'from', to_char(v_day - 7, 'FMMonth FMDD'), 'date', to_char(v_day, 'FMMonth FMDD'), 'did', v_did, 'waits', v_wait), 'staff_digest_week:' || s.id || ':' || v_day) is not null then n := n + 1; end if;
  end loop;
  return jsonb_build_object('n', n);
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_staff_digest' then return app.job_staff_digest();$old$, $new$    when 'job_staff_digest' then return app.job_staff_digest();
    when 'job_staff_digest_evening' then return app.job_staff_digest_evening();
    when 'job_staff_digest_week' then return app.job_staff_digest_week();$new$);

do $$ declare f record; begin
  for f in select oid::regprocedure as sig from pg_proc where pronamespace = 'app'::regnamespace and (proname like 'staff\_digest\_%' or proname like 'job\_staff\_digest\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig); end loop;
end $$;

update app.schema_marker set version = 241, applied_at = now();
