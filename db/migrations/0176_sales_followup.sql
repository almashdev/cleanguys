-- 0176 A form left unfinished is a lead, and the result of a call in one tap (almash REQ-112). See docs/changes/2026-12-26-0176_sales_followup.md.
-- locks-ok: the locks last milliseconds: new columns without a rewrite, and one new row of legal text.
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

-- ---------------------------------------------------------------- a form left unfinished
alter table app.lead add column follow_up_at timestamptz;
create index lead_follow_up on app.lead (follow_up_at) where follow_up_at is not null;
create table app.lead_capture (
  id         uuid primary key default gen_random_uuid(),
  browser    uuid not null,
  form       text not null check (form ~ '^[a-z][a-z0-9_]{1,39}$'),
  about      text check (length(about) <= 200),
  name       text check (length(name) <= 80),
  email      text check (email ~ '^[^@[:space:]]+@[^@[:space:]]+$' and length(email) <= 254),
  phone      text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  visitor    text,                             -- the daily key of an address, for the limits only
  lead_id    uuid references app.lead (id) on delete cascade,
  made       boolean not null default false,   -- this row made that lead; another browser's contact only joined it
  retired    boolean not null default false,   -- closed because another person used the form or the lead was over: never sent
  created_at timestamptz not null default now(),
  typed_at   timestamptz not null default now(),
  sent_at    timestamptz,
  check (email is not null or phone is not null)
);
create unique index lead_capture_open on app.lead_capture (browser, form) where sent_at is null;
create index lead_capture_waiting on app.lead_capture (typed_at) where sent_at is null;
create index lead_capture_lead on app.lead_capture (lead_id);
alter table app.lead_capture enable row level security;
revoke all on app.lead_capture from public, anon, authenticated;

-- what staff read as the name of a form
create function app.lead_form_name(p_form text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case p_form when 'quote' then 'quote form' when 'contact' then 'contact form' else 'form' end $$;
create function app.lead_say(p_lead uuid, p_text text) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  insert into app.lead_note (lead_id, body) values (p_lead, left(p_text, 2000));
  perform app.live_bump(array['leads']);
end $$;
-- the one follow-up To do of a lead; no title closes it. The title may name the person, so it goes when the lead goes
create function app.lead_todo(p_lead uuid, p_title text) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.todo set done_at = now() where source = 'lead_again:' || p_lead and done_at is null;
  if not exists (select 1 from app.lead where id = p_lead) then delete from app.todo where source = 'lead_again:' || p_lead; return; end if;
  if p_title is not null then insert into app.todo (title, kind, role, url, lead_id, source, priority) values (p_title, 'lead_again', 'sales', '/staff/leads/' || p_lead, p_lead, 'lead_again:' || p_lead, 2); end if;
end $$;
-- did this person write to us since, in any way?
create function app.lead_sent_since(p_email text, p_phone text, p_since timestamptz) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from app.lead l where l.source <> 'unfinished_form' and l.form <> 'game' and l.created_at >= p_since and (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10)))) $$;
-- somebody who told us to stop writing is never a lead of ours for an unsent form
create function app.lead_quiet(p_email text, p_phone text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app._agent_opted_out(p_email) $$;
-- the open lead of this person gets a line; else a new lead, which staff see at once and which opens a To do after half an hour
create function app.lead_open(p app.lead_capture) returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v uuid; p_email text := p.email; p_phone text := p.phone;
begin
  select l.id into v from app.lead l where l.status in ('new', 'contacted', 'qualified', 'quoted') and l.form <> 'game' and (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10))) order by l.created_at desc limit 1;
  if v is not null then
    perform app.lead_say(v, 'Began the ' || app.lead_form_name(p.form) || ' and did not send it.');
    return v;
  end if;
  insert into app.lead (name, email, phone, source, path, form, brand_id, waiting_alert_at, next_step, follow_up_at)
  values (p.name, p.email, p.phone, 'unfinished_form', p.about, 'unfinished', 'cleanguys', now(), 'Contact them once and offer to finish the form', now() + interval '30 minutes') returning id into v;
  perform app.lead_say(v, 'Left a contact in the ' || app.lead_form_name(p.form) || coalesce(' on ' || p.about, '') || ' and did not send it.');
  return v;
