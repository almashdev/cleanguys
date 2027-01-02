-- 0242_lead_texts A lead who left only a phone number is followed up by text, up to four times by day, off until an Admin turns it on (platform REQ-145). See docs/changes/2027-01-02-0242_lead_texts.md.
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

insert into app.settings (key, value, section, label, hint, is_public) values
  ('lead_text_on', 'false', 'leads', 'Text a lead who left only a phone number', 'Up to four texts over the first days, by day, on the shared line. They stop when the person answers, calls or texts STOP, when a colleague takes or contacts the lead, and when it closes. Only leads from the last day start.', false),
  ('lead_text_first_minutes', '60', 'leads', 'First text after (minutes)', 'Time for a colleague to call first.', false),
  ('lead_text_days', '[1, 3, 7]', 'leads', 'Next texts, days after the first', 'For the second, third and fourth text.', false),
  ('lead_text_from_hour', '9', 'leads', 'Texts to leads from (hour)', 'Toronto time.', false),
  ('lead_text_until_hour', '20', 'leads', 'Texts to leads until (hour)', '20 means none goes at 8 p.m. or later.', false),
  ('lead_text_words_1', to_jsonb('Hi {name}, thank you for asking about {service}. Answer here with your address and what you need, and we get your quote ready.'::text), 'leads', 'First text', '{name} and {service} are filled in. Our name and how to stop are added at the end. Empty: no text from here on.', false),
  ('lead_text_words_2', to_jsonb('Hi {name}, we are happy to help with {service}. Which day suits you? You can answer here.'::text), 'leads', 'Second text', 'Empty: no text from here on.', false),
  ('lead_text_words_3', to_jsonb('Hi {name}, do you still need {service}? The quote is free. Answer here, or ask for it at {link}'::text), 'leads', 'Third text', '{link} is our quote form. Empty: no text from here on.', false),
  ('lead_text_words_4', to_jsonb('Hi {name}, this is our last text about {service}. If you need us later, answer here any time.'::text), 'leads', 'Fourth and last text', 'Empty: the third text is the last.', false)
on conflict (key) do nothing;

-- one row a lead that is or was followed up by text, one row a text
create table app.lead_text (
  lead_id    uuid primary key references app.lead (id) on delete cascade,
  started_at timestamptz not null,
  ended_at   timestamptz,
  ended_why  text check (ended_why in ('answered', 'done', 'taken', 'stop', 'failed', 'late')),
  check ((ended_at is null) = (ended_why is null))
);
create table app.lead_text_step (
  lead_id uuid not null references app.lead_text (lead_id) on delete cascade,
  step    integer not null check (step between 1 and 4),
  try     integer not null check (try between 1 and 3),
  text_id uuid not null references app.text_outbox (id) on delete cascade,
  at      timestamptz not null,
  primary key (lead_id, step, try)
);
create index lead_text_step_text on app.lead_text_step (text_id);
alter table app.lead_text enable row level security;
alter table app.lead_text_step enable row level security;

create function app.lead_text_words(p_step integer) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select nullif(btrim(app.setting_text('lead_text_words_' || p_step, '')), '') $$;
-- how many texts there are: up to the first empty one, and no more than there are days for
create function app.lead_text_steps() returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select least((select coalesce(min(n) - 1, 4) from generate_series(1, 4) n where app.lead_text_words(n) is null),
    1 + coalesce((select jsonb_array_length(s.value) from app.settings s where s.key = 'lead_text_days' and jsonb_typeof(s.value) = 'array'), 0))::integer $$;

-- why no text may go to this lead now; null when one may
create function app.lead_text_no(l app.lead) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case
    when l.status not in ('new', 'contacted', 'qualified') or l.merged_into is not null or nullif(btrim(l.email), '') is not null or app._inbox_lead_done(l.id)
      or exists (select 1 from public.cleanguys_customers c join public.cleanguys_jobs j on j.customer_id = c.id or lower(j.customer_email) = lower(c.email) where app.text_stop_key(c.phone) = app.text_stop_key(l.phone) and j.status <> 'cancelled' and j.created_at > l.created_at) then 'done'
    when l.owner_id is not null or l.last_contact_at is not null or exists (select 1 from app.chat_conversation c where app.text_stop_key(c.phone) = app.text_stop_key(l.phone) and c.last_visitor_at > l.created_at) then 'taken'
    when exists (select 1 from app.text_stop s where s.phone_key = app.text_stop_key(l.phone)) or exists (select 1 from app.phone_thread t where t.phone = app.phone_e164(l.phone) and t.marketing_opt_out) then 'stop'
    when exists (select 1 from app.phone_thread t join app.phone_message m on m.thread_id = t.id where t.phone = app.phone_e164(l.phone) and m.direction = 'in' and m.at > l.created_at)
      or exists (select 1 from app.phone_thread t join app.phone_call c on c.thread_id = t.id where t.phone = app.phone_e164(l.phone) and c.direction = 'in' and c.started_at > l.created_at) then 'answered' end $$;

