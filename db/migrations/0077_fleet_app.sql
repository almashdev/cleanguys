-- 0077 Fleet portal in the native app (REQ-094). The website's /fleet pages read and write the old portal tables with the
-- person's browser sign-in. The app has no cookie: it signs in with a one-use code by email, then holds a bearer token. The
-- session is a row of app.sub_session (the same table the crew portal uses): only its SHA-256 is kept, with an expiry, and
-- suspending a company ends it at once. The code is checked by the existing sub_login_finish; only the email is new,
-- because it carries a code to type and not a link to open.
--   fleet_app_begin  a company asks for a code (rate limited per address and per caller; the same answer for any email)
--   fleet_app        the portal's reads (home, jobs, job, earnings, account) and writes (status, message, photo, account
--                    save) for the company of the session: every id is checked against that company here
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- a company asks for a sign-in code: p has email, token_sha256 (the code's hash), subject, html, text and rate_key
create function app.fleet_app_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_email text := lower(nullif(btrim(p ->> 'email'), '')); f public.cleanguys_fleets;
begin
  if nullif(p ->> 'rate_key', '') is not null and not app.rate_limit('fleet_app_login:' || (p ->> 'rate_key'), 10, interval '1 hour') then
    raise exception 'That is a lot of sign-in codes in a short time. Wait a little and try again.' using errcode = 'P0001';
  end if;
  if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'That email address does not look right.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  -- the same answer whether or not the email is known; five codes an hour for one address
  if not app.rate_limit('fleet_app_email:' || v_email, 5, interval '1 hour') then return jsonb_build_object('ok', true); end if;
  select * into f from public.cleanguys_fleets where lower(owner_email) = v_email and status not in ('declined', 'suspended') order by created_at limit 1;
  if found then
    insert into app.sub_login (token_sha256, fleet_id, expires_at) values (p ->> 'token_sha256', f.id, now() + make_interval(mins => app.setting_int('sub_login_minutes', 15)));
    insert into app.notification_outbox (to_address, subject, html, body_text, category)
    values (v_email, left(coalesce(p ->> 'subject', 'Your CleanGuys sign-in code'), 200), coalesce(p ->> 'html', ''), coalesce(p ->> 'text', ''), 'account');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- the portal's reads and writes; p has op, session and the op's own fields
create function app.fleet_app(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  f public.cleanguys_fleets := app.sub_of(p);
  v_op text := coalesce(p ->> 'op', '');
  v_today date := (now() at time zone 'America/Toronto')::date;
  v_month date := date_trunc('month', now() at time zone 'America/Toronto')::date;
  j public.cleanguys_jobs; t public.cleanguys_time_entries; m public.cleanguys_messages; ph public.cleanguys_job_photos;
  v_next text; v_to text; v_at jsonb; v_body text; v_key text; v_kind text; v_name text; v_phone text;
  v_services text[]; v_areas text[];
begin
  if v_op = 'home' then
    return jsonb_build_object(
      'fleet', jsonb_build_object('id', f.id, 'name', f.name, 'plan', f.plan),
      'earnings', jsonb_build_object(
        'this_month', coalesce((select sum(x.fleet_payout_cad) from public.cleanguys_jobs x where x.fleet_id = f.id and x.status = 'paid' and (x.updated_at at time zone 'America/Toronto')::date >= v_month), 0),
        'last_month', coalesce((select sum(x.fleet_payout_cad) from public.cleanguys_jobs x where x.fleet_id = f.id and x.status = 'paid'
                                  and (x.updated_at at time zone 'America/Toronto')::date >= (v_month - interval '1 month')::date and (x.updated_at at time zone 'America/Toronto')::date < v_month), 0)),
      'today', (select coalesce(jsonb_agg(app.fleet_app_row(x) order by x.scheduled_time_start nulls last, x.job_number), '[]'::jsonb) from public.cleanguys_jobs x where x.fleet_id = f.id and x.scheduled_date = v_today),
      'upcoming', (select coalesce(jsonb_agg(app.fleet_app_row(x) order by x.scheduled_date, x.job_number), '[]'::jsonb)
                   from (select * from public.cleanguys_jobs where fleet_id = f.id and scheduled_date > v_today and status in ('scheduled', 'assigned') order by scheduled_date, job_number limit 5) x));
  elsif v_op = 'jobs' then
    if coalesce(p ->> 'status', '') <> '' and p ->> 'status' !~ '^[a-z_]{1,30}$' then raise exception 'Choose a status from the list.' using errcode = 'P0001'; end if;
    return jsonb_build_object('jobs', (select coalesce(jsonb_agg(app.fleet_app_row(x) order by x.scheduled_date desc nulls last, x.job_number desc), '[]'::jsonb)
      from (select * from public.cleanguys_jobs where fleet_id = f.id and (coalesce(p ->> 'status', '') = '' or status = p ->> 'status') order by scheduled_date desc nulls last, job_number desc limit 200) x));
  elsif v_op = 'job' then
    select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid and fleet_id = f.id;
    if not found then return null; end if;
    return app.fleet_app_row(j) || jsonb_build_object(
      'notes', j.notes,
      'address', jsonb_build_object('line1', j.service_address ->> 'line1', 'unit', j.service_address ->> 'unit', 'city', j.service_address ->> 'city', 'province', j.service_address ->> 'province', 'postal_code', j.service_address ->> 'postal_code'),
      'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'photo_type', x.photo_type, 'uploaded_at', x.uploaded_at, 'key', x.storage_key, 'url', x.url) order by x.uploaded_at), '[]'::jsonb) from public.cleanguys_job_photos x where x.job_id = j.id),
      'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'sender_type', x.sender_type, 'message', x.message, 'created_at', x.created_at) order by x.created_at), '[]'::jsonb) from public.cleanguys_messages x where x.job_id = j.id),
      'time_entries', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'clock_in', x.clock_in, 'clock_out', x.clock_out, 'duration_mins', x.duration_mins) order by x.clock_in), '[]'::jsonb)
                       from public.cleanguys_time_entries x where x.job_id = j.id and x.fleet_id = f.id));
  elsif v_op = 'earnings' then
    return jsonb_build_object(
      'this_month_start', v_month,
      'jobs', (select coalesce(jsonb_agg(jsonb_build_object('job_number', x.job_number, 'service_type', x.service_type, 'scheduled_date', x.scheduled_date, 'quoted_amount_cad', x.quoted_amount_cad,
                 'final_amount_cad', x.final_amount_cad, 'fleet_payout_cad', x.fleet_payout_cad, 'platform_fee_pct', x.platform_fee_pct, 'status', x.status) order by x.scheduled_date desc nulls last, x.job_number desc), '[]'::jsonb)
               from (select * from public.cleanguys_jobs where fleet_id = f.id and status in ('completed', 'invoiced', 'paid') order by scheduled_date desc nulls last, job_number desc limit 500) x));
  elsif v_op = 'account' then
    return jsonb_build_object('name', f.name, 'phone', f.phone, 'email', f.owner_email, 'plan', f.plan, 'logo_key', f.logo_key, 'logo_url', f.logo_url,
      'services', to_jsonb(coalesce(f.services, '{}')), 'service_areas', to_jsonb(coalesce(f.service_areas, '{}')));
  elsif v_op = 'account_save' then
    v_name := left(btrim(coalesce(p ->> 'name', '')), 120);
    v_phone := left(btrim(coalesce(p ->> 'phone', '')), 40);
    if v_name = '' then raise exception 'Enter your business name.' using errcode = 'P0001'; end if;
    if jsonb_typeof(coalesce(p -> 'services', '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p -> 'service_areas', '[]'::jsonb)) <> 'array' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
    select coalesce(array_agg(left(x, 80)), '{}') into v_services from (select jsonb_array_elements_text(coalesce(p -> 'services', '[]'::jsonb)) x limit 40) s;
    select coalesce(array_agg(left(x, 80)), '{}') into v_areas from (select jsonb_array_elements_text(coalesce(p -> 'service_areas', '[]'::jsonb)) x limit 40) s;
    v_key := nullif(p ->> 'logo_key', '');
    if v_key is not null and v_key !~ '^crew-logos/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(jpg|png)$' then raise exception 'The logo did not save. Try again.' using errcode = 'P0001'; end if;
    update public.cleanguys_fleets set name = v_name, phone = v_phone, services = v_services, service_areas = v_areas, logo_key = coalesce(v_key, logo_key) where id = f.id;
    perform app.live_bump(array['subs', 'sub:' || f.id::text]);
    return jsonb_build_object('ok', true);
  end if;

  -- the writes below are on one of this company's jobs
  select * into j from public.cleanguys_jobs where id = nullif(p ->> 'id', '')::uuid and fleet_id = f.id for update;
  if not found then raise exception 'That job is not assigned to your crew.' using errcode = 'P0001'; end if;
  if v_op = 'status' then
    v_to := p ->> 'status';
    v_next := case j.status when 'assigned' then 'en_route' when 'en_route' then 'in_progress' when 'in_progress' then 'completed' end;
    if v_next is null or v_to is distinct from v_next then
      raise exception 'This job is % and cannot be marked %.', replace(j.status, '_', ' '), replace(coalesce(v_to, 'that'), '_', ' ') using errcode = 'P0001';
    end if;
    if v_to = 'in_progress' and not exists (select 1 from public.cleanguys_job_photos where job_id = j.id and photo_type = 'before') then raise exception 'Upload a before photo before marking started.' using errcode = 'P0001'; end if;
    if v_to = 'completed' and not exists (select 1 from public.cleanguys_job_photos where job_id = j.id and photo_type = 'after') then raise exception 'Upload an after photo before marking completed.' using errcode = 'P0001'; end if;
    if (p ->> 'lat') ~ '^-?[0-9]{1,2}(\.[0-9]{1,7})?$' and (p ->> 'lng') ~ '^-?[0-9]{1,3}(\.[0-9]{1,7})?$' then
      v_at := jsonb_build_object('lat', (p ->> 'lat')::numeric, 'lng', (p ->> 'lng')::numeric);
    end if;
    update public.cleanguys_jobs set status = v_to, updated_at = now() where id = j.id;
    insert into app.status_history (kind, subject_id, from_status, to_status) values ('job', j.id, j.status, v_to);
    if v_to = 'in_progress' then
      insert into public.cleanguys_time_entries (job_id, fleet_id, clock_in, gps_location_start) values (j.id, f.id, now(), v_at) returning * into t;
    elsif v_to = 'completed' then
      select * into t from public.cleanguys_time_entries where job_id = j.id and fleet_id = f.id and clock_out is null order by clock_in desc limit 1;
      if found then
        update public.cleanguys_time_entries set clock_out = now(), duration_mins = greatest(round(extract(epoch from now() - clock_in) / 60), 0)::integer, gps_location_end = v_at where id = t.id returning * into t;
      end if;
    end if;
    perform app.live_bump(array['jobs', 'sub:' || f.id::text]);
    return jsonb_build_object('status', v_to, 'time_entry', case when t.id is null then null else jsonb_build_object('id', t.id, 'clock_in', t.clock_in, 'clock_out', t.clock_out, 'duration_mins', t.duration_mins) end);
  elsif v_op = 'message' then
    v_body := left(btrim(coalesce(p ->> 'message', '')), 2000);
    if v_body = '' then raise exception 'Write the message first.' using errcode = 'P0001'; end if;
    if (select count(*) from public.cleanguys_messages where job_id = j.id and sender_type = 'fleet') >= 200 then raise exception 'This job has 200 messages. Call Dispatch.' using errcode = 'P0001'; end if;
    insert into public.cleanguys_messages (job_id, sender_type, sender_email, message) values (j.id, 'fleet', f.owner_email, v_body) returning * into m;
    perform app.live_bump(array['jobs', 'sub:' || f.id::text]);
    return jsonb_build_object('id', m.id, 'sender_type', m.sender_type, 'message', m.message, 'created_at', m.created_at);
  elsif v_op = 'photo' then
    v_kind := p ->> 'kind'; v_key := coalesce(p ->> 'key', '');
    if v_kind not in ('before', 'after') then raise exception 'Add a photo and say if it is before or after.' using errcode = 'P0001'; end if;
    if v_key !~ ('^job-photos/' || v_kind || '/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(jpg|png)$') then raise exception 'The photo did not save. Try again.' using errcode = 'P0001'; end if;
    if (select count(*) from public.cleanguys_job_photos where job_id = j.id) >= 40 then raise exception 'A job keeps 40 photos at most.' using errcode = 'P0001'; end if;
    insert into public.cleanguys_job_photos (job_id, fleet_id, photo_type, storage_key) values (j.id, f.id, v_kind, v_key) returning * into ph;
    perform app.live_bump(array['jobs', 'sub:' || f.id::text]);
    return jsonb_build_object('id', ph.id, 'photo_type', ph.photo_type, 'uploaded_at', ph.uploaded_at, 'key', ph.storage_key);
  end if;
  raise exception 'That did not work. Try again.' using errcode = 'P0001';
end $$;

-- one job as the lists show it
create function app.fleet_app_row(j public.cleanguys_jobs) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('id', j.id, 'job_number', j.job_number, 'status', j.status, 'service_type', j.service_type, 'scheduled_date', j.scheduled_date,
    'time_start', j.scheduled_time_start, 'line1', j.service_address ->> 'line1', 'city', j.service_address ->> 'city',
    'quoted_amount_cad', j.quoted_amount_cad, 'fleet_payout_cad', j.fleet_payout_cad) $$;

revoke all on function app.fleet_app_begin(jsonb), app.fleet_app(jsonb), app.fleet_app_row(public.cleanguys_jobs) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'sub_login_begin' then return app.sub_login_begin(p);$old$,
  $new$    when 'sub_login_begin' then return app.sub_login_begin(p);
    when 'fleet_app_begin' then return app.fleet_app_begin(p);
    when 'fleet_app' then return app.fleet_app(p);$new$);

update app.schema_marker set version = 77, applied_at = now();
