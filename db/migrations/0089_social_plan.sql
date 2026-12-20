-- 0089: The monthly social content plan with an approval queue (almash REQ-008). Every other Almash brand has had it
-- since its R48 port (CarmaCars "social calendar", inventory: social content plan); CleanGuys had none. On and after the
-- plan day (setting, the 20th) the daily job writes next month's posts for each channel: a pillar, a format (photo,
-- carousel or video), the caption with its hashtags, the time to post and the page it links to. Sales (or an Admin)
-- read, edit, regenerate, approve or set aside each draft. Nothing is marked posted that was not approved first, and
-- the database holds that rule. Posting to the networks stays a staff step until the accounts are connected (owner).

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('social_on', 'true', 'social', 'Write next month''s social plan', 'On the plan day the posts for next month are written and wait for approval.', false),
  ('social_channels', '"instagram,facebook,tiktok"', 'social', 'Channels the plan is written for', 'Names split by commas: instagram, facebook, tiktok, linkedin, x.', false),
  ('social_posts_per_channel', '12', 'social', 'Posts per channel each month', 'From 1 to 31.', false),
  ('social_plan_day', '20', 'social', 'Day of the month the next plan is written', 'From 1 to 28.', false),
  ('social_post_time', '"18:00"', 'social', 'Time to post (Toronto)', 'Written on each post as its best time, for example 18:00.', false),
  ('social_hashtags', '"#exteriorcleaning #homemaintenance #GTA"', 'social', 'Hashtags on Instagram and TikTok posts', 'Added to the end of each caption on those channels.', false);

insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('staff_social_plan_ready', 'staff', 'staff', 'The social plan is ready to approve', 'Sales: next month''s social posts are written on the plan day and wait for approval.', false);

create table app.social_post (
  id          uuid primary key default gen_random_uuid(),
  month       date not null check (extract(day from month) = 1),
  channel     text not null check (channel in ('instagram', 'facebook', 'tiktok', 'linkedin', 'x')),
  day         date not null,
  post_time   time not null default '18:00',
  seed        integer not null default 0,
  pillar      text not null check (length(pillar) between 3 and 80),
  format      text not null check (format in ('photo', 'carousel', 'video')),
  caption     text not null check (length(caption) between 10 and 2200),
  path        text check (path ~ '^/[a-z0-9/_-]*$'),
  status      text not null default 'draft' check (status in ('draft', 'approved', 'rejected', 'posted')),
  decided_by  uuid references app.staff (id) on delete set null,
  decided_at  timestamptz,
  posted_at   timestamptz,
  posted_url  text check (posted_url ~ '^https://' and length(posted_url) <= 300),
  created_at  timestamptz not null default now(),
  unique (month, channel, day),
  check (date_trunc('month', day)::date = month)
);
create index social_post_status on app.social_post (status, day);
create index social_post_staff on app.social_post (decided_by);
alter table app.social_post enable row level security;
revoke all on app.social_post from public, anon, authenticated;

-- nothing is marked posted that was not approved first, whoever writes the row
create function app.social_post_guard() returns trigger language plpgsql set search_path = '', pg_temp as $$
begin
  if new.status = 'posted' and old.status is distinct from 'posted' and old.status is distinct from 'approved' then
    raise exception 'Approve this post before it is marked as posted.' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger social_post_guard before update on app.social_post for each row execute function app.social_post_guard();

