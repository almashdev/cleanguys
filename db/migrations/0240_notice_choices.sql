-- 0240_notice_choices Clients and crew companies choose, by kind, what comes by email, text and phone alert. See docs/changes/2027-01-02-0240_notice_choices.md.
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

-- ---- the kinds a person may tune. What has no kind always comes: money, agreements, bookings, papers, sign-in
create table app.notice_kind (
  key          text primary key check (key ~ '^[a-z_]{2,30}$'),
  audience     text not null check (audience in ('client', 'crew')),
  label        text not null,
  about        text not null,
  email_choice boolean not null,            -- false: the email always comes
  day_choice   boolean not null,            -- may also wait for one email a day
  text_choice  boolean not null,
  push_choice  boolean not null,
  sort         integer not null,
  check (email_choice or not day_choice)
);
alter table app.notice_kind enable row level security;
insert into app.notice_kind (audience, key, label, about, email_choice, day_choice, text_choice, push_choice, sort) values
  ('client', 'visits', 'Your visit', 'Your crew comes tomorrow or today, is on the way, has started, or is done.', true, false, true, true, 1),
  ('client', 'reminders', 'Reminders', 'A quote that ends soon.', true, true, false, true, 2),
  ('client', 'after', 'After the job', 'How did we do, and a thank you when a friend you sent has a job done.', true, true, false, true, 3),
  ('crew', 'crew_offers', 'Job offers', 'A new job offer, or a job offered to your company only.', true, false, true, true, 1),
  ('crew', 'crew_jobs', 'Changes to your jobs', 'A job is confirmed, moved, cancelled or taken back, photos are missing, or Dispatch answered you.', false, false, true, true, 2),
  ('crew', 'crew_site', 'Your site', 'A new request or a booking from your site.', true, true, false, true, 3),
  ('crew', 'crew_week', 'Your week', 'Monday morning: what was done, what is booked and what was approved.', true, false, false, true, 4);

alter table app.notification_catalogue add column kind text references app.notice_kind (key);
create index notification_catalogue_kind on app.notification_catalogue (kind) where kind is not null;
-- locks-ok: the catalogue holds about 150 rows
update app.notification_catalogue c set kind = v.kind from (values
  ('client_job_reminder', 'visits'), ('client_job_today', 'visits'), ('client_job_en_route', 'visits'), ('client_job_started', 'visits'), ('client_job_completed', 'visits'),
  ('client_quote_reminder', 'reminders'), ('client_review_request', 'after'), ('client_referral_earned', 'after'),
  ('subcontractor_job_offer', 'crew_offers'), ('subcontractor_job_assigned', 'crew_offers'),
  ('subcontractor_job_confirmed', 'crew_jobs'), ('subcontractor_job_moved', 'crew_jobs'), ('subcontractor_job_cancelled', 'crew_jobs'), ('subcontractor_job_removed', 'crew_jobs'),
  ('subcontractor_photos_missing', 'crew_jobs'), ('subcontractor_issue_answered', 'crew_jobs'), ('subcontractor_client_problem', 'crew_jobs'),
  ('subcontractor_new_lead', 'crew_site'), ('subcontractor_site_booking', 'crew_site'), ('subcontractor_week', 'crew_week')) v (code, kind) where c.code = v.code;
-- these go to a crew company, not to a client: as 'client' they also rang the phone of a client with the same address
update app.notification_catalogue set audience = 'crew' where code in ('subcontractor_week', 'subcontractor_terms_change', 'subcontractor_terms_cancelled', 'subcontractor_fee_change');
insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('client_day_summary', 'client', 'transactional', 'Your updates of the day', 'Once a day, for a client who chose one email a day for some notices.'),
  ('subcontractor_day_summary', 'crew', 'transactional', 'Your updates of the day', 'Once a day, for a crew company that chose one email a day for some notices.');
insert into app.settings (key, value, section, label, hint, is_public) values
  ('notice_day_hour', '17', 'email', 'Daily summary hour (clients and crews)', 'The hour the one email a day goes to clients and crew companies who chose it. 17 is 5 p.m.', false)
on conflict (key) do nothing;

