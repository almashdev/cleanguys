-- The two entries the web app has into the database, both for the service role only:
--   public.door    staff reads and actions: the person, their second factor and their role are checked here, every
--                  action is written to the audit log, and only allow-listed names are dispatched;
--   public.server  what the site itself does without a signed-in person (public reads, form sends, the minute tick,
--                  the internal API for the hub), also an allow-list.
-- from CarmaCars 0825_r34p_door and 1309_r35a_door (one door), 0012_security (role matrix). Roles: admin, sales,
-- dispatch, finance. Browser roles (anon, authenticated) can call neither.
create function app.require_role(variadic p_roles text[]) returns void language plpgsql stable set search_path = '' as $$
begin
  if current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_role', true) = any (p_roles) then return; end if;
  raise exception 'Your role does not include this.' using errcode = '42501';
end $$;

create function app.overview(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select app.api_counts() || jsonb_build_object(
    'my_todos', (select count(*) from app.todo where done_at is null and assignee = app.actor()),
    'overdue_todos', (select count(*) from app.todo where done_at is null and due_at < now()),
    'requests_today', (select count(*) from app.quote_request where created_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'),
    'emails_waiting', (select count(*) from app.notification_outbox where status = 'queued'),
    'emails_failed', (select count(*) from app.notification_outbox where status = 'failed' and created_at > now() - interval '7 days')) $$;

create function app.activity_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'at', a.at, 'kind', a.kind, 'summary', a.summary, 'url', a.url) order by a.id desc), '[]'::jsonb)
    from (select * from app.activity order by id desc limit 100) a $$;
create function app.settings_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', key, 'value', value, 'section', section, 'label', label, 'hint', hint, 'updated_at', updated_at) order by section, key), '[]'::jsonb) from app.settings $$;
create function app.audit_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'at', a.at, 'actor', coalesce((select name from app.staff s where s.id::text = a.actor), a.actor), 'action', a.action, 'subject', a.subject) order by a.id desc), '[]'::jsonb)
    from (select * from app.audit_log where nullif(p ->> 'actor', '') is null or actor = p ->> 'actor' order by id desc limit 200) a $$;
create function app.staff_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'email', email, 'role', role, 'owner', owner, 'active', active, 'last_sign_in_at', last_sign_in_at) order by name), '[]'::jsonb) from app.staff $$;
create function app.logs_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'jobs', (select coalesce(jsonb_agg(to_jsonb(j) order by j.at desc), '[]'::jsonb) from (select name, at, ms, ok, error from app.job_run order by at desc limit 100) j),
    'emails', (select coalesce(jsonb_agg(to_jsonb(o) order by o.created_at desc), '[]'::jsonb) from (select id, template, category, status, attempts, provider, last_error, created_at, sent_at from app.notification_outbox order by created_at desc limit 100) o),
    'errors', (select coalesce(jsonb_agg(to_jsonb(e) order by e.last_at desc), '[]'::jsonb) from (select path, message, seen, last_at from app.client_error order by last_at desc limit 50) e),
    'checks', (select coalesce(jsonb_agg(to_jsonb(c) order by c.at desc), '[]'::jsonb) from (select at, ok, detail from app.site_check order by at desc limit 30) c),
    'bugs', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'path', b.path, 'body', b.body, 'status', b.status, 'at', b.at, 'by', (select name from app.staff where id = b.staff_id)) order by b.at desc), '[]'::jsonb) from (select * from app.bug_report order by at desc limit 50) b)) $$;
create function app.service_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update app.service set
    from_price_cents = case when p ? 'from_price_cents' then nullif(p ->> 'from_price_cents', '')::integer else from_price_cents end,
    price_unit = case when p ? 'price_unit' then nullif(left(p ->> 'price_unit', 40), '') else price_unit end,
    active = coalesce((p ->> 'active')::boolean, active), updated_at = now()
  where slug = p ->> 'slug';
  if not found then raise exception 'That service was not found.' using errcode = 'P0001'; end if;
  return jsonb_build_object('slug', p ->> 'slug');
