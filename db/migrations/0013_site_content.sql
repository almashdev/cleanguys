-- site content and housekeeping: legal texts, blog posts served from this app, the cookie choice, client errors,
-- bug reports, scheduled task runs and the site check.
-- from CarmaCars 0051_legal_texts_fixes/0053_legal_review (legal texts in the database), 0061 (articles), 0433_client_errors,
-- 2340_r37_bug_reports, 0015_scheduled_jobs, 0062/0075 (site health). The wording is CleanGuys' own.
create table app.legal_text (
  slug         text not null check (slug in ('privacy', 'terms')),
  version      integer not null check (version > 0),
  title        text not null,
  body_md      text not null,
  effective_on date not null default current_date,
  approved_at  timestamptz,
  approved_by  uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  primary key (slug, version)
);
create index legal_text_approved_by on app.legal_text (approved_by);

create table app.blog_post (
  slug         text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,119}$'),
  title        text not null,
  excerpt      text not null default '',
  body_html    text not null,
  cover_url    text,
  author       text not null default 'CleanGuys',
  published_at timestamptz,
  updated_at   timestamptz not null default now(),
  source_id    text unique
);
create index blog_post_published on app.blog_post (published_at desc) where published_at is not null;

create table app.cookie_choice (
  vid     uuid primary key,
  choice  text not null check (choice in ('analytics', 'essential')),
  at      timestamptz not null default now()
);
create table app.client_error (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  path     text not null,
  message  text not null,
  digest   text,
  seen     integer not null default 1,
  last_at  timestamptz not null default now(),
  unique (path, message)
);
create table app.bug_report (
  id        uuid primary key default gen_random_uuid(),
  staff_id  uuid references app.staff (id) on delete set null,
  path      text not null,
  body      text not null check (length(body) between 5 and 4000),
  status    text not null default 'open' check (status in ('open', 'fixed', 'closed')),
  at        timestamptz not null default now()
);
create index bug_report_staff on app.bug_report (staff_id);
create table app.job_run (
  id      bigint generated always as identity primary key,
  name    text not null,
  at      timestamptz not null default now(),
  ms      integer not null default 0,
  ok      boolean not null,
  error   text
);
create index job_run_name_at on app.job_run (name, at desc);
create table app.site_check (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  ok      boolean not null,
  detail  text
);
create index site_check_at on app.site_check (at desc);

do $$
declare t text;
begin
  foreach t in array array['legal_text', 'blog_post', 'cookie_choice', 'client_error', 'bug_report', 'job_run', 'site_check'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

create function app.legal_current(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slug', slug, 'version', version, 'title', title, 'body_md', body_md, 'effective_on', effective_on, 'approved', approved_at is not null)
    from app.legal_text where slug = p ->> 'slug' order by (approved_at is not null) desc, version desc limit 1 $$;

create function app.legal_approve(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update app.legal_text set approved_at = now(), approved_by = app.actor() where slug = p ->> 'slug' and version = (p ->> 'version')::integer and approved_at is null;
  if not found then raise exception 'That text is already approved or does not exist.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;

create function app.blog_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'title', title, 'excerpt', excerpt, 'cover_url', cover_url, 'author', author, 'published_at', published_at, 'updated_at', updated_at) order by published_at desc), '[]'::jsonb)
    from app.blog_post where published_at is not null and published_at <= now() $$;