-- ---- what each person chose. No row: everything comes. who is client:<email> or crew:<company id>, as on the phone card (0143)
create table app.notice_choice (
  who        text not null check (who ~ '^(client|crew):.+$'),
  kind       text not null references app.notice_kind (key),
  email      text not null default 'now' check (email in ('now', 'day', 'off')),
  text_on    boolean not null default true,
  push_on    boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (who, kind)
);
alter table app.notice_choice enable row level security;
create index notice_choice_kind on app.notice_choice (kind);
-- what waits for the one email of the day
create table app.notice_day_line (
  id         bigint generated always as identity primary key,
  who        text not null,
  to_address text not null,
  code       text not null references app.notification_catalogue (code),
  title      text not null check (length(title) <= 200),
  url        text not null,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
alter table app.notice_day_line enable row level security;
create index notice_day_line_waits on app.notice_day_line (who, created_at) where sent_at is null;
create index notice_day_line_code on app.notice_day_line (code);

-- ---- what a choice says about one notice: now, day or off. No kind, no person or no choice: now
create function app.notice_way(p_who text, p_code text, p_channel text) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select case p_channel
      when 'email' then case when k.email_choice and (c.email <> 'day' or k.day_choice) then c.email end
      when 'text' then case when k.text_choice and not c.text_on then 'off' end
      when 'push' then case when k.push_choice and not c.push_on then 'off' end end
    from app.notification_catalogue n join app.notice_kind k on k.key = n.kind join app.notice_choice c on c.kind = k.key and c.who = p_who where n.code = p_code), 'now') $$;
-- whose choices count for a notice to this address
create function app.notice_who(p_code text, p_address text) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case k.audience when 'client' then 'client:' || lower(btrim(p_address))
      else (select 'crew:' || f.id from public.cleanguys_fleets f where lower(f.owner_email) = lower(btrim(p_address)) and f.status <> 'declined' limit 1) end
    from app.notification_catalogue n join app.notice_kind k on k.key = n.kind where n.code = p_code $$;

-- the page a notice opens: one rule for the phone alert and the daily summary
create function app.notice_page(p_template text, p_to text, p_dedupe text, p_vars jsonb) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when (p_template like 'client\_job\_%' or p_template like 'client\_date\_%' or p_template = 'client_change_expired' or p_template = 'client_review_request')
      and exists (select 1 from public.cleanguys_jobs j where j.id::text = split_part(coalesce(p_dedupe, ''), ':', 2) and lower(j.customer_email) = lower(p_to)) then '/account/jobs/' || split_part(p_dedupe, ':', 2)
    else coalesce(substring(coalesce(p_vars ->> 'quote_url', p_vars ->> 'pay_url', p_vars ->> 'request_url', p_vars ->> 'url') from '^https?://[^/]+(/(?:q|invoice|my-request|account)/[^?#]+)'), '/account') end $$;
select pg_temp.patch_fn('app.push_on_email()'::regprocedure, $o$declare v_job text := split_part(coalesce(new.dedupe_key, ''), ':', 2); v_url text := '/account';
begin
  if (new.template like 'client\_job\_%' or new.template like 'client\_date\_%' or new.template = 'client_change_expired' or new.template = 'client_review_request')
     and exists (select 1 from public.cleanguys_jobs j where j.id::text = v_job and lower(j.customer_email) = lower(new.to_address)) then v_url := '/account/jobs/' || v_job;
  else v_url := coalesce(substring(coalesce(new.vars ->> 'quote_url', new.vars ->> 'pay_url', new.vars ->> 'request_url', new.vars ->> 'url') from '^https?://[^/]+(/(?:q|invoice|my-request|account)/[^?#]+)'), v_url); end if;$o$,
  $n$declare v_url text := app.notice_page(new.template, new.to_address, new.dedupe_key, new.vars);
begin$n$);
-- each of its lines rang already
select pg_temp.patch_fn('app.push_on_email()'::regprocedure, $o$c.code <> 'client_continue_request'$o$, $n$c.code not in ('client_continue_request', 'client_day_summary')$n$);

