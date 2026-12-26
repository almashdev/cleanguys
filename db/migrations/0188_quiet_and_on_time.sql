-- 0188 Payout only for crews, nobody waits in silence, no late mail, quiet phones at night (REQ-108, REQ-112).
-- Faults:
--   1. The older crew portal in the app got the client's price on open jobs, and gross and fee on earnings.
--   2. A chat passed to a person who does not answer stayed silent for the visitor without limit.
--   3. "Your crew comes tomorrow" or "on the way" could leave after an email outage, when it is no longer true.
--   4. Phone alerts that can wait rang at night.
--   5. The agents' text check let through a promised refund or credit, "do not pay yet" and "nobody is here".
-- Test: db/tests/99_zzzzzzzzzzzz_quiet_and_on_time.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('chat_hold_minutes', '60', 'leads', 'A chat waits at most (minutes)', 'After this long without an answer the visitor gets one short message and every Admin an alert.', false),
  ('push_quiet_from', '22', 'texts', 'Phone alerts rest from (hour)', 'Alerts on client and crew phones that can wait stay quiet from this hour, Toronto time. Urgent ones always ring.', false),
  ('push_quiet_until', '8', 'texts', 'Phone alerts rest until (hour)', 'The alerts that waited leave at this hour.', false);

-- 1. A crew sees its own payout: the one agreed for the job until the job is finished, then the one that is stored
create function app.fleet_job_pay(j public.cleanguys_jobs) returns numeric language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(j.fleet_payout_cad, j.sub_payout_cents / 100.0) $$;
revoke execute on function app.fleet_job_pay(public.cleanguys_jobs) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.fleet_app_row(public.cleanguys_jobs)'::regprocedure, $o$'quoted_amount_cad', j.quoted_amount_cad, 'fleet_payout_cad', j.fleet_payout_cad$o$, $n$'fleet_payout_cad', app.fleet_job_pay(j)$n$);
select pg_temp.patch_fn('app.fleet_app(jsonb)'::regprocedure, $o$'quoted_amount_cad', x.quoted_amount_cad,
                 'final_amount_cad', x.final_amount_cad, 'fleet_payout_cad', x.fleet_payout_cad, 'platform_fee_pct', x.platform_fee_pct, $o$, $n$'fleet_payout_cad', app.fleet_job_pay(x), $n$);

-- 2. For a chat that asked for a person, with a question still open ("thanks, bye" is none): one message to the visitor, one
--    alert to every Admin. The message carries "waiting", so the chat still counts as unanswered
create function app.chat_hold(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare w record; c app.chat_conversation; v_body text; v_min integer := greatest(app.setting_int('chat_hold_minutes', 60), 10); n integer := 0;
begin
  for w in select * from app._agent_chats_waiting() x where x.first_at < p_now - make_interval(mins => v_min) and x.first_at > p_now - interval '1 day'
             and exists (select 1 from app.chat_conversation k where k.id = x.id and k.human_requested_at is not null)
             and exists (select 1 from app.chat_message v where v.conversation_id = x.id and v.sender = 'visitor' and v.at >= x.first_at and not app.message_is_closing(v.body))
             and not exists (select 1 from app.chat_message m where m.conversation_id = x.id and m.at >= x.first_at and m.meta ? 'hold') loop
    select * into c from app.chat_conversation where id = w.id for update;
    v_body := 'Thank you for waiting. Your message is with our team and we have not forgotten it. '
      || case when c.email is not null then 'If you leave this page, the answer comes to your email.' else 'Leave your email or phone number here, so the answer reaches you if you go.' end;
    insert into app.chat_message (conversation_id, sender, body, meta) values (c.id, 'ai',
      case when w.reachable then v_body else 'Nobody answered for ' || v_min || ' minutes. The visitor has left and gave no email.' end,
      jsonb_build_object('waiting', true, 'hold', true) || case when w.reachable then '{}'::jsonb else '{"staff_only": true}'::jsonb end);
    if c.email is not null and coalesce(c.visitor_seen_at, '-infinity') < p_now - interval '45 seconds' then
      perform app.notify('client_chat_reply', c.email, jsonb_build_object('first_name', split_part(coalesce(c.name, ''), ' ', 1), 'hold', true,
        'message', 'Thank you for waiting. Your message is with our team and we have not forgotten it. The answer comes to this address.'), 'chat_hold:' || c.id || ':' || floor(extract(epoch from w.first_at)));
    end if;
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
      select s.id, 'chat_waiting', 'urgent', 'A chat waited over ' || v_min || ' minutes', 'LC-' || c.number || ': nobody has answered yet', '/staff/chat?c=' || c.id, 'chat'
        from app.staff s where s.active and s.suspended_at is null and s.role = 'admin' and not app.is_agent(s.id);
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['messages', 'alerts']); end if;
  return n;
