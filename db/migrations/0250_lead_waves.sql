-- 0250 A lead goes to sales people in waves, a claim without work runs out, and one person answers at a time. See docs/changes/0250_lead_waves.md.
-- Waves and the end of a claim are off until an Admin switches them on. The "being answered" lock is on: it only stops a second answer.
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

insert into app.settings (key, value, section, label, hint) values
  ('lead_waves_on', 'false', 'leads', 'New leads go out in waves', 'On: a new lead goes to a few sales people first, and to the next few when nobody took it. Until it is their turn the others see it and cannot take it. An Admin can always take it or give it to somebody.'),
  ('lead_wave_size', '1', 'leads', 'People in each wave', 'From 1 to 20. Who waited longest for a first turn goes first.'),
  ('lead_wave_minutes', '5', 'leads', 'Minutes between waves', 'From 1 to 120.'),
  ('lead_claim_minutes', '0', 'leads', 'A taken lead goes back after (minutes)', 'When the person who took a new lead did not call, write, quote or add a note in this time, it is open to everybody again. Counted from 8 am to 8 pm, Toronto time. 0 turns it off, else 10 to 600. It counts for leads taken from then on.'),
  ('lead_answer_minutes', '3', 'leads', 'Hold while somebody writes an answer (minutes)', 'While a person writes to somebody, nobody else can answer or take that conversation. The hold ends this long after the last key. 0 turns it off, else 1 to 30.');
insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('staff_lead_open', 'staff', 'staff', 'A lead is open to you', 'The next wave of a new lead starts, or a lead that was taken is open again.', false);

-- who a lead goes to, and from when
create table app.lead_wave (
  lead_id  uuid not null references app.lead (id) on delete cascade,
  staff_id uuid not null references app.staff (id) on delete cascade,
  wave     integer not null check (wave >= 1),
  opens_at timestamptz not null,
  told_at  timestamptz,
  primary key (lead_id, staff_id)
);
create index lead_wave_staff on app.lead_wave (staff_id, wave, opens_at desc);
create index lead_wave_due on app.lead_wave (opens_at) where told_at is null;
-- who writes an answer right now: a row for each conversation of the person that is answered
create table app.answer_hold (
  conv     text primary key check (length(conv) between 1 and 120),
  staff_id uuid not null references app.staff (id) on delete cascade,
  until    timestamptz not null
);
create index answer_hold_staff on app.answer_hold (staff_id);
alter table app.lead_wave enable row level security;
alter table app.answer_hold enable row level security;
revoke all on app.lead_wave, app.answer_hold from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- the waves
-- a lead that came out of a website chat has somebody talking to it already: no waves
create function app.lead_wave_chat(p_lead uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.chat_conversation where lead_ref = p_lead::text) $$;
-- until when this person waits for their turn, null when they may take it
create function app.lead_wave_opens(p_lead uuid, p_staff uuid) returns timestamptz language sql stable security definer set search_path = app, pg_temp as $$
  select w.opens_at from app.lead_wave w join app.staff s on s.id = w.staff_id
   where w.lead_id = p_lead and w.staff_id = p_staff and w.opens_at > now() and s.role = 'sales' and not s.owner and app.setting_bool('lead_waves_on') and not app.lead_wave_chat(p_lead) $$;
create function app.lead_wave_start(p_lead uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_size integer := least(greatest(app.setting_int('lead_wave_size', 1), 1), 20); v_mins integer := least(greatest(app.setting_int('lead_wave_minutes', 5), 1), 120);
begin
  if not app.setting_bool('lead_waves_on') or exists (select 1 from app.lead_wave where lead_id = p_lead) or app.lead_wave_chat(p_lead)
     or not exists (select 1 from app.lead where id = p_lead and status = 'new' and owner_id is null) then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('app.lead_wave', 0));   -- two leads at once do not go to the same first person
  insert into app.lead_wave (lead_id, staff_id, wave, opens_at, told_at)
  select p_lead, x.id, x.wave, now() + make_interval(mins => (x.wave - 1) * v_mins), case when x.wave = 1 then now() end
    from (select s.id, ((row_number() over (order by (select max(w.opens_at) from app.lead_wave w where w.staff_id = s.id and w.wave = 1) nulls first, s.created_at, s.id) - 1) / v_size + 1)::integer as wave
            from app.staff s where s.role = 'sales' and not s.owner and s.active and s.suspended_at is null and not app.is_agent(s.id)) x
  on conflict do nothing;