end $$;
-- they sent it after all, or wrote another way: the unfinished lead goes into the newer one, unless somebody works on it already
create function app.lead_form_sent(p_lead uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o app.lead; v_into uuid; p_email text; p_phone text;
begin
  select * into o from app.lead where id = p_lead for update;
  if o.source is distinct from 'unfinished_form' then return; end if;
  p_email := o.email; p_phone := o.phone;
  select l.id into v_into from app.lead l where l.id <> o.id and l.source <> 'unfinished_form' and l.form <> 'game' and l.status in ('new', 'contacted', 'qualified', 'quoted') and (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10))) order by l.created_at desc limit 1;
  perform app.lead_say(o.id, 'They wrote to us after all.');
  if o.status <> 'new' or o.last_contact_at is not null then return; end if;
  update app.lead set duplicate_of = null where id = v_into and duplicate_of = o.id;
  update app.lead set status = 'lost', merged_into = v_into, duplicate_of = v_into, updated_at = now() where id = o.id;
  perform app.lead_todo(o.id, null);
end $$;

-- what a person left in a form, as soon as they leave the field. One open row for each browser and form.
create function app.lead_typed(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_browser uuid := (p ->> 'browser')::uuid; c app.lead_capture; o app.lead_capture; v_other boolean := false; v_over boolean := false; v_saved boolean := false;
  v_name text := left(nullif(p ->> 'name', ''), 80); v_email text := lower(nullif(p ->> 'email', '')); v_phone text := nullif(p ->> 'phone', '');
begin
  if app.setting_int('unfinished_forms_on', 1) <> 1 then return jsonb_build_object('ok', false); end if;
  if v_email !~ '^[ -~]+$' then v_email := null; end if;   -- an address no mail server of ours can use
  if v_email is null and v_phone is null then return jsonb_build_object('ok', false); end if;
  -- another email, or another phone with no email that matches: another person, whose contact never mixes with the one before.
  -- The first one's row stands with its lead. A lead that is over is not opened again either: a new row starts.
  select * into o from app.lead_capture where browser = v_browser and form = p ->> 'form' and sent_at is null for update;
  if o.id is not null then
    v_other := case when v_email is not null and o.email is not null then v_email <> o.email else coalesce(v_phone <> o.phone, false) end;
    v_over := exists (select 1 from app.lead l where l.id = o.lead_id and l.status not in ('new', 'contacted', 'qualified', 'quoted'));
    if o.lead_id is not null and (v_other or v_over) then update app.lead_capture set sent_at = now(), retired = true where id = o.id; o := null; v_other := false; end if;
  end if;
  -- a new row: at most ten a day from one address and 300 a day in all, so nobody fills the list of leads
  if o.id is null and not ((nullif(p ->> 'visitor', '') is null or app.rate_check('lead_new:' || (p ->> 'visitor'), 10, '1 day')) and app.rate_check('lead_new', 300, '1 day')) then
    return jsonb_build_object('ok', false);
  end if;
  insert into app.lead_capture as t (browser, form, about, name, email, phone, visitor) values (v_browser, p ->> 'form', left(p ->> 'about', 200), v_name, v_email, v_phone, p ->> 'visitor')
  on conflict (browser, form) where sent_at is null do update set about = coalesce(excluded.about, t.about),
    name = case when v_other then excluded.name else coalesce(excluded.name, t.name) end, email = case when v_other then excluded.email else coalesce(excluded.email, t.email) end,
    phone = case when v_other then excluded.phone else coalesce(excluded.phone, t.phone) end, created_at = case when v_other then now() else t.created_at end, typed_at = now()
  returning * into c;
  -- already a lead: a corrected or added contact goes on it only when this browser alone made it and nobody has used the old one.
  -- Else it is a note: anyone can type the number or address of somebody else.
  if c.lead_id is not null then
    if c.made and not exists (select 1 from app.lead_capture x where x.lead_id = c.lead_id and x.browser <> v_browser) then
      update app.lead ld set name = coalesce(c.name, ld.name), email = coalesce(c.email, ld.email), phone = coalesce(c.phone, ld.phone) where ld.id = c.lead_id and ld.source = 'unfinished_form' and ld.status = 'new' and not (ld.last_contact_at is not null);
      v_saved := found;
    end if;
    if not v_saved and (c.email, c.phone) is distinct from (o.email, o.phone) then perform app.lead_say(c.lead_id, 'Typed in the ' || app.lead_form_name(c.form) || ' since, and not checked: ' || concat_ws(', ', c.name, c.email, c.phone) || '.'); end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;
-- the form went through: nobody follows up on it any more. A lead that another browser made, or left a contact on, stands.
create function app.lead_form_done(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c app.lead_capture;
begin
  update app.lead_capture set sent_at = now() where browser = (p ->> 'browser')::uuid and form = p ->> 'form' and sent_at is null returning * into c;
  if c.made and not exists (select 1 from app.lead_capture y where y.lead_id = c.lead_id and y.browser <> c.browser and y.sent_at is null) then perform app.lead_form_sent(c.lead_id); end if;
  return jsonb_build_object('ok', c.id is not null);
end $$;
-- the visitor chose the least: what this browser typed and did not send is deleted, and the lead that it alone made and nobody contacted
create function app.lead_forget(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_leads uuid[]; v_lead uuid;
begin
  with gone as (delete from app.lead_capture where browser = (p ->> 'browser')::uuid and (sent_at is null or retired) returning lead_id, made) select array_agg(distinct lead_id) into v_leads from gone where made;
  for v_lead in delete from app.lead o where o.id = any(v_leads) and o.source = 'unfinished_form' and o.status = 'new' and not o.last_contact_at is not null and not exists (select 1 from app.lead_capture y where y.lead_id = o.id and not y.retired and (y.sent_at is null or y.made or y.browser = (p ->> 'browser')::uuid)) returning o.id loop
    perform app.lead_todo(v_lead, null);
  end loop;
  return jsonb_build_object('ok', true);
end $$;
-- a person's data is erased: what they typed and never sent goes too, with the leads made of it
create function app.lead_erase(p_email text, p_phone text) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_lead uuid;
begin
  if length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 10 then p_phone := null; end if;   -- half a number would match everybody without one
  delete from app.lead_capture l where (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10)));
  for v_lead in delete from app.lead l where l.source = 'unfinished_form' and (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10))) and not exists (select 1 from app.quote_request q where q.lead_id = l.id) returning l.id loop
    perform app.lead_todo(v_lead, null);
  end loop;