end $$;
revoke execute on function app.chat_hold(timestamptz) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.reply_watch(timestamptz)'::regprocedure, $o$declare r record; n integer := 0;
begin
$o$, $n$declare r record; n integer := 0;
begin
  begin perform app.chat_hold(p_now); exception when others then raise warning 'chats that wait: %', sqlerrm; end;
$n$);

-- 3. Mail that is only true for a while is dropped when that time has passed
create function app.mail_late(o app.notification_outbox) returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$
  select case
    when o.template = 'client_job_reminder' and split_part(o.dedupe_key, ':', 3) ~ '^\d{4}-\d\d-\d\d$' then split_part(o.dedupe_key, ':', 3)::date <= (now() at time zone 'America/Toronto')::date
    when o.template in ('client_job_en_route', 'client_job_started', 'staff_job_not_ready', 'staff_job_late', 'staff_job_here') then o.created_at < now() - interval '2 hours'
    else false end $$;
revoke execute on function app.mail_late(app.notification_outbox) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure, $o$begin
  with due as ($o$, $n$begin
  update app.notification_outbox o set status = 'suppressed', last_error = 'Not sent in time: it would have come too late to be true'
   where o.status = 'queued' and o.send_after <= now() and app.mail_late(o);
  with due as ($n$);
-- the provider refuses and nothing leaves: the reason goes with an empty claim too, because refused mail waits longer each
-- time and the runs between would call themselves good
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure, $o$    'rows', v,
$o$, $n$    'rows', v,
    'refused', (select o.last_error from app.notification_outbox o where o.status = 'queued' and o.last_error is not null
                 and not exists (select 1 from app.notification_outbox s where s.status = 'sent' and s.sent_at > now() - interval '30 minutes') order by o.created_at desc limit 1),
$n$);

-- and when the provider is off, resting or at its cap for the day, the mail is put back: that is written down too
select pg_temp.patch_fn('app.outbox_result(jsonb)'::regprocedure, $o$when r ->> 'status' in ('retry', 'failed') then left(r ->> 'error', 300)$o$, $n$when r ->> 'status' in ('retry', 'failed') or r ->> 'status' = 'held' and r ->> 'error' is not null then left(r ->> 'error', 300)$n$);

-- 4. Alerts that can wait leave in the morning. The urgent notices of the catalogue, and a test the person asked for, ring at once
create function app.push_rest() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_from integer := app.setting_int('push_quiet_from', 22); v_until integer := app.setting_int('push_quiet_until', 8);
  v_at timestamp := greatest(new.send_after, now()) at time zone 'America/Toronto'; v_hour integer := extract(hour from v_at);
begin
  if new.urgent or new.payload ->> 'code' = 'test' or v_from = v_until
     or not (case when v_from > v_until then v_hour >= v_from or v_hour < v_until else v_hour >= v_from and v_hour < v_until end)
     or exists (select 1 from app.notification_catalogue c where c.code = new.payload ->> 'code' and c.urgent) then return new; end if;
  -- what the morning would make untrue does not ring: "Work has started", and "tomorrow" said late in the evening
  if new.payload ->> 'code' = 'client_job_started' or new.payload ->> 'code' = 'client_job_reminder' and v_hour >= v_until then return null; end if;
  new.send_after := (v_at::date + case when v_hour >= v_until then 1 else 0 end + make_interval(hours => v_until)) at time zone 'America/Toronto';
  return new;
