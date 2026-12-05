-- 0064 Staff desks that CarmaCars has and CleanGuys lacked (REQ-068; docs/almash-port/parity-gaps.md, rows D1 to D6).
-- From CarmaCars: Unanswered (1061), Messages, Live, KPIs, Search, Incidents. Read-only desks over data this brand already
-- keeps; the one write (answer a problem) is the existing staff_do:job_issue_close. docs/changes/0064_parity_desks.md.
-- Changed for CleanGuys: a waiting lead stands in for CarmaCars' waiting request; the incident is a crew's job problem
-- (app.job_issue); the numbers are jobs and quotes, not bookings.

-- who is waiting for an answer, oldest first: new leads past the follow-up time, texts nobody answered
create function app.unanswered_list(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with sla as (select app.setting_int('quote_followup_minutes', 60) m),
  rows as (
    select 'lead'::text kind, l.id::text ref, coalesce(nullif(l.name, ''), 'New lead') who, l.created_at since, left(coalesce(l.message, ''), 140) preview,
           '/staff/leads/' || l.id url, l.phone
      from app.lead l where l.status = 'new' and l.merged_into is null and l.duplicate_of is null
    union all
    select 'text', t.id::text, coalesce((select c.name from public.cleanguys_customers c where regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') = regexp_replace(t.phone, '\D', '', 'g') and c.phone is not null limit 1), t.phone),
           m.at, left(m.body, 140), '/staff/messages?id=' || t.id, t.phone
      from app.phone_thread t
      join lateral (select * from app.phone_message x where x.thread_id = t.id order by x.at desc limit 1) m on true
     where m.direction = 'in' and not t.marketing_opt_out
  )
  select jsonb_build_object('sla_minutes', (select m from sla), 'rows', coalesce(jsonb_agg(jsonb_build_object('kind', r.kind, 'ref', r.ref, 'who', r.who, 'since', r.since, 'preview', r.preview, 'url', r.url,
      'minutes', (extract(epoch from now() - r.since) / 60)::integer, 'late', r.since < now() - make_interval(mins => (select m from sla)), 'phone', r.phone) order by r.since), '[]'::jsonb))
  from (select * from rows order by since limit 200) r $$;

-- the shared inbox: every text thread, newest first, with its last message
create function app.messages_list(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'phone', t.phone, 'last_at', t.last_at, 'unread', t.unread, 'opted_out', t.marketing_opt_out,
      'name', (select c.name from public.cleanguys_customers c where c.phone is not null and regexp_replace(c.phone, '\D', '', 'g') = regexp_replace(t.phone, '\D', '', 'g') limit 1),
      'last', (select jsonb_build_object('direction', m.direction, 'body', left(m.body, 200), 'at', m.at) from app.phone_message m where m.thread_id = t.id order by m.at desc limit 1),
      'messages', case when t.id::text = p ->> 'id' then (select coalesce(jsonb_agg(jsonb_build_object('direction', m.direction, 'body', m.body, 'at', m.at) order by m.at), '[]'::jsonb)
                                                           from (select * from app.phone_message x where x.thread_id = t.id order by x.at desc limit 60) m) end) order by t.last_at desc), '[]'::jsonb)
  from (select * from app.phone_thread order by last_at desc limit 100) t $$;

-- right now: who is on the site, what waits, who is working
create function app.live_now(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object(
    'visitors', (select count(*) from app.visitor_session where ended_at is null and last_at > now() - make_interval(mins => app.setting_int('visitor_live_minutes', 5))),
    'hot_visitors', (select count(*) from app.visitor_session where ended_at is null and level = 'hot' and last_at > now() - make_interval(mins => app.setting_int('visitor_live_minutes', 5))),
    'leads_waiting', (select count(*) from app.lead where status = 'new' and merged_into is null and duplicate_of is null),
    'texts_waiting', (select count(*) from app.phone_thread t where exists (select 1 from app.phone_message m where m.thread_id = t.id and m.direction = 'in' and m.at = (select max(x.at) from app.phone_message x where x.thread_id = t.id))),
    'open_todos', (select count(*) from app.todo where done_at is null),
    'jobs_today', (select count(*) from public.cleanguys_jobs where scheduled_date = (now() at time zone 'America/Toronto')::date and status not in ('cancelled')),
    'jobs_in_progress', (select count(*) from public.cleanguys_jobs where status = 'in_progress'),
    'crews_clocked_in', (select count(distinct fleet_id) from public.cleanguys_time_entries where clock_out is null and clock_in > now() - interval '16 hours'),
    'open_problems', (select count(*) from app.job_issue where status = 'open'),
    'unread_alerts', (select count(*) from app.alert where staff_id = app.actor() and read_at is null),
    'now', now()) $$;

-- the numbers of the last N days (7, 30, 90): leads, quotes, jobs, money
create function app.kpis_read(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare d integer := case when (p ->> 'days') in ('7', '30', '90') then (p ->> 'days')::integer else 30 end; s timestamptz := now() - make_interval(days => d);
  v_leads integer; v_won integer; v_sent integer; v_acc integer;
begin
  select count(*) filter (where status <> 'spam'), count(*) filter (where status = 'won') into v_leads, v_won from app.lead where created_at >= s and merged_into is null;
  select count(*) filter (where sent_at is not null), count(*) filter (where accepted_at is not null) into v_sent, v_acc from public.cleanguys_quotes where created_at >= s;
  return jsonb_build_object('days', d, 'leads', v_leads, 'leads_won', v_won,
    'quotes_sent', v_sent, 'quotes_accepted', v_acc, 'accept_rate', case when v_sent > 0 then round(100.0 * v_acc / v_sent) end,
    'jobs_done', (select count(*) from public.cleanguys_jobs where status in ('completed', 'invoiced', 'paid') and updated_at >= s),
    'jobs_cancelled', (select count(*) from public.cleanguys_jobs where status = 'cancelled' and cancelled_at >= s),
    'revenue_cents', (select coalesce(sum(round(coalesce(final_amount_cad, quoted_amount_cad, 0) * 100)), 0)::bigint from public.cleanguys_jobs where status in ('completed', 'invoiced', 'paid') and updated_at >= s),
    'paid_cents', (select coalesce(sum(amount_cents), 0)::bigint from app.payment where status = 'succeeded' and created_at >= s),
    'tips_cents', (select coalesce(sum(amount_cents), 0)::bigint from app.tip where status = 'paid' and created_at >= s),
    'problems_opened', (select count(*) from app.job_issue where created_at >= s),
    'top_services', (select coalesce(jsonb_agg(jsonb_build_object('service', service, 'jobs', n) order by n desc), '[]'::jsonb)
                       from (select initcap(replace(service_type, '_', ' ')) service, count(*) n from public.cleanguys_jobs where created_at >= s and status <> 'cancelled' group by 1 order by 2 desc limit 5) x));
end $$;

-- one box for leads, clients, quotes, jobs and crew companies
create function app.search_all(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare t text := nullif(lower(btrim(left(coalesce(p ->> 'q', ''), 80))), ''); dg text := nullif(regexp_replace(coalesce(p ->> 'q', ''), '\D', '', 'g'), '');
begin
  if t is null or length(t) < 2 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(r) from (
    (select jsonb_build_object('kind', 'Lead', 'title', coalesce(nullif(l.name, ''), l.email, 'Lead'), 'sub', concat_ws(' · ', l.status, l.city, l.email), 'url', '/staff/leads/' || l.id) r
       from app.lead l where l.merged_into is null and (lower(coalesce(l.name, '')) like '%' || t || '%' or lower(coalesce(l.email, '')) like '%' || t || '%' or (length(dg) >= 4 and regexp_replace(coalesce(l.phone, ''), '\D', '', 'g') like '%' || dg || '%'))
      order by l.created_at desc limit 8)
    union all
    (select jsonb_build_object('kind', 'Job', 'title', j.job_number, 'sub', concat_ws(' · ', j.status, j.service_address ->> 'city', j.customer_email), 'url', '/staff/jobs/' || j.id)
       from public.cleanguys_jobs j where lower(coalesce(j.job_number, '')) like '%' || t || '%' or lower(j.customer_email) like '%' || t || '%' or lower(coalesce(j.service_address ->> 'line1', '')) like '%' || t || '%'
      order by j.created_at desc limit 8)
    union all
    (select jsonb_build_object('kind', 'Quote', 'title', q.number, 'sub', concat_ws(' · ', q.status, q.customer_name, q.customer_email), 'url', '/staff/quotes/' || q.id)
       from public.cleanguys_quotes q where lower(coalesce(q.number, '')) like '%' || t || '%' or lower(coalesce(q.customer_email, '')) like '%' || t || '%' or lower(coalesce(q.customer_name, '')) like '%' || t || '%'
      order by q.created_at desc limit 8)
    union all
    (select jsonb_build_object('kind', 'Client', 'title', coalesce(nullif(c.name, ''), c.email), 'sub', concat_ws(' · ', c.email, c.city), 'url', '/staff/jobs?q=' || c.email)
       from public.cleanguys_customers c where lower(coalesce(c.name, '')) like '%' || t || '%' or lower(c.email) like '%' || t || '%' or (length(dg) >= 4 and regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') like '%' || dg || '%')
      order by c.created_at desc limit 8)
    union all
    (select jsonb_build_object('kind', 'Crew company', 'title', f.name, 'sub', concat_ws(' · ', f.status, f.city), 'url', '/staff/subcontractors/' || f.id)
       from public.cleanguys_fleets f where lower(f.name) like '%' || t || '%' or lower(coalesce(f.owner_email, '')) like '%' || t || '%' or lower(coalesce(f.contact_name, '')) like '%' || t || '%'
      order by f.created_at desc limit 8)) x), '[]'::jsonb);
end $$;

-- problems crews reported on a job (access, weather, damage, extra work, safety), open first
create function app.incidents_list(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'job_id', i.job_id, 'job_number', j.job_number, 'kind', i.kind, 'body', i.body, 'status', i.status, 'answer', i.answer,
      'crew', f.name, 'created_at', i.created_at, 'closed_at', i.closed_at) order by (i.status = 'open') desc, i.created_at desc), '[]'::jsonb)
  from (select * from app.job_issue where p ->> 'status' is null or status = p ->> 'status' order by created_at desc limit 200) i
  join public.cleanguys_jobs j on j.id = i.job_id left join public.cleanguys_fleets f on f.id = i.fleet_id $$;

do $$
declare f text;
begin
  foreach f in array array['app.unanswered_list(jsonb)', 'app.messages_list(jsonb)', 'app.live_now(jsonb)', 'app.kpis_read(jsonb)', 'app.search_all(jsonb)', 'app.incidents_list(jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_read:unanswered' then perform app.require_role('sales', 'dispatch'); return app.unanswered_list(p);
    when 'staff_read:messages' then perform app.require_role('sales', 'dispatch'); return app.messages_list(p);
    when 'staff_read:live_now' then return app.live_now(p);
    when 'staff_read:kpis' then perform app.require_role('finance', 'sales'); return app.kpis_read(p);
    when 'staff_read:search' then perform app.require_role('sales', 'dispatch', 'finance'); return app.search_all(p);
    when 'staff_read:incidents' then perform app.require_role('dispatch'); return app.incidents_list(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);

-- the cancellation policy page reads the live settings, so the page never disagrees with the rule the database applies
create function app.cancel_policy() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('free_hours', app.setting_int('cancel_free_hours', 48), 'late_hours', app.setting_int('cancel_late_hours', 24),
    'mid_pct', app.setting_int('cancel_mid_fee_pct', 25), 'late_pct', app.setting_int('cancel_late_fee_pct', 50),
    'reschedule_max', app.setting_int('reschedule_max', 2), 'reschedule_min_hours', app.setting_int('reschedule_min_hours', 24),
    'deposit_pct', app.setting_int('deposit_pct', 25), 'deposit_min_cents', app.setting_int('deposit_min_total_cents', 50000)) $$;
revoke all on function app.cancel_policy() from public, anon, authenticated;

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'site_facts' then return app.site_facts();$old$,
  $new$    when 'site_facts' then return app.site_facts();
    when 'cancel_policy' then return app.cancel_policy();$new$);

update app.schema_marker set version = 64, applied_at = now();
