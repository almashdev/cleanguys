-- 0256 Calendar invites with the emails about a job (staff-calendar-invites).
-- The emails that book, move or cancel a job carry an invite: one UID for the life of the job, a SEQUENCE that rises with every change, METHOD
-- REQUEST or CANCEL. No email is added for a client or a crew. A cancellation goes only to an address that has the invite.
-- Staff invites are an email of their own, so they wait behind a setting that is off.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_calendar_invites.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint) values
  ('calendar_invites_on', 'true', 'scheduling', 'Calendar invites in job emails', 'The emails that book, move or cancel a job or a call carry a calendar invite for the client and the crew.'),
  ('calendar_staff_jobs', 'false', 'scheduling', 'Calendar invites for Dispatch', 'Email each Dispatch person an invite for every job with a crew and a date. Off: no new jobs; the ones already in a calendar are still moved and cancelled.');

alter table public.cleanguys_jobs add column cal_seq integer not null default 0;
comment on column public.cleanguys_jobs.cal_seq is 'The SEQUENCE of the calendar invite: it rises when the day, the window, the crew, the address or a cancellation changes.';
create function app.job_cal_seq() returns trigger language plpgsql set search_path = '' as $$ begin new.cal_seq := old.cal_seq + 1; return new; end $$;
create trigger job_cal_seq before update on public.cleanguys_jobs for each row
  when ((new.scheduled_date, new.scheduled_time_start, new.scheduled_time_end, new.fleet_id, new.service_address, new.status = 'cancelled')
        is distinct from (old.scheduled_date, old.scheduled_time_start, old.scheduled_time_end, old.fleet_id, old.service_address, old.status = 'cancelled')) execute function app.job_cal_seq();

create function app.job_place(p_address jsonb) returns text language sql immutable set search_path = '' as $$
  select nullif(concat_ws(', ', nullif(btrim(p_address ->> 'line1'), ''), nullif(btrim(p_address ->> 'city'), ''), nullif(btrim(p_address ->> 'postal'), '')), '') $$;
-- Each real change tells the client once: the key holds the number of the change, so a job that moves to another day and back is told both times.
-- The end of the window and the address are in the invite too.
do $$ begin
  perform pg_temp.patch_fn('app.job_notice()'::regprocedure, $o$ or new.scheduled_time_start is distinct from old.scheduled_time_start) then$o$, $n$ or new.scheduled_time_start is distinct from old.scheduled_time_start
       or new.scheduled_date is not null and new.status in ('scheduled', 'assigned') and (new.scheduled_time_end is distinct from old.scheduled_time_end
         or app.job_place(new.service_address) is not null and app.job_place(new.service_address) is distinct from app.job_place(old.service_address))) then$n$);
  perform pg_temp.patch_fn('app.job_notice()'::regprocedure, $o$coalesce(new.scheduled_time_start::text, ''));$o$, $n$coalesce(new.scheduled_time_start::text, '') || ':' || new.cal_seq);$n$);
  -- and the crew company: moved there and back, or the job given to it a second time
  perform pg_temp.patch_fn('app.job_schedule(jsonb)'::regprocedure, $o$j.id::text || ':' || v_fleet);$o$, $n$j.id::text || ':' || v_fleet || ':' || (select x.cal_seq from public.cleanguys_jobs x where x.id = j.id));$n$);
  perform pg_temp.patch_fn('app.job_schedule(jsonb)'::regprocedure, $o$j.id::text || ':' || v_date || ':' || coalesce(v_start::text, ''));$o$, $n$j.id::text || ':' || v_date || ':' || coalesce(v_start::text, '') || ':' || (select x.cal_seq from public.cleanguys_jobs x where x.id = j.id));$n$);
  perform pg_temp.patch_fn('app.job_change_decide(jsonb)'::regprocedure, $o$j.id::text || ':' || c.new_date);$o$, $n$j.id::text || ':' || c.new_date || ':' || (select x.cal_seq from public.cleanguys_jobs x where x.id = j.id));$n$);
  perform pg_temp.patch_fn('app.sub_offer_answer(jsonb)'::regprocedure, $o$'payout', app.money(o.payout_cents)), j.id::text);$o$, $n$'payout', app.money(o.payout_cents)), j.id::text || ':' || (select x.cal_seq from public.cleanguys_jobs x where x.id = j.id));$n$);
end $$;

-- What an invite says. Times are Toronto wall time; no start means the whole day. The sender adds the brand's name and address.
create function app.job_calendar(j public.cleanguys_jobs, p_method text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('method', p_method, 'uid', 'job-' || j.id, 'seq', j.cal_seq, 'day', coalesce(j.scheduled_date, (now() at time zone 'America/Toronto')::date),
    'start', to_char(w.s, 'YYYY-MM-DD"T"HH24:MI'), 'end', to_char(case when w.e > w.s then w.e else w.s + interval '2 hours' end, 'YYYY-MM-DD"T"HH24:MI'),
    'title', app.services_of(j.quote_id, j.service_type) || ' (job ' || coalesce(j.job_number, left(j.id::text, 8)) || ')',
    'about', case when j.scheduled_time_start is not null then 'The crew arrives in this window.' else 'The arrival window is emailed before the day.' end,
    'place', app.job_place(j.service_address))
  from (select j.scheduled_date + j.scheduled_time_start s, j.scheduled_date + j.scheduled_time_end e) w $$;

alter table app.notification_outbox add column calendar jsonb;
create index notification_outbox_calendar on app.notification_outbox ((calendar ->> 'uid'), to_address) where calendar is not null;
-- does this address have the event in its calendar: the last invite that left, or is about to, was not a cancellation
create function app.calendar_has(p_uid text, p_to text) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select o.calendar ->> 'method' = 'REQUEST' from app.notification_outbox o where o.calendar ->> 'uid' = p_uid and o.to_address = lower(p_to) and o.status in ('queued', 'sent')
    order by (o.calendar ->> 'seq')::integer desc, o.created_at desc, o.calendar ->> 'method' limit 1), false) $$;