-- ---- the outboxes obey it themselves, so no sender can forget it. An email of a partner's own site is that company's, not ours to tune
create function app.notice_choice_email() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_who text; v_way text;
begin
  v_who := app.notice_who(new.template, new.to_address);
  if v_who is null then return new; end if;
  v_way := app.notice_way(v_who, new.template, 'email');
  if v_way = 'now' then return new; end if;
  new.status := 'suppressed';
  new.last_error := 'their choice: ' || v_way;
  if v_way = 'day' then
    insert into app.notice_day_line (who, to_address, code, title, url)
    select v_who, lower(new.to_address), new.template, left(coalesce(case when v_who like 'crew:%' then nullif(new.vars ->> 'title', '') end, c.label), 200),
           case when v_who like 'crew:%' then coalesce(new.vars ->> 'url', '/subcontractor') else app.notice_page(new.template, new.to_address, new.dedupe_key, new.vars) end
      from app.notification_catalogue c where c.code = new.template;
  end if;
  return new;
end $$;
-- after wl_outbox_site, which says whose email it is
create trigger xz_notice_choice before insert on app.notification_outbox for each row
  when (new.template is not null and new.status = 'queued' and new.site_id is null) execute function app.notice_choice_email();

create function app.notice_choice_text() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if app.notice_way(app.notice_who(new.template, (select o.to_address from app.notification_outbox o where o.id = new.outbox_id)), new.template, 'text') = 'off' then
    new.status := 'dropped'; new.outcome := 'Not sent: they turned this text off';
  end if;
  return new;
end $$;
create trigger notice_choice_text before insert on app.text_outbox for each row when (new.template is not null and new.outbox_id is not null and new.status = 'queued') execute function app.notice_choice_text();

create function app.notice_choice_push() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if (select app.notice_way(case d.kind when 'client' then 'client:' || d.email else 'crew:' || d.fleet_id end, new.payload ->> 'code', 'push') from app.push_device d where d.token = new.token) = 'off' then return null; end if;
  return new;
end $$;
create trigger notice_choice_push before insert on app.push_outbox for each row execute function app.notice_choice_push();
-- an email that a person switched off leaves the phone alert of the same notice alone
select pg_temp.patch_fn('app.push_off_email()'::regprocedure, $o$  delete from app.push_outbox where$o$, $n$  if new.last_error like 'their choice%' then return new; end if;
  delete from app.push_outbox where$n$);

-- the title that every crew notice has (the one email a day itself rings no phone: each line did when it came)
select pg_temp.patch_fn('app.push_title(text)'::regprocedure, $o$    when 'subcontractor_week' then 'Your week'$o$, $n$    when 'subcontractor_week' then 'Your week'
    when 'subcontractor_day_summary' then 'Your updates of the day'$n$);

-- what they switched off still stands under Updates in the account
select pg_temp.patch_fn('app.client_updates(text, text)'::regprocedure, $o$and status in ('queued', 'sent') and$o$, $n$and (status in ('queued', 'sent') or status = 'suppressed' and last_error like 'their choice%') and template <> 'client_day_summary' and$n$);

-- ---- read and save. Offers are one thing with the Unsubscribe link of an offer email: both read and write the same consent
create function app.notice_choices(p_who text) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(x.j order by x.sort), '[]'::jsonb) from (
    select k.sort, jsonb_build_object('kind', k.key, 'label', k.label, 'about', k.about,
        'email', case when k.email_choice then coalesce(c.email, 'now') end, 'day', k.day_choice,
        'text', case when k.text_choice and (k.audience = 'crew' or coalesce((select bool_and(u.texts_on) from public.cleanguys_customers u where lower(u.email) = substr(p_who, 8)), true)) then coalesce(c.text_on, true) end,
        'push', case when k.push_choice then coalesce(c.push_on, true) end) as j
      from app.notice_kind k left join app.notice_choice c on c.kind = k.key and c.who = p_who where k.audience = split_part(p_who, ':', 1)
    union all
    select 90, jsonb_build_object('kind', 'offers', 'label', 'Offers and greetings', 'about', 'A discount, a season that starts, or a holiday greeting. At most now and then.',
        'email', case when app.marketing_consent(substr(p_who, 8)) and app.email_may_send(substr(p_who, 8), 'marketing') then 'now' else 'off' end, 'day', false, 'text', null, 'push', null)
     where p_who like 'client:%') x $$;

