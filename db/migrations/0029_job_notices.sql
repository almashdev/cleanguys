-- Job notices: the client hears about every step of a quote and a job, in CleanGuys' own email. The portal's quote,
-- job and invoice rows (0008) used to post these events to the old shared site, which no longer sends anyone's email;
-- now the database queues each one itself when the row changes, whichever screen or crew app changed it:
-- quote sent, job booked (a crew or a date set), the reminder the evening before, crew on the way, work started,
-- job done (with the review ask) and invoice paid. Each is one message per row and step.
insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('client_quote_ready', 'client', 'transactional', 'Your quote is ready', 'Staff send the price of a quote request.'),
  ('client_job_scheduled', 'client', 'transactional', 'Your job is booked', 'A crew or a date is set on a job.'),
  ('client_job_reminder', 'client', 'transactional', 'Your crew comes tomorrow', 'At the reminder hour the evening before a booked job.'),
  ('client_job_en_route', 'client', 'transactional', 'Your crew is on the way', 'The crew marks the job on the way.'),
  ('client_job_started', 'client', 'transactional', 'Work has started', 'The crew marks the job started.'),
  ('client_job_completed', 'client', 'transactional', 'Your job is done', 'The job is marked completed.'),
  ('client_invoice_ready', 'client', 'transactional', 'Your invoice', 'An invoice is made for a job.'),
  ('client_invoice_paid', 'client', 'transactional', 'Payment received', 'An invoice is paid.'),
  ('crew_company_approved', 'crew', 'transactional', 'Your crew company is approved', 'Admin approves a crew company.');

insert into app.settings (key, value, section, label, hint) values
  ('job_reminder_hour', '18', 'email', 'Client reminder hour', 'Hour of the evening before a booked job (Toronto time) when the client gets the reminder email.')
on conflict (key) do nothing;

create function app.job_notice_vars(j public.cleanguys_jobs) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('job_number', coalesce(j.job_number, left(j.id::text, 8)), 'service', initcap(replace(j.service_type, '_', ' ')),
    'first_name', (select split_part(coalesce(c.name, ''), ' ', 1) from public.cleanguys_customers c where c.id = j.customer_id),
    'date', to_char(j.scheduled_date, 'FMDay, FMMonth FMDD'),
    'window', case when j.scheduled_time_start is not null then to_char(j.scheduled_time_start, 'FMHH12:MI am') || coalesce(' and ' || to_char(j.scheduled_time_end, 'FMHH12:MI am'), '') end)
$$;

create function app.job_notice() returns trigger language plpgsql security definer set search_path = '' as $$
declare v jsonb := app.job_notice_vars(new); v_at timestamptz;
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    case new.status
      when 'en_route' then perform app.notify('client_job_en_route', new.customer_email, v, 'client_job_en_route:' || new.id);
      when 'in_progress' then perform app.notify('client_job_started', new.customer_email, v, 'client_job_started:' || new.id);
      when 'completed' then perform app.notify('client_job_completed', new.customer_email, v, 'client_job_completed:' || new.id);
      else null;
    end case;
  end if;
  -- booked: a crew is set, or the date of a job with a crew is set or moved
  if new.fleet_id is not null and new.status not in ('completed', 'cancelled')
     and (tg_op = 'INSERT' or new.fleet_id is distinct from old.fleet_id or new.scheduled_date is distinct from old.scheduled_date or new.scheduled_time_start is distinct from old.scheduled_time_start) then
    perform app.notify('client_job_scheduled', new.customer_email, v, 'client_job_scheduled:' || new.id || ':' || coalesce(new.fleet_id::text, '') || ':' || coalesce(new.scheduled_date::text, '') || ':' || coalesce(new.scheduled_time_start::text, ''));
    -- one reminder for the date now set: an earlier one still waiting for another date is dropped
    update app.notification_outbox set status = 'suppressed' where template = 'client_job_reminder' and status = 'queued' and dedupe_key like 'client_job_reminder:' || new.id || ':%';
    if new.scheduled_date is not null then
      v_at := ((new.scheduled_date - 1)::timestamp + make_interval(hours => app.setting_int('job_reminder_hour', 18))) at time zone 'America/Toronto';
      if v_at > now() then perform app.notify('client_job_reminder', new.customer_email, v, 'client_job_reminder:' || new.id || ':' || new.scheduled_date, v_at); end if;
    end if;
  end if;
  if tg_op = 'UPDATE' and new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    update app.notification_outbox set status = 'suppressed' where template = 'client_job_reminder' and status = 'queued' and dedupe_key like 'client_job_reminder:' || new.id || ':%';
  end if;
  return new;