create function app.outbox_calendar() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; v_off boolean := new.template in ('client_job_cancelled', 'client_job_cancelled_by_us', 'subcontractor_job_cancelled', 'subcontractor_job_removed');
begin
  if new.calendar is not null or not app.setting_bool('calendar_invites_on', true) then return new; end if;
  if v_off or new.template in ('client_booking_confirmed', 'client_job_scheduled', 'subcontractor_job_confirmed', 'subcontractor_job_moved', 'staff_job_calendar') then
    select * into j from public.cleanguys_jobs where job_number = new.vars ->> 'job_number';
    if j.id is null then return new; end if;
    v_off := v_off or j.status = 'cancelled' or j.scheduled_date is null
      -- a job off the board (no crew or no day any more) is a cancellation for staff too
      or new.template = 'staff_job_calendar' and (new.vars ->> 'cancelled')::boolean;
    if not v_off or app.calendar_has('job-' || j.id, new.to_address) then new.calendar := app.job_calendar(j, case when v_off then 'CANCEL' else 'REQUEST' end); end if;
  end if;
  return new;
exception when others then
  -- an email is never lost over its invite
  raise warning 'outbox_calendar: %', sqlerrm;
  return new;
end $$;
create trigger calendar_outbox before insert on app.notification_outbox for each row when (new.template is not null) execute function app.outbox_calendar();
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure, 'as reply_to, o.site_id', 'as reply_to, o.site_id, o.calendar');

-- the download on the job page and in the booked email is the same event
create or replace function app.job_ics(p jsonb) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.job_calendar(j, 'PUBLISH') || jsonb_build_object('job_number', j.job_number, 'cancelled', j.status = 'cancelled',
    'brand', coalesce(s.brand_name, app.setting_text('business_name')), 'email', coalesce(nullif(s.email, ''), nullif(app.setting_text('support_email', ''), ''), nullif(app.setting_text('email_from_address', ''), '')))
  from public.cleanguys_jobs j left join app.sub_site s on s.fleet_id = j.site_id where j.ics_token::text = p ->> 'token' and j.scheduled_date is not null $$;

-- Dispatch: one email for each job that has a crew and a day, and for each change of it. Nobody gets a cancellation of something they do not have.
insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('staff_job_calendar', 'staff', 'staff', 'A job for your calendar', 'A job gets a crew and a day, moves or is cancelled, while Calendar invites for Dispatch is on.');
create function app.job_staff_calendar() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s record; v_live boolean := new.status in ('scheduled', 'assigned') and new.fleet_id is not null and new.scheduled_date is not null; v_on boolean := app.setting_bool('calendar_staff_jobs', false) and app.setting_bool('calendar_invites_on', true); v_has boolean;
begin
  if not v_on and not exists (select 1 from app.notification_outbox where template = 'staff_job_calendar' and calendar ->> 'uid' = 'job-' || new.id) then return null; end if;
  if new.status in ('completed', 'invoiced', 'paid') then return null; end if;
  for s in select id, email, role from app.staff x where x.active and x.suspended_at is null and not app.is_agent(x.id) loop
    v_has := app.calendar_has('job-' || new.id, s.email);
    continue when not v_has and not (v_on and v_live and s.role = 'dispatch' and not exists (select 1 from app.alert_mute m where m.staff_id = s.id and m.code = 'staff_job_calendar'));
    perform app.notify('staff_job_calendar', s.email, jsonb_build_object('job_number', new.job_number, 'service', app.services_of(new.quote_id, new.service_type), 'cancelled', not v_live, 'moved', v_has and v_live,
      'title', 'Job ' || new.job_number || case when not v_live then ' is off your calendar' when v_has then ' moved to ' || to_char(new.scheduled_date, 'FMMonth FMDD') else ' is on ' || to_char(new.scheduled_date, 'FMMonth FMDD') end,
      'date', to_char(new.scheduled_date, 'FMDay, FMMonth FMDD'), 'window', case when new.scheduled_time_start is not null then app.clock_words(new.scheduled_time_start) || coalesce(' to ' || app.clock_words(new.scheduled_time_end), '') end,
      'crew', (select name from public.cleanguys_fleets where id = new.fleet_id), 'url', '/staff/jobs/' || new.id), 'staff_job_calendar:' || new.id || ':' || new.cal_seq || ':' || s.id);
  end loop;
  return null;
end $$;
create trigger job_staff_calendar_new after insert on public.cleanguys_jobs for each row when (new.scheduled_date is not null and new.fleet_id is not null) execute function app.job_staff_calendar();
create trigger job_staff_calendar after update on public.cleanguys_jobs for each row when (new.cal_seq is distinct from old.cal_seq) execute function app.job_staff_calendar();
revoke all on function app.job_cal_seq(), app.job_place(jsonb), app.job_calendar(public.cleanguys_jobs, text), app.calendar_has(text, text), app.outbox_calendar(), app.job_staff_calendar() from public, anon, authenticated, service_role;
update app.schema_marker set version = 256, applied_at = now();