end $$;
-- one person hears about one lead
create function app.lead_tell(p_lead uuid, p_staff uuid, p_title text, p_why text, p_dedupe text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_url text := '/staff/leads/' || p_lead;
begin
  if not exists (select 1 from app.alert_mute m where m.staff_id = p_staff and m.code = 'staff_lead_open') then
    perform app.notify('staff_lead_open', (select email from app.staff where id = p_staff), jsonb_build_object('url', v_url, 'title', p_title, 'why', p_why), 'staff_lead_open:' || p_dedupe || ':' || p_staff);
  end if;
  insert into app.alert (staff_id, code, tier, title, url, grp) values (p_staff, 'staff_lead_open', 'urgent', p_title, v_url, 'lead');
  perform app.live_bump(array['alerts']);
end $$;
-- what a lead is called in a notice: never a name or an address
create function app.lead_called(l app.lead) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select s.name from app.service s where s.slug = l.service_slug), 'a new request') || coalesce(' in ' || (select a.name from app.service_area a where a.slug = l.area_slug), '') $$;
-- the alerts about a lead with no owner go to those whose turn it is
do $$ begin
  perform pg_temp.patch_fn('app.notify_staff(text,text[],text,text,jsonb,text,text)'::regprocedure, $o$  n integer := 0;
begin
$o$, $n$  n integer := 0;
  v_lead uuid := case when p_url ~ '^/staff/leads/[0-9a-f-]{36}$' then substr(p_url, 14)::uuid end;
begin
  if v_lead is not null and p_code in ('staff_quote_request_new', 'staff_request_waiting') then perform app.lead_wave_start(v_lead); end if;
$n$);
  perform pg_temp.patch_fn('app.notify_staff(text,text[],text,text,jsonb,text,text)'::regprocedure, $o$  loop
$o$, $n$  loop
    if v_lead is not null and app.lead_wave_opens(v_lead, s.id) is not null then continue; end if;
$n$);
end $$;

-- ---------------------------------------------------------------- a claim
-- minutes of work time: what runs past 8 pm goes on from 8 am
create function app.lead_claim_end(p_from timestamptz, p_minutes integer) returns timestamptz language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare t timestamp := p_from at time zone 'America/Toronto'; e timestamp;
begin
  if t::time >= '20:00' then t := date_trunc('day', t) + interval '1 day 8 hours'; elsif t::time < '08:00' then t := date_trunc('day', t) + interval '8 hours'; end if;
  e := t + make_interval(mins => p_minutes);
  if e > date_trunc('day', t) + interval '20 hours' then e := e + interval '12 hours'; end if;
  return e at time zone 'America/Toronto';
end $$;
-- nobody of us has worked on it: it is new, or only an agent answered. So it stays open to the next wave
create function app.lead_untouched(l app.lead) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select l.merged_into is null and not app._inbox_lead_done(l.id) and (l.status = 'new' or l.status in ('contacted', 'qualified')
    and exists (select 1 from app.status_history h where h.kind = 'lead' and h.subject_id = l.id and app.is_agent(h.staff_id))
    and not exists (select 1 from app.status_history h where h.kind = 'lead' and h.subject_id = l.id and h.staff_id is not null and not app.is_agent(h.staff_id))
    and not exists (select 1 from app.lead_email_sent e where e.lead_id = l.id::text and e.staff_id is not null and not app.is_agent(e.staff_id))) $$;
-- every way a lead gets an owner comes by here: Take it on Leads and in the inbox, an answer, a call result, an Admin
create function app.lead_owner_set() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v_opens timestamptz; v_mins integer := app.setting_int('lead_claim_minutes', 0);
begin
  if new.owner_id is null then new.claim_until := null; return new; end if;
  if old.owner_id is null and new.owner_id = app.actor() then
    v_opens := app.lead_wave_opens(new.id, new.owner_id);
    if v_opens is not null then raise exception 'This lead goes to other people first. It is open to you at %.', to_char(v_opens at time zone 'America/Toronto', 'FMHH12:MI am') using errcode = 'P0001'; end if;
  end if;
  -- an email held for a colleague (0222) gives an owner and is no claim: nobody pressed anything
  if app.actor() is null then new.claim_until := null; return new; end if;
  if new.claimed_at is null or new.claimed_at is not distinct from old.claimed_at then new.claimed_at := now(); end if;
  new.claim_until := case when v_mins > 0 and app.lead_untouched(new) then app.lead_claim_end(now(), least(greatest(v_mins, 10), 600)) end;
  return new;