end $$;
-- The job, every five minutes. It sends nothing: a person writes or calls.
create function app.lead_follow(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c app.lead_capture; r record; v uuid; n_new integer := 0; n_todo integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('app.lead_follow', 0));
  -- 1. typed, left alone for ten minutes and not sent: a lead, unless the person wrote another way (a late save after "sent" counts)
  for c in select * from app.lead_capture where sent_at is null and lead_id is null and typed_at < p_now - interval '10 minutes' order by typed_at limit 200 for update skip locked loop
    begin   -- one row the rules refuse never stops the others
      if app.lead_quiet(c.email, c.phone) or app.lead_sent_since(c.email, c.phone, c.created_at - interval '10 minutes') then update app.lead_capture set sent_at = p_now where id = c.id; continue; end if;
      v := app.lead_open(c);
      update app.lead_capture t set lead_id = v, made = exists (select 1 from app.lead l where l.id = v and l.source = 'unfinished_form' and l.created_at = now()) and not exists (select 1 from app.lead_capture x where x.lead_id = v and x.made) where t.id = c.id; n_new := n_new + 1;
    exception when others then
      raise warning 'lead_follow: a typed form was left out (%)', sqlstate;
      update app.lead_capture set sent_at = p_now where id = c.id;
    end;
  end loop;
  -- 2. an unfinished form of a person who wrote another way since goes into the newer lead
  for r in select o.id from app.lead o where o.source = 'unfinished_form' and o.status = 'new' and not o.last_contact_at is not null and app.lead_sent_since(o.email, o.phone, o.created_at) loop perform app.lead_form_sent(r.id); end loop;
  -- 3. the follow-up is due: one open To do
  for r in update app.lead o set follow_up_at = null where o.follow_up_at <= p_now and o.status in ('new', 'contacted', 'qualified', 'quoted') returning o.id, o.source, coalesce(o.name, o.phone, o.email::text, 'no name') as who, o.last_contact_at is not null as again loop
    perform app.lead_todo(r.id, left(case when r.again then 'Contact this lead again: ' else 'Help them finish the form: ' end || r.who, 160)); n_todo := n_todo + 1;
  end loop;
  -- 4. nothing typed is kept longer than 90 days, nor a lead made of it that nobody contacted
  delete from app.lead_capture where typed_at < p_now - interval '90 days';
  for r in delete from app.lead o where o.source = 'unfinished_form' and o.created_at < p_now - interval '90 days' and not o.last_contact_at is not null and o.status not in ('contacted', 'qualified', 'quoted', 'won') and not exists (select 1 from app.lead_capture y where y.lead_id = o.id) returning o.id loop perform app.lead_todo(r.id, null); end loop;
  return jsonb_build_object('new', n_new, 'todos', n_todo);