-- leads with a phone number and nothing else, each with its next text and when that is due. A lead starts on its first day or not at
-- all: turning this on writes to nobody from before
create function app.lead_text_next(p_now timestamptz default now()) returns table (lead_id uuid, phone text, created_at timestamptz, step integer, try integer, due_at timestamptz, first_at timestamptz)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with one as (select distinct on (app.phone_e164(l.phone)) l.* from app.lead l where l.phone is not null and app.phone_e164(l.phone) is not null and l.created_at > p_now - interval '30 days' and l.status <> 'spam'
      and coalesce(l.form, '') not in ('game', 'unfinished') and l.source <> 'unfinished_form' order by app.phone_e164(l.phone), l.created_at desc, l.id),
  did as (select s.lead_id, s.step, count(*)::integer as tries, bool_or(t.status in ('queued', 'sent')) as went, max(s.at) as at from app.lead_text_step s join app.text_outbox t on t.id = s.text_id group by s.lead_id, s.step),
  at as (select o.id, app.phone_e164(o.phone) as phone, o.created_at, x.started_at,
      coalesce((select max(d.step) from did d where d.lead_id = o.id and d.went), 0) + 1 as step from one o left join app.lead_text x on x.lead_id = o.id
      where x.ended_at is null and (x.lead_id is not null or o.created_at > p_now - interval '1 day') and nullif(btrim(o.email), '') is null)
  select a.id, a.phone, a.created_at, a.step, coalesce(d.tries, 0) + 1,
      greatest(case when a.step = 1 then a.created_at + make_interval(mins => greatest(app.setting_int('lead_text_first_minutes', 60), 0))
        else a.started_at + make_interval(days => (select (s.value ->> (a.step - 2))::integer from app.settings s where s.key = 'lead_text_days')) end, d.at + interval '3 hours'), a.started_at
    from at a left join did d on d.lead_id = a.id and d.step = a.step where a.step <= app.lead_text_steps() $$;

create function app.lead_text_name(l app.lead) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select coalesce(nullif(btrim(l.name), ''), 'the lead with no name') $$;
create function app.lead_text_end(p_lead uuid, p_why text, p_now timestamptz) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare l app.lead;
begin
  insert into app.lead_text as x (lead_id, started_at, ended_at, ended_why) values (p_lead, p_now, p_now, p_why) on conflict (lead_id) do update set ended_at = excluded.ended_at, ended_why = excluded.ended_why where x.ended_at is null;
  if not found then return; end if;
  update app.text_outbox t set status = 'dropped', outcome = 'Dropped: the follow-up ended first' from app.lead_text_step s where s.lead_id = p_lead and t.id = s.text_id and t.status = 'queued';
  select * into l from app.lead where id = p_lead;
  if p_why in ('done', 'taken', 'stop') then update app.todo set done_at = now(), closed_by = 'rule' where source = 'lead_text:' || p_lead and done_at is null; return; end if;
  -- a person must act: they answered on the shared line, or the texts do not reach them
  update app.todo set done_at = now(), closed_by = 'rule' where source = 'lead_text:' || p_lead and done_at is null;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, lead_id, url) values (
    left(case p_why when 'answered' then 'Answer ' else 'Call ' end || app.lead_text_name(l) || case p_why when 'answered' then ': they wrote or called back' when 'failed' then ': our text does not reach them' else ': their next text did not go' end, 200),
    case p_why when 'answered' then 'They answered our follow-up on the shared line. Open the conversation there and take the lead.'
      when 'failed' then 'The shared line could not send the text. It may be a landline. They left no email address.'
      else 'The next follow-up text was two days late, so it is not sent any more. They left no email address.' end,
    1, 'lead_text:' || p_lead, 'lead_followup', 'sales', now() + interval '1 hour', (p_now at time zone 'America/Toronto')::date, p_lead, '/staff/leads/' || p_lead);
  perform app.live_bump(array['todos', 'leads']);