end $$;
-- Leads and the inbox say the same: who has the lead has its conversation. A new lead that is free again is told to the others
create function app.lead_owner_moved() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v_conv text := 'lead:' || new.id; r record;
begin
  if new.owner_id is not null then
    insert into app.inbox_state as s (conv, assigned_to) values (v_conv, new.owner_id) on conflict (conv) do update set assigned_to = excluded.assigned_to where s.assigned_to is distinct from excluded.assigned_to;
    return null;
  end if;
  update app.inbox_state set assigned_to = null where assigned_to = old.owner_id and conv in (select a.conv from app._inbox_thread(v_conv) a union select v_conv);
  if app.lead_untouched(new) and (app.setting_bool('lead_waves_on') or app.setting_int('lead_claim_minutes', 0) > 0) then
    update app.lead_wave set opens_at = least(opens_at, now()), told_at = coalesce(told_at, now()) where lead_id = new.id;
    for r in select s.id from app.staff s where s.role = 'sales' and s.active and s.suspended_at is null and not app.is_agent(s.id) and s.id <> old.owner_id loop
      perform app.lead_tell(new.id, r.id, 'Open again: ' || app.lead_called(new), 'It was with a colleague and is open again.', new.id || ':' || extract(epoch from now())::bigint);
    end loop;
  end if;
  return null;