-- One post from a seed: the pillar rotates over five (a service, an area, the season, how it works, crews wanted). A
-- regenerated draft takes the next seed, so its words change and its day and channel stay.
create function app.social_compose(p_seed integer, p_channel text, p_month date) returns jsonb language plpgsql stable security definer set search_path = '', pg_temp as $$
declare v_svc record; v_area record; v_n integer; v_k integer := abs(p_seed) / 5; v_pillar text; v_format text; v_cap text; v_path text; v_tags text;
begin
  case abs(p_seed) % 5
    when 0 then
      select count(*) into v_n from app.service where active;
      select slug, name, summary into v_svc from app.service where active order by sort, slug offset (v_k + extract(month from p_month)::integer) % greatest(v_n, 1) limit 1;
      v_pillar := 'Service: ' || coalesce(v_svc.name, 'Exterior care'); v_format := 'carousel';
      v_path := case when v_svc.slug is null then '/services' else '/services/' || v_svc.slug end;
      v_cap := coalesce(v_svc.name, 'Exterior care') || ', before and after. ' || coalesce(nullif(btrim(v_svc.summary), ''), 'Done by a vetted local crew.') || ' Get a free quote in a few minutes.';
    when 1 then
      select count(*) into v_n from app.service_area where active;
      select name into v_area from app.service_area where active order by sort, slug offset (v_k + extract(month from p_month)::integer) % greatest(v_n, 1) limit 1;
      v_pillar := 'Area: ' || coalesce(v_area.name, 'The GTA'); v_format := 'photo'; v_path := '/quote';
      v_cap := 'Crews working in ' || coalesce(v_area.name, 'the GTA') || ' this month: windows, gutters, pressure washing and more. Ask for a quote and pick a day that suits you.';
    when 2 then
      select count(*) into v_n from app.service where active and seasonal;
      select slug, name into v_svc from app.service where active and seasonal order by sort, slug offset (v_k + extract(month from p_month)::integer) % greatest(v_n, 1) limit 1;
      v_pillar := 'Season: ' || coalesce(v_svc.name, 'Book ahead'); v_format := 'video';
      v_path := case when v_svc.slug is null then '/services' else '/services/' || v_svc.slug end;
      v_cap := 'Seasonal tip: ' || to_char(p_month, 'FMMonth') || ' is the time to plan ' || lower(coalesce(v_svc.name, 'outdoor work')) || '. Book early to get the day you want.';
    when 3 then
      v_pillar := case v_k % 2 when 0 then 'How it works' else 'Our crews' end; v_format := 'carousel'; v_path := '/how-it-works';
      v_cap := case v_k % 2 when 0 then 'How CleanGuys works: tell us the job, get a clear quote, choose your day. A vetted crew does the work and sends before and after photos.'
        else 'Every crew is insured and checked before its first job, and every job ends with photos you can see in your account.' end;
    else
      v_pillar := 'Crews wanted'; v_format := 'photo'; v_path := '/become-a-subcontractor';
      v_cap := 'Run an exterior cleaning or landscaping crew in the GTA? Get steady jobs near you and paid on time. Apply in a few minutes.';
  end case;
  if p_channel = 'tiktok' then v_format := 'video'; end if;
  v_tags := btrim(app.setting_text('social_hashtags'));
  if p_channel in ('instagram', 'tiktok') and v_tags <> '' then v_cap := v_cap || E'\n\n' || left(v_tags, 300); end if;
  return jsonb_build_object('pillar', left(v_pillar, 80), 'format', v_format, 'caption', left(v_cap, 2200), 'path', v_path);
end $$;

-- Writes one month's drafts for every channel that has none, spread evenly over the month. Without p_month it writes
-- next month, and only on or after the plan day. Sales hear of it by alert and email, with one To-do.
create function app.social_generate(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path = '', pg_temp as $$
declare v_today date := (now() at time zone 'America/Toronto')::date; v_month date; v_n integer := least(greatest(app.setting_int('social_posts_per_channel', 12), 1), 31);
  v_days integer; v_time time; c text; i integer; v_made integer := 0; x jsonb;
begin
  begin v_month := date_trunc('month', nullif(p ->> 'month', '')::date)::date;
  exception when others then raise exception 'Choose a month.' using errcode = 'P0001'; end;
  if v_month is null then
    if extract(day from v_today) < least(greatest(app.setting_int('social_plan_day', 20), 1), 28) then return jsonb_build_object('created', 0); end if;
    v_month := (date_trunc('month', v_today) + interval '1 month')::date;
  end if;
  if not app.setting_bool('social_on', true) then return jsonb_build_object('created', 0); end if;
  begin v_time := app.setting_text('social_post_time', '18:00')::time; exception when others then v_time := '18:00'; end;
  v_days := extract(day from (v_month + interval '1 month - 1 day'))::integer;
  for c in select distinct btrim(lower(x0)) from unnest(string_to_array(app.setting_text('social_channels', 'instagram,facebook'), ',')) x0
            where btrim(lower(x0)) in ('instagram', 'facebook', 'tiktok', 'linkedin', 'x') loop
    continue when exists (select 1 from app.social_post s where s.month = v_month and s.channel = c);
    for i in 0 .. v_n - 1 loop
      x := app.social_compose(i, c, v_month);
      insert into app.social_post (month, channel, day, post_time, seed, pillar, format, caption, path)
      values (v_month, c, v_month + least((i * v_days) / v_n, v_days - 1), v_time, i, x ->> 'pillar', x ->> 'format', x ->> 'caption', x ->> 'path')
      on conflict do nothing;
      if found then v_made := v_made + 1; end if;
    end loop;
  end loop;
  if v_made > 0 then
    if not exists (select 1 from app.todo t where t.source = 'social:' || v_month and t.done_at is null) then
      insert into app.todo (title, detail, priority, source, kind, role, due, url)
      values ('Approve the social plan for ' || to_char(v_month, 'FMMonth YYYY'), v_made || ' posts wait for approval.', 2, 'social:' || v_month, 'social_plan', 'sales',
        (v_month - 3), '/staff/social?month=' || v_month);
    end if;
    perform app.notify_staff('staff_social_plan_ready', array['sales'], 'The social plan for ' || to_char(v_month, 'FMMonth YYYY') || ' is ready',
      '/staff/social?month=' || v_month, jsonb_build_object('month', to_char(v_month, 'FMMonth YYYY'), 'count', v_made), 'normal', 'social:' || v_month);
    perform app.live_bump(array['todos', 'social']);
  end if;
  return jsonb_build_object('created', v_made, 'month', v_month);
end $$;

create function app.job_social_plan() returns jsonb language sql security definer set search_path = '', pg_temp as $$ select app.social_generate('{}'::jsonb) $$;

create function app.social_plan(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '', pg_temp as $$
declare v_month date;
begin
  begin v_month := date_trunc('month', nullif(p ->> 'month', '')::date)::date; exception when others then v_month := null; end;
  v_month := coalesce(v_month, (select min(s.month) from app.social_post s where s.month >= date_trunc('month', now() at time zone 'America/Toronto')::date and s.status = 'draft'),
    (select max(s.month) from app.social_post s), date_trunc('month', now() at time zone 'America/Toronto')::date);
  return jsonb_build_object('month', v_month,
    'months', (select coalesce(jsonb_agg(m order by m desc), '[]'::jsonb) from (select distinct s.month m from app.social_post s) z),
    'counts', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select s.status, count(*) n from app.social_post s where s.month = v_month group by 1) z),
    'formats', (select coalesce(jsonb_object_agg(format, n), '{}'::jsonb) from (select s.format, count(*) n from app.social_post s where s.month = v_month group by 1) z),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'channel', s.channel, 'day', s.day, 'time', to_char(s.post_time, 'HH24:MI'), 'pillar', s.pillar, 'format', s.format,
        'caption', s.caption, 'path', s.path, 'status', s.status, 'by', (select st.name from app.staff st where st.id = s.decided_by), 'posted_url', s.posted_url)
      order by s.day, s.channel), '[]'::jsonb) from app.social_post s where s.month = v_month));