create function app.blog_get(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(b) - 'source_id' from app.blog_post b where slug = p ->> 'slug' and published_at is not null and published_at <= now() $$;
-- The one-time import (scripts/import-blog.mjs) and later edits write through here.
create function app.blog_upsert(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p ->> 'slug', '') !~ '^[a-z0-9][a-z0-9-]{1,119}$' or length(coalesce(p ->> 'title', '')) < 3 or length(coalesce(p ->> 'body_html', '')) < 20 then
    raise exception 'A post needs a slug, a title and a body.' using errcode = 'P0001';
  end if;
  insert into app.blog_post (slug, title, excerpt, body_html, cover_url, author, published_at, source_id)
  values (p ->> 'slug', p ->> 'title', coalesce(p ->> 'excerpt', ''), p ->> 'body_html', nullif(p ->> 'cover_url', ''), coalesce(nullif(p ->> 'author', ''), 'CleanGuys'),
          (p ->> 'published_at')::timestamptz, nullif(p ->> 'source_id', ''))
  on conflict (slug) do update set title = excluded.title, excerpt = excluded.excerpt, body_html = excluded.body_html, cover_url = excluded.cover_url,
    author = excluded.author, published_at = excluded.published_at, updated_at = now();
  return jsonb_build_object('slug', p ->> 'slug');
end $$;

create function app.cookie_choice_set(p jsonb) returns void language sql security definer set search_path = '' as $$
  insert into app.cookie_choice (vid, choice) select (p ->> 'vid')::uuid, p ->> 'choice' where p ->> 'choice' in ('analytics', 'essential')
  on conflict (vid) do update set choice = excluded.choice, at = now() $$;

create function app.client_error_add(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if nullif(p ->> 'rate_key', '') is not null and not app.rate_limit('cerr:' || (p ->> 'rate_key'), 20, interval '1 hour') then return; end if;
  insert into app.client_error as ce (path, message, digest) values (left(coalesce(p ->> 'path', '/'), 300), left(coalesce(p ->> 'message', 'unknown'), 300), left(p ->> 'digest', 60))
  on conflict (path, message) do update set seen = ce.seen + 1, last_at = now();
end $$;

create function app.bug_report_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if length(btrim(coalesce(p ->> 'body', ''))) < 5 then raise exception 'Say what went wrong in a few words.' using errcode = 'P0001'; end if;
  insert into app.bug_report (staff_id, path, body) values (app.actor(), left(coalesce(p ->> 'path', '/staff'), 300), left(btrim(p ->> 'body'), 4000)) returning id into v;
  return jsonb_build_object('id', v);
end $$;

-- A task run is logged; three failures in a row tell the Admins once.
create function app.job_log(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare r jsonb; v_fails integer;
begin
  for r in select * from jsonb_array_elements(coalesce(p -> 'runs', '[]'::jsonb)) loop
    insert into app.job_run (name, ms, ok, error) values (left(r ->> 'name', 60), coalesce((r ->> 'ms')::integer, 0), (r ->> 'ok')::boolean, left(r ->> 'error', 120));
    if not (r ->> 'ok')::boolean then
      select count(*) into v_fails from (select ok from app.job_run where name = r ->> 'name' order by at desc limit 3) x where not ok;
      if v_fails = 3 then
        perform app.notify_staff('staff_job_failed', array['admin'], 'The scheduled task "' || (r ->> 'name') || '" failed three times', '/admin/logs',
          jsonb_build_object('job', r ->> 'name'), 'urgent', 'staff_job_failed:' || (r ->> 'name') || ':' || to_char(now(), 'YYYY-MM-DD-HH24'));
      end if;
    end if;
  end loop;
  delete from app.job_run where at < now() - interval '14 days';
end $$;

-- The site check: two failures in a row tell the Admins, the first pass after that tells them it is back.
create function app.site_check_record(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_ok boolean := (p ->> 'ok')::boolean; v_prev boolean[];
begin
  select array_agg(ok order by at desc) into v_prev from (select ok, at from app.site_check order by at desc limit 2) x;
  insert into app.site_check (ok, detail) values (v_ok, left(p ->> 'detail', 200));
  if not v_ok and v_prev[1] is false and (v_prev[2] is null or v_prev[2]) then
    perform app.notify_staff('staff_site_alert', array['admin'], 'The site check is failing', '/admin/logs', jsonb_build_object('detail', left(p ->> 'detail', 200)), 'urgent', 'staff_site_alert:' || to_char(now(), 'YYYY-MM-DD-HH24-MI'));
  elsif v_ok and v_prev[1] is false and v_prev[2] is false then
    perform app.notify_staff('staff_site_recovered', array['admin'], 'The site is back', '/admin/logs', '{}'::jsonb, 'normal', 'staff_site_recovered:' || to_char(now(), 'YYYY-MM-DD-HH24-MI'));
  end if;
  delete from app.site_check where at < now() - interval '30 days';
  return jsonb_build_object('ok', v_ok);
end $$;

insert into app.legal_text (slug, version, title, body_md) values
('privacy', 1, 'Privacy policy', $md$
## What this covers

This policy explains what CleanGuys collects when you use this website or ask us for a quote, why we collect it, and the choices you have. CleanGuys provides exterior property services in the Greater Toronto Area.

## What we collect

- **What you send us.** Your name, email address, phone number, service address, the service you ask about, your preferred date, your notes and any photos you add to a quote request.
- **How the site is used.** The pages viewed, the buttons pressed and the device type, recorded by our own first-party tool. We use no third-party advertising trackers. Detailed usage signals are recorded only when you accept analytics in the cookie notice.
- **Messages and calls.** Emails, texts and calls between you and us, so we can answer and keep a record of what was agreed.

## Why we use it

- To prepare your quote, schedule and carry out the work, and send receipts and service messages.
- To answer questions and follow up on a request you started.
- To keep the site secure, prevent abuse and fix errors.
- To send occasional offers by email, only where the law allows it. Every marketing email has a one-click unsubscribe link.

## Who we share it with

We share information only with the crews who do your job and with service providers that run our email, payments and hosting, under agreements that limit how they use it. We never sell personal information.

## How long we keep it

We keep quote and job records for as long as needed for service, warranty, tax and legal reasons. Website visit history is deleted after 90 days.

## Your choices

- Unsubscribe from marketing email at any time with the link in the email. Reply STOP to a marketing text to stop them.
- Ask to see, correct or delete your information by contacting us. We answer within 30 days.
- Change your cookie choice at any time from the link in the footer.

## Contact

Questions about privacy go to the contact details on our contact page.
$md$),
('terms', 1, 'Terms of use', $md$
## About these terms

These terms apply to your use of the CleanGuys website. A quote you accept and the work that follows are covered by the written quote and its service terms.

## Quote requests

Sending a quote request is free and creates no obligation. A request is not a booking: a job is booked only when you accept a written quote and we confirm a date.

## Service area

We serve Toronto and the surrounding regions shown on our service pages. If your address is outside the area we tell you, and we keep your request in case we can help later.

## Accurate information

Please give accurate contact details and a correct service address, so the quote fits the property.

## Website content

The text, photos and logos on this site belong to CleanGuys. Please ask before reusing them.

## Changes

We may update these terms. The date at the top of the page shows the current version.

## Contact

Questions about these terms go to the contact details on our contact page.
$md$);

revoke all on function app.legal_current(jsonb), app.legal_approve(jsonb), app.blog_list(jsonb), app.blog_get(jsonb), app.blog_upsert(jsonb), app.cookie_choice_set(jsonb),
  app.client_error_add(jsonb), app.bug_report_add(jsonb), app.job_log(jsonb), app.site_check_record(jsonb) from public, anon, authenticated;

update app.schema_marker set version = 13, applied_at = now();