end $$;
-- the minute job: the next wave, then claims that ran out
create function app.lead_waves_tick(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; l app.lead; v_who uuid; n integer := 0;
begin
  for r in select w.lead_id, w.staff_id, x as lead, w.wave from app.lead_wave w join app.lead x on x.id = w.lead_id where w.told_at is null and w.opens_at <= p_now order by w.opens_at limit 200 for update of w skip locked loop
    update app.lead_wave set told_at = p_now where lead_id = r.lead_id and staff_id = r.staff_id;
    l := r.lead;
    if app.setting_bool('lead_waves_on') and l.owner_id is null and app.lead_untouched(l) and not app.lead_wave_chat(l.id)
       and exists (select 1 from app.staff s where s.id = r.staff_id and s.active and s.suspended_at is null) then
      perform app.lead_tell(l.id, r.staff_id, 'Your turn: ' || app.lead_called(l), 'Nobody has taken it yet, so it is open to you now.', l.id || ':wave'); n := n + 1;
    end if;
  end loop;
  if app.setting_int('lead_claim_minutes', 0) > 0 then
    for l in select x.* from app.lead x where x.claim_until <= p_now and x.owner_id is not null for update skip locked loop
      if not app.lead_claim_idle(l) then update app.lead set claim_until = null where id = l.id; continue; end if;
      v_who := l.owner_id;
      update app.lead set owner_id = null, claimed_at = null, updated_at = now() where id = l.id;
      perform app.lead_say(l.id, 'Nobody called or wrote in time, so this lead is open again. It was with ' || (select name from app.staff where id = v_who) || '.');
      if exists (select 1 from app.staff where id = v_who and active and suspended_at is null) then
        perform app.lead_tell(l.id, v_who, 'Your time ran out: ' || app.lead_called(l), 'You took it and did not call or write in time, so it is open to everybody again. You can take it again.', l.id || ':' || extract(epoch from now())::bigint);
      end if;
      insert into app.audit_log (actor, action, subject, detail) values ('system', 'lead.claim_ended', l.id::text, jsonb_build_object('was', v_who));
      n := n + 1;
    end loop;
  end if;
  delete from app.answer_hold where until < p_now;
  return n;
end $$;
select pg_temp.patch_fn('app.job_request_waiting()'::regprocedure, $o$  return n;$o$, $n$  return n + app.lead_waves_tick();$n$);

-- ---------------------------------------------------------------- being answered
-- the first name of somebody else who writes an answer there now
create function app.answer_busy(p_staff uuid, p_convs text[]) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select split_part(s.name, ' ', 1) from app.answer_hold h join app.staff s on s.id = h.staff_id
   where h.conv = any (p_convs) and h.staff_id is distinct from p_staff and h.until > now() and app.setting_int('lead_answer_minutes', 3) > 0 order by h.until desc limit 1 $$;
create function app.answer_check(p_staff uuid, p_convs text[]) returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text := app.answer_busy(p_staff, p_convs);
begin
  if v is not null then raise exception '% is answering this person now. Look at the conversation again in a few minutes.', v using errcode = 'P0001'; end if;
end $$;
-- p: c the conversation, do: hold (somebody types), drop (they stopped) or look. Gives who answers, when it is somebody else
create function app.answering(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_convs text[]; v_busy text; v_mins integer := least(app.setting_int('lead_answer_minutes', 3), 30);
begin
  if p_staff is null or app._inbox_agent(p_staff) then raise exception 'The inbox is for people.' using errcode = '42501'; end if;
  select array_agg(distinct a.conv) into v_convs from app._inbox_thread(p ->> 'c') a
   where app._inbox_sees(p_staff, case when app._inbox_is_person(a.key) then a.key end, a.sees);
  if v_convs is null or v_mins <= 0 then return jsonb_build_object('by', null); end if;
  if p ->> 'do' = 'drop' then delete from app.answer_hold where staff_id = p_staff and conv = any (v_convs);
  elsif p ->> 'do' = 'hold' then
    perform pg_advisory_xact_lock(hashtextextended('app.answer_hold', 0));
    v_busy := app.answer_busy(p_staff, v_convs);
    if v_busy is null then
      insert into app.answer_hold (conv, staff_id, until) select c, p_staff, now() + make_interval(mins => v_mins) from unnest(v_convs) c
        on conflict (conv) do update set staff_id = excluded.staff_id, until = excluded.until;
      perform app.live_bump(array['messages']);
    end if;
  end if;
  return jsonb_build_object('by', app.answer_busy(p_staff, v_convs));
end $$;
do $$ begin
  -- an answer, and taking it
  perform pg_temp.patch_fn('app.inbox_do(uuid,jsonb)'::regprocedure, $o$  insert into app.inbox_state (conv) select unnest(v_convs) on conflict do nothing;
  case v_do$o$, $n$  if v_do in ('take', 'reply') then perform app.answer_check(p_staff, v_convs); end if;
  insert into app.inbox_state (conv) select unnest(v_convs) on conflict do nothing;
  case v_do$n$);
  perform pg_temp.patch_fn('app.lead_claim(jsonb)'::regprocedure, $o$begin
  update app.lead$o$, $n$begin
  perform app.answer_check(app.actor(), array['lead:' || (p ->> 'id')]);
  update app.lead$n$);
  -- pressing it again does not start the time again
  perform pg_temp.patch_fn('app.lead_claim(jsonb)'::regprocedure, 'claimed_at = now()', 'claimed_at = case when owner_id is null then now() else claimed_at end');
  perform pg_temp.patch_fn('app.lead_email_send(uuid,jsonb)'::regprocedure, $o$  if v_to is null then raise exception 'This lead left no email address.'$o$, $n$  perform app.answer_check(p_staff, array[app._inbox_sent_conv(v_id)]);
  if v_to is null then raise exception 'This lead left no email address.'$n$);
  -- the answer went out: the hold ends
  perform pg_temp.patch_fn('app._inbox_after(uuid,text,text)'::regprocedure, $o$  delete from app.inbox_wait where key = v_key;$o$, $n$  delete from app.answer_hold where staff_id = p_staff and conv = any (v_convs);
  delete from app.inbox_wait where key = v_key;$n$);
  -- what the lead page says
  perform pg_temp.patch_fn('app.lead_get(jsonb)'::regprocedure, $o$    'hot',$o$, $n$    'waves', (select jsonb_agg(jsonb_build_object('name', s.name, 'wave', w.wave, 'opens_at', w.opens_at) order by w.wave, s.name) from app.lead_wave w join app.staff s on s.id = w.staff_id where w.lead_id = l.id and l.owner_id is null and app.lead_untouched(l) and app.setting_bool('lead_waves_on')),
    'answering', app.answer_busy(app.actor(), array['lead:' || l.id]),
    'hot',$n$);
  perform pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:lead_status' then$o$, $new$    when 'staff_do:answering' then perform app.require_role('sales', 'dispatch'); return app.answering(p_staff, p);
    when 'staff_do:lead_status' then$new$);
  -- a look every few seconds is no line in the log
  perform pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$not in ('inbox_do', 'mail_customer', $o$, $new$not in ('inbox_do', 'mail_customer', 'answering', $new$);
end $$;

-- ---------------------------------------------------------------- what goes out by itself waits for the person who writes
do $$ begin
  -- the text to a lead who left only a phone number (0242)
  perform pg_temp.patch_fn('app.lead_text_go(jsonb,timestamptz)'::regprocedure, $o$  select * into n from app.lead_text_next(p_now) x where x.lead_id = l.id;$o$, $n$  if app.answer_busy(null, array['lead:' || l.id]) is not null then return jsonb_build_object('sent', false, 'why', 'held'); end if;
  select * into n from app.lead_text_next(p_now) x where x.lead_id = l.id;$n$);
  -- an agent: it does not begin, and an answer it was writing is refused
  perform pg_temp.patch_fn('app.agent_op(text,text,jsonb)'::regprocedure, $o$where role = r.role and status = 'queued'
$o$, $n$where role = r.role and status = 'queued' and app.answer_busy(null, array[split_part(source_ref, '@', 1)]) is null
$n$);
  perform pg_temp.patch_fn('app._agent_own(uuid,text,jsonb)'::regprocedure, $o$  elsif p_name = 'lead_reply' then
$o$, $n$  elsif p_name = 'lead_reply' then
    perform app.answer_check(p_staff, array['lead:' || v_id]);
$n$);
  -- its fixed first answer goes when the hold is over and nobody answered: the sweep of every minute tries it again
  perform pg_temp.patch_fn('app._agent_hold(app.agent_item)'::regprocedure, $o$  select * into h from app._agent_hold_call(p_item);$o$, $n$  if app.answer_busy(null, array[v_conv]) is not null then
    insert into app.agent_call (item_id, tool, hash, state, answer) values (p_item.id, 'holding', md5('holding'), 'refused', 'A person is writing to them.');
    return false;
  end if;
  select * into h from app._agent_hold_call(p_item);$n$);
  perform pg_temp.patch_fn('app._agent_sweep(timestamptz)'::regprocedure, $o$  perform app._agent_follow_watch(p_now);$o$, $n$  for w in select c.id, i as item from app.agent_call c join app.agent_item i on i.id = c.item_id where c.tool = 'holding' and c.state = 'refused' and c.answer = 'A person is writing to them.' and c.at > p_now - interval '1 day'
              and i.status in ('handed_back', 'failed') and app.answer_busy(null, array[split_part(i.source_ref, '@', 1)]) is null order by c.id limit 50 loop
    update app.agent_call set answer = 'A person was writing to them.' where id = w.id;
    if app._agent_hold(w.item) then
      update app.agent_item set outcome = left(coalesce(outcome, ''), 3800) || ' They were told that we have the message and that a person replies.' where id = (w.item).id;
    end if;
  end loop;
  perform app._agent_follow_watch(p_now);$n$);
end $$;

-- ---------------------------------------------------------------- what locks the leads comes last
alter table app.lead add column claim_until timestamptz;
create index lead_claim_until on app.lead (claim_until) where claim_until is not null;
-- nothing was done since it was taken: no contact, call, note, quote or date to call again, and no chat that runs
create function app.lead_claim_idle(l app.lead) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select l.owner_id is not null and l.claim_until is not null and app.lead_untouched(l) and l.follow_up_at is null and coalesce(l.last_contact_at, '-infinity') < coalesce(l.claimed_at, l.created_at)
    and not exists (select 1 from app.lead_note n where n.lead_id = l.id and n.staff_id = l.owner_id and n.at >= l.claimed_at)
    and not exists (select 1 from app.quote_request r join public.cleanguys_quotes q on q.quote_request_id = r.id where r.lead_id = l.id)
    and not exists (select 1 from app.phone_thread t join app.phone_call c on c.thread_id = t.id where t.phone = l.phone and c.started_at >= l.claimed_at and (c.direction = 'out' or not c.missed))
    and not exists (select 1 from app.chat_conversation c where c.lead_ref = l.id::text and c.status = 'human') $$;
create trigger lead_owner_set before update of owner_id on app.lead for each row when (new.owner_id is distinct from old.owner_id) execute function app.lead_owner_set();
create trigger lead_owner_moved after update of owner_id on app.lead for each row when (new.owner_id is distinct from old.owner_id) execute function app.lead_owner_moved();
-- what the lists say
select pg_temp.patch_fn('app.lead_row(app.lead)'::regprocedure, $o$'follow_up_at', l.follow_up_at,$o$, $n$'follow_up_at', l.follow_up_at, 'claim_until', case when l.claim_until is not null and app.lead_claim_idle(l) then l.claim_until end,
    'opens_at', case when l.owner_id is null then app.lead_wave_opens(l.id, app.actor()) end,$n$);
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('lead_wave_chat', 'lead_wave_opens', 'lead_wave_start', 'lead_tell', 'lead_called', 'lead_claim_end', 'lead_claim_idle', 'lead_untouched', 'lead_owner_set', 'lead_owner_moved', 'lead_waves_tick', 'answer_busy', 'answer_check', 'answering') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
update app.schema_marker set version = 250, applied_at = now();