end $$;

-- what the minute tick has to send. It asks the shared line about each number first: whether the person answered stands only there
create function app.lead_texts_due(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r record; l app.lead; v_no text; v jsonb;
begin
  -- an ended reason counts at any hour and also while the switch is off; nothing new starts then
  for r in select x.lead_id from app.lead_text x where x.ended_at is null loop
    select * into l from app.lead where id = r.lead_id;
    v_no := app.lead_text_no(l);
    if v_no is not null then perform app.lead_text_end(r.lead_id, v_no, p_now); end if;
  end loop;
  if not app.setting_bool('lead_text_on', false) then return '[]'; end if;
  perform app.lead_text_watch(p_now);
  if extract(hour from p_now at time zone 'America/Toronto') not between app.setting_int('lead_text_from_hour', 9) and app.setting_int('lead_text_until_hour', 20) - 1
     or not app.setting_bool('texts_urgent_on', true) or not app.text_stops_known() or (select s.paused_at is not null from app.text_line_state s where s.id) then return '[]'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('lead_id', n.lead_id, 'phone', n.phone, 'step', n.step, 'since', n.created_at, 'first_at', n.first_at,
      -- what this site texted by itself: any other text from us on the line was written by a colleague
      'ours', (select coalesce(jsonb_agg(jsonb_build_object('body', o.body, 'at', coalesce(o.sent_at, o.created_at)) order by o.created_at), '[]') from app.text_outbox o where o.to_phone = n.phone and o.sent_by is null)) order by n.due_at), '[]') into v
    from (select x.* from app.lead_text_next(p_now) x join app.lead y on y.id = x.lead_id where x.due_at <= p_now and x.try <= 3 and app.lead_text_no(y) is null order by x.due_at limit 20) n;
  return v;
end $$;