end $$;

create function app.social_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = '', pg_temp as $$
declare s app.social_post; v_do text := coalesce(p ->> 'do', ''); x jsonb; v_url text := nullif(btrim(coalesce(p ->> 'url', '')), '');
begin
  begin select * into s from app.social_post where id = (p ->> 'id')::uuid for update; exception when invalid_text_representation then s := null; end;
  if s.id is null then raise exception 'That post was not found.' using errcode = 'P0001'; end if;
  if v_do = 'save' then
    if s.status = 'posted' then raise exception 'This post is already out.' using errcode = 'P0001'; end if;
    if length(btrim(coalesce(p ->> 'caption', ''))) < 10 then raise exception 'Write the caption (at least a sentence).' using errcode = 'P0001'; end if;
    update app.social_post set caption = left(btrim(p ->> 'caption'), 2200), status = 'draft', decided_by = null, decided_at = null where id = s.id;
  elsif v_do = 'regenerate' then
    if s.status not in ('draft', 'rejected') then raise exception 'Only a draft or a post set aside can be written again.' using errcode = 'P0001'; end if;
    x := app.social_compose(s.seed + 7, s.channel, s.month);
    update app.social_post set seed = s.seed + 7, pillar = x ->> 'pillar', format = x ->> 'format', caption = x ->> 'caption', path = x ->> 'path',
      status = 'draft', decided_by = null, decided_at = null where id = s.id;
  elsif v_do in ('approve', 'reject') then
    if s.status = 'posted' then raise exception 'This post is already out.' using errcode = 'P0001'; end if;
    update app.social_post set status = case v_do when 'approve' then 'approved' else 'rejected' end, decided_by = app.actor(), decided_at = now() where id = s.id;
  elsif v_do = 'posted' then
    if s.status = 'posted' then raise exception 'This post is already marked as posted.' using errcode = 'P0001'; end if;
    if v_url is not null and (v_url !~ '^https://' or length(v_url) > 300) then raise exception 'Paste the full post address, starting with https://.' using errcode = 'P0001'; end if;
    update app.social_post set status = 'posted', posted_at = now(), posted_url = v_url where id = s.id;
  elsif v_do = 'approve_all' then
    update app.social_post set status = 'approved', decided_by = app.actor(), decided_at = now() where month = s.month and status = 'draft';
  else raise exception 'That action is not available.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from app.social_post x2 where x2.month = s.month and x2.status = 'draft') then
    update app.todo set done_at = now(), closed_by = coalesce(app.actor()::text, 'system') where source = 'social:' || s.month and done_at is null;
  end if;
  perform app.live_bump(array['todos', 'social']);
  return jsonb_build_object('id', s.id, 'do', v_do);
end $$;

revoke all on function app.social_post_guard(), app.social_compose(integer, text, date), app.social_generate(jsonb), app.job_social_plan(),
  app.social_plan(jsonb), app.social_decide(jsonb) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_read:social' then perform app.require_role('sales'); return app.social_plan(p);
    when 'staff_do:social_decide' then perform app.require_role('sales'); return app.social_decide(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'live_poll' then return app.live_poll(p);$old$,
  $new$    when 'live_poll' then return app.live_poll(p);
    when 'job_social_plan' then return app.job_social_plan();$new$);

update app.schema_marker set version = 89, applied_at = now();