end $$;
create trigger job_notice after insert or update on public.cleanguys_jobs for each row execute function app.job_notice();

create function app.quote_notice() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'sent' and new.quoted_amount_cad is not null and (old.status is distinct from 'sent' or old.quoted_amount_cad is distinct from new.quoted_amount_cad) then
    perform app.notify('client_quote_ready', new.customer_email, jsonb_build_object('first_name', split_part(coalesce(new.customer_name, ''), ' ', 1),
      'service', initcap(replace(coalesce(new.service_type, ''), '_', ' ')), 'amount', to_char(new.quoted_amount_cad, 'FM$999,999,990.00'),
      'valid_until', to_char(new.valid_until, 'FMMonth FMDD, YYYY')), 'client_quote_ready:' || new.id || ':' || new.quoted_amount_cad);
  end if;
  return new;
end $$;
create trigger quote_notice after update on public.cleanguys_quotes for each row execute function app.quote_notice();

-- a quote asked from the client portal, and a job an Admin opens for a client: the client gets the usual receipt
create function app.portal_request_notice() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.notify('client_request_received', new.customer_email, jsonb_build_object('number', upper(left(new.id::text, 8)),
    'service', initcap(replace(coalesce(new.service_type, ''), '_', ' '))), 'client_request_received:' || new.id);
  return new;
end $$;
create function app.job_request_notice() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.fleet_id is null then   -- booked at once: job_notice tells them
    perform app.notify('client_request_received', new.customer_email, jsonb_build_object('number', new.job_number,
      'service', initcap(replace(coalesce(new.service_type, ''), '_', ' '))), 'client_request_received:' || new.id);
  end if;
  return new;
end $$;
create trigger quote_request_notice after insert on public.cleanguys_quotes for each row execute function app.portal_request_notice();
create trigger job_request_notice after insert on public.cleanguys_jobs for each row execute function app.job_request_notice();

create function app.fleet_notice() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'active' and old.status is distinct from 'active' then
    perform app.notify('crew_company_approved', new.owner_email, jsonb_build_object('name', new.name), 'crew_company_approved:' || new.id);
  end if;
  return new;
end $$;
create trigger fleet_notice after update on public.cleanguys_fleets for each row execute function app.fleet_notice();

create function app.invoice_notice() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform app.notify('client_invoice_ready', new.customer_email, jsonb_build_object('amount', to_char(new.amount_cad, 'FM$999,999,990.00'),
      'job_number', (select j.job_number from public.cleanguys_jobs j where j.id = new.job_id), 'due', to_char(new.due_date, 'FMMonth FMDD, YYYY')), 'client_invoice_ready:' || new.id);
    return new;
  end if;
  if new.status = 'paid' and old.status is distinct from 'paid' then
    perform app.notify('client_invoice_paid', new.customer_email, jsonb_build_object('amount', to_char(new.amount_cad, 'FM$999,999,990.00'),
      'job_number', (select j.job_number from public.cleanguys_jobs j where j.id = new.job_id), 'paid_on', to_char(coalesce(new.paid_at, now()) at time zone 'America/Toronto', 'FMMonth FMDD, YYYY')),
      'client_invoice_paid:' || new.id);
  end if;
  return new;
end $$;
create trigger invoice_notice after insert or update on public.cleanguys_invoices for each row execute function app.invoice_notice();

revoke all on function app.job_notice_vars(public.cleanguys_jobs), app.job_notice(), app.quote_notice(), app.invoice_notice(), app.portal_request_notice(), app.job_request_notice(), app.fleet_notice() from public, anon, authenticated;

update app.schema_marker set version = 29, applied_at = now();
