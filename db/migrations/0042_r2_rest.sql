-- R2, the rows left: jobs search for staff (job number, client, email, phone, street, city); a second contact on a job
-- (who lets the crew in), set by the client and shown to Dispatch and the crew; the client's choice of urgent texts;
-- a calendar invite (ICS) for every booked job, linked from the booked email and the job page.
-- from CarmaCars 0200_bookings_search (search by number and person), 1302 (secondary contact), 0096_text_alerts (the
-- customer's text choice) and api/booking-ics (calendar invite); booking became job.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table public.cleanguys_jobs
  add column alt_contact_name  text check (length(alt_contact_name) <= 120),
  add column alt_contact_phone text check (alt_contact_phone is null or alt_contact_phone ~ '^\+[0-9]{8,15}$'),
  add column ics_token         uuid not null default gen_random_uuid() unique;
alter table public.cleanguys_customers add column texts_on boolean not null default true;

-- ------------------------------------------------------------------ jobs search (Dispatch, Sales, Finance)
create or replace function app.jobs_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  with q as (select nullif(lower(btrim(left(coalesce(p ->> 'q', ''), 80))), '') t, nullif(regexp_replace(coalesce(p ->> 'q', ''), '[^0-9]', '', 'g'), '') d)
  select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'job_number', j.job_number, 'status', j.status, 'service', initcap(replace(j.service_type, '_', ' ')),
      'client', (select name from public.cleanguys_customers where id = j.customer_id), 'city', j.service_address ->> 'city', 'date', j.scheduled_date, 'preferred_date', j.preferred_date,
      'crew', (select name from public.cleanguys_fleets where id = j.fleet_id), 'total_cents', round(coalesce(j.final_amount_cad, j.quoted_amount_cad, 0) * 100)::integer,
      'waiting_changes', (select count(*) from app.job_change c where c.job_id = j.id and c.status = 'waiting'), 'created_at', j.created_at) order by j.exact desc, j.created_at desc), '[]'::jsonb)
  from (select j.*, (q.t is not null and lower(coalesce(j.job_number, '')) = q.t) exact from public.cleanguys_jobs j, q
         where case when q.t is not null then true else case coalesce(p ->> 'filter', 'open')
                 when 'unscheduled' then j.status = 'quote_accepted' or j.status in ('requested', 'scheduled', 'assigned') and (j.scheduled_date is null or j.fleet_id is null)
                 when 'open' then j.status not in ('paid', 'cancelled')
                 when 'done' then j.status in ('completed', 'invoiced', 'paid')
                 when 'cancelled' then j.status = 'cancelled'
                 else true end end
           and (q.t is null
                or lower(coalesce(j.job_number, '')) like '%' || q.t || '%'
                or lower(j.customer_email) like '%' || q.t || '%'
                or lower(coalesce(j.service_address ->> 'line1', '')) like '%' || q.t || '%'
                or lower(coalesce(j.service_address ->> 'city', '')) like '%' || q.t || '%'
                or exists (select 1 from public.cleanguys_customers c where c.id = j.customer_id
                             and (lower(coalesce(c.name, '')) like '%' || q.t || '%' or (length(q.d) >= 4 and regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g') like '%' || q.d || '%'))))
         order by exact desc, j.created_at desc limit 300) j $$;

-- ------------------------------------------------------------------ the second contact and the text choice
create function app.client_contact_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs := app.client_job_of(p ->> 'email', (p ->> 'job_id')::uuid); v_name text := nullif(btrim(left(coalesce(p ->> 'name', ''), 120)), '');
  v_phone text := nullif(btrim(coalesce(p ->> 'phone', '')), '');
begin
  if j.id is null then raise exception 'That job was not found in your account.' using errcode = 'P0001'; end if;
  if j.status in ('completed', 'invoiced', 'paid', 'cancelled') then raise exception 'This job is finished, so its contact cannot change.' using errcode = 'P0001'; end if;
  if v_phone is not null and app.phone_e164(v_phone) is null then raise exception 'That phone number does not look right. Include the area code.' using errcode = 'P0001'; end if;
  if (v_name is null) <> (v_phone is null) then raise exception 'Give the other contact''s name and phone, or clear both.' using errcode = 'P0001'; end if;
  update public.cleanguys_jobs set alt_contact_name = v_name, alt_contact_phone = app.phone_e164(v_phone), updated_at = now() where id = j.id;
  if j.fleet_id is not null then perform app.live_bump(array['jobs', 'sub:' || j.fleet_id::text]); else perform app.live_bump(array['jobs']); end if;
  return jsonb_build_object('ok', true);
end $$;

select pg_temp.patch_fn('app.client_profile_save(jsonb)'::regprocedure,
  $old$city = nullif(btrim(left(coalesce(p ->> 'city', ''), 80)), '') where id = v_id;$old$,
  $new$city = nullif(btrim(left(coalesce(p ->> 'city', ''), 80)), ''), texts_on = coalesce((p ->> 'texts_on')::boolean, texts_on) where id = v_id;$new$);

-- a client who said no to texts gets the email only (the email always goes)
select pg_temp.patch_fn('app.outbox_urgent_text()'::regprocedure,
  $old$  if v_phone is null then select app.phone_e164(phone)$old$,
  $new$  if exists (select 1 from public.cleanguys_customers where lower(email) = new.to_address and not texts_on) then return new; end if;
  if v_phone is null then select app.phone_e164(phone)$new$);

select pg_temp.patch_fn('app.client_account(jsonb)'::regprocedure, $old$'company_name', c.company_name)$old$, $new$'company_name', c.company_name, 'texts_on', c.texts_on)$new$);
select pg_temp.patch_fn('app.client_job(jsonb)'::regprocedure, $old$'cancel_reason', j.cancel_reason,$old$,
  $new$'cancel_reason', j.cancel_reason, 'alt_contact', jsonb_build_object('name', j.alt_contact_name, 'phone', j.alt_contact_phone), 'ics_token', case when j.scheduled_date is not null and j.status not in ('cancelled') then j.ics_token end,$new$);
select pg_temp.patch_fn('app.job_get(jsonb)'::regprocedure, $old$'start', j.scheduled_time_start, 'end', j.scheduled_time_end, 'fleet_id', j.fleet_id,$old$,
  $new$'start', j.scheduled_time_start, 'end', j.scheduled_time_end, 'fleet_id', j.fleet_id, 'alt_contact', case when j.alt_contact_name is not null then jsonb_build_object('name', j.alt_contact_name, 'phone', j.alt_contact_phone) end,$new$);
select pg_temp.patch_fn('app.sub_job_row(public.cleanguys_jobs, boolean)'::regprocedure, $old$'notes', j.notes, 'lines'$old$,
  $new$'alt_contact', case when j.alt_contact_name is not null and j.status in ('scheduled', 'assigned', 'en_route', 'in_progress') then jsonb_build_object('name', j.alt_contact_name, 'phone', j.alt_contact_phone) end,
    'notes', j.notes, 'lines'$new$);

-- the payments CSV reads every payment (the page reads the newest 200)
select pg_temp.patch_fn('app.payments_list(jsonb)'::regprocedure, $old$order by created_at desc limit 200) y$old$,
  $new$order by created_at desc limit least(greatest(coalesce((p ->> 'limit')::integer, 200), 1), 5000)) y$new$);

