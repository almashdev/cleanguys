-- 0066 Review page, review request email and Reviews desk (REQ-068, gap row D12). From CarmaCars /review, review-requests and
-- reviews. Changed for CleanGuys: the client rates the job and its crew company (the rating already kept in app.sub_rating by
-- app.sub_rate_do); a low rating raises the quality flag it always raised. The email asks once, a day after the job is done.
-- Page: /review/<token> (no sign-in; the private link in the email is the key). Desk: /staff/reviews (Dispatch, Sales, Admin).

create table app.job_review_ask (
  job_id    uuid primary key references public.cleanguys_jobs (id) on delete cascade,
  token     uuid not null unique default gen_random_uuid(),
  asked_at  timestamptz not null default now()
);
alter table app.job_review_ask enable row level security;
revoke all on app.job_review_ask from public, anon, authenticated;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('review_ask_hours', '24', 'reviews', 'Hours after a job is done to ask for a review', 'The client gets one email with a private link. 0 turns the request off.', false)
on conflict (key) do nothing;

insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('client_review_request', 'client', 'transactional', 'How did we do?', 'Once, the set number of hours after a job is done.', false)
on conflict (code) do nothing;

-- the minute tick (hourly): ask for a review of each job done long enough ago, once, unless the client already rated it
create function app.job_reviews() returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare h integer := app.setting_int('review_ask_hours', 24); j record; t uuid; n integer := 0;
begin
  if h <= 0 then return jsonb_build_object('asked', 0); end if;
  for j in
    select b.id, b.job_number, b.customer_email, initcap(replace(b.service_type, '_', ' ')) service
      from public.cleanguys_jobs b
     where b.status in ('completed', 'invoiced', 'paid') and b.fleet_id is not null and b.customer_email is not null
       and coalesce(b.sub_done_at, b.updated_at) <= now() - make_interval(hours => h) and coalesce(b.sub_done_at, b.updated_at) > now() - interval '14 days'
       and not exists (select 1 from app.job_review_ask a where a.job_id = b.id)
       and not exists (select 1 from app.sub_rating r where r.job_id = b.id and r.by_kind = 'client')
     order by b.updated_at limit 100
  loop
    insert into app.job_review_ask (job_id) values (j.id) returning token into t;
    perform app.notify('client_review_request', j.customer_email, jsonb_build_object('job_number', j.job_number, 'service', j.service, 'url', '/review/' || t), 'client_review_request:' || j.id);
    n := n + 1;
  end loop;
  return jsonb_build_object('asked', n);
end $$;

-- the review page: what the link is for, and whether it was used
create function app.review_view(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select jsonb_build_object('job_number', j.job_number, 'service', initcap(replace(j.service_type, '_', ' ')), 'crew', f.name,
           'stars', r.stars, 'note', r.note, 'done', j.status in ('completed', 'invoiced', 'paid'))
      from app.job_review_ask a join public.cleanguys_jobs j on j.id = a.job_id left join public.cleanguys_fleets f on f.id = j.fleet_id
      left join app.sub_rating r on r.job_id = j.id and r.by_kind = 'client'
     where a.token::text = p ->> 'token'), jsonb_build_object('missing', true)) $$;

create function app.review_save(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_job uuid;
begin
  select a.job_id into v_job from app.job_review_ask a where a.token::text = p ->> 'token';
  if v_job is null then raise exception 'This link is not valid any more. Ask us for a new one.' using errcode = 'P0001'; end if;
  perform app.sub_rate_do(v_job, 'client', case when coalesce(p ->> 'stars', '') ~ '^[1-5]$' then (p ->> 'stars')::integer end, p ->> 'note');
  return jsonb_build_object('ok', true, 'stars', (p ->> 'stars')::integer);
end $$;

-- the desk: client ratings, newest first, with the job and the crew company
create function app.reviews_list(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object(
    'average', (select round(avg(stars), 2) from app.sub_rating where by_kind = 'client'),
    'count', (select count(*) from app.sub_rating where by_kind = 'client'),
    'asked', (select count(*) from app.job_review_ask),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('job_id', r.job_id, 'job_number', j.job_number, 'stars', r.stars, 'note', r.note, 'crew', f.name, 'at', r.created_at) order by r.created_at desc)
      from (select * from app.sub_rating where by_kind = 'client' and (p ->> 'max_stars' is null or stars <= (p ->> 'max_stars')::integer) order by created_at desc limit 200) r
      join public.cleanguys_jobs j on j.id = r.job_id left join public.cleanguys_fleets f on f.id = r.fleet_id), '[]'::jsonb)) $$;

do $$
declare f text;
begin
  foreach f in array array['app.job_reviews()', 'app.review_view(jsonb)', 'app.review_save(jsonb)', 'app.reviews_list(jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_recurring' then return app.job_recurring();$old$,
  $new$    when 'job_recurring' then return app.job_recurring();
    when 'job_reviews' then return app.job_reviews();
    when 'review_view' then return app.review_view(p);
    when 'review_save' then return app.review_save(p);$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_read:reviews' then perform app.require_role('dispatch', 'sales'); return app.reviews_list(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);

update app.schema_marker set version = 66, applied_at = now();
