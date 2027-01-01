-- 0211 Emails and leads: the emails people expect and did not get (REQ-150).
-- Clients: a welcome at the first sign-in, a notice when the phone number on the account changes, an answer to a message from the
-- website, a polite no to a request we cannot do, the link to finish a form, the deposit reminder after signing, the crew and the address in
-- the visit reminder, a second reminder on the morning of the visit, a new date we ask for that the client accepts or declines, and a
-- book again email (an offer email: it follows the switch for offer emails).
-- Crew companies: a weekly summary, notice of a change of the terms, and a change of the fee of their site.
-- Staff: a request nobody takes is announced again, and an email that did not arrive opens a To do.
-- Also fixed: a visit whose crew or time changed on the same day lost its reminder (the new one had the key of the dropped one).
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzz_emails_and_leads.sql.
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
  ('client_message_received', 'client', 'transactional', 'We got your message', 'A message from the contact form or the chat is saved'),
  ('client_request_declined', 'client', 'transactional', 'About your request', 'Sales declines a quote request'),
  ('client_deposit_waiting', 'client', 'transactional', 'One step left to book', 'A signed quote still waits for its deposit'),
  ('client_job_today', 'client', 'transactional', 'Your crew comes today', 'The morning of a booked visit'),
  ('client_date_proposed', 'client', 'transactional', 'A new date to confirm', 'Dispatch asks the client for a new date'),
  ('client_date_reminder', 'client', 'transactional', 'A date waits for your answer', 'A new date we asked for has no answer yet'),
  ('client_date_expired', 'client', 'transactional', 'The new date is closed', 'A new date we asked for got no answer in time'),
  ('client_change_expired', 'client', 'transactional', 'The day you asked for has passed', 'A date the client asked for passed with no answer'),
  ('client_book_again', 'client', 'marketing', 'Book again', 'Some weeks after a finished job with no new one'),
  ('subcontractor_week', 'client', 'transactional', 'Your week', 'Monday morning, for an active crew company'),
  ('subcontractor_terms_change', 'client', 'transactional', 'A change to the terms', 'An Admin announces a change of the terms'),
  ('subcontractor_terms_cancelled', 'client', 'transactional', 'A terms change is off', 'An Admin takes an announced change back'),
  ('subcontractor_fee_change', 'client', 'transactional', 'The fee of your site changed', 'An Admin changes the fee of a partner site'),
  ('staff_date_answered', 'staff', 'staff', 'A client answered a new date', 'The client answers a new date, or the time runs out');
-- clients sign in with a link or a code: there is no password to reset
delete from app.notification_catalogue where code = 'account_password_reset';

insert into app.settings (key, value, section, label, hint) values
  ('deposit_reminder_hours', '20', 'leads', 'Remind a client of an unpaid deposit after (hours)', 'The client signed and did not pay the deposit. One email, in the daytime. 0 turns it off.'),
  ('lead_waiting_repeat_minutes', '60', 'leads', 'Repeat the alert of a lead with no owner every (minutes)', 'In the daytime, up to five times in two days. From the second time Admins get it too. 0 turns the repeats off.'),
  ('job_today_hour', '7', 'email', 'Morning reminder hour', 'Hour (Toronto time) of the second reminder, on the day of the visit. 0 turns it off.'),
  ('book_again_days', '60', 'email', 'Book again email after (days)', 'Days after a finished job. It is an offer email: it goes only while offer emails are on and to people who agreed. 0 turns it off.'),
  ('proposal_reminder_hours', '24', 'scheduling', 'Remind a client of a new date after (hours)', 'A new date Dispatch asked for, with no answer yet. 0 turns the reminder off.'),
  ('proposal_expire_hours', '72', 'scheduling', 'A new date stays open for (hours)', 'It closes sooner when one of the two days comes first.'),
  ('crew_week_on', 'true', 'subcontractors', 'Weekly email to crew companies', 'Monday morning: last week''s jobs, the pay that was approved and the week ahead.'),
  ('sub_terms_notice_days', '14', 'subcontractors', 'Notice before the terms change (days)', 'The first day a change can start, counted from the day the companies are told.');

-- an hour of the day in Toronto, both ends counted
create function app.hour_between(p_from integer, p_until integer) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$ select extract(hour from now() at time zone 'America/Toronto') between p_from and p_until $$;