create function app.notice_choices_save(p_who text, p_choices jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r jsonb; k app.notice_kind; v_old app.notice_choice; v_new app.notice_choice; v_email text := case when p_who like 'client:%' then substr(p_who, 8) end; v_on boolean; v_changed jsonb := '[]';
begin
  if jsonb_typeof(p_choices) is distinct from 'array' or jsonb_array_length(p_choices) not between 1 and 20 then raise exception 'Nothing was chosen. Open the page again and try once more.' using errcode = 'P0001'; end if;
  for r in select * from jsonb_array_elements(p_choices) loop
    if r ->> 'kind' = 'offers' and v_email is not null then
      if coalesce(r ->> 'email', '') not in ('now', 'off') then raise exception 'Offers are on or off.' using errcode = 'P0001'; end if;
      v_on := app.marketing_consent(v_email) and app.email_may_send(v_email, 'marketing');
      continue when v_on = (r ->> 'email' = 'now');
      if v_on then perform app.suppress(v_email, 'unsubscribe');
      elsif app.email_texted_stop(v_email) then raise exception 'You texted STOP to our number, and that covers offers by email too. Text START to our number first, then turn them on here.' using errcode = 'P0001';
      else delete from app.email_suppression where address = v_email and reason = 'unsubscribe'; end if;
      insert into app.contact_consent (email, brand_id, channel, status, basis) values (v_email, 'cleanguys', 'email', case when v_on then 'withdrawn' else 'granted' end, 'express');
      v_changed := v_changed || jsonb_build_object('kind', 'offers', 'email', r ->> 'email');
      continue;
    end if;
    select * into k from app.notice_kind where key = r ->> 'kind' and audience = split_part(p_who, ':', 1);
    if k.key is null then raise exception 'That notice always comes: it is about money, your agreement or your sign-in.' using errcode = 'P0001'; end if;
    select * into v_old from app.notice_choice where who = p_who and kind = k.key for update;
    v_new.email := coalesce(r ->> 'email', v_old.email, 'now');
    v_new.text_on := coalesce((r ->> 'text')::boolean, v_old.text_on, true);
    v_new.push_on := coalesce((r ->> 'push')::boolean, v_old.push_on, true);
    if not k.email_choice and v_new.email <> 'now' then raise exception 'The email about "%" always comes. You can turn its texts and phone alerts off.', k.label using errcode = 'P0001'; end if;
    if v_new.email not in ('now', 'day', 'off') or v_new.email = 'day' and not k.day_choice then raise exception 'Choose how the emails about "%" come.', k.label using errcode = 'P0001'; end if;
    if not k.text_choice then v_new.text_on := true; end if;
    if not k.push_choice then v_new.push_on := true; end if;
    continue when (v_new.email, v_new.text_on, v_new.push_on) = (coalesce(v_old.email, 'now'), coalesce(v_old.text_on, true), coalesce(v_old.push_on, true));
    insert into app.notice_choice (who, kind, email, text_on, push_on) values (p_who, k.key, v_new.email, v_new.text_on, v_new.push_on)
      on conflict (who, kind) do update set email = excluded.email, text_on = excluded.text_on, push_on = excluded.push_on, updated_at = now();
    -- what already waits obeys it too
    if v_new.email = 'off' then
      update app.notification_outbox o set status = 'suppressed', last_error = 'their choice: off' from app.notification_catalogue c
       where o.status = 'queued' and o.site_id is null and c.code = o.template and c.kind = k.key and o.to_address = coalesce(v_email, (select lower(f.owner_email) from public.cleanguys_fleets f where 'crew:' || f.id = p_who));
      delete from app.notice_day_line l using app.notification_catalogue c where l.who = p_who and l.sent_at is null and c.code = l.code and c.kind = k.key;
    end if;
    v_changed := v_changed || jsonb_build_object('kind', k.key, 'email', v_new.email, 'text', v_new.text_on, 'push', v_new.push_on);
  end loop;
  if v_changed <> '[]' then
    insert into app.audit_log (actor, action, subject, detail) values (split_part(p_who, ':', 1), 'notice_choices', case when v_email is null then substr(p_who, 6) else md5(v_email) end, jsonb_build_object('changed', v_changed));
  end if;
  return jsonb_build_object('ok', true, 'choices', app.notice_choices(p_who));
end $$;

-- who asks: a client by the address of the session, a crew company by its session (the crew portal and both apps) or, in the older
-- crew portal, by the address it is signed in with
create function app.client_notice_who(p jsonb) returns text language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
begin
  if nullif(btrim(p ->> 'email'), '') is null then raise exception 'Sign in again.' using errcode = '42501'; end if;
  return 'client:' || lower(btrim(p ->> 'email'));
end $$;
create function app.crew_notice_who(p jsonb) returns text language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v uuid;
begin
  if p ? 'session' then return 'crew:' || (app.sub_of(p)).id; end if;
  select f.id into v from public.cleanguys_fleets f where lower(f.owner_email) = lower(btrim(p ->> 'crew_email')) and f.status not in ('declined', 'suspended') order by f.created_at limit 1;
  if v is null then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  return 'crew:' || v;
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'client_account' then$old$, $new$    when 'client_notices' then return app.notice_choices(app.client_notice_who(p));
    when 'client_notices_save' then return app.notice_choices_save(app.client_notice_who(p), p -> 'choices');
    when 'crew_notices' then return app.notice_choices(app.crew_notice_who(p));
    when 'crew_notices_save' then return app.notice_choices_save(app.crew_notice_who(p), p -> 'choices');
    when 'job_notice_day' then return app.job_notice_day();
    when 'client_account' then$new$);