end $$;
create function app.live_poll(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(topic, version), '{}'::jsonb) from app.live_topic where topic in (select jsonb_array_elements_text(coalesce(p -> 'topics', '[]'::jsonb))) $$;

drop function app.door(uuid, text, text, text, jsonb);
create function app.door(p_staff uuid, p_aal text, p_call text, p_name text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role  text;
  v_owner boolean;
  v_tier  text := split_part(p_call, '_', 1);
begin
  select role, owner into v_role, v_owner from app.staff where id = p_staff and active;
  if v_role is null then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if p_aal is distinct from 'aal2' then raise exception 'Confirm your second step to continue.' using errcode = '42501'; end if;
  if v_owner then v_role := 'admin'; end if;
  if p_call not in ('admin_read', 'admin_do', 'staff_read', 'staff_do') then raise exception 'That action is not available.' using errcode = '42883'; end if;
  if v_tier = 'admin' and v_role <> 'admin' then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  perform set_config('app.staff_id', p_staff::text, true);
  perform set_config('app.staff_role', v_role, true);
  if p_call like '%\_do' then
    insert into app.audit_log (actor, action, subject, detail)
    values (p_staff::text, p_call, p_name, jsonb_build_object('id', p ->> 'id', 'keys', (select coalesce(jsonb_agg(k), '[]'::jsonb) from jsonb_object_keys(p) k)));
  end if;

  case p_call || ':' || p_name
    when 'staff_read:whoami' then return jsonb_build_object('id', p_staff, 'role', v_role, 'owner', v_owner, 'name', (select name from app.staff where id = p_staff));
    when 'staff_read:overview' then return app.overview(p);
    when 'staff_read:todos' then return app.todos_list(p);
    when 'staff_read:alerts' then return app.alerts_list(p);
    when 'staff_read:activity' then return app.activity_list(p);
    when 'staff_read:leads' then perform app.require_role('sales'); return app.leads_list(p);
    when 'staff_read:lead' then perform app.require_role('sales'); return app.lead_get(p);
    when 'staff_read:visitors' then perform app.require_role('sales'); return app.visitors_list(p);
    when 'staff_do:lead_claim' then perform app.require_role('sales'); return app.lead_claim(p);
    when 'staff_do:lead_status' then perform app.require_role('sales'); return app.lead_status(p);
    when 'staff_do:lead_note' then perform app.require_role('sales'); return app.lead_note_add(p);
    when 'staff_do:quote_request_status' then perform app.require_role('sales'); return app.quote_request_status(p);
    when 'staff_do:todo_close' then return app.todo_close(p);
    when 'staff_do:todo_snooze' then return app.todo_snooze(p);
    when 'staff_do:alert_read' then return app.alert_read(p);
    when 'staff_do:bug_report' then return app.bug_report_add(p);
    when 'admin_read:settings' then return app.settings_list(p);
    when 'admin_read:audit' then return app.audit_list(p);
    when 'admin_read:staff' then return app.staff_list(p);
    when 'admin_read:logs' then return app.logs_list(p);
    when 'admin_read:legal' then return (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'version', version, 'title', title, 'approved_at', approved_at) order by slug, version desc), '[]'::jsonb) from app.legal_text);
    when 'admin_do:setting_set' then return app.setting_set(p);
    when 'admin_do:lead_assign' then return app.lead_assign(p);
    when 'admin_do:todo_assign' then return app.todo_assign(p);
    when 'admin_do:legal_approve' then return app.legal_approve(p);
    when 'admin_do:service_save' then return app.service_save(p);
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
end $$;

create function public.door(p_staff uuid, p_aal text, p_call text, p_name text, p jsonb default '{}'::jsonb) returns jsonb
language sql security definer set search_path = '' as $$ select app.door(p_staff, p_aal, p_call, p_name, p) $$;