end $$;
revoke execute on function app.push_rest() from public, anon, authenticated, service_role;
create trigger push_outbox_rest before insert on app.push_outbox for each row execute function app.push_rest();

-- 5. Money and signing: an agent promises nothing, never tells anyone to hold off, and never says that nobody is here
update app.agent_setting set banned = banned
  || $b$|\m(we|i)(\s+(will|can|have|are going to|are|am)|['’](ll|ve|re|m))?\s+(\w+\s+){0,2}(refund|credit|reimburs)(e|ed|ing)?\s+(you|your|the|it|this|that)\M$b$
  || $b$|\myou(\s+will|['’]ll)?\s+(get|receive|have)\s+(a|the|your)\s+(full\s+|partial\s+)?(refund|credit|money)\M$b$
  || $b$|\m(refund|credit)\s+(is|will be|has been)\s+(on (its|the) way|coming|approved|issued|sent|applied|processed)\M$b$
  || $b$|\m(paus|hold|stopp?|waiv|dropp?|remov)(e|ed|ing)?\s+(the|your|this|that|any|all)\s+(\w+\s+)?(charge|payment|fee|invoice|deposit)s?\M$b$
  || $b$|\m(wait|hold off|hold on)\s+(with\s+|on\s+|before\s+)?(the\s+|your\s+)?(pay|sign|deposit)(ing|ment)?\M$b$
  || $b$|\m(do not|don['’]t|no need to|please wait to)\s+(pay|sign)\M|\m(nobody|no one)\s+(is|will be)\s+(here|there|available|around|working|in)\M$b$
 where banned is not null;
-- 6. A caption opens with the words people search for (the work and the place), and claims no crew at work in a town
select pg_temp.patch_fn('app.social_compose(integer,text,date)'::regprocedure, $o$coalesce(v_svc.name, 'Exterior care') || ', before and after. '$o$, $n$coalesce(v_svc.name, 'Exterior cleaning') || ' in the Greater Toronto Area, before and after. '$n$);
select pg_temp.patch_fn('app.social_compose(integer,text,date)'::regprocedure, $o$'Crews working in ' || coalesce(v_area.name, 'the GTA') || ' this month: windows, gutters, pressure washing and more. Ask$o$, $n$'Exterior cleaning in ' || coalesce(v_area.name, 'the Greater Toronto Area') || ': windows, gutters, pressure washing and more. Ask$n$);
select pg_temp.patch_fn('app.social_compose(integer,text,date)'::regprocedure, $o$'Seasonal tip: ' || to_char(p_month, 'FMMonth') || ' is the time to plan ' || lower(coalesce(v_svc.name, 'outdoor work')) || '. Book$o$, $n$coalesce(v_svc.name, 'Exterior cleaning') || ' in the Greater Toronto Area: ' || to_char(p_month, 'FMMonth') || ' is the time to plan it. Book$n$);
select pg_temp.patch_fn('app.social_compose(integer,text,date)'::regprocedure, $o$'How CleanGuys works: tell$o$, $n$'Window, gutter and exterior cleaning, how it works: tell$n$);
select pg_temp.patch_fn('app.social_compose(integer,text,date)'::regprocedure, $o$'Every crew is insured$o$, $n$'Insured exterior cleaning crews: every crew is insured$n$);
select pg_temp.patch_fn('app.social_compose(integer,text,date)'::regprocedure, $o$'Run an exterior cleaning or landscaping crew in the GTA? Get$o$, $n$'Exterior cleaning and landscaping work for crews in the Greater Toronto Area. Get$n$);
update app.schema_marker set version = 188, applied_at = now();