-- a deleted account keeps no choice and no waiting line
select pg_temp.patch_fn('app.client_delete(jsonb)'::regprocedure, $o$  delete from app.glance_phone where$o$, $n$  delete from app.notice_choice where who = 'client:' || v_email;
  delete from app.notice_day_line where who = 'client:' || v_email;
  delete from app.glance_phone where$n$);

-- ---- the one email of the day
create function app.job_notice_day(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r record; n integer := 0; v_day date := (p_now at time zone 'America/Toronto')::date; v_hour integer := app.setting_int('notice_day_hour', 17);
begin
  delete from app.notice_day_line where sent_at < p_now - interval '30 days';
  if extract(hour from p_now at time zone 'America/Toronto') not between v_hour and greatest(v_hour, 21) then return jsonb_build_object('n', 0); end if;
  for r in
    with due as (select l.id from app.notice_day_line l where l.sent_at is null and l.created_at < (v_day + make_interval(hours => v_hour)) at time zone 'America/Toronto' order by l.id for update skip locked),
    took as (update app.notice_day_line l set sent_at = p_now from due where l.id = due.id returning l.*)
    select who, max(to_address) as to_address, count(*) as n, jsonb_agg(jsonb_build_object('title', title, 'url', url) order by id) as lines from took group by who
  loop
    perform app.notify(case when r.who like 'crew:%' then 'subcontractor_day_summary' else 'client_day_summary' end, r.to_address, jsonb_build_object('count', r.n::text, 'lines', r.lines), 'notice_day:' || r.who || ':' || v_day);
    n := n + 1;
  end loop;
  return jsonb_build_object('n', n);
end $$;

-- the sender writes "Choose what we send you" under an email that a person may tune
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure, $o$ as reply_to, o.site_id$o$, $n$ as reply_to, o.site_id,
      o.template in ('client_day_summary', 'subcontractor_day_summary') or exists (select 1 from app.notification_catalogue c join app.notice_kind k on k.key = c.kind where c.code = o.template and k.email_choice) as tunable$n$);

do $$ declare f record; begin
  for f in select oid::regprocedure as sig from pg_proc where pronamespace = 'app'::regnamespace and proname in ('notice_way', 'notice_who', 'notice_page', 'notice_choice_email', 'notice_choice_text', 'notice_choice_push', 'notice_choices', 'notice_choices_save', 'client_notice_who', 'crew_notice_who', 'job_notice_day') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig); end loop;
end $$;

update app.schema_marker set version = 240, applied_at = now();