-- ------------------------------------------------------------------ the calendar invite
-- The link is the key (a random token per job); it shows only the service, the day, the window and the street.
create function app.job_ics(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('job_number', j.job_number, 'service', initcap(replace(j.service_type, '_', ' ')), 'date', j.scheduled_date, 'start', j.scheduled_time_start, 'end', j.scheduled_time_end,
    'address', concat_ws(', ', nullif(j.service_address ->> 'line1', ''), nullif(j.service_address ->> 'city', ''), nullif(j.service_address ->> 'postal', '')),
    'cancelled', j.status = 'cancelled', 'updated_at', j.updated_at,
    'brand', coalesce((select s.brand_name from app.sub_site s where s.fleet_id = j.site_id), app.setting_text('business_name')))
  from public.cleanguys_jobs j where j.ics_token::text = p ->> 'token' and j.scheduled_date is not null $$;

select pg_temp.patch_fn('app.job_notice_vars(public.cleanguys_jobs)'::regprocedure, $old$'date', to_char(j.scheduled_date, 'FMDay, FMMonth FMDD'),$old$,
  $new$'date', to_char(j.scheduled_date, 'FMDay, FMMonth FMDD'), 'ics_url', case when j.scheduled_date is not null then app.setting_text('site_origin') || '/api/job-ics/' || j.ics_token end,$new$);

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'live_poll' then return app.live_poll(p);$old$,
  $new$    when 'live_poll' then return app.live_poll(p);
    when 'client_contact_save' then return app.client_contact_save(p);
    when 'job_ics' then return app.job_ics(p);$new$);

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f'
             and p.oid::regprocedure::text not in ('app.gsc_token()', 'app.gsc_token_set(text)') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 42, applied_at = now();