-- one text, after the shared line said what it knows. heard: them, they wrote or called since they asked; us, a
-- colleague spoke to them from there. seen: our earlier text stands in
-- the conversation there, so an answer would have been seen too. Without that no second text goes
create function app.lead_text_go(p jsonb, p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare l app.lead; n record; v_body text; v_name text; v_id uuid; v_no text;
begin
  select * into l from app.lead where id = (p ->> 'lead_id')::uuid for update;
  if l.id is null or not app.setting_bool('lead_text_on', false) then return jsonb_build_object('sent', false); end if;
  v_no := coalesce(case p ->> 'heard' when 'them' then 'answered' when 'us' then 'taken' end, app.lead_text_no(l));
  if v_no is not null then perform app.lead_text_end(l.id, v_no, p_now); return jsonb_build_object('sent', false, 'why', v_no); end if;
  select * into n from app.lead_text_next(p_now) x where x.lead_id = l.id;
  if n.lead_id is null or n.step is distinct from (p ->> 'step')::integer or n.due_at > p_now or n.try > 3 then return jsonb_build_object('sent', false, 'why', 'not due'); end if;
  if n.step > 1 and not coalesce((p ->> 'seen')::boolean, false) then return jsonb_build_object('sent', false, 'why', 'unseen'); end if;
  v_name := substring(app.first_name(l.name) from '^[[:alpha:]''-]{2,20}$');
  v_body := replace(app.lead_text_words(n.step), 'Hi {name},', case when v_name is null then 'Hi,' else 'Hi ' || v_name || ',' end);
  v_body := replace(replace(replace(v_body, '{name}', coalesce(v_name, 'there')), '{service}', coalesce((select lower(s.name) from app.service s where s.slug = l.service_slug), 'your property')), '{link}', app.setting_text('site_origin') || '/quote');
  insert into app.lead_text (lead_id, started_at) values (l.id, p_now) on conflict (lead_id) do nothing;
  insert into app.text_outbox (to_phone, thread_id, body) values (n.phone, app.phone_thread_for(n.phone), left(v_body, 480)) returning id into v_id;
  insert into app.lead_text_step (lead_id, step, try, text_id, at) values (l.id, n.step, n.try, v_id, p_now);
  update app.todo set done_at = now(), closed_by = 'rule' where source = 'lead_text:' || l.id and done_at is null;
  return jsonb_build_object('sent', true);
end $$;

-- late is seen: a day over its time one To do for that lead, after two days or three tries the follow-up ends with a call to make
create function app.lead_text_watch(p_now timestamptz) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r record; l app.lead;
begin
  for r in select * from app.lead_text_next(p_now) x where x.due_at < p_now - interval '1 day' or x.try > 3 loop
    select * into l from app.lead where id = r.lead_id;
    continue when app.lead_text_no(l) is not null;
    if r.try > 3 then perform app.lead_text_end(r.lead_id, 'failed', p_now);
    elsif r.due_at < p_now - interval '2 days' then perform app.lead_text_end(r.lead_id, 'late', p_now);
    elsif not exists (select 1 from app.todo t where t.source = 'lead_text:' || r.lead_id and t.done_at is null) then
      insert into app.todo (title, detail, priority, source, kind, role, due_at, due, lead_id, url) values (left('Call ' || app.lead_text_name(l) || ': their next text is late', 200),
        'Text ' || r.step || ' should have gone a day ago. The shared line may be down, out of credits, or not show their conversation. They left no email address.', 2, 'lead_text:' || r.lead_id, 'lead_followup', 'sales', now() + interval '4 hours', (p_now at time zone 'America/Toronto')::date, r.lead_id, '/staff/leads/' || r.lead_id);
      perform app.live_bump(array['todos']);
    end if;
  end loop;
end $$;

-- what staff read on the lead
create function app.lead_text_says(p_lead uuid) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case
      when x.ended_why is not null then case when n.sent > 0 then n.sent || case when n.sent = 1 then ' text' else ' texts' end || ' sent by itself. ' else '' end || case x.ended_why when 'answered' then 'They answered: no more texts go by themselves.' when 'taken' then 'A colleague has it: no more texts go by themselves.'
        when 'stop' then 'They texted STOP: call them instead.' when 'failed' then 'The texts do not reach this number: call them.' when 'late' then 'The next text was too late, so it was not sent: call them.' else 'The follow-up by text has ended.' end
      when n.sent >= app.lead_text_steps() then 'All ' || n.sent || ' follow-up texts are sent and there is no answer yet.'
      else 'Follow-up by text: ' || n.sent || ' of ' || app.lead_text_steps() || ' sent.' || case when app.setting_bool('lead_text_on', false) then coalesce(' Next: ' || to_char(d.due_at at time zone 'America/Toronto', 'FMDay, FMMonth FMDD') || ', by day.', '') || ' Take this lead to stop them.' else ' It is switched off in Settings.' end end
    from app.lead_text x cross join lateral (select count(distinct s.step) as sent from app.lead_text_step s join app.text_outbox t on t.id = s.text_id where s.lead_id = x.lead_id and t.status in ('queued', 'sent')) n
    left join lateral (select y.due_at from app.lead_text_next() y where y.lead_id = x.lead_id) d on true where x.lead_id = p_lead $$;
select pg_temp.patch_fn('app.lead_get(jsonb)'::regprocedure, $o$  select app.lead_row(l) || jsonb_build_object($o$, $n$  select app.lead_row(l) || jsonb_build_object('text_follow', app.lead_text_says(l.id),$n$);

-- the hub files a conversation under the business that knows the number. It knows our clients; while these texts are on it also knows a
-- lead who left only a phone number, or it could not tell us that they answered
select pg_temp.patch_fn('app.api_customers_changes(jsonb)'::regprocedure, $o$from (select * from public.cleanguys_customers c
$o$, $n$from (select * from (select c.id, 'client' as kind, c.name, c.email, c.auth_user_id, c.phone, c.created_at from public.cleanguys_customers c
             union all select l.id, 'lead', l.name, null, null, l.phone, l.created_at from app.lead l where app.setting_bool('lead_text_on', false) and l.phone is not null and nullif(btrim(l.email), '') is null and l.merged_into is null
               and l.status <> 'spam' and coalesce(l.form, '') not in ('game', 'unfinished') and l.created_at > now() - interval '30 days') c
$n$);
select pg_temp.patch_fn('app.api_customers_changes(jsonb)'::regprocedure, $o$'kind', 'client'$o$, $n$'kind', c.kind$n$);

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_lead_follow' then$old$, $new$    when 'lead_texts_due' then return app.lead_texts_due();
    when 'lead_text_go' then return app.lead_text_go(p);
    when 'job_lead_follow' then$new$);

do $$ declare f record; begin
  for f in select oid::regprocedure as sig from pg_proc where pronamespace = 'app'::regnamespace and proname like 'lead\_text%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig); end loop;
end $$;

update app.schema_marker set version = 242, applied_at = now();