create function public.server(p_name text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  case p_name
    when 'health' then return jsonb_build_object('db_schema', (select lpad(version::text, 4, '0') from app.schema_marker));
    when 'site_facts' then return app.site_facts();
    when 'catalogue' then return app.catalogue(p);
    when 'seo_page' then return app.seo_page(p);
    when 'seo_sitemap' then return app.seo_sitemap(p);
    when 'legal_current' then return app.legal_current(p);
    when 'blog_list' then return app.blog_list(p);
    when 'blog_get' then return app.blog_get(p);
    when 'blog_upsert' then return app.blog_upsert(p);
    when 'my_request' then return app.my_request(p);
    when 'submit_quote_request' then return app.submit_quote_request(p);
    when 'submit_contact' then return app.submit_contact(p);
    when 'track_ingest' then return app.track_ingest(p);
    when 'track_beat' then perform app.track_beat(p); return '{"ok": true}'::jsonb;
    when 'cookie_choice_set' then perform app.cookie_choice_set(p); return '{"ok": true}'::jsonb;
    when 'client_error_add' then perform app.client_error_add(p); return '{"ok": true}'::jsonb;
    when 'unsubscribe' then return jsonb_build_object('ok', app.unsubscribe(p ->> 'token'));
    when 'suppress' then perform app.suppress(p ->> 'address', p ->> 'reason'); return '{"ok": true}'::jsonb;
    when 'rate_check' then return jsonb_build_object('ok', app.rate_check(p ->> 'key', (p ->> 'limit')::integer, p ->> 'window'));
    when 'live_poll' then return app.live_poll(p);
    when 'outbox_claim' then return app.outbox_claim(coalesce((p ->> 'limit')::integer, 50));
    when 'outbox_result' then perform app.outbox_result(p); return '{"ok": true}'::jsonb;
    when 'job_request_waiting' then return jsonb_build_object('n', app.job_request_waiting());
    when 'job_visitor_purge' then return jsonb_build_object('n', app.job_visitor_purge());
    when 'job_seo_stats' then return jsonb_build_object('n', app.job_seo_stats());
    when 'job_rate_purge' then return jsonb_build_object('n', app.rate_limit_purge());
    when 'job_log' then perform app.job_log(p); return '{"ok": true}'::jsonb;
    when 'site_check_record' then return app.site_check_record(p);
    when 'indexnow_claim' then return app.indexnow_claim(p);
    when 'indexnow_result' then perform app.indexnow_result(p); return '{"ok": true}'::jsonb;
    when 'sso_jti_remember' then return jsonb_build_object('fresh', app.sso_jti_remember(p ->> 'jti', (p ->> 'expires')::timestamptz));
    when 'staff_sync' then return app.staff_sync(p);
    when 'staff_revoke' then return app.staff_revoke(p);
    when 'session_state' then return app.session_state(p);
    when 'api_leads' then return app.api_leads(p);
    when 'api_lead' then return app.api_lead(p);
    when 'api_todos' then return app.api_todos(p);
    when 'api_alerts' then return app.api_alerts(p);
    when 'api_activity' then return app.api_activity(p);
    when 'api_orders' then return app.api_orders(p);
    when 'api_staff' then return app.api_staff(p);
    when 'api_customers_changes' then return app.api_customers_changes(p);
    when 'api_customer_lookup' then return app.api_customer_lookup(p);
    when 'api_changes' then return app.api_changes(p);
    when 'api_money_days' then return app.api_money_days(p);
    when 'api_money_summary' then return app.api_money_summary(p);
    when 'api_action' then return app.api_action(p);
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
end $$;

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
revoke all on function public.door(uuid, text, text, text, jsonb), public.server(text, jsonb) from public, anon, authenticated;
grant execute on function public.door(uuid, text, text, text, jsonb), public.server(text, jsonb) to service_role;
-- the Search Console helpers of the kit template keep their own grant
grant usage on schema app to service_role;
grant execute on function app.gsc_token_set(text), app.gsc_token() to service_role;

update app.schema_marker set version = 16, applied_at = now();
