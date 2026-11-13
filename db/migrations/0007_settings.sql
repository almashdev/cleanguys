-- settings: prices, limits and wording an Admin may change live here, never as constants in code.
-- Pattern from CarmaCars 0001_foundation and 0014_reference_data (program settings); values are CleanGuys' own.
create table app.settings (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,59}$'),
  value      jsonb not null,
  section    text not null,
  label      text not null,
  hint       text,
  is_public  boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references app.staff (id) on delete set null
);
create index settings_updated_by on app.settings (updated_by);
alter table app.settings enable row level security;
revoke all on app.settings from public, anon, authenticated;

create function app.setting(p_key text) returns jsonb language sql stable security definer set search_path = '' as $$
  select value from app.settings where key = p_key $$;
create function app.setting_text(p_key text, p_default text default '') returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select value #>> '{}' from app.settings where key = p_key), p_default) $$;
create function app.setting_int(p_key text, p_default integer default 0) returns integer language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  select value #>> '{}' into v from app.settings where key = p_key;
  if v is null or v !~ '^-?[0-9]+$' then return p_default; end if;
  return v::integer;
end $$;
create function app.setting_bool(p_key text, p_default boolean default false) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}') in ('true', 'on', '1') from app.settings where key = p_key), p_default) $$;

-- An Admin changes one setting (through the door). The old and new values go to the audit log.
create function app.setting_set(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_key text := p ->> 'key';
  v_old jsonb;
begin
  select value into v_old from app.settings where key = v_key;
  if not found then raise exception 'That setting does not exist.' using errcode = 'P0001'; end if;
  if p -> 'value' is null then raise exception 'Give the setting a value.' using errcode = 'P0001'; end if;
  update app.settings set value = p -> 'value', updated_at = now(), updated_by = nullif(current_setting('app.staff_id', true), '')::uuid where key = v_key;
  insert into app.audit_log (actor, action, subject, detail)
  values (coalesce(nullif(current_setting('app.staff_id', true), ''), 'system'), 'setting_set', v_key, jsonb_build_object('old', v_old, 'new', p -> 'value'));
  perform app.live_bump(array['settings']);
  return jsonb_build_object('key', v_key, 'value', p -> 'value');
end $$;

-- What the public site may read: only rows marked public.
create function app.site_facts() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from app.settings where is_public $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('business_name', '"CleanGuys"', 'business', 'Business name', 'Shown in the header, emails and search results.', true),
  ('legal_name', '""', 'business', 'Legal name', 'The company name for the footer legal line. Empty hides the line.', true),
  ('tagline', '"If you don''t take care of your home, we will."', 'business', 'Tagline', null, true),
  ('founded_year', '2018', 'business', 'Founded', 'Used in "since" wording.', true),
  ('site_origin', '"https://cleanguys.ca"', 'business', 'Site address', 'No trailing slash.', true),
  ('support_phone', '"+16475753377"', 'business', 'Phone number', 'The shared line once the phone gateway is live.', true),
  ('support_email', '"book@cleanguys.ca"', 'business', 'Contact email', null, true),
  ('mailing_address', '""', 'business', 'Mailing address', 'Needed in the footer of marketing email. Marketing waits until this is filled.', true),
  ('hours_line', '"Monday to Saturday, 8 am to 6 pm"', 'business', 'Hours', null, true),
  ('email_from_name', '"CleanGuys"', 'email', 'Sender name', null, false),
  ('email_from_address', '"hello@cleanguys.ca"', 'email', 'Sender address', 'Must be on the verified domain.', false),
  ('email_reply_to', '"book@cleanguys.ca"', 'email', 'Reply-to address', null, false),
  ('ses_enabled', 'true', 'email', 'Send with Amazon SES first', null, false),
  ('ses_daily_cap', '200', 'email', 'Amazon SES daily cap', null, false),
  ('resend_daily_cap', '100', 'email', 'Resend daily cap (fallback)', null, false),
  ('marketing_quiet_from', '21', 'email', 'Marketing quiet hours start (hour)', null, false),
  ('marketing_quiet_until', '8', 'email', 'Marketing quiet hours end (hour)', null, false),
  ('notify_repeat_window_minutes', '30', 'email', 'Same message to the same person waits this long', null, false),
  ('lead_unassigned_alert_minutes', '10', 'leads', 'Alert when a lead has no owner after (minutes)', null, false),
  ('quote_followup_minutes', '60', 'leads', 'Follow-up To-do is due after (minutes)', 'Staff act on a quote request the same hour.', false),
  ('visitor_write_per_hour', '10', 'security', 'Form sends per visitor per hour', null, false),
  ('beacon_per_minute', '60', 'security', 'Tracking batches per visitor per minute', null, false),
  ('visitor_live_minutes', '5', 'visitors', 'A visitor counts as on the site for (minutes)', null, false),
  ('intent_hot_score', '60', 'visitors', 'Hot visitor from this score', null, false),
  ('intent_warm_score', '30', 'visitors', 'Warm visitor from this score', null, false),
  ('visitor_history_days', '90', 'visitors', 'Keep visit history for (days)', null, false),
  ('price_from_show', 'false', 'services', 'Show "from" prices', 'Only services with a from price filled show one.', true),
  ('quote_valid_days', '14', 'services', 'A quote stays open for (days)', null, false),
  ('service_radius_km', '60', 'search', 'Service radius from the crew base (km)', null, false),
  ('crew_base_lat', 'null', 'search', 'Crew base latitude', 'Empty until the owner sets the crew base.', false),
  ('crew_base_lng', 'null', 'search', 'Crew base longitude', null, false),
  ('place_quality_gate', 'true', 'search', 'Quality gate for place pages', 'On: only pages with enough real local facts are indexed.', false),
  ('seo_min_facts', '8', 'search', 'Facts a place page needs to be indexed', null, false),
  ('seo_quote_median_min', '5', 'search', 'Accepted quotes needed before a median is shown', null, false),
  ('seo_jobs_count_min', '3', 'search', 'Jobs nearby needed before the count is shown', null, false),
  ('search_scope', '"core"', 'search', 'Search scope', 'core = the launch pages only; full = every family.', false),
  ('seo_family_cg1_index', 'true', 'search', 'Index service in place pages that pass the gate', null, false),
  ('indexnow_key', '""', 'search', 'IndexNow key', 'Empty: nothing is sent.', false),
  ('indexnow_daily_max', '10000', 'search', 'IndexNow URLs a day', null, false),
  ('careers_feed_url', '"https://almash.ca/api/careers/roles?business=cleanguys"', 'careers', 'Open roles feed', 'The central careers feed this page reads.', false),
  ('careers_apply_url', '"https://almash.ca/careers/apply"', 'careers', 'Central application address', 'Apply buttons open this with the role selected.', false),
  ('cookie_notice_on', 'true', 'privacy', 'Show the cookie notice', null, true),
  ('reviews_google_url', '""', 'reviews', 'Google reviews link', 'Empty hides the link.', true),
  ('reviews_homestars_url', '""', 'reviews', 'HomeStars link', 'Empty hides the link.', true);

revoke all on function app.setting(text), app.setting_text(text, text), app.setting_int(text, integer), app.setting_bool(text, boolean), app.setting_set(jsonb), app.site_facts() from public, anon, authenticated;
grant execute on function app.site_facts() to service_role;

update app.schema_marker set version = 7, applied_at = now();