-- ---------------------------------------------------------------- the account
-- everybody we know today has their account already: the default fills their rows at once, then it goes, so only new ones are welcomed
alter table public.cleanguys_customers add column welcomed_at timestamptz default now();
alter table public.cleanguys_customers alter column welcomed_at drop default;
create function app.client_welcome(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare v_email text := lower(btrim(coalesce(p ->> 'email', ''))); v_id uuid := app.customer_for(p ->> 'email'); v_name text;
begin
  update public.cleanguys_customers set welcomed_at = now() where id = v_id and welcomed_at is null returning coalesce(name, '') into v_name;
  if not found or exists (select 1 from public.cleanguys_fleets where lower(owner_email) = v_email) then return jsonb_build_object('sent', false); end if;
  return jsonb_build_object('sent', app.notify('client_account_created', v_email, jsonb_build_object('first_name', split_part(v_name, ' ', 1)), 'client_account_created:' || v_id) is not null);
end $$;
select pg_temp.patch_fn('app.client_profile_save(jsonb)'::regprocedure, $old$  update public.cleanguys_customers set birthday$old$, $new$  -- a number that was there and changes is told by email: it is how we reach them about a job
  perform app.notify('account_security_notice', c.email, jsonb_build_object('first_name', split_part(coalesce(c.name, ''), ' ', 1),
      'change', case when v_phone is null then 'The phone number was taken off your account' else 'The phone number on your account changed' end), 'account_security_notice:' || c.id || ':phone:' || now())
    from public.cleanguys_customers c where c.id = v_id and app.phone_e164(c.phone) is not null and app.phone_e164(c.phone) is distinct from app.phone_e164(v_phone);
  update public.cleanguys_customers set birthday$new$);

-- ---------------------------------------------------------------- leads
-- one answer a day for each address, and nothing that was typed: not the name, not the words. Somebody can type an address that is not theirs
select pg_temp.patch_fn('app.submit_contact(jsonb)'::regprocedure, $old$  perform app.live_bump(array['leads', 'todos', 'activity']);$old$, $new$  perform app.notify('client_message_received', p ->> 'email', '{}'::jsonb,
    'client_message_received:' || md5(lower(btrim(coalesce(p ->> 'email', '')))) || ':' || (now() at time zone 'America/Toronto')::date);
  perform app.live_bump(array['leads', 'todos', 'activity']);$new$);

create function app.quote_request_decline(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare r app.quote_request; l app.lead; v_mail uuid; v_why text := nullif(btrim(left(coalesce(p ->> 'message', ''), 1000)), '');
begin
  select q.* into r from app.quote_request q where q.id = (p ->> 'id')::uuid for update;
  select * into l from app.lead where id = r.lead_id;
  if r.id is null or l.id is null or not app.lead_seen(l.owner_id) then raise exception 'That quote request was not found.' using errcode = 'P0001'; end if;
  if r.status <> 'requested' then raise exception 'This request is % already.', r.status using errcode = 'P0001'; end if;
  if exists (select 1 from public.cleanguys_quotes where quote_request_id = r.id) then raise exception 'This request has a quote. Withdraw the quote instead.' using errcode = 'P0001'; end if;
  if v_why is null then raise exception 'Write the reason. The client reads it.' using errcode = 'P0001'; end if;
  perform app.quote_request_status(jsonb_build_object('id', r.id, 'status', 'declined'));
  perform app.lead_note_add(jsonb_build_object('id', l.id, 'body', 'Declined request ' || r.number || ': ' || v_why));
  if l.status in ('new', 'contacted', 'qualified') and not exists (select 1 from app.quote_request x where x.lead_id = l.id and x.status in ('requested', 'quoted')) then
    perform app.lead_status(jsonb_build_object('id', l.id, 'status', 'lost'));
  end if;
  update app.lead set last_contact_at = now() where id = l.id;
  v_mail := app.notify('client_request_declined', coalesce(r.email, l.email), jsonb_build_object('first_name', split_part(coalesce(r.name, l.name, ''), ' ', 1), 'number', r.number,
    'service', app.name_list(app.service_names(r.service_slugs)), 'reason', v_why), 'client_request_declined:' || r.id);
  return jsonb_build_object('ok', true, 'emailed', v_mail is not null);   -- no address, or one we may not write to: the desk is told to call
end $$;

-- A form that was not sent: a person decides to write, never a machine (that is what the privacy page says). Once for each lead.
create function app.lead_finish_link(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare l app.lead;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid for update;
  if l.id is null or not app.lead_seen(l.owner_id) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.source <> 'unfinished_form' or l.status not in ('new', 'contacted', 'qualified') then raise exception 'This is for an open lead from a form that was not sent.' using errcode = 'P0001'; end if;
  if l.email is null then raise exception 'This lead left no email address. Call them.' using errcode = 'P0001'; end if;
  if app._agent_opted_out(l.email) then raise exception 'This person asked for no email, or email to them does not arrive. Call them.' using errcode = 'P0001'; end if;
  if app.notify('client_continue_request', l.email, jsonb_build_object('first_name', split_part(coalesce(l.name, ''), ' ', 1), 'service', (select name from app.service where slug = l.service_slug), 'link', '/quote'),
       'client_continue_request:' || l.id) is null then raise exception 'They have this email already.' using errcode = 'P0001'; end if;
  perform app.lead_note_add(jsonb_build_object('id', l.id, 'body', 'Emailed the link to finish their request.'));
  if l.status = 'new' then perform app.lead_status(jsonb_build_object('id', l.id, 'status', 'contacted')); end if;
  update app.lead set last_contact_at = now(), owner_id = coalesce(owner_id, app.not_agent(app.actor())), follow_up_at = now() + interval '2 days', next_step = 'Call them if the request did not come' where id = l.id;
  return jsonb_build_object('ok', true);
end $$;

-- signed and not paid: the reminder of an open quote skips these, so nobody told them one step is left
select pg_temp.patch_fn('app.job_quote_followups()'::regprocedure, $old$  for q in select * from public.cleanguys_quotes where status = 'sent' and expires_at <= now()$old$, $new$  if app.setting_int('deposit_reminder_hours', 20) > 0 and app.hour_between(9, 19) then
    for q in select * from public.cleanguys_quotes where status = 'sent' and signed_at <= now() - make_interval(hours => app.setting_int('deposit_reminder_hours', 20)) and signed_at > now() - interval '7 days'
               and coalesce(deposit_cents, 0) > 0 and deposit_paid_at is null and expires_at > now() and not app.deposit_started(number) loop
      perform app.notify('client_deposit_waiting', q.customer_email, jsonb_build_object('first_name', split_part(coalesce(q.customer_name, ''), ' ', 1), 'number', q.number,
        'service', app.services_of(q.id, q.service_type), 'deposit', app.money(q.deposit_cents), 'quote_url', app.setting_text('site_origin') || '/q/' || q.view_token,
        'valid_until', to_char(q.expires_at at time zone 'America/Toronto', 'FMMonth FMDD')), 'client_deposit_waiting:' || q.id || ':' || q.signed_at);
    end loop;
  end if;
  for q in select * from public.cleanguys_quotes where status = 'sent' and expires_at <= now()$new$);

-- a lead nobody takes is announced again, in the daytime, up to five times; from the second time to the Admins too
alter table app.lead add column waiting_alerts integer not null default 0;
create or replace function app.job_request_waiting() returns integer
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare l record; n integer := 0; v_every integer := app.setting_int('lead_waiting_repeat_minutes', 60);
begin
  for l in
    update app.lead set waiting_alert_at = now(), waiting_alerts = waiting_alerts + 1
     where status = 'new' and owner_id is null
       and (waiting_alert_at is null and created_at <= now() - make_interval(mins => app.setting_int('lead_unassigned_alert_minutes', 10))
         or v_every > 0 and source <> 'unfinished_form' and waiting_alerts between 1 and 5 and waiting_alert_at <= now() - make_interval(mins => greatest(v_every, 10))
            and created_at > now() - interval '48 hours' and app.hour_between(8, 20))
    returning id, waiting_alerts
  loop
    perform app.notify_staff('staff_request_waiting', case when l.waiting_alerts > 1 then array['sales', 'admin'] else array['sales'] end,
      case when l.waiting_alerts > 1 then 'A request still has no owner' else 'A request has waited with no owner' end, '/staff/leads/' || l.id::text, '{}'::jsonb, 'urgent',
      'staff_request_waiting:' || l.id::text || case when l.waiting_alerts > 1 then ':' || l.waiting_alerts else '' end);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- the visit
select pg_temp.patch_fn('app.job_notice_vars(public.cleanguys_jobs)'::regprocedure, $old$    'date', to_char(j.scheduled_date, 'FMDay, FMMonth FMDD'),$old$, $new$    'date', to_char(j.scheduled_date, 'FMDay, FMMonth FMDD'), 'crew', (select name from public.cleanguys_fleets where id = j.fleet_id),
    'address', nullif(concat_ws(', ', nullif(btrim(j.service_address ->> 'line1'), ''), nullif(btrim(j.service_address ->> 'city'), '')), ''),$new$);
-- a dropped reminder gives its key back, so the same day with another crew or time is still reminded
select pg_temp.patch_fn('app.job_notice()'::regprocedure, $old$update app.notification_outbox set status = 'suppressed' where template = 'client_job_reminder'$old$, $new$update app.notification_outbox set status = 'suppressed', dedupe_key = null where template = 'client_job_reminder'$new$);
create function app.job_today_reminders(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare j public.cleanguys_jobs; v_now timestamp := p_now at time zone 'America/Toronto'; v_hour integer := app.setting_int('job_today_hour', 7); n integer := 0;
begin
  if v_hour <= 0 or extract(hour from v_now) not between v_hour and v_hour + 1 then return jsonb_build_object('n', 0); end if;
  for j in select * from public.cleanguys_jobs where scheduled_date = v_now::date and status in ('scheduled', 'assigned') and fleet_id is not null and day_emailed
             and (scheduled_time_start is null or scheduled_time_start > v_now::time) loop
    if app.notify('client_job_today', j.customer_email, app.job_notice_vars(j), 'client_job_today:' || j.id || ':' || j.scheduled_date) is not null then n := n + 1; end if;
  end loop;
  return jsonb_build_object('n', n);
end $$;
select pg_temp.patch_fn('app.mail_late(app.notification_outbox)'::regprocedure, $old$    when o.template in ('client_job_en_route',$old$, $new$    when o.template = 'client_job_today' then o.created_at < now() - interval '3 hours'
    when o.template in ('client_job_en_route',$new$);

-- ---------------------------------------------------------------- a new date we ask for
create table app.date_proposal (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null references public.cleanguys_jobs (id) on delete cascade,
  old_date    date not null,
  new_date    date not null,
  note        text check (length(note) <= 500),
  status      text not null default 'waiting' check (status in ('waiting', 'accepted', 'declined', 'expired', 'withdrawn', 'clash')),
  staff_id    uuid references app.staff (id),
  answer      text check (length(answer) <= 500),
  ends_at     timestamptz not null,
  reminded_at timestamptz,
  decided_at  timestamptz,
  created_at  timestamptz not null default now()
);
create unique index date_proposal_one_waiting on app.date_proposal (job_id) where status = 'waiting';
create index date_proposal_job on app.date_proposal (job_id, created_at desc);
create index date_proposal_staff on app.date_proposal (staff_id);
alter table app.date_proposal enable row level security;
revoke all on app.date_proposal from public, anon, authenticated, service_role;
-- a date we asked for and the client took is written with the other changes of the job, and does not count as one of their own moves
alter table app.job_change add column from_us boolean not null default false, add column reminded_at timestamptz;

create function app.date_proposal_live(d app.date_proposal, j public.cleanguys_jobs) returns boolean
language sql stable security definer set search_path = app, public, pg_temp as $$
  select d.status = 'waiting' and d.ends_at > now() and j.status in ('quote_accepted', 'scheduled', 'assigned') and j.scheduled_date = d.old_date $$;
create function app.date_proposal_vars(d app.date_proposal, j public.cleanguys_jobs) returns jsonb
language sql stable security definer set search_path = app, public, pg_temp as $$
  select app.job_notice_vars(j) || jsonb_build_object('old_date', to_char(d.old_date, 'FMDay, FMMonth FMDD'), 'date', to_char(d.new_date, 'FMDay, FMMonth FMDD'), 'note', d.note,
    'until', to_char(d.ends_at at time zone 'America/Toronto', 'FMDay, FMMonth FMDD') || ' at ' || app.clock_words((d.ends_at at time zone 'America/Toronto')::time), 'url', '/account/jobs/' || j.id) $$;

create function app.job_date_propose(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare j public.cleanguys_jobs; d app.date_proposal; v_date date; v_why text; v_ends timestamptz; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.site_id is not null then raise exception 'This job is from a partner site. Its company agrees the day with the client.' using errcode = 'P0001'; end if;
  if j.status not in ('quote_accepted', 'scheduled', 'assigned') then raise exception 'This job is % and cannot be moved.', replace(j.status, '_', ' ') using errcode = 'P0001'; end if;
  if j.scheduled_date is null then raise exception 'This job has no day yet. Call the client and set the day under Schedule.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_date := (p ->> 'date')::date; end if;
  if v_date is null or v_date <= v_today then raise exception 'Choose a date from tomorrow on.' using errcode = 'P0001'; end if;
  if v_date = j.scheduled_date then raise exception 'The job is on that day already.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.job_change where job_id = j.id and kind = 'reschedule' and status = 'waiting') then raise exception 'The client asked for a new date. Answer that first.' using errcode = 'P0001'; end if;
  if j.customer_email is null or not app.email_may_send(j.customer_email, 'transactional') then raise exception 'Email to this client does not arrive. Call them and set the day under Schedule.' using errcode = 'P0001'; end if;
  v_ends := least(now() + make_interval(hours => greatest(app.setting_int('proposal_expire_hours', 72), 4)), ((least(v_date, j.scheduled_date) - 1) + time '18:00') at time zone 'America/Toronto');
  if v_ends < now() + interval '2 hours' then raise exception 'There is too little time to ask by email. Call the client and set the day under Schedule.' using errcode = 'P0001'; end if;
  if j.fleet_id is not null then
    v_why := app.crew_conflict(j.fleet_id, v_date, j.scheduled_time_start, j.scheduled_time_end, j.id);
    if v_why is not null then raise exception 'The crew is not free then: %. Choose another day.', v_why using errcode = 'P0001'; end if;
  end if;
  update app.date_proposal set status = 'withdrawn', decided_at = now() where job_id = j.id and status = 'waiting';
  insert into app.date_proposal (job_id, old_date, new_date, note, staff_id, ends_at)
  values (j.id, j.scheduled_date, v_date, nullif(btrim(left(coalesce(p ->> 'note', ''), 500)), ''), app.actor(), v_ends) returning * into d;
  perform app.notify('client_date_proposed', j.customer_email, app.date_proposal_vars(d, j), 'client_date_proposed:' || j.id || ':' || d.id);
  insert into app.activity (kind, summary, url) values ('job', 'Asked the client to move ' || j.job_number || ' to ' || to_char(v_date, 'FMMonth FMDD'), '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'activity']);
  return jsonb_build_object('id', d.id);
end $$;
create function app.job_date_withdraw(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
begin
  update app.date_proposal set status = 'withdrawn', decided_at = now() where job_id = (p ->> 'job_id')::uuid and status = 'waiting';
  if not found then raise exception 'No date waits for an answer on this job.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['jobs']);
  return jsonb_build_object('ok', true);
end $$;
create function app.date_proposal_over(d app.date_proposal, j public.cleanguys_jobs, p_said text) returns void
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare v_title text := case d.status when 'accepted' then 'The client takes the new date of ' when 'declined' then 'The client cannot do the new date of ' when 'clash' then 'The client said yes, but the crew is no longer free on the new date of ' else 'No answer to the new date of ' end || j.job_number;
begin
  if d.status <> 'accepted' then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
    values ('Agree a day with the client of ' || j.job_number, left(v_title || ', ' || to_char(d.new_date, 'FMDay, FMMonth FMDD') || coalesce(': ' || p_said, '') || '. Call them.', 500), 1, 'client', 'job_schedule', 'dispatch',
      now() + interval '4 hours', (now() at time zone 'America/Toronto')::date, j.id, '/staff/jobs/' || j.id);
  end if;
  perform app.notify_staff('staff_date_answered', array['dispatch'], v_title, '/staff/jobs/' || j.id, jsonb_build_object('job_number', j.job_number, 'date', to_char(d.new_date, 'FMDay, FMMonth FMDD'), 'result', d.status, 'note', p_said),
    'normal', 'staff_date_answered:' || d.id);
  perform app.live_bump(array['jobs', 'todos']);
end $$;
create function app.job_date_answer(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare j public.cleanguys_jobs := app.client_job_of(p ->> 'email', (p ->> 'job_id')::uuid); d app.date_proposal; v_yes boolean := coalesce((p ->> 'accept')::boolean, false); v_change uuid; v_clash text; v_said text := nullif(btrim(left(coalesce(p ->> 'note', ''), 500)), '');
begin
  if j.id is null then raise exception 'That job was not found in your account.' using errcode = 'P0001'; end if;
  select * into j from public.cleanguys_jobs where id = j.id for update;
  select * into d from app.date_proposal where id = (p ->> 'id')::uuid and job_id = j.id for update;
  if d.id is null or not app.date_proposal_live(d, j) then raise exception 'This date is closed. Reply to our email or call us and we will find a day.' using errcode = 'P0001'; end if;
  -- the crew can have taken another job since we asked: then the visit stays where it is and a person calls
  if v_yes and j.fleet_id is not null then v_clash := app.crew_conflict(j.fleet_id, d.new_date, j.scheduled_time_start, j.scheduled_time_end, j.id); end if;
  update app.date_proposal set status = case when v_clash is not null then 'clash' when v_yes then 'accepted' else 'declined' end, decided_at = now(), answer = v_said where id = d.id returning * into d;
  if d.status = 'clash' then
    perform app.notify('client_date_expired', j.customer_email, app.date_proposal_vars(d, j) || jsonb_build_object('taken', true), 'client_date_expired:' || j.id || ':' || d.id);
  elsif v_yes then
    insert into app.job_change (job_id, kind, new_date, note, from_us) values (j.id, 'reschedule', d.new_date, 'We asked for this date and the client took it.', true) returning id into v_change;
    perform app.job_change_decide(jsonb_build_object('id', v_change, 'approve', true));   -- moves the job, tells the crew company and confirms to the client
  end if;
  perform app.date_proposal_over(d, j, nullif(concat_ws('. ', v_clash, v_said), ''));
  return jsonb_build_object('status', d.status);
end $$;
create function app.job_date_watch() returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare d app.date_proposal; j public.cleanguys_jobs; c app.job_change; v_rem integer := app.setting_int('proposal_reminder_hours', 24); n integer := 0;
  v_day boolean := app.hour_between(8, 20); v_today date := (now() at time zone 'America/Toronto')::date;
begin
  for d in select * from app.date_proposal where status = 'waiting' for update skip locked loop
    select * into j from public.cleanguys_jobs where id = d.job_id;
    if app.date_proposal_live(d, j) then
      if v_rem > 0 and v_day and d.reminded_at is null and d.created_at <= now() - make_interval(hours => v_rem) and d.ends_at > now() + interval '3 hours' then
        update app.date_proposal set reminded_at = now() where id = d.id;
        perform app.notify('client_date_reminder', j.customer_email, app.date_proposal_vars(d, j), 'client_date_reminder:' || j.id || ':' || d.id);
        n := n + 1;
      end if;
    elsif d.ends_at <= now() and j.status in ('quote_accepted', 'scheduled', 'assigned') and j.scheduled_date = d.old_date then
      continue when not v_day;   -- nobody is written to at night: it is closed for the client already, and we say so in the morning
      update app.date_proposal set status = 'expired', decided_at = now() where id = d.id returning * into d;
      perform app.notify('client_date_expired', j.customer_email, app.date_proposal_vars(d, j), 'client_date_expired:' || j.id || ':' || d.id);
      perform app.date_proposal_over(d, j, null);
      n := n + 1;
    else   -- the job moved, started or was cancelled in the meantime: there is nothing left to ask
      update app.date_proposal set status = 'withdrawn', decided_at = now() where id = d.id;
    end if;
  end loop;
  -- what the client asked: Dispatch hears it once more when the four hours are over, and a day that passed is closed with a word to the client
  for c in select x.* from app.job_change x where x.status = 'waiting' for update skip locked loop
    select * into j from public.cleanguys_jobs where id = c.job_id;
    if c.kind = 'reschedule' and c.new_date < v_today then
      continue when not v_day;
      update app.job_change set status = 'withdrawn', decided_at = now(), answer = 'The day passed before we answered.' where id = c.id;
      update app.todo set done_at = now(), closed_by = 'rule' where job_id = j.id and kind = 'job_change' and done_at is null and not exists (select 1 from app.job_change x where x.job_id = j.id and x.status = 'waiting');
      if c.new_date >= v_today - 3 and j.status in ('quote_accepted', 'scheduled', 'assigned') then
        perform app.notify('client_change_expired', j.customer_email, jsonb_build_object('job_number', j.job_number, 'date', to_char(c.new_date, 'FMDay, FMMonth FMDD'), 'url', '/account/jobs/' || j.id), 'client_change_expired:' || j.id || ':' || c.id);
        insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
        values ('Agree a day with the client of ' || j.job_number, 'They asked for ' || to_char(c.new_date, 'FMDay, FMMonth FMDD') || ' and got no answer in time. Call them.', 1, 'client', 'job_schedule', 'dispatch', now() + interval '1 hour', v_today, j.id, '/staff/jobs/' || j.id);
      end if;
      n := n + 1;
    elsif v_day and c.reminded_at is null and c.created_at <= now() - interval '4 hours' and c.created_at > now() - interval '3 days' then
      update app.job_change set reminded_at = now() where id = c.id;
      perform app.notify_staff('staff_change_request', array['dispatch'], 'The client of ' || j.job_number || ' still waits for an answer', '/staff/jobs/' || j.id,
        jsonb_build_object('job_number', j.job_number, 'kind', c.kind, 'date', to_char(c.new_date, 'FMDay, FMMonth FMDD'), 'hours', c.hours, 'note', c.note), 'urgent', 'staff_change_request:' || c.id || ':again');
      n := n + 1;
    end if;
  end loop;
  return jsonb_build_object('n', n);
end $$;
select pg_temp.patch_fn('app.job_change_ask(jsonb)'::regprocedure, $old$kind = 'reschedule' and status = 'approved')$old$, $new$kind = 'reschedule' and status = 'approved' and not from_us)$new$);
select pg_temp.patch_fn('app.job_change_ask(jsonb)'::regprocedure, $old$  begin
    insert into app.job_change$old$, $new$  -- a day of their own answers the day we asked for
  if p ->> 'kind' = 'reschedule' then update app.date_proposal set status = 'withdrawn', decided_at = now() where job_id = j.id and status = 'waiting'; end if;
  begin
    insert into app.job_change$new$);
select pg_temp.patch_fn('app.job_get(jsonb)'::regprocedure, $old$    'todos', (select$old$, $new$    'proposals', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'new_date', d.new_date, 'note', d.note, 'status', d.status, 'answer', d.answer, 'ends_at', d.ends_at, 'created_at', d.created_at) order by d.created_at desc), '[]'::jsonb) from app.date_proposal d where d.job_id = j.id and d.status <> 'withdrawn'),
    'todos', (select$new$);
select pg_temp.patch_fn('app.client_job(jsonb)'::regprocedure, $old$from app.job_change c where c.job_id = j.id),$old$, $new$from app.job_change c where c.job_id = j.id and not c.from_us),
    'proposal', (select jsonb_build_object('id', d.id, 'new_date', d.new_date, 'note', d.note, 'ends_at', d.ends_at) from app.date_proposal d where d.job_id = j.id and app.date_proposal_live(d, j)),$new$);
select pg_temp.patch_fn('app.push_on_email()'::regprocedure, $old$new.template like 'client\_job\_%' or$old$, $new$new.template like 'client\_job\_%' or new.template like 'client\_date\_%' or new.template = 'client_change_expired' or$new$);

-- ---------------------------------------------------------------- book again (an offer email)
create function app.job_book_again() returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare w record; v_days integer := app.setting_int('book_again_days', 60); v_today date := (now() at time zone 'America/Toronto')::date; n integer := 0;
begin
  if v_days <= 0 or not app.setting_bool('marketing_on', false) then return jsonb_build_object('n', 0); end if;
  for w in
    select j.id, lower(j.customer_email) as email, split_part(coalesce(c.name, ''), ' ', 1) as first_name, app.services_of(j.quote_id, j.service_type) as service, j.scheduled_date
      from public.cleanguys_jobs j left join public.cleanguys_customers c on c.id = j.customer_id
     where j.status in ('completed', 'invoiced', 'paid') and j.scheduled_date between v_today - v_days - 14 and v_today - v_days and j.site_id is null and j.redo_of is null and j.customer_email is not null
       and app.marketing_consent(j.customer_email)
       and not exists (select 1 from public.cleanguys_jobs o where lower(o.customer_email) = lower(j.customer_email) and o.id <> j.id and o.status <> 'cancelled'
                         and (o.status not in ('completed', 'invoiced', 'paid') or (o.scheduled_date, o.id) > (j.scheduled_date, j.id)))
       and not exists (select 1 from app.quote_request r where r.email = lower(j.customer_email) and r.created_at > now() - interval '60 days')
       and not exists (select 1 from public.cleanguys_quotes q where lower(q.customer_email) = lower(j.customer_email) and q.status = 'sent')
       and not exists (select 1 from app.job_series s where lower(s.customer_email) = lower(j.customer_email) and s.status = 'active')
       and not exists (select 1 from app.job_issue i where i.job_id = j.id and i.status = 'open')
       and not exists (select 1 from app.sub_rating r where r.job_id = j.id and r.by_kind = 'client' and r.stars <= 3)
       and not exists (select 1 from app.season_notice s where s.email = lower(j.customer_email) and s.sent_at > now() - interval '45 days')
     order by j.scheduled_date limit 200
  loop
    if app.notify('client_book_again', w.email, jsonb_build_object('first_name', w.first_name, 'service', w.service, 'last', to_char(w.scheduled_date, 'FMMonth FMDD'), 'url', '/quote'), 'client_book_again:' || w.id) is not null then n := n + 1; end if;
  end loop;
  return jsonb_build_object('n', n);
end $$;

-- ---------------------------------------------------------------- crew companies
create function app.job_crew_week(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare f public.cleanguys_fleets; v_now timestamp := p_now at time zone 'America/Toronto'; v_mon date := v_now::date; v jsonb; n integer := 0;
begin
  if not app.setting_bool('crew_week_on', true) or extract(isodow from v_now) <> 1 or extract(hour from v_now) not between 9 and 12 then return jsonb_build_object('n', 0); end if;
  for f in select * from public.cleanguys_fleets where status = 'active' and not coalesce(is_cleanguys, false) and owner_email is not null loop
    select jsonb_build_object(
      'done', (select count(*) from public.cleanguys_jobs where fleet_id = f.id and status in ('completed', 'invoiced', 'paid') and scheduled_date >= v_mon - 7 and scheduled_date < v_mon),
      'approved_cents', (select coalesce(sum(payout_cents), 0) from app.sub_payout where fleet_id = f.id and status = 'approved' and (decided_at at time zone 'America/Toronto')::date >= v_mon - 7 and (decided_at at time zone 'America/Toronto')::date < v_mon),
      'waiting_cents', (select coalesce(sum(payout_cents), 0) from app.sub_payout where fleet_id = f.id and status = 'waiting'),
      'ahead', (select count(*) from public.cleanguys_jobs where fleet_id = f.id and status in ('scheduled', 'assigned') and scheduled_date >= v_mon and scheduled_date < v_mon + 7)) into v;
    continue when (v ->> 'done')::integer + (v ->> 'ahead')::integer + (v ->> 'approved_cents')::bigint + (v ->> 'waiting_cents')::bigint = 0;
    perform app.sub_tell(f.id, 'subcontractor_week', 'Your week of ' || to_char(v_mon, 'FMMonth FMDD'), '/earnings', jsonb_build_object('week', to_char(v_mon - 7, 'FMMonth FMDD') || ' to ' || to_char(v_mon - 1, 'FMMonth FMDD'),
      'done', v ->> 'done', 'ahead', v ->> 'ahead', 'approved', case when (v ->> 'approved_cents')::bigint > 0 then app.money((v ->> 'approved_cents')::bigint) end,
      'waiting', case when (v ->> 'waiting_cents')::bigint > 0 then app.money((v ->> 'waiting_cents')::bigint) end), v_mon::text);
    n := n + 1;
  end loop;
  return jsonb_build_object('n', n);
end $$;

create table app.sub_terms_notice (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (length(title) between 3 and 120),
  detail       text not null check (length(detail) between 10 and 2000),
  effective_on date not null,
  staff_id     uuid references app.staff (id),
  created_at   timestamptz not null default now(),
  cancelled_at timestamptz
);
create index sub_terms_notice_staff on app.sub_terms_notice (staff_id);
alter table app.sub_terms_notice enable row level security;
revoke all on app.sub_terms_notice from public, anon, authenticated, service_role;
create function app.sub_terms_tell(t app.sub_terms_notice, p_code text, p_title text) returns integer
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare f record; n integer := 0;
begin
  for f in select id from public.cleanguys_fleets where status in ('onboarding', 'active', 'paused') and not coalesce(is_cleanguys, false) and owner_email is not null loop
    perform app.sub_tell(f.id, p_code, p_title, '', jsonb_build_object('what', t.title, 'detail', t.detail, 'from', to_char(t.effective_on, 'FMMonth FMDD, YYYY')), t.id::text);
    n := n + 1;
  end loop;
  return n;
end $$;
create function app.sub_terms_announce(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare t app.sub_terms_notice; v_from date; v_first date := (now() at time zone 'America/Toronto')::date + greatest(app.setting_int('sub_terms_notice_days', 14), 0); v_title text := btrim(coalesce(p ->> 'title', '')); v_detail text := btrim(coalesce(p ->> 'detail', ''));
begin
  if length(v_title) not between 3 and 120 then raise exception 'Say what changes, in up to 120 characters.' using errcode = 'P0001'; end if;
  if length(v_detail) not between 10 and 2000 then raise exception 'Write the change in full, in up to 2,000 characters.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'effective_on', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_from := (p ->> 'effective_on')::date; end if;
  if v_from is null or v_from < v_first then raise exception 'Choose a first day from % on, so every company has time to read it.', to_char(v_first, 'FMMonth FMDD') using errcode = 'P0001'; end if;
  if exists (select 1 from app.sub_terms_notice where title = v_title and effective_on = v_from and cancelled_at is null) then raise exception 'This change is announced already.' using errcode = 'P0001'; end if;
  insert into app.sub_terms_notice (title, detail, effective_on, staff_id) values (v_title, v_detail, v_from, app.actor()) returning * into t;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.actor()::text, 'system'), 'sub_terms_notice', t.id::text, jsonb_build_object('title', t.title, 'from', t.effective_on));
  perform app.live_bump(array['subs']);
  return jsonb_build_object('id', t.id, 'told', app.sub_terms_tell(t, 'subcontractor_terms_change', 'From ' || to_char(t.effective_on, 'FMMonth FMDD') || ': ' || t.title));
end $$;
create function app.sub_terms_cancel(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare t app.sub_terms_notice;
begin
  update app.sub_terms_notice set cancelled_at = now() where id = (p ->> 'id')::uuid and cancelled_at is null and effective_on > (now() at time zone 'America/Toronto')::date returning * into t;
  if not found then raise exception 'Only a change that has not started can be taken back.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.actor()::text, 'system'), 'sub_terms_cancel', t.id::text, jsonb_build_object('title', t.title));
  perform app.live_bump(array['subs']);
  return jsonb_build_object('ok', true, 'told', app.sub_terms_tell(t, 'subcontractor_terms_cancelled', 'This change is off: ' || t.title));
end $$;
create function app.sub_terms_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app, public, pg_temp as $$
  select jsonb_build_object('first_day', (now() at time zone 'America/Toronto')::date + greatest(app.setting_int('sub_terms_notice_days', 14), 0),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'detail', t.detail, 'effective_on', t.effective_on, 'created_at', t.created_at, 'by', (select name from app.staff where id = t.staff_id), 'cancelled', t.cancelled_at is not null,
      'open', t.cancelled_at is null and t.effective_on > (now() at time zone 'America/Toronto')::date) order by t.created_at desc), '[]'::jsonb) from (select * from app.sub_terms_notice order by created_at desc limit 20) t)) $$;
-- the words of a change stay on the company's own first page until two weeks after it starts
select pg_temp.patch_fn('app.sub_home(jsonb)'::regprocedure, $old$    'unread', (select count(*)$old$, $new$    'terms', (select coalesce(jsonb_agg(jsonb_build_object('title', t.title, 'detail', t.detail, 'from', t.effective_on) order by t.effective_on), '[]'::jsonb) from app.sub_terms_notice t where t.cancelled_at is null and t.effective_on > v_today - 14),
    'unread', (select count(*)$new$);
-- The fee of a partner site: its own, or the standard one of the settings. A payout takes the fee of the day the job is finished
-- (app.sub_job_finish), so a change also counts for jobs that are booked already, and the email says so.
create function app.sub_fee_tell(p_fleet uuid, p_was integer) returns void
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare v_now integer := app.wl_fee_bps(p_fleet);
begin
  if v_now = p_was then return; end if;
  perform app.sub_tell(p_fleet, 'subcontractor_fee_change', 'The fee of your site is now ' || trim_scale(v_now / 100.0) || ' percent', '/site',
    jsonb_build_object('fee', trim_scale(v_now / 100.0), 'was', trim_scale(p_was / 100.0)), 'fee:' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSUS'));
end $$;
select pg_temp.patch_fn('app.wl_site_admin(jsonb)'::regprocedure, $old$declare s app.sub_site;$old$, $new$declare s app.sub_site; v_fee integer := app.wl_fee_bps((p ->> 'fleet_id')::uuid);$new$);
select pg_temp.patch_fn('app.wl_site_admin(jsonb)'::regprocedure, $old$  if p ->> 'status' = 'paused' then$old$, $new$  perform app.sub_fee_tell(s.fleet_id, v_fee);
  if p ->> 'status' = 'paused' then$new$);
select pg_temp.patch_fn('app.setting_set(jsonb)'::regprocedure, $old$  insert into app.audit_log (actor, action, subject, detail)$old$, $new$  if v_key = 'wl_platform_fee_pct' then
    perform app.sub_fee_tell(s.fleet_id, least(greatest((v_old #>> '{}')::numeric::integer, 0), 50) * 100) from app.sub_site s join public.cleanguys_fleets f on f.id = s.fleet_id
      where s.fee_bps is null and f.status in ('onboarding', 'active', 'paused');
  end if;
  insert into app.audit_log (actor, action, subject, detail)$new$);
select pg_temp.patch_fn('app.push_title(text)'::regprocedure, $old$    when 'subcontractor_job_offer' then$old$, $new$    when 'subcontractor_week' then 'Your week'
    when 'subcontractor_terms_change' then 'A change to the terms'
    when 'subcontractor_terms_cancelled' then 'A terms change is off'
    when 'subcontractor_fee_change' then 'The fee of your site changed'
    when 'subcontractor_job_offer' then$new$);

-- ---------------------------------------------------------------- emails that did not arrive
insert into app.todo_rule (src, admin_only) values ('mail_undelivered', 'Only an Admin changes the address of a member of staff.'), ('mail_failed', 'Only an Admin sees the logs and the email settings.');
-- One open To do for each address, with the people who can reach the person another way.
create function app.mail_undelivered(p_address text) returns void
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare v_to text := lower(btrim(coalesce(p_address, ''))); v_job public.cleanguys_jobs; v_lead app.lead; v_fleet public.cleanguys_fleets; v_url text; v_title text; v_role text;
begin
  select * into v_job from public.cleanguys_jobs where lower(customer_email) = v_to and status not in ('paid', 'cancelled') order by created_at desc limit 1;
  select * into v_fleet from public.cleanguys_fleets where lower(owner_email) = v_to and status in ('onboarding', 'active', 'paused') limit 1;
  select * into v_lead from app.lead where lower(email) = v_to and status in ('new', 'contacted', 'qualified', 'quoted') order by created_at desc limit 1;
  if v_job.id is not null then v_role := 'dispatch'; v_url := '/staff/jobs/' || v_job.id; v_title := 'Email to the client of ' || v_job.job_number || ' does not arrive';
  elsif v_fleet.id is not null then v_role := 'dispatch'; v_url := '/staff/subcontractors/' || v_fleet.id; v_title := 'Email to ' || v_fleet.name || ' does not arrive';
  elsif v_lead.id is not null then v_role := 'sales'; v_url := '/staff/leads/' || v_lead.id; v_title := 'Email to a lead does not arrive';
  elsif exists (select 1 from app.staff where lower(email) = v_to and active) then v_role := 'admin'; v_url := '/admin/logs'; v_title := 'Email to a member of staff does not arrive';
  else return; end if;
  if exists (select 1 from app.todo where kind = 'mail_undelivered' and url = v_url and done_at is null) then return; end if;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, lead_id, job_id, url)
  values (v_title, case when v_role = 'admin' then 'Check the address under Staff access.' else 'Call them, tell them what they missed and ask for an address that works.' end, 1, 'mail_undelivered', 'mail_undelivered', v_role,
    now() + interval '4 hours', (now() at time zone 'America/Toronto')::date, case when v_role = 'sales' then v_lead.id end, v_job.id, v_url);
  perform app.live_bump(array['todos']);
end $$;
-- What Amazon SES says about an email it took (api/webhooks/ses). The server gives every site the same topic, so a notice can be about an
-- email of another company: only an address we wrote to counts, and a complaint only when it is about an email of ours. The rest is ignored.
create function app.mail_event(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare e jsonb; v_to text; n integer := 0;
begin
  for e in select * from jsonb_array_elements(coalesce(p -> 'events', '[]'::jsonb)) loop
    v_to := lower(btrim(coalesce(e ->> 'email', '')));
    continue when e ->> 'kind' not in ('bounce', 'complaint') or v_to !~ '^[^@[:space:]]+@[^@[:space:]]+$';
    continue when not exists (select 1 from app.notification_outbox o where lower(o.to_address) = v_to and o.status = 'sent' and (e ->> 'kind' = 'bounce' or o.message_id = e ->> 'message_id'));
    perform app.email_suppress(v_to, e ->> 'kind');
    update app.notification_outbox set last_error = case e ->> 'kind' when 'bounce' then 'It came back: the address does not work' else 'The person marked it as spam' end
     where status = 'sent' and lower(to_address) = v_to and sent_at > now() - interval '3 days';
    if e ->> 'kind' = 'bounce' then perform app.mail_undelivered(v_to); end if;
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['logs']); end if;
  return jsonb_build_object('n', n);
end $$;
-- An email Amazon SES never took. The address is wrong: ask the person for another. Anything else is on our side (the account, the sender, a
-- template): one To do for the Admins, however many people it is about.
create function app.mail_failed(p_address text, p_error text) returns void
language plpgsql security definer set search_path = app, public, pg_temp as $$
begin
  if p_error ~* 'missing final|invalid domain name|(domain|local address) (contains|starts|ends)|suppression list' then perform app.mail_undelivered(p_address); return; end if;
  if exists (select 1 from app.todo where kind = 'mail_failed' and done_at is null) then return; end if;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
  values ('We could not send some emails', 'The reason is on our side, not with the people. Logs show each email, its reason and who missed it.', 1, 'mail_failed', 'mail_failed', 'admin',
    now() + interval '4 hours', (now() at time zone 'America/Toronto')::date, '/admin/logs');
  perform app.live_bump(array['todos']);
end $$;
select pg_temp.patch_fn('app.outbox_result(jsonb)'::regprocedure, $old$    where o.id = (r ->> 'id')::uuid;$old$, $new$    where o.id = (r ->> 'id')::uuid;
    if r ->> 'status' = 'failed' then perform app.mail_failed(o.to_address, r ->> 'error') from app.notification_outbox o where o.id = (r ->> 'id')::uuid and o.category not in ('staff', 'marketing'); end if;$new$);
select pg_temp.patch_fn('app.logs_list(jsonb)'::regprocedure, $old$  select jsonb_build_object($old$, $new$  select jsonb_build_object(
    'undelivered', (select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at desc), '[]'::jsonb) from (select address, reason, created_at from app.email_suppression where reason in ('bounce', 'complaint') order by created_at desc limit 50) s),$new$);
-- a mailbox that was full or a domain that was down works again. Somebody who pressed spam stays off.
create function app.email_allow(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
begin
  delete from app.email_suppression where address = lower(btrim(coalesce(p ->> 'address', ''))) and reason = 'bounce';
  if not found then raise exception 'Only an address that bounced can be allowed again.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject) values (coalesce(app.actor()::text, 'system'), 'email_allow', 'bounce');
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- who may call what
do $$
declare f text;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('hour_between', 'client_welcome', 'quote_request_decline', 'lead_finish_link', 'job_request_waiting', 'job_today_reminders', 'date_proposal_live',
      'date_proposal_vars', 'job_date_propose', 'job_date_withdraw', 'date_proposal_over', 'job_date_answer', 'job_date_watch', 'job_book_again', 'job_crew_week', 'sub_terms_tell', 'sub_terms_announce', 'sub_terms_cancel', 'sub_terms_list',
      'mail_undelivered', 'mail_failed', 'mail_event', 'email_allow', 'sub_fee_tell') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:quote_request_status' then$old$, $new$    when 'staff_do:quote_request_decline' then perform app.require_role('sales'); return app.quote_request_decline(p);
    when 'staff_do:lead_finish_link' then perform app.require_role('sales'); return app.lead_finish_link(p);
    when 'staff_do:job_date_propose' then perform app.require_role('dispatch'); return app.job_date_propose(p);
    when 'staff_do:job_date_withdraw' then perform app.require_role('dispatch'); return app.job_date_withdraw(p);
    when 'staff_do:quote_request_status' then$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'admin_do:desk_fleet_fee' then$old$, $new$    when 'admin_read:sub_terms' then return app.sub_terms_list(p);
    when 'admin_do:sub_terms_announce' then return app.sub_terms_announce(p);
    when 'admin_do:sub_terms_cancel' then return app.sub_terms_cancel(p);
    when 'admin_do:email_allow' then return app.email_allow(p);
    when 'admin_do:desk_fleet_fee' then$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_change_ask' then$old$, $new$    when 'job_date_answer' then return app.job_date_answer(p);
    when 'client_welcome' then return app.client_welcome(p);
    when 'mail_event' then return app.mail_event(p);
    when 'job_date_watch' then return app.job_date_watch();
    when 'job_today_reminders' then return app.job_today_reminders();
    when 'job_book_again' then return app.job_book_again();
    when 'job_crew_week' then return app.job_crew_week();
    when 'job_change_ask' then$new$);

update app.schema_marker set version = 211, applied_at = now();