end $$;
-- the To do is done when somebody made contact, or the lead is over
create function app.lead_todo_over() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if app._agent_undoing('app.lead', new.id::text) then return new; end if;   -- an Admin puts a change back: its day and its To do come back with it
  new.follow_up_at := null; perform app.lead_todo(new.id, null); return new;
end $$;
create trigger lead_todo_over before update of status, last_contact_at on app.lead for each row when (new.status is distinct from old.status or new.last_contact_at is distinct from old.last_contact_at) execute function app.lead_todo_over();
-- an undo of what an agent did is a line on the lead's history
create or replace function app._agent_undone(p_staff uuid, p_table text, p_id text, p_text text) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if p_table = 'app.lead' then
    perform app.lead_say(p_id::uuid, p_text);
  end if;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('lead_form_name', 'lead_say', 'lead_todo', 'lead_sent_since', 'lead_open', 'lead_form_sent', 'lead_typed', 'lead_form_done', 'lead_forget', 'lead_follow', 'lead_todo_over', 'lead_quiet', 'lead_erase') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- what the rest of the site does with it
insert into app.settings (key, value, section, label, hint) values ('unfinished_forms_on', '1', 'leads', 'Unfinished forms become leads (1 on, 0 off)', 'The contact a visitor typed in a form they did not send. Kept for 90 days.');
-- nobody asked us anything yet: no answer is late, and no agent writes
select pg_temp.patch_fn('app.unanswered_list(jsonb)'::regprocedure, $o$from app.lead l where l.status = 'new'$o$, $n$from app.lead l where l.source <> 'unfinished_form' and l.status = 'new'$n$);
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, $o$and l.form <> 'game')$o$, $n$and l.form <> 'game' and l.source <> 'unfinished_form')$n$);
select pg_temp.patch_fn('app.lead_row(app.lead)'::regprocedure, $o$'duplicate_of', case$o$, $n$'follow_up_at', l.follow_up_at, 'duplicate_of', case$n$);
select pg_temp.patch_fn('app.lead_get(jsonb)'::regprocedure, $o$'requests', (select$o$, $n$'hot', nullif(regexp_replace(app.hot_reasons(l.visitor, 0), '^Score 0(: )?', ''), ''), 'quote_services', case when l.status in ('new', 'contacted', 'qualified', 'quoted') and not exists (select 1 from app.quote_request q where q.lead_id = l.id) then (select jsonb_agg(jsonb_build_object('slug', s.slug, 'name', s.name) order by s.name) from app.service s where s.active) end, 'requests', (select$n$);

-- ---------------------------------------------------------------- the result of a call, in one tap
create function app.lead_outcome(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v_said text := case p ->> 'result' when 'reached' then 'We talked' when 'no_answer' then 'No answer' when 'left_message' then 'Left a message' when 'later' then 'They asked us to call later' when 'lost' then 'Not interested' end;
  v_again integer := nullif(p ->> 'again', '')::integer;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid for update;
  if l.id is null or not app.lead_seen(l.owner_id) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.status not in ('new', 'contacted', 'qualified', 'quoted') then raise exception 'This lead is closed. Open it again first.' using errcode = 'P0001'; end if;
  if v_said is null then raise exception 'Say what came of the call.' using errcode = 'P0001'; end if;
  if v_again is not null and v_again not between 5 and 129600 then raise exception 'Choose a time within 90 days.' using errcode = 'P0001'; end if;
  perform app.lead_note_add(jsonb_build_object('id', l.id, 'body', left('Called: ' || v_said || '.' || coalesce(E'\n' || nullif(btrim(p ->> 'note'), ''), ''), 2000)));
  if l.status = 'new' then perform app.lead_status(jsonb_build_object('id', l.id, 'status', 'contacted')); end if;
  if p ->> 'result' = 'lost' then perform app.lead_status(jsonb_build_object('id', l.id, 'status', 'lost')); end if;
  update app.lead set last_contact_at = now(), owner_id = coalesce(owner_id, app.not_agent(app.actor())) where id = l.id;
  if v_again is not null then update app.lead set follow_up_at = now() + make_interval(mins => v_again), next_step = 'Call them again' where id = l.id; end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.lead_outcome(jsonb) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:lead_note' then$old$, $new$    when 'staff_do:lead_outcome' then perform app.require_role('sales'); return app.lead_outcome(p);
    when 'staff_do:lead_note' then$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'site_facts' then$old$, $new$    when 'lead_typed' then return app.lead_typed(p);
    when 'lead_form_done' then return app.lead_form_done(p);
    when 'lead_forget' then return app.lead_forget(p);
    when 'job_lead_follow' then return app.lead_follow();
    when 'site_facts' then$new$);

-- ---------------------------------------------------------------- the privacy policy says it: a new version, earlier ones stay on record (CleanGuys approves it in Settings)
do $$
declare v app.legal_text;
begin
  select * into v from app.legal_text where slug = 'privacy' order by version desc limit 1;
  if v.slug is null or position($o$and any photos you add to a quote request.$o$ in v.body_md) = 0 then raise exception 'the privacy policy is not the text this migration changes'; end if;
  insert into app.legal_text (slug, version, title, body_md) values (v.slug, v.version + 1, v.title, replace(v.body_md, $o$and any photos you add to a quote request.$o$, $n$and any photos you add to a quote request.
- **What you typed and did not send.** If you leave your email address or phone number in one of our forms and go without sending it, we keep your name, that contact, the name of the form and its page for up to 90 days, so a person can offer to help you finish. We keep nothing else you typed, and it adds you to no mailing list. We do not do this if you chose only what is needed in the cookie notice, or if your browser sends Global Privacy Control. Ask us and we delete it.$n$));
end $$;
-- while the page shows an earlier version, nothing unsent is kept
create function app.unsent_told() returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(app.legal_current(jsonb_build_object('slug', 'privacy'))->>'body_md' like '%What you typed and did not send%', false) $$;
revoke all on function app.unsent_told() from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.lead_typed(jsonb)'::regprocedure, 'if app.setting_int(''unfinished_forms_on'', 1) <> 1 then', 'if app.setting_int(''unfinished_forms_on'', 1) <> 1 or not app.unsent_told() then');

-- ---------------------------------------------------------------- a quote straight from a lead that never sent the quote form
create function app.lead_quote(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v app.service; r app.quote_request;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid for update;
  if l.id is null or not app.lead_seen(l.owner_id) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.status not in ('new', 'contacted', 'qualified', 'quoted') then raise exception 'This lead is closed. Open it again first.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.quote_request q where q.lead_id = l.id) then raise exception 'This lead has a quote request already. Build the quote from it.' using errcode = 'P0001'; end if;
  if l.email is null then raise exception 'There is no email address on this lead, and the quote is sent by email. Ask for it, then add them as a new lead with it.' using errcode = 'P0001'; end if;
  select * into v from app.service where slug = p ->> 'service' and active;
  if v.slug is null then raise exception 'Choose the service to quote.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'property_type', '') not in ('house', 'townhouse', 'condo', 'commercial', 'other') then raise exception 'Choose the kind of property.' using errcode = 'P0001'; end if;
  insert into app.quote_request (number, lead_id, service_slug, property_type, name, email, phone, city, postal, area_slug, in_service_area, notes, path, service_slugs)
  values ('CG-Q-' || nextval('app.quote_request_number'), l.id, v.slug, p ->> 'property_type', l.name, l.email, l.phone, l.city, l.postal, l.area_slug, l.in_service_area, left(l.message, 2000), '/staff/leads', array[v.slug])
  returning * into r;
  insert into app.status_history (kind, subject_id, to_status) values ('quote', r.id, 'requested');
  -- a real request: the lead is worked on from here, so it is never folded into another one or deleted as an unfinished form
  if l.status = 'new' then perform app.lead_status(jsonb_build_object('id', l.id, 'status', 'contacted')); end if;
  if l.status in ('new', 'contacted') then perform app.lead_status(jsonb_build_object('id', l.id, 'status', 'qualified')); end if;
  if l.owner_id is null then update app.lead set owner_id = app.not_agent(app.actor()) where id = l.id; end if;
  return app.quote_draft(jsonb_build_object('request_id', r.id));
end $$;
revoke all on function app.lead_quote(jsonb) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:lead_outcome' then$old$, $new$    when 'staff_do:lead_quote' then perform app.require_role('sales'); return app.lead_quote(p);
    when 'staff_do:lead_outcome' then$new$);

-- ---------------------------------------------------------------- an erased person's unfinished forms go too
select pg_temp.patch_fn('app.client_delete(jsonb)'::regprocedure, $o$  update public.cleanguys_customers set birthday = null,$o$, $n$  perform app.lead_erase(v_email, (select c.phone from public.cleanguys_customers c where lower(c.email) = v_email limit 1));
  update public.cleanguys_customers set birthday = null,$n$);

update app.schema_marker set version = 176, applied_at = now();
