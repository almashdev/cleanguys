-- Subcontractors: CleanGuys does no work in house. Every job is done by a subcontractor company (a crew company), so
-- this is the supplier side of the business: the application, onboarding (business details, services and areas,
-- insurance and WSIB proof with their expiry, payouts through Stripe Connect Express, the subcontractor agreement
-- signed online), job offers (first come or assigned by Dispatch), the subcontractor portal (jobs, schedule, checklist,
-- before and after photos, completion, issues), payouts per job with the CleanGuys margin kept and staff approval
-- within the Finance limit, ratings and quality flags, and a notice for every step (email in the CleanGuys look and in
-- the portal; a text only when it is urgent).
-- from CarmaCars 0022_owners_forms_listings and 0344 (supplier application and approval), 0821/0823 (onboarding
-- checklist), 0205/0640 (supplier agreement set), 0029_owner_portal and 0150 (supplier portal), 0006/0020/0880/1051
-- (field jobs, assignment gate), 0930 (one Today list), 0151 (field pay), 0046 (partner insurance expiry watch), 0007
-- (owner payouts with a hold window); owner became subcontractor, booking became job. Kit payments (Connect payouts,
-- 0030) and kit esign (0031) are used as they are. The crew company rows stay in the portal table of 0008 (live rows
-- kept and extended in place). New for CleanGuys: offers to several companies at once with first come, the margin,
-- the per-service checklist, quality flags that pause a company.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('sub_margin_pct', '30', 'subcontractors', 'CleanGuys margin on its own jobs (percent)', 'Kept from the job price before tax. The rest is the default payout offered to the subcontractor. Dispatch can set another payout on an offer.', false),
  ('sub_offer_hours', '24', 'subcontractors', 'Hours an offer stays open', 'Never past the start of the job day.', false),
  ('sub_payout_hold_days', '3', 'subcontractors', 'Days between approval and the payout', 'Time for a client to raise a problem before the money goes out.', false),
  ('sub_payout_finance_limit_cents', '150000', 'subcontractors', 'Finance payout approval limit (cents)', 'Finance approve payouts up to this. Larger payouts need an Admin. 150000 is $1,500.', false),
  ('sub_doc_warn_days', '30', 'subcontractors', 'Warn before a document expires (days)', 'Insurance and WSIB proof. On the expiry day the company is paused until a new one is approved.', false),
  ('sub_flags_pause', '3', 'subcontractors', 'Open quality flags that pause a company', 'Counted over the last 90 days.', false),
  ('sub_low_rating', '2', 'subcontractors', 'Rating that raises a quality flag', 'A rating at or below this number of stars raises a flag and tells Dispatch.', false),
  ('sub_login_minutes', '15', 'subcontractors', 'Minutes a portal sign-in link works', null, false),
  ('sub_session_days', '30', 'subcontractors', 'Days a portal sign-in lasts', null, false),
  ('sub_checklists', '{"default":["Walk the property and check the job details","Before photos of every work area","The work done as listed on the job","Waste removed and the site left tidy","After photos of every work area","Gates closed and the client told the work is done"],"gutter-cleaning":["Before photos of each run of gutter","Gutters cleared by hand","Downspouts flushed and running free","Debris bagged and removed from the yard","After photos of each run of gutter","Ladder marks checked on siding and lawn"],"window-cleaning":["Before photos of each side of the house","Screens removed and cleaned","Glass, frames and sills cleaned","Streaks checked in daylight","Screens put back","After photos of each side of the house"],"pressure-washing":["Before photos of every surface","Plants and outlets covered","Surfaces washed at the right pressure","Runoff cleared from walks and drains","After photos of every surface"],"snow-removal":["Before photos of the drive and walks","Drive and walks cleared to the edges","Salt or sand spread where the job says","After photos of the drive and walks"]}', 'subcontractors', 'Job checklists by service', 'What a subcontractor ticks before a job can be completed. "default" is used for any service without its own list.', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ the subcontractor company, on the portal's own table
alter table public.cleanguys_fleets
  add column contact_name       text check (length(contact_name) <= 120),
  add column legal_name         text check (length(legal_name) <= 160),
  add column business_number    text check (business_number is null or business_number ~ '^[0-9]{9}([A-Z]{2}[0-9]{4})?$'),
  add column address            text check (length(address) <= 200),
  add column city               text check (length(city) <= 80),
  add column postal             text check (length(postal) <= 10),
  add column years_experience   integer check (years_experience between 0 and 80),
  add column crew_size          integer check (crew_size between 1 and 500),
  add column about              text check (length(about) <= 1000),
  add column applied_at         timestamptz,
  add column decided_at         timestamptz,
  add column decided_by         uuid references app.staff (id) on delete set null,
  add column decline_reason     text check (length(decline_reason) <= 500),
  add column activated_at       timestamptz,
  add column paused_at          timestamptz,
  add column paused_reason      text check (length(paused_reason) <= 300),
  add column agreement_request_id uuid references app.sign_request (id),
  add column agreement_signed_at timestamptz,
  add column updated_at         timestamptz not null default now();
create index cleanguys_fleets_decided_by on public.cleanguys_fleets (decided_by);
create index cleanguys_fleets_agreement on public.cleanguys_fleets (agreement_request_id);
create unique index cleanguys_fleets_owner_email_once on public.cleanguys_fleets (lower(owner_email)) where status <> 'declined';
-- applied (new) > onboarding (approved to set up) > active (gets offers) > paused (documents or quality) > active;
-- declined; suspended by an Admin. 'pending' is the old site's word for applied and is read the same way.
alter table public.cleanguys_fleets add constraint cleanguys_fleets_status_check
  check (status in ('pending', 'applied', 'onboarding', 'active', 'paused', 'declined', 'suspended')) not valid;

alter table public.cleanguys_jobs
  add column sub_payout_cents integer check (sub_payout_cents >= 0),
  add column sub_checklist    jsonb not null default '{}'::jsonb,
  add column sub_accepted_at  timestamptz,
  add column sub_done_at      timestamptz,
  -- a job from a company's own partner site (0038): the company's id; null for CleanGuys' own jobs
  add column site_id          uuid references public.cleanguys_fleets (id);
create index cleanguys_jobs_site on public.cleanguys_jobs (site_id);

-- ------------------------------------------------------------------ tables
-- Portal sign-in: a one-use link by email, then a session. Only the SHA-256 of each token is kept.
create table app.sub_login (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  fleet_id     uuid not null references public.cleanguys_fleets (id) on delete cascade,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  used_at      timestamptz
);
create index sub_login_fleet on app.sub_login (fleet_id);
create table app.sub_session (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  fleet_id     uuid not null references public.cleanguys_fleets (id) on delete cascade,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  last_seen_at timestamptz not null default now(),
  ended_at     timestamptz
);
create index sub_session_fleet on app.sub_session (fleet_id);

-- Insurance and WSIB proof. A new upload waits for Dispatch; an approved one counts until its expiry date.
create table app.sub_document (
  id           uuid primary key default gen_random_uuid(),
  fleet_id     uuid not null references public.cleanguys_fleets (id) on delete cascade,
  kind         text not null check (kind in ('insurance', 'wsib')),
  file_key     text not null check (file_key ~ '^sub-docs/[a-z0-9/-]+\.(jpg|png|pdf)$'),
  expires_on   date not null,
  status       text not null default 'waiting' check (status in ('waiting', 'approved', 'rejected', 'replaced')),
  note         text check (length(note) <= 500),
  reviewed_by  uuid references app.staff (id) on delete set null,
  reviewed_at  timestamptz,
  warned_at    timestamptz,
  created_at   timestamptz not null default now()
);
create index sub_document_fleet on app.sub_document (fleet_id, kind, created_at desc);
create index sub_document_reviewed_by on app.sub_document (reviewed_by);
create index sub_document_expiry on app.sub_document (expires_on) where status = 'approved';

-- A job offered to subcontractor companies: to every matching company (first come) or to one (assigned by Dispatch).
create table app.job_offer (
  id             uuid primary key default gen_random_uuid(),
  job_id         uuid not null references public.cleanguys_jobs (id) on delete cascade,
  fleet_id       uuid not null references public.cleanguys_fleets (id) on delete cascade,
  mode           text not null check (mode in ('first_come', 'assigned')),
  payout_cents   integer not null check (payout_cents > 0),
  status         text not null default 'open' check (status in ('open', 'accepted', 'declined', 'taken', 'expired', 'withdrawn')),
  expires_at     timestamptz not null,
  decided_at     timestamptz,
  decline_reason text check (length(decline_reason) <= 300),
  offered_by     uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index job_offer_job on app.job_offer (job_id, created_at desc);
create index job_offer_fleet on app.job_offer (fleet_id, status);
create index job_offer_offered_by on app.job_offer (offered_by);
create index job_offer_open on app.job_offer (expires_at) where status = 'open';
create unique index job_offer_one_open on app.job_offer (job_id, fleet_id) where status = 'open';

-- Something on the day the subcontractor needs Dispatch for: no access, weather, damage found, extra work asked.
create table app.job_issue (
  id         uuid primary key default gen_random_uuid(),
  job_id     uuid not null references public.cleanguys_jobs (id) on delete cascade,
  fleet_id   uuid not null references public.cleanguys_fleets (id) on delete cascade,
  kind       text not null check (kind in ('access', 'weather', 'damage', 'extra_work', 'client', 'safety', 'other')),
  body       text not null check (length(btrim(body)) between 5 and 2000),
  status     text not null default 'open' check (status in ('open', 'closed')),
  answer     text check (length(answer) <= 1000),
  closed_by  uuid references app.staff (id) on delete set null,
  closed_at  timestamptz,
  created_at timestamptz not null default now()
);
create index job_issue_job on app.job_issue (job_id);
create index job_issue_fleet on app.job_issue (fleet_id);
create index job_issue_closed_by on app.job_issue (closed_by);
alter table app.todo add column fleet_id uuid references public.cleanguys_fleets (id) on delete cascade;
create index todo_fleet on app.todo (fleet_id);

-- What a subcontractor is paid for one job. CleanGuys' jobs: the offer's payout (the price before tax less the margin
-- by default). Partner-site jobs (0038): the price before tax less the platform fee. Staff approve; the approved
-- payout is queued in the kit's payout ledger (app.payout, party = the company) and sent after its hold window.
create table app.sub_payout (
  id            uuid primary key default gen_random_uuid(),
  job_id        uuid not null unique references public.cleanguys_jobs (id) on delete cascade,
  fleet_id      uuid not null references public.cleanguys_fleets (id) on delete cascade,
  gross_cents   integer not null check (gross_cents >= 0),
  payout_cents  integer not null check (payout_cents > 0),
  kept_cents    integer not null,
  rule          text not null check (rule in ('margin', 'offer', 'platform_fee')),
  status        text not null default 'waiting' check (status in ('waiting', 'approved', 'held', 'cancelled')),
  note          text check (length(note) <= 300),
  decided_by    uuid references app.staff (id) on delete set null,
  decided_at    timestamptz,
  payout_id     uuid references app.payout (id),
  created_at    timestamptz not null default now()
);
create index sub_payout_fleet on app.sub_payout (fleet_id, created_at desc);
create index sub_payout_decided_by on app.sub_payout (decided_by);
create index sub_payout_payout on app.sub_payout (payout_id);
create index sub_payout_waiting on app.sub_payout (created_at) where status = 'waiting';

create table app.sub_rating (
  id         uuid primary key default gen_random_uuid(),
  job_id     uuid not null references public.cleanguys_jobs (id) on delete cascade,
  fleet_id   uuid not null references public.cleanguys_fleets (id) on delete cascade,
  by_kind    text not null check (by_kind in ('staff', 'client')),
  by_staff   uuid references app.staff (id) on delete set null,
  stars      integer not null check (stars between 1 and 5),
  note       text check (length(note) <= 1000),
  created_at timestamptz not null default now(),
  unique (job_id, by_kind)
);
create index sub_rating_fleet on app.sub_rating (fleet_id, created_at desc);
create index sub_rating_by_staff on app.sub_rating (by_staff);

create table app.sub_flag (
  id         uuid primary key default gen_random_uuid(),
  fleet_id   uuid not null references public.cleanguys_fleets (id) on delete cascade,
  job_id     uuid references public.cleanguys_jobs (id) on delete set null,
  kind       text not null check (kind in ('low_rating', 'late', 'no_show', 'quality', 'damage', 'conduct', 'photos')),
  severity   text not null default 'minor' check (severity in ('minor', 'major')),
  note       text not null check (length(btrim(note)) between 3 and 1000),
  status     text not null default 'open' check (status in ('open', 'closed')),
  answer     text check (length(answer) <= 1000),
  raised_by  uuid references app.staff (id) on delete set null,
  closed_by  uuid references app.staff (id) on delete set null,
  closed_at  timestamptz,
  created_at timestamptz not null default now()
);
create index sub_flag_fleet on app.sub_flag (fleet_id, status, created_at desc);
create index sub_flag_job on app.sub_flag (job_id);
create index sub_flag_raised_by on app.sub_flag (raised_by);
create index sub_flag_closed_by on app.sub_flag (closed_by);

-- The portal's own notices (the bell): one row per notice, the same moment as the email.
create table app.sub_notice (
  id         bigint generated always as identity primary key,
  fleet_id   uuid not null references public.cleanguys_fleets (id) on delete cascade,
  code       text not null,
  title      text not null check (length(title) <= 200),
  url        text not null default '/subcontractor',
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index sub_notice_fleet on app.sub_notice (fleet_id, id desc);

do $$
declare t text;
begin
  foreach t in array array['sub_login', 'sub_session', 'sub_document', 'job_offer', 'job_issue', 'sub_payout', 'sub_rating', 'sub_flag', 'sub_notice'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ the subcontractor agreement, version 1
insert into app.agreement_version (kind, version, title, body, body_sha256) select 'subcontractor_agreement', 1, 'CleanGuys Subcontractor Agreement', b, app.sha256_hex(b) from (select
$body$# CleanGuys Subcontractor Agreement

## The parties
This agreement is between CleanGuys and {{company}} ("the Subcontractor"), represented by {{signer}}. The Subcontractor is an independent business, not an employee or agent of CleanGuys.

## The work
CleanGuys offers jobs through the subcontractor portal. The Subcontractor chooses which offers to accept. An accepted job is done on the agreed date, to the job details and the checklist, with before and after photos of every work area.

## Standards
- Arrive in the agreed window, or tell CleanGuys through the portal before it starts.
- Treat clients and their property with care. Report damage, access problems and extra work through the portal the same day.
- Never quote, invoice or take payment from a CleanGuys client directly, and never ask a client to book outside CleanGuys.

## Insurance and safety
The Subcontractor keeps commercial general liability insurance and a WSIB clearance (or a WSIB exemption where the law allows) for as long as it takes jobs, and uploads proof of each with its expiry date. When a document expires, offers stop until a new one is approved. The Subcontractor is responsible for the safety, training and equipment of its own workers.

## Payment
For each completed job, CleanGuys pays the payout shown on the offer, or for jobs from the Subcontractor's own partner site, the price before tax less the platform fee. Payouts are approved by CleanGuys and sent to the Subcontractor's payout account {{hold_days}} days after approval. A payout can be held while a client complaint about that job is open. The Subcontractor looks after its own taxes, including HST where it is registered.

## Quality
CleanGuys may rate each job and record quality concerns. Repeated concerns can pause offers. A job not done to the checklist is put right by the Subcontractor at no charge.

## Ending the agreement
Either party may end this agreement with 14 days notice in writing. Accepted jobs are still completed or handed back in good time. Clauses on client contact, confidentiality and payment of completed jobs survive the end of the agreement.

## Privacy
Client details are used only to do the job and are never kept, shared or used for marketing.
$body$ as b) x;

-- ------------------------------------------------------------------ helpers
create function app.job_service_slug(j public.cleanguys_jobs) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select slug from app.service where slug = replace(lower(btrim(j.service_type)), '_', '-')),
                  (select slug from app.service where lower(name) = lower(replace(btrim(j.service_type), '_', ' ')))) $$;
create function app.job_area_slug(j public.cleanguys_jobs) returns text language sql stable security definer set search_path = '' as $$
  select app.area_of(j.service_address ->> 'city', j.service_address ->> 'postal') $$;
-- The job's price before tax: the quote's total less its HST, or the job's own amount less HST.
create function app.job_net_cents(j public.cleanguys_jobs) returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select q.total_cents - q.tax_cents from public.cleanguys_quotes q where q.id = j.quote_id and q.total_cents > 0),
                  round(coalesce(j.final_amount_cad, j.quoted_amount_cad, 0) * 100 * 10000 / (10000 + app.setting_int('tax_rate_bp', 1300)))::integer) $$;
create function app.sub_default_payout(j public.cleanguys_jobs) returns integer language sql stable security definer set search_path = '' as $$
  select greatest(round(app.job_net_cents(j) * (100 - least(greatest(app.setting_int('sub_margin_pct', 30), 0), 95)) / 100.0)::integer, 0) $$;
create function app.sub_checklist_items(j public.cleanguys_jobs) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(app.setting('sub_checklists') -> app.job_service_slug(j), app.setting('sub_checklists') -> 'default', '[]'::jsonb) $$;
create function app.sub_portal_url(p_path text default '') returns text language sql stable security definer set search_path = '' as $$
  select app.setting_text('site_origin') || '/subcontractor' || coalesce(p_path, '') $$;

-- Tell a company: the email (in CleanGuys' look) and the portal bell, the same moment, once.
create function app.sub_tell(p_fleet uuid, p_code text, p_title text, p_path text, p_vars jsonb default '{}'::jsonb, p_dedupe text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets;
begin
  select * into f from public.cleanguys_fleets where id = p_fleet;
  if not found then return; end if;
  if p_dedupe is not null and exists (select 1 from app.sub_notice where fleet_id = p_fleet and code = p_code || ':' || p_dedupe) then return; end if;
  perform app.notify(p_code, f.owner_email, coalesce(p_vars, '{}'::jsonb) || jsonb_build_object('company', f.name, 'first_name', split_part(coalesce(f.contact_name, ''), ' ', 1),
    'title', p_title, 'url', app.sub_portal_url(p_path)), case when p_dedupe is null then null else p_code || ':' || p_dedupe end);
  insert into app.sub_notice (fleet_id, code, title, url) values (p_fleet, case when p_dedupe is null then p_code else p_code || ':' || p_dedupe end, left(p_title, 200), '/subcontractor' || coalesce(p_path, ''));
  perform app.live_bump(array['sub:' || p_fleet::text]);
end $$;

-- ------------------------------------------------------------------ onboarding checklist and status
create function app.sub_doc_ok(p_fleet uuid, p_kind text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.sub_document d where d.fleet_id = p_fleet and d.kind = p_kind and d.status = 'approved' and d.expires_on >= (now() at time zone 'America/Toronto')::date) $$;
create function app.sub_steps(f public.cleanguys_fleets) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'details', coalesce(btrim(f.legal_name), '') <> '' and coalesce(btrim(f.contact_name), '') <> '' and app.phone_e164(f.phone) is not null and coalesce(btrim(f.address), '') <> '' and coalesce(btrim(f.city), '') <> '',
    'services', coalesce(cardinality(f.services), 0) > 0 and coalesce(cardinality(f.service_areas), 0) > 0,
    'insurance', app.sub_doc_ok(f.id, 'insurance'),
    'wsib', app.sub_doc_ok(f.id, 'wsib'),
    'payouts', exists (select 1 from app.connect_account a where a.party_id = f.id and a.payouts_enabled),
    'agreement', f.agreement_signed_at is not null) $$;
create function app.sub_ready(f public.cleanguys_fleets) returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from jsonb_each(app.sub_steps(f)) s where s.value <> 'true'::jsonb) $$;

-- After any change: an onboarding company with every step done becomes active (the welcome email of 0029 follows);
-- an active company whose insurance or WSIB lapsed is paused; one paused for documents comes back once they are good.
create function app.sub_refresh(p_fleet uuid) returns text language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets; v_docs boolean;
begin
  select * into f from public.cleanguys_fleets where id = p_fleet for update;
  if not found then return null; end if;
  v_docs := app.sub_doc_ok(f.id, 'insurance') and app.sub_doc_ok(f.id, 'wsib');
  if f.status = 'onboarding' and app.sub_ready(f) then
    update public.cleanguys_fleets set status = 'active', activated_at = now(), paused_at = null, paused_reason = null, updated_at = now() where id = f.id;
    insert into app.activity (kind, summary, url) values ('subcontractor', f.name || ' finished onboarding and is active', '/staff/subcontractors/' || f.id);
    perform app.live_bump(array['subs', 'sub:' || f.id::text]);
    return 'active';
  elsif f.status = 'active' and not v_docs then
    update public.cleanguys_fleets set status = 'paused', paused_at = now(), paused_reason = 'documents', updated_at = now() where id = f.id;
    update app.job_offer set status = 'withdrawn', decided_at = now() where fleet_id = f.id and status = 'open';
    perform app.sub_tell(f.id, 'subcontractor_paused', 'Offers are paused: your insurance or WSIB proof has expired', '/onboarding', jsonb_build_object('reason', 'documents'), 'documents:' || to_char(now(), 'YYYY-MM-DD'));
    perform app.notify_staff('staff_subcontractor_document', array['dispatch'], f.name || ' is paused: a document expired', '/staff/subcontractors/' || f.id, jsonb_build_object('company', f.name), 'normal', 'sub_paused:' || f.id || ':' || to_char(now(), 'YYYY-MM-DD'));
    perform app.live_bump(array['subs', 'sub:' || f.id::text]);
    return 'paused';
  elsif f.status = 'paused' and f.paused_reason = 'documents' and v_docs and app.sub_ready(f) then
    update public.cleanguys_fleets set status = 'active', paused_at = null, paused_reason = null, updated_at = now() where id = f.id;
    perform app.sub_tell(f.id, 'subcontractor_resumed', 'Offers are back on: your documents are approved', '', '{}'::jsonb, 'resumed:' || to_char(now(), 'YYYY-MM-DD HH24:MI'));
    perform app.live_bump(array['subs', 'sub:' || f.id::text]);
    return 'active';
  end if;
  return f.status;
end $$;

-- ------------------------------------------------------------------ the public application
create function app.sub_apply(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(nullif(btrim(p ->> 'email'), ''));
  v_name text := nullif(left(btrim(p ->> 'company'), 120), '');
  v_phone text := app.phone_e164(p ->> 'phone');
  v_services text[]; v_areas text[]; v_slug text; f public.cleanguys_fleets;
begin
  if nullif(p ->> 'rate_key', '') is not null and not app.rate_limit('sub_apply:' || (p ->> 'rate_key'), 5, interval '1 hour') then
    raise exception 'You have sent several applications in a short time. Wait a little and try again.' using errcode = 'P0001';
  end if;
  if v_name is null or length(v_name) < 2 then raise exception 'Write your company''s name.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'contact', ''))) < 2 then raise exception 'Write the name of the person we talk to.' using errcode = 'P0001'; end if;
  if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'That email address does not look right. Check it and try again.' using errcode = 'P0001'; end if;
  if v_phone is null then raise exception 'That phone number does not look right. Include the area code.' using errcode = 'P0001'; end if;
  select array_agg(s.slug order by s.sort) into v_services from app.service s where s.active and s.slug in (select jsonb_array_elements_text(coalesce(p -> 'services', '[]'::jsonb)));
  select array_agg(a.slug order by a.sort) into v_areas from app.service_area a where a.active and a.slug in (select jsonb_array_elements_text(coalesce(p -> 'areas', '[]'::jsonb)));
  if v_services is null then raise exception 'Tick at least one service you do.' using errcode = 'P0001'; end if;
  if v_areas is null then raise exception 'Tick at least one area you work in.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.cleanguys_fleets where lower(owner_email) = v_email and status <> 'declined') then
    raise exception 'This email already has an application. Sign in to the subcontractor portal to see where it stands.' using errcode = 'P0001';
  end if;
  v_slug := left(trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g')), 40) || '-' || substr(md5(random()::text), 1, 5);
  insert into public.cleanguys_fleets (slug, name, owner_email, phone, contact_name, services, service_areas, years_experience, crew_size, about, status, applied_at, platform_fee_pct)
  values (v_slug, v_name, v_email, v_phone, left(btrim(p ->> 'contact'), 120), v_services, v_areas,
          case when coalesce(p ->> 'years', '') ~ '^[0-9]{1,2}$' then (p ->> 'years')::integer end,
          case when coalesce(p ->> 'crew_size', '') ~ '^[0-9]{1,3}$' and (p ->> 'crew_size')::integer > 0 then (p ->> 'crew_size')::integer end,
          nullif(left(btrim(p ->> 'about'), 1000), ''), 'applied', now(), 0)
  returning * into f;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, fleet_id, url)
  values ('Review subcontractor application: ' || f.name, array_to_string(v_services, ', ') || ' in ' || array_to_string(v_areas, ', '), 2, 'subcontractor', 'sub_application', 'dispatch',
          now() + interval '1 day', (now() at time zone 'America/Toronto')::date, f.id, '/staff/subcontractors/' || f.id);
  insert into app.activity (kind, summary, url) values ('subcontractor', 'Subcontractor application from ' || f.name, '/staff/subcontractors/' || f.id);
  perform app.notify('subcontractor_application_received', v_email, jsonb_build_object('company', f.name, 'first_name', split_part(coalesce(f.contact_name, ''), ' ', 1)), 'subcontractor_application_received:' || f.id);
  perform app.notify_staff('staff_subcontractor_application', array['dispatch'], 'New subcontractor application: ' || f.name, '/staff/subcontractors/' || f.id,
    jsonb_build_object('company', f.name, 'services', array_to_string(v_services, ', ')), 'normal', 'staff_subcontractor_application:' || f.id);
  perform app.live_bump(array['subs', 'todos', 'activity']);
  return jsonb_build_object('ok', true, 'company', f.name);
end $$;

-- ------------------------------------------------------------------ portal sign-in
create function app.sub_login_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(nullif(btrim(p ->> 'email'), '')); f public.cleanguys_fleets;
begin
  if nullif(p ->> 'rate_key', '') is not null and not app.rate_limit('sub_login:' || (p ->> 'rate_key'), 10, interval '1 hour') then
    raise exception 'That is a lot of sign-in links in a short time. Wait a little and try again.' using errcode = 'P0001';
  end if;
  if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'That email address does not look right.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  -- the same answer whether or not the email is known: the link only goes to a company's own address
  select * into f from public.cleanguys_fleets where lower(owner_email) = v_email and status not in ('declined', 'suspended') order by created_at limit 1;
  if found then
    insert into app.sub_login (token_sha256, fleet_id, expires_at) values (p ->> 'token_sha256', f.id, now() + make_interval(mins => app.setting_int('sub_login_minutes', 15)));
    perform app.notify('account_sign_in_link', v_email, jsonb_build_object('first_name', split_part(coalesce(f.contact_name, ''), ' ', 1), 'link', p ->> 'link'), 'sub_login:' || (p ->> 'token_sha256'));
  end if;
  return jsonb_build_object('ok', true);
end $$;
create function app.sub_login_finish(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare l app.sub_login;
begin
  if coalesce(p ->> 'session_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  update app.sub_login set used_at = now() where token_sha256 = p ->> 'token_sha256' and used_at is null and expires_at > now() returning * into l;
  if not found then raise exception 'This sign-in link has been used or has expired. Ask for a new one.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.cleanguys_fleets where id = l.fleet_id and status not in ('declined', 'suspended')) then raise exception 'This account cannot sign in.' using errcode = '42501'; end if;
  insert into app.sub_session (token_sha256, fleet_id, expires_at) values (p ->> 'session_sha256', l.fleet_id, now() + make_interval(days => app.setting_int('sub_session_days', 30)));
  return jsonb_build_object('ok', true, 'days', app.setting_int('sub_session_days', 30));
end $$;
-- The company of a portal session. Ended, expired, declined or suspended: sign in again.
create function app.sub_of(p jsonb) returns public.cleanguys_fleets language plpgsql security definer set search_path = '' as $$
declare s app.sub_session; f public.cleanguys_fleets;
begin
  select * into s from app.sub_session where token_sha256 = p ->> 'session' and ended_at is null and expires_at > now();
  if not found then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  select * into f from public.cleanguys_fleets where id = s.fleet_id and status not in ('declined', 'suspended');
  if not found then raise exception 'This account cannot sign in.' using errcode = '42501'; end if;
  if s.last_seen_at < now() - interval '5 minutes' then update app.sub_session set last_seen_at = now() where token_sha256 = s.token_sha256; end if;
  return f;
end $$;
create function app.sub_logout(p jsonb) returns jsonb language sql security definer set search_path = '' as $$
  update app.sub_session set ended_at = now() where token_sha256 = p ->> 'session' and ended_at is null returning jsonb_build_object('ok', true) $$;

-- ------------------------------------------------------------------ portal reads
create function app.sub_job_row(j public.cleanguys_jobs, p_full boolean) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', j.id, 'job_number', j.job_number, 'status', j.status, 'service', initcap(replace(j.service_type, '_', ' ')),
    'city', j.service_address ->> 'city', 'date', coalesce(j.scheduled_date, j.preferred_date), 'start', j.scheduled_time_start, 'end', j.scheduled_time_end,
    'payout_cents', j.sub_payout_cents, 'site', j.site_id is not null) ||
  case when p_full then jsonb_build_object(
    'address', concat_ws(', ', nullif(j.service_address ->> 'line1', ''), nullif(j.service_address ->> 'city', ''), nullif(j.service_address ->> 'postal', '')),
    'client', (select split_part(coalesce(c.name, ''), ' ', 1) from public.cleanguys_customers c where c.id = j.customer_id),
    'client_phone', (select c.phone from public.cleanguys_customers c where c.id = j.customer_id and j.status in ('scheduled', 'assigned', 'en_route', 'in_progress')),
    'notes', j.notes, 'lines', (select coalesce(jsonb_agg(jsonb_build_object('label', x.description, 'quantity', x.quantity)), '[]'::jsonb) from public.cleanguys_job_items x where x.job_id = j.id),
    'checklist', app.sub_checklist_items(j), 'ticked', j.sub_checklist,
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', ph.id, 'kind', ph.photo_type, 'key', ph.storage_key) order by ph.uploaded_at), '[]'::jsonb) from public.cleanguys_job_photos ph where ph.job_id = j.id and ph.storage_key is not null),
    'issues', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'body', i.body, 'status', i.status, 'answer', i.answer, 'created_at', i.created_at) order by i.created_at desc), '[]'::jsonb) from app.job_issue i where i.job_id = j.id),
    'done_at', j.sub_done_at)
  else jsonb_build_object('area', (select a.name from app.service_area a where a.slug = app.job_area_slug(j))) end $$;

create function app.sub_home(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); v_today date := (now() at time zone 'America/Toronto')::date;
begin
  return jsonb_build_object(
    'company', jsonb_build_object('id', f.id, 'name', f.name, 'status', f.status, 'paused_reason', f.paused_reason, 'contact_name', f.contact_name, 'legal_name', f.legal_name,
      'business_number', f.business_number, 'phone', f.phone, 'email', f.owner_email, 'address', f.address, 'city', f.city, 'postal', f.postal, 'services', to_jsonb(coalesce(f.services, '{}')),
      'areas', to_jsonb(coalesce(f.service_areas, '{}')), 'rating', f.rating, 'review_count', f.review_count, 'agreement_signed_at', f.agreement_signed_at),
    'steps', app.sub_steps(f),
    'documents', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'expires_on', d.expires_on, 'status', d.status, 'note', d.note, 'created_at', d.created_at, 'key', d.file_key) order by d.created_at desc), '[]'::jsonb)
                  from (select * from app.sub_document where fleet_id = f.id and status <> 'replaced' order by created_at desc limit 20) d),
    'payouts_account', (select jsonb_build_object('payouts_enabled', a.payouts_enabled, 'details_submitted', a.details_submitted, 'currently_due', a.currently_due) from app.connect_account a where a.party_id = f.id),
    'offers', (select coalesce(jsonb_agg(app.sub_job_row(j, false) || jsonb_build_object('offer_id', o.id, 'mode', o.mode, 'offer_payout_cents', o.payout_cents, 'expires_at', o.expires_at) order by o.expires_at), '[]'::jsonb)
               from app.job_offer o join public.cleanguys_jobs j on j.id = o.job_id where o.fleet_id = f.id and o.status = 'open' and o.expires_at > now()),
    'today', (select coalesce(jsonb_agg(app.sub_job_row(j, false) order by j.scheduled_time_start nulls last), '[]'::jsonb) from public.cleanguys_jobs j
              where j.fleet_id = f.id and j.scheduled_date = v_today and j.status in ('scheduled', 'assigned', 'en_route', 'in_progress')),
    'upcoming', (select coalesce(jsonb_agg(app.sub_job_row(j, false) order by j.scheduled_date, j.scheduled_time_start nulls last), '[]'::jsonb) from public.cleanguys_jobs j
                 where j.fleet_id = f.id and j.scheduled_date > v_today and j.status in ('scheduled', 'assigned')),
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'url', n.url, 'at', n.created_at, 'read', n.read_at is not null) order by n.id desc), '[]'::jsonb)
                from (select * from app.sub_notice where fleet_id = f.id order by id desc limit 20) n),
    'unread', (select count(*) from app.sub_notice where fleet_id = f.id and read_at is null),
    'options', jsonb_build_object(
      'services', (select jsonb_agg(jsonb_build_object('slug', slug, 'name', name) order by sort) from app.service where active),
      'areas', (select jsonb_agg(jsonb_build_object('slug', slug, 'name', name) order by sort) from app.service_area where active and kind = 'municipality')));
end $$;

create function app.sub_jobs(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p);
begin
  return jsonb_build_object(
    'open', (select coalesce(jsonb_agg(app.sub_job_row(j, false) order by j.scheduled_date nulls last, j.scheduled_time_start nulls last), '[]'::jsonb) from public.cleanguys_jobs j
             where j.fleet_id = f.id and j.status in ('scheduled', 'assigned', 'en_route', 'in_progress')),
    'done', (select coalesce(jsonb_agg(app.sub_job_row(j, false) order by j.sub_done_at desc nulls last), '[]'::jsonb) from
             (select * from public.cleanguys_jobs where fleet_id = f.id and status in ('completed', 'invoiced', 'paid') order by coalesce(sub_done_at, updated_at) desc limit 100) j));
end $$;

-- One job: an open offer shows the area, the date and the payout; a job of this company shows everything it needs.
create function app.sub_job(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); j public.cleanguys_jobs; o app.job_offer;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid;
  if not found then return null; end if;
  if j.fleet_id = f.id then return app.sub_job_row(j, true) || jsonb_build_object('mine', true); end if;
  select * into o from app.job_offer where job_id = j.id and fleet_id = f.id and status = 'open' and expires_at > now();
  if found then return app.sub_job_row(j, false) || jsonb_build_object('mine', false, 'offer_id', o.id, 'mode', o.mode, 'offer_payout_cents', o.payout_cents, 'expires_at', o.expires_at,
    'checklist', app.sub_checklist_items(j)); end if;
  return null;
end $$;

create function app.sub_earnings(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p);
begin
  return jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('job_number', j.job_number, 'service', initcap(replace(j.service_type, '_', ' ')), 'done_at', j.sub_done_at,
      'payout_cents', s.payout_cents, 'status', case when y.status = 'sent' then 'sent' when s.status = 'approved' then 'approved' else s.status end,
      'eligible_at', y.eligible_at, 'sent_at', y.sent_at) order by s.created_at desc), '[]'::jsonb)
    from app.sub_payout s join public.cleanguys_jobs j on j.id = s.job_id left join app.payout y on y.id = s.payout_id where s.fleet_id = f.id),
    'totals', (select jsonb_build_object('waiting', coalesce(sum(s.payout_cents) filter (where s.status = 'waiting' or s.status = 'approved' and coalesce(y.status, '') <> 'sent'), 0),
      'sent', coalesce(sum(s.payout_cents) filter (where y.status = 'sent'), 0)) from app.sub_payout s left join app.payout y on y.id = s.payout_id where s.fleet_id = f.id));
end $$;

-- ------------------------------------------------------------------ portal writes
create function app.sub_profile_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); v_bn text := nullif(upper(regexp_replace(coalesce(p ->> 'business_number', ''), '[^0-9A-Za-z]', '', 'g')), ''); v_services text[]; v_areas text[];
begin
  if app.phone_e164(p ->> 'phone') is null then raise exception 'That phone number does not look right. Include the area code.' using errcode = 'P0001'; end if;
  if v_bn is not null and v_bn !~ '^[0-9]{9}([A-Z]{2}[0-9]{4})?$' then raise exception 'Write the business number as 9 digits, or with its program account, like 123456789RT0001.' using errcode = 'P0001'; end if;
  select array_agg(s.slug order by s.sort) into v_services from app.service s where s.active and s.slug in (select jsonb_array_elements_text(coalesce(p -> 'services', '[]'::jsonb)));
  select array_agg(a.slug order by a.sort) into v_areas from app.service_area a where a.active and a.slug in (select jsonb_array_elements_text(coalesce(p -> 'areas', '[]'::jsonb)));
  if v_services is null then raise exception 'Tick at least one service you do.' using errcode = 'P0001'; end if;
  if v_areas is null then raise exception 'Tick at least one area you work in.' using errcode = 'P0001'; end if;
  update public.cleanguys_fleets set legal_name = nullif(left(btrim(p ->> 'legal_name'), 160), ''), contact_name = coalesce(nullif(left(btrim(p ->> 'contact_name'), 120), ''), contact_name),
    business_number = v_bn, phone = app.phone_e164(p ->> 'phone'), address = nullif(left(btrim(p ->> 'address'), 200), ''), city = nullif(left(btrim(p ->> 'city'), 80), ''),
    postal = nullif(upper(left(btrim(p ->> 'postal'), 10)), ''), services = v_services, service_areas = v_areas, updated_at = now()
  where id = f.id;
  perform app.sub_refresh(f.id);
  perform app.live_bump(array['subs', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true);
end $$;

create function app.sub_document_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); v_exp date; d app.sub_document;
begin
  if p ->> 'kind' not in ('insurance', 'wsib') then raise exception 'Choose which document this is.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'expires_on', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_exp := (p ->> 'expires_on')::date; end if;
  if v_exp is null then raise exception 'Enter the date the document expires.' using errcode = 'P0001'; end if;
  if v_exp <= (now() at time zone 'America/Toronto')::date then raise exception 'This document has already expired. Upload the current one.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'file_key', '') !~ ('^sub-docs/' || f.id::text || '/[a-z0-9/-]+\.(jpg|png|pdf)$') then raise exception 'The file did not save. Try again.' using errcode = 'P0001'; end if;
  update app.sub_document set status = 'replaced' where fleet_id = f.id and kind = p ->> 'kind' and status in ('waiting', 'rejected');
  insert into app.sub_document (fleet_id, kind, file_key, expires_on) values (f.id, p ->> 'kind', p ->> 'file_key', v_exp) returning * into d;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, fleet_id, url)
  values ('Check ' || case d.kind when 'insurance' then 'insurance' else 'WSIB' end || ' proof from ' || f.name, 'Expires ' || to_char(v_exp, 'FMMonth FMDD, YYYY'), 2, 'subcontractor', 'sub_document', 'dispatch',
          now() + interval '1 day', (now() at time zone 'America/Toronto')::date, f.id, '/staff/subcontractors/' || f.id);
  perform app.notify_staff('staff_subcontractor_document', array['dispatch'], f.name || ' uploaded ' || case d.kind when 'insurance' then 'insurance' else 'WSIB' end || ' proof', '/staff/subcontractors/' || f.id,
    jsonb_build_object('company', f.name, 'kind', d.kind), 'normal', 'staff_subcontractor_document:' || d.id);
  perform app.live_bump(array['subs', 'todos', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'id', d.id);
end $$;

-- The agreement: the facts it is filled with; the server makes the sign link (kit esign) and stores it.
create function app.sub_agreement_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p);
begin
  if f.agreement_signed_at is not null then raise exception 'Your agreement is already signed.' using errcode = 'P0001'; end if;
  if f.status not in ('onboarding', 'active', 'paused') then raise exception 'The agreement opens once your application is approved.' using errcode = 'P0001'; end if;
  if coalesce(btrim(f.legal_name), '') = '' then raise exception 'Fill in your business details first: the agreement is made out to your legal name.' using errcode = 'P0001'; end if;
  return jsonb_build_object('fleet_id', f.id, 'signer_name', coalesce(nullif(btrim(f.contact_name), ''), f.name), 'signer_email', f.owner_email,
    'fields', jsonb_build_object('company', f.legal_name || case when f.legal_name <> f.name then ' (operating as ' || f.name || ')' else '' end,
      'signer', coalesce(nullif(btrim(f.contact_name), ''), f.name), 'hold_days', app.setting_int('sub_payout_hold_days', 3)));
end $$;
create function app.sub_agreement_link(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p);
begin
  if not exists (select 1 from app.sign_request where id = (p ->> 'sign_request_id')::uuid and subject = 'sub:' || f.id and status = 'open') then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  update public.cleanguys_fleets set agreement_request_id = (p ->> 'sign_request_id')::uuid, updated_at = now() where id = f.id;
  return jsonb_build_object('ok', true);
end $$;
create function app.sub_agreement_signed() returns trigger language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets;
begin
  if new.status = 'signed' and old.status is distinct from 'signed' and new.subject like 'sub:%' then
    select * into f from public.cleanguys_fleets where agreement_request_id = new.id for update;
    if f.id is null then return new; end if;
    update public.cleanguys_fleets set agreement_signed_at = now(), updated_at = now() where id = f.id;
    perform app.sub_tell(f.id, 'subcontractor_agreement_signed', 'Your subcontractor agreement is signed', '/onboarding', '{}'::jsonb, new.id::text);
    perform app.sub_refresh(f.id);
  end if;
  return new;
end $$;
create trigger sign_request_sub_signed after update of status on app.sign_request for each row execute function app.sub_agreement_signed();

-- Payouts account: the party for the kit's Connect onboarding (the company id is the party), and every sync of the
-- account (return page or webhook) checks the onboarding steps again.
create function app.sub_payout_party(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p);
begin
  if f.status not in ('onboarding', 'active', 'paused') then raise exception 'Payouts open once your application is approved.' using errcode = 'P0001'; end if;
  return jsonb_build_object('party', jsonb_build_object('id', f.id, 'email', f.owner_email, 'name', coalesce(f.legal_name, f.name)),
    'account_id', (select account_id from app.connect_account where party_id = f.id));
end $$;
create function app.connect_account_sub() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.cleanguys_fleets where id = new.party_id) then perform app.sub_refresh(new.party_id); end if;
  return new;
end $$;
create trigger connect_account_sub after insert or update on app.connect_account for each row execute function app.connect_account_sub();

-- Answer an offer. First come: the first yes takes the job and the other open offers close as taken.
create function app.sub_offer_answer(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); o app.job_offer; j public.cleanguys_jobs;
begin
  select * into o from app.job_offer where id = (p ->> 'offer_id')::uuid and fleet_id = f.id for update;
  if not found then raise exception 'That offer was not found.' using errcode = 'P0001'; end if;
  select * into j from public.cleanguys_jobs where id = o.job_id for update;
  if o.status = 'taken' or o.status = 'open' and j.fleet_id is not null and j.fleet_id <> f.id then
    update app.job_offer set status = 'taken', decided_at = coalesce(decided_at, now()) where id = o.id and status = 'open';
    raise exception 'Another company took this job first.' using errcode = 'P0001';
  end if;
  if o.status <> 'open' or o.expires_at <= now() then raise exception 'This offer is closed.' using errcode = 'P0001'; end if;
  if not coalesce((p ->> 'accept')::boolean, false) then
    update app.job_offer set status = 'declined', decided_at = now(), decline_reason = nullif(left(btrim(p ->> 'reason'), 300), '') where id = o.id;
    if not exists (select 1 from app.job_offer where job_id = j.id and status = 'open') and j.fleet_id is null then
      insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
      values ('Find a subcontractor for job ' || j.job_number, 'Every offer was declined.', 1, 'subcontractor', 'offer_unfilled', 'dispatch', now() + interval '2 hours', (now() at time zone 'America/Toronto')::date, j.id, '/staff/jobs/' || j.id);
      perform app.notify_staff('staff_offer_unfilled', array['dispatch'], 'No subcontractor took job ' || j.job_number, '/staff/jobs/' || j.id, jsonb_build_object('job_number', j.job_number), 'urgent', 'staff_offer_unfilled:' || j.id || ':' || o.id);
    end if;
    perform app.live_bump(array['jobs', 'sub:' || f.id::text]);
    return jsonb_build_object('ok', true, 'status', 'declined');
  end if;
  if f.status <> 'active' then raise exception 'Your account is not taking jobs right now. Check your onboarding page.' using errcode = 'P0001'; end if;
  if j.status not in ('quote_accepted', 'requested', 'scheduled', 'assigned') then raise exception 'This job is no longer open.' using errcode = 'P0001'; end if;
  update public.cleanguys_jobs set fleet_id = f.id, sub_payout_cents = o.payout_cents, sub_accepted_at = now(), scheduled_date = coalesce(scheduled_date, preferred_date),
    status = case when status in ('requested', 'quote_accepted') then 'scheduled' else status end, updated_at = now() where id = j.id;
  update app.job_offer set status = 'accepted', decided_at = now() where id = o.id;
  update app.job_offer set status = 'taken', decided_at = now() where job_id = j.id and status = 'open' and id <> o.id;
  update app.todo set done_at = now(), closed_by = 'rule' where job_id = j.id and kind = 'offer_unfilled' and done_at is null;
  perform app.sub_tell(f.id, 'subcontractor_job_confirmed', 'Job ' || j.job_number || ' is yours', '/jobs/' || j.id,
    jsonb_build_object('job_number', j.job_number, 'service', initcap(replace(j.service_type, '_', ' ')), 'date', to_char(coalesce(j.scheduled_date, j.preferred_date), 'FMDay, FMMonth FMDD'),
      'payout', app.money(o.payout_cents)), j.id::text);
  perform app.notify_staff('staff_offer_accepted', array['dispatch'], f.name || ' took job ' || j.job_number, '/staff/jobs/' || j.id, jsonb_build_object('job_number', j.job_number, 'company', f.name), 'normal', 'staff_offer_accepted:' || j.id);
  insert into app.activity (kind, summary, url) values ('job', f.name || ' accepted job ' || j.job_number, '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'todos', 'activity', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'status', 'accepted', 'job_id', j.id);
end $$;

create function app.sub_checklist_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); j public.cleanguys_jobs; v_n integer; v jsonb := '{}'::jsonb; k text;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid and fleet_id = f.id for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.status not in ('scheduled', 'assigned', 'en_route', 'in_progress') then raise exception 'This job is % and its checklist is closed.', replace(j.status, '_', ' ') using errcode = 'P0001'; end if;
  v_n := jsonb_array_length(app.sub_checklist_items(j));
  for k in select jsonb_array_elements_text(coalesce(p -> 'ticked', '[]'::jsonb)) loop
    if k ~ '^[0-9]{1,2}$' and k::integer < v_n then v := v || jsonb_build_object(k, true); end if;
  end loop;
  update public.cleanguys_jobs set sub_checklist = v, updated_at = now() where id = j.id;
  return jsonb_build_object('ok', true, 'ticked', v);
end $$;

create function app.sub_photo_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); j public.cleanguys_jobs;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid and fleet_id = f.id;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.status not in ('scheduled', 'assigned', 'en_route', 'in_progress') then raise exception 'Photos are added while the job is open.' using errcode = 'P0001'; end if;
  if p ->> 'kind' not in ('before', 'after') then raise exception 'Choose before or after.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'key', '') !~ ('^job-photos/' || j.id::text || '/[a-z0-9/-]+\.(jpg|png)$') then raise exception 'The photo did not save. Try again.' using errcode = 'P0001'; end if;
  if (select count(*) from public.cleanguys_job_photos where job_id = j.id) >= 40 then raise exception 'A job keeps 40 photos at most.' using errcode = 'P0001'; end if;
  insert into public.cleanguys_job_photos (job_id, fleet_id, photo_type, storage_key) values (j.id, f.id, p ->> 'kind', p ->> 'key');
  perform app.live_bump(array['jobs', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true);
end $$;

-- On the way, started, done. Done needs a before and an after photo and every checklist line ticked; it makes the
-- payout line for Finance to approve. The client's emails for each step follow from 0029.
create function app.sub_job_status(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); j public.cleanguys_jobs; v_to text := p ->> 'status'; v_net integer; v_pay integer; v_rule text; s app.sub_payout;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid and fleet_id = f.id for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if not (v_to = 'en_route' and j.status in ('scheduled', 'assigned') or v_to = 'in_progress' and j.status in ('scheduled', 'assigned', 'en_route') or v_to = 'completed' and j.status = 'in_progress') then
    raise exception 'This job is % and cannot be marked %.', replace(j.status, '_', ' '), replace(v_to, '_', ' ') using errcode = 'P0001';
  end if;
  if v_to <> 'completed' and j.scheduled_date is distinct from (now() at time zone 'America/Toronto')::date then raise exception 'This job is booked for another day.' using errcode = 'P0001'; end if;
  if v_to = 'completed' then
    if not exists (select 1 from public.cleanguys_job_photos where job_id = j.id and photo_type = 'before' and storage_key is not null) then raise exception 'Add at least one before photo first.' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.cleanguys_job_photos where job_id = j.id and photo_type = 'after' and storage_key is not null) then raise exception 'Add at least one after photo first.' using errcode = 'P0001'; end if;
    if (select count(*) from jsonb_object_keys(j.sub_checklist)) < jsonb_array_length(app.sub_checklist_items(j)) then raise exception 'Tick every line of the checklist first.' using errcode = 'P0001'; end if;
  end if;
  update public.cleanguys_jobs set status = v_to, sub_done_at = case when v_to = 'completed' then now() else sub_done_at end, updated_at = now() where id = j.id;
  insert into app.status_history (kind, subject_id, from_status, to_status) values ('job', j.id, j.status, v_to);
  if v_to = 'completed' then
    v_net := app.job_net_cents(j);
    if j.site_id is not null then
      v_pay := v_net - round(v_net * app.wl_fee_bps(j.site_id) / 10000.0)::integer; v_rule := 'platform_fee';
    else
      v_pay := coalesce(j.sub_payout_cents, app.sub_default_payout(j)); v_rule := case when j.sub_payout_cents is null then 'margin' else 'offer' end;
    end if;
    if v_pay > 0 then
      insert into app.sub_payout (job_id, fleet_id, gross_cents, payout_cents, kept_cents, rule) values (j.id, f.id, v_net, v_pay, v_net - v_pay, v_rule)
      on conflict (job_id) do nothing returning * into s;
      if s.id is not null then
        insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, fleet_id, url)
        values ('Approve the payout for job ' || j.job_number, f.name || ': ' || app.money(v_pay), 2, 'subcontractor', 'sub_payout', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, j.id, f.id, '/staff/payouts');
        perform app.notify_staff('staff_payout_approval', array['finance'], 'Payout to approve: ' || f.name || ', job ' || j.job_number, '/staff/payouts',
          jsonb_build_object('company', f.name, 'job_number', j.job_number, 'amount', app.money(v_pay)), 'normal', 'staff_payout_approval:' || j.id);
      end if;
    end if;
    perform app.notify_staff('staff_job_done', array['dispatch'], f.name || ' finished job ' || j.job_number, '/staff/jobs/' || j.id, jsonb_build_object('job_number', j.job_number, 'company', f.name), 'normal', 'staff_job_done:' || j.id);
    insert into app.activity (kind, summary, url) values ('job', 'Job ' || j.job_number || ' completed by ' || f.name, '/staff/jobs/' || j.id);
  end if;
  perform app.live_bump(array['jobs', 'todos', 'activity', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'status', v_to);
end $$;

create function app.sub_issue_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p); j public.cleanguys_jobs; i app.job_issue;
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid and fleet_id = f.id;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if p ->> 'kind' not in ('access', 'weather', 'damage', 'extra_work', 'client', 'safety', 'other') then raise exception 'Choose what the problem is about.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'body', ''))) < 5 then raise exception 'Say what happened in a few words.' using errcode = 'P0001'; end if;
  insert into app.job_issue (job_id, fleet_id, kind, body) values (j.id, f.id, p ->> 'kind', left(btrim(p ->> 'body'), 2000)) returning * into i;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, fleet_id, url)
  values ('Answer ' || f.name || ' on job ' || j.job_number || ': ' || replace(i.kind, '_', ' '), left(i.body, 200), 1, 'subcontractor', 'job_issue', 'dispatch', now() + interval '1 hour', (now() at time zone 'America/Toronto')::date, j.id, f.id, '/staff/jobs/' || j.id);
  perform app.notify_staff('staff_job_issue', array['dispatch'], f.name || ' reports a problem on job ' || j.job_number, '/staff/jobs/' || j.id,
    jsonb_build_object('company', f.name, 'job_number', j.job_number, 'kind', replace(i.kind, '_', ' '), 'body', left(i.body, 300)), 'urgent', 'staff_job_issue:' || i.id);
  perform app.live_bump(array['jobs', 'todos', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'id', i.id);
end $$;

create function app.sub_notices_read(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p);
begin
  update app.sub_notice set read_at = now() where fleet_id = f.id and read_at is null;
  return jsonb_build_object('ok', true);
end $$;

-- The portal's live updates: the version of this company's own topic.
create function app.sub_live(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p);
begin
  return jsonb_build_object('sub', coalesce((select version from app.live_topic where topic = 'sub:' || f.id::text), 0));
end $$;

-- A file the portal may show this company: its own document, or a photo of its own job.
create function app.sub_file_ok(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets := app.sub_of(p);
begin
  return jsonb_build_object('ok', exists (select 1 from app.sub_document where fleet_id = f.id and file_key = p ->> 'key')
    or exists (select 1 from public.cleanguys_job_photos ph join public.cleanguys_jobs j on j.id = ph.job_id where ph.storage_key = p ->> 'key' and j.fleet_id = f.id));
end $$;

-- ------------------------------------------------------------------ staff
create function app.subs_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'status', f.status, 'paused_reason', f.paused_reason, 'contact_name', f.contact_name, 'email', f.owner_email, 'phone', f.phone,
      'services', to_jsonb(coalesce(f.services, '{}')), 'areas', to_jsonb(coalesce(f.service_areas, '{}')), 'rating', f.rating, 'review_count', f.review_count,
      'open_flags', (select count(*) from app.sub_flag x where x.fleet_id = f.id and x.status = 'open'),
      'docs_waiting', (select count(*) from app.sub_document d where d.fleet_id = f.id and d.status = 'waiting'),
      'next_expiry', (select min(d.expires_on) from app.sub_document d where d.fleet_id = f.id and d.status = 'approved'),
      'steps', app.sub_steps(f), 'applied_at', coalesce(f.applied_at, f.created_at)) order by f.created_at desc), '[]'::jsonb)
  from (select * from public.cleanguys_fleets where not is_cleanguys and case coalesce(p ->> 'filter', 'all')
          when 'applied' then status in ('applied', 'pending') when 'onboarding' then status = 'onboarding' when 'active' then status = 'active'
          when 'paused' then status in ('paused', 'suspended') else true end order by created_at desc limit 300) f $$;

create function app.sub_get(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'name', f.name, 'status', f.status, 'paused_reason', f.paused_reason, 'decline_reason', f.decline_reason, 'contact_name', f.contact_name,
    'legal_name', f.legal_name, 'business_number', f.business_number, 'email', f.owner_email, 'phone', f.phone, 'address', f.address, 'city', f.city, 'postal', f.postal,
    'years', f.years_experience, 'crew_size', f.crew_size, 'about', f.about, 'services', to_jsonb(coalesce(f.services, '{}')), 'areas', to_jsonb(coalesce(f.service_areas, '{}')),
    'rating', f.rating, 'review_count', f.review_count, 'applied_at', coalesce(f.applied_at, f.created_at), 'activated_at', f.activated_at, 'agreement_signed_at', f.agreement_signed_at,
    'decided_by', (select name from app.staff where id = f.decided_by), 'steps', app.sub_steps(f),
    'payouts_account', (select jsonb_build_object('payouts_enabled', a.payouts_enabled, 'currently_due', a.currently_due) from app.connect_account a where a.party_id = f.id),
    'documents', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'expires_on', d.expires_on, 'status', d.status, 'note', d.note, 'key', d.file_key, 'created_at', d.created_at,
                  'reviewed_by', (select name from app.staff where id = d.reviewed_by)) order by d.created_at desc), '[]'::jsonb) from app.sub_document d where d.fleet_id = f.id and d.status <> 'replaced'),
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'job_number', j.job_number, 'status', j.status, 'date', j.scheduled_date, 'service', initcap(replace(j.service_type, '_', ' '))) order by j.scheduled_date desc nulls last), '[]'::jsonb)
             from (select * from public.cleanguys_jobs where fleet_id = f.id order by scheduled_date desc nulls last limit 50) j),
    'ratings', (select coalesce(jsonb_agg(jsonb_build_object('stars', r.stars, 'by', r.by_kind, 'note', r.note, 'job_number', (select job_number from public.cleanguys_jobs where id = r.job_id), 'created_at', r.created_at) order by r.created_at desc), '[]'::jsonb)
                from (select * from app.sub_rating where fleet_id = f.id order by created_at desc limit 50) r),
    'flags', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'severity', x.severity, 'note', x.note, 'status', x.status, 'answer', x.answer, 'created_at', x.created_at,
                'job_number', (select job_number from public.cleanguys_jobs where id = x.job_id), 'raised_by', coalesce((select name from app.staff where id = x.raised_by), 'automatic')) order by x.created_at desc), '[]'::jsonb)
              from app.sub_flag x where x.fleet_id = f.id),
    'payouts', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'job_number', (select job_number from public.cleanguys_jobs where id = s.job_id), 'payout_cents', s.payout_cents, 'status', s.status, 'created_at', s.created_at) order by s.created_at desc), '[]'::jsonb)
                from app.sub_payout s where s.fleet_id = f.id))
  from public.cleanguys_fleets f where f.id = (p ->> 'id')::uuid $$;

-- Approve an application (the company may sign in and onboard) or decline it with a reason.
create function app.sub_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets;
begin
  select * into f from public.cleanguys_fleets where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That company was not found.' using errcode = 'P0001'; end if;
  if f.status not in ('applied', 'pending') then raise exception 'This application was already answered.' using errcode = 'P0001'; end if;
  if coalesce((p ->> 'approve')::boolean, false) then
    update public.cleanguys_fleets set status = 'onboarding', decided_at = now(), decided_by = app.actor(), updated_at = now() where id = f.id;
    perform app.sub_tell(f.id, 'subcontractor_onboarding', 'Your application is approved: set up your account', '/onboarding', jsonb_build_object('sign_in_url', app.sub_portal_url('/sign-in')), 'approved');
  else
    if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then raise exception 'Write the reason. It goes to the applicant.' using errcode = 'P0001'; end if;
    update public.cleanguys_fleets set status = 'declined', decided_at = now(), decided_by = app.actor(), decline_reason = left(btrim(p ->> 'reason'), 500), updated_at = now() where id = f.id;
    perform app.notify('subcontractor_application_declined', f.owner_email, jsonb_build_object('company', f.name, 'first_name', split_part(coalesce(f.contact_name, ''), ' ', 1), 'reason', left(btrim(p ->> 'reason'), 500)), 'subcontractor_application_declined:' || f.id);
  end if;
  update app.todo set done_at = now(), closed_by = 'rule' where fleet_id = f.id and kind = 'sub_application' and done_at is null;
  insert into app.activity (kind, summary, url) values ('subcontractor', f.name || case when coalesce((p ->> 'approve')::boolean, false) then ' approved to onboard' else ' declined' end, '/staff/subcontractors/' || f.id);
  perform app.live_bump(array['subs', 'todos', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

create function app.sub_document_review(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d app.sub_document; v_ok boolean := coalesce((p ->> 'approve')::boolean, false); v_label text;
begin
  select * into d from app.sub_document where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That document was not found.' using errcode = 'P0001'; end if;
  if d.status <> 'waiting' then raise exception 'This document was already checked.' using errcode = 'P0001'; end if;
  if not v_ok and length(btrim(coalesce(p ->> 'note', ''))) < 3 then raise exception 'Write what is wrong. It goes to the company.' using errcode = 'P0001'; end if;
  v_label := case d.kind when 'insurance' then 'insurance' else 'WSIB' end;
  if v_ok then
    update app.sub_document set status = 'replaced' where fleet_id = d.fleet_id and kind = d.kind and status = 'approved' and id <> d.id;
  end if;
  update app.sub_document set status = case when v_ok then 'approved' else 'rejected' end, note = nullif(left(btrim(p ->> 'note'), 500), ''), reviewed_by = app.actor(), reviewed_at = now() where id = d.id;
  update app.todo set done_at = now(), closed_by = 'rule' where fleet_id = d.fleet_id and kind = 'sub_document' and done_at is null
     and not exists (select 1 from app.sub_document x where x.fleet_id = d.fleet_id and x.status = 'waiting');
  perform app.sub_tell(d.fleet_id, case when v_ok then 'subcontractor_document_approved' else 'subcontractor_document_rejected' end,
    case when v_ok then 'Your ' || v_label || ' proof is approved' else 'Your ' || v_label || ' proof needs another look' end, '/onboarding',
    jsonb_build_object('kind', v_label, 'expires_on', to_char(d.expires_on, 'FMMonth FMDD, YYYY'), 'note', nullif(left(btrim(p ->> 'note'), 500), '')), d.id::text);
  perform app.sub_refresh(d.fleet_id);
  perform app.live_bump(array['subs', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

-- Dispatch pause or resume a company; only an Admin suspends (that also ends its sessions).
create function app.sub_set_status(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.cleanguys_fleets; v_to text := p ->> 'status'; v_reason text := nullif(left(btrim(p ->> 'reason'), 300), '');
begin
  select * into f from public.cleanguys_fleets where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That company was not found.' using errcode = 'P0001'; end if;
  if v_to not in ('paused', 'active', 'suspended') then raise exception 'Choose pause, resume or suspend.' using errcode = 'P0001'; end if;
  if v_to = 'suspended' and current_setting('app.staff_role', true) <> 'admin' then raise exception 'Only an Admin can suspend a company.' using errcode = '42501'; end if;
  if v_to <> 'active' and v_reason is null then raise exception 'Write the reason. It goes to the company.' using errcode = 'P0001'; end if;
  if v_to = 'active' then
    if f.status not in ('paused', 'suspended') then raise exception 'Only a paused or suspended company can be resumed.' using errcode = 'P0001'; end if;
    if not app.sub_ready(f) then raise exception 'This company has onboarding steps left (documents, payouts or the agreement).' using errcode = 'P0001'; end if;
    update public.cleanguys_fleets set status = 'active', paused_at = null, paused_reason = null, updated_at = now() where id = f.id;
    perform app.sub_tell(f.id, 'subcontractor_resumed', 'Offers are back on for your company', '', '{}'::jsonb, 'resumed:' || to_char(now(), 'YYYY-MM-DD HH24:MI'));
  else
    if f.status not in ('active', 'paused', 'onboarding') then raise exception 'This company is % and cannot be %.', f.status, v_to using errcode = 'P0001'; end if;
    update public.cleanguys_fleets set status = v_to, paused_at = now(), paused_reason = v_reason, updated_at = now() where id = f.id;
    update app.job_offer set status = 'withdrawn', decided_at = now() where fleet_id = f.id and status = 'open';
    if v_to = 'suspended' then update app.sub_session set ended_at = now() where fleet_id = f.id and ended_at is null; end if;
    perform app.notify('subcontractor_paused', f.owner_email, jsonb_build_object('company', f.name, 'first_name', split_part(coalesce(f.contact_name, ''), ' ', 1), 'reason', v_reason,
      'url', app.sub_portal_url(), 'suspended', v_to = 'suspended'), 'subcontractor_paused:' || f.id || ':' || to_char(now(), 'YYYY-MM-DD HH24:MI'));
    insert into app.sub_notice (fleet_id, code, title) values (f.id, 'subcontractor_paused', 'Offers are paused: ' || v_reason);
  end if;
  insert into app.activity (kind, summary, url) values ('subcontractor', f.name || ' ' || case v_to when 'active' then 'resumed' else v_to end, '/staff/subcontractors/' || f.id);
  perform app.live_bump(array['subs', 'activity', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true);
end $$;

-- The companies that can take a job (active, the service, the area), with their open offer and rating, best first.
create function app.job_subs(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'default_payout_cents', app.sub_default_payout(j), 'net_cents', app.job_net_cents(j), 'margin_pct', app.setting_int('sub_margin_pct', 30),
    'service', app.job_service_slug(j), 'area', app.job_area_slug(j), 'payout_cents', j.sub_payout_cents,
    'matching', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'rating', f.rating, 'review_count', f.review_count,
        'open_flags', (select count(*) from app.sub_flag x where x.fleet_id = f.id and x.status = 'open')) order by f.rating desc nulls last, f.name), '[]'::jsonb)
      from public.cleanguys_fleets f where f.status = 'active' and not f.is_cleanguys and app.job_service_slug(j) = any (f.services) and app.job_area_slug(j) = any (f.service_areas)),
    'offers', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'company', (select name from public.cleanguys_fleets where id = o.fleet_id), 'mode', o.mode, 'status', o.status,
        'payout_cents', o.payout_cents, 'expires_at', o.expires_at, 'reason', o.decline_reason, 'created_at', o.created_at) order by o.created_at desc), '[]'::jsonb) from app.job_offer o where o.job_id = j.id),
    'issues', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'company', (select name from public.cleanguys_fleets where id = i.fleet_id), 'kind', i.kind, 'body', i.body, 'status', i.status, 'answer', i.answer, 'created_at', i.created_at) order by i.created_at desc), '[]'::jsonb) from app.job_issue i where i.job_id = j.id),
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('kind', ph.photo_type, 'key', ph.storage_key) order by ph.uploaded_at), '[]'::jsonb) from public.cleanguys_job_photos ph where ph.job_id = j.id and ph.storage_key is not null),
    'rating', (select jsonb_build_object('stars', r.stars, 'note', r.note) from app.sub_rating r where r.job_id = j.id and r.by_kind = 'staff'),
    'client_rating', (select jsonb_build_object('stars', r.stars, 'note', r.note) from app.sub_rating r where r.job_id = j.id and r.by_kind = 'client'),
    'payout', (select jsonb_build_object('payout_cents', s.payout_cents, 'status', s.status, 'kept_cents', s.kept_cents) from app.sub_payout s where s.job_id = j.id),
    'checklist', app.sub_checklist_items(j), 'ticked', j.sub_checklist)
  from public.cleanguys_jobs j where j.id = (p ->> 'id')::uuid $$;

-- Offer a job: to every matching company (first come) or to the companies Dispatch pick (assigned). The payout is
-- the price before tax less the margin unless Dispatch set another.
create function app.job_offer_make(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; v_mode text := coalesce(p ->> 'mode', 'first_come'); v_pay integer; v_exp timestamptz; v_day date; f record; n integer := 0; v_ids uuid[];
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.site_id is not null then raise exception 'This job is from a partner site and belongs to its company.' using errcode = 'P0001'; end if;
  if j.fleet_id is not null then raise exception 'This job already has a company. Take it back first to offer it again.' using errcode = 'P0001'; end if;
  if j.status not in ('quote_accepted', 'requested', 'scheduled', 'assigned') then raise exception 'This job is % and cannot be offered.', replace(j.status, '_', ' ') using errcode = 'P0001'; end if;
  v_day := coalesce(j.scheduled_date, j.preferred_date);
  if v_day is null then raise exception 'Set the job''s date first: companies accept a job for a day.' using errcode = 'P0001'; end if;
  if v_day < (now() at time zone 'America/Toronto')::date then raise exception 'The job''s date has passed. Set a new date first.' using errcode = 'P0001'; end if;
  if v_mode not in ('first_come', 'assigned') then raise exception 'Choose first come or assigned.' using errcode = 'P0001'; end if;
  v_pay := case when nullif(btrim(coalesce(p ->> 'payout', '')), '') is null then app.sub_default_payout(j) else app.cents(p ->> 'payout') end;
  if v_pay is null or v_pay <= 0 then raise exception 'Enter the payout in dollars.' using errcode = 'P0001'; end if;
  if v_pay > app.job_net_cents(j) and app.job_net_cents(j) > 0 then raise exception 'The payout is more than the job''s price before tax.' using errcode = 'P0001'; end if;
  v_exp := least(now() + make_interval(hours => greatest(app.setting_int('sub_offer_hours', 24), 1)), greatest(v_day::timestamp at time zone 'America/Toronto', now() + interval '1 hour'));
  if v_mode = 'assigned' then
    select array_agg(x::uuid) into v_ids from jsonb_array_elements_text(coalesce(p -> 'fleet_ids', '[]'::jsonb)) x where x ~ '^[0-9a-f-]{36}$';
    if v_ids is null then raise exception 'Choose the company to assign.' using errcode = 'P0001'; end if;
  end if;
  update app.job_offer set status = 'withdrawn', decided_at = now() where job_id = j.id and status = 'open';
  for f in select x.* from public.cleanguys_fleets x where x.status = 'active' and not x.is_cleanguys
             and (v_mode = 'first_come' and app.job_service_slug(j) = any (x.services) and app.job_area_slug(j) = any (x.service_areas) or v_mode = 'assigned' and x.id = any (v_ids)) loop
    insert into app.job_offer (job_id, fleet_id, mode, payout_cents, expires_at, offered_by) values (j.id, f.id, v_mode, v_pay, v_exp, app.actor());
    perform app.sub_tell(f.id, case when v_mode = 'assigned' then 'subcontractor_job_assigned' else 'subcontractor_job_offer' end,
      case when v_mode = 'assigned' then 'Job ' || j.job_number || ' is offered to you' else 'New job offer: ' || initcap(replace(j.service_type, '_', ' ')) || ' on ' || to_char(v_day, 'FMMonth FMDD') end,
      '/jobs/' || j.id, jsonb_build_object('job_number', j.job_number, 'service', initcap(replace(j.service_type, '_', ' ')), 'date', to_char(v_day, 'FMDay, FMMonth FMDD'),
        'area', coalesce(j.service_address ->> 'city', ''), 'payout', app.money(v_pay), 'expires', to_char(v_exp at time zone 'America/Toronto', 'FMMonth FMDD at FMHH12:MI am'),
        'soon', v_day <= (now() at time zone 'America/Toronto')::date + 1), j.id::text || ':' || to_char(now(), 'YYYYMMDDHH24MISS'));
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'No active company does % in this area yet. Assign one by hand, or add a company.', initcap(replace(j.service_type, '_', ' ')) using errcode = 'P0001'; end if;
  update public.cleanguys_jobs set sub_payout_cents = v_pay, updated_at = now() where id = j.id;
  insert into app.activity (kind, summary, url) values ('job', 'Job ' || j.job_number || ' offered to ' || n || case when n = 1 then ' company' else ' companies' end, '/staff/jobs/' || j.id);
  perform app.live_bump(array['jobs', 'activity']);
  return jsonb_build_object('ok', true, 'offered', n);
end $$;

-- Take a job back: open offers close, or the company that has it loses it (told at once, by text too when it is soon).
create function app.job_offer_withdraw(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs; v_reason text := nullif(left(btrim(p ->> 'reason'), 300), '');
begin
  select * into j from public.cleanguys_jobs where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.site_id is not null then raise exception 'This job is from a partner site and belongs to its company.' using errcode = 'P0001'; end if;
  if j.fleet_id is not null then
    if j.status not in ('scheduled', 'assigned') then raise exception 'This job is % and cannot be taken back.', replace(j.status, '_', ' ') using errcode = 'P0001'; end if;
    if v_reason is null then raise exception 'Write the reason. It goes to the company.' using errcode = 'P0001'; end if;
    perform app.sub_tell(j.fleet_id, 'subcontractor_job_removed', 'Job ' || j.job_number || ' was taken back', '', jsonb_build_object('job_number', j.job_number,
      'date', to_char(j.scheduled_date, 'FMDay, FMMonth FMDD'), 'reason', v_reason, 'soon', j.scheduled_date <= (now() at time zone 'America/Toronto')::date + 1), j.id::text || ':' || to_char(now(), 'YYYYMMDDHH24MISS'));
    update public.cleanguys_jobs set fleet_id = null, sub_accepted_at = null, sub_checklist = '{}'::jsonb, status = 'quote_accepted', updated_at = now() where id = j.id;
  end if;
  update app.job_offer set status = 'withdrawn', decided_at = now() where job_id = j.id and status = 'open';
  perform app.live_bump(array['jobs']);
  return jsonb_build_object('ok', true);
end $$;

-- A rating of a job: by Dispatch (after the photos) or by the client (their account). A low one raises a flag.
create function app.sub_rate_do(p_job uuid, p_kind text, p_stars integer, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs;
begin
  select * into j from public.cleanguys_jobs where id = p_job;
  if j.fleet_id is null then raise exception 'This job has no company to rate.' using errcode = 'P0001'; end if;
  if j.status not in ('completed', 'invoiced', 'paid') then raise exception 'A job is rated once it is done.' using errcode = 'P0001'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'Choose from 1 to 5 stars.' using errcode = 'P0001'; end if;
  insert into app.sub_rating (job_id, fleet_id, by_kind, by_staff, stars, note) values (j.id, j.fleet_id, p_kind, case when p_kind = 'staff' then app.actor() end, p_stars, nullif(left(btrim(p_note), 1000), ''))
  on conflict (job_id, by_kind) do update set stars = excluded.stars, note = excluded.note, by_staff = excluded.by_staff, created_at = now();
  update public.cleanguys_fleets set rating = (select round(avg(stars), 2) from app.sub_rating where fleet_id = j.fleet_id), review_count = (select count(*) from app.sub_rating where fleet_id = j.fleet_id), updated_at = now() where id = j.fleet_id;
  if p_stars <= app.setting_int('sub_low_rating', 2) and not exists (select 1 from app.sub_flag where job_id = j.id and kind = 'low_rating') then
    perform app.sub_flag_do(j.fleet_id, j.id, 'low_rating', 'major', 'Rated ' || p_stars || ' of 5 by ' || case when p_kind = 'staff' then 'Dispatch' else 'the client' end || coalesce(': ' || nullif(btrim(p_note), ''), '.'), null);
  end if;
  perform app.live_bump(array['subs', 'jobs']);
end $$;
create function app.sub_flag_do(p_fleet uuid, p_job uuid, p_kind text, p_severity text, p_note text, p_by uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare x app.sub_flag; f public.cleanguys_fleets;
begin
  insert into app.sub_flag (fleet_id, job_id, kind, severity, note, raised_by) values (p_fleet, p_job, p_kind, p_severity, left(btrim(p_note), 1000), p_by) returning * into x;
  select * into f from public.cleanguys_fleets where id = p_fleet;
  perform app.sub_tell(p_fleet, 'subcontractor_quality_flag', 'A quality concern was recorded' || coalesce(' on job ' || (select job_number from public.cleanguys_jobs where id = p_job), ''), '',
    jsonb_build_object('kind', replace(p_kind, '_', ' '), 'note', x.note, 'job_number', (select job_number from public.cleanguys_jobs where id = p_job)), x.id::text);
  perform app.notify_staff('staff_quality_flag', array['dispatch'], 'Quality flag on ' || f.name || ': ' || replace(p_kind, '_', ' '), '/staff/subcontractors/' || p_fleet,
    jsonb_build_object('company', f.name, 'kind', replace(p_kind, '_', ' '), 'note', x.note), 'normal', 'staff_quality_flag:' || x.id);
  -- too many open flags in 90 days: the company is paused until Dispatch close them and resume it
  if f.status = 'active' and (select count(*) from app.sub_flag where fleet_id = p_fleet and status = 'open' and created_at > now() - interval '90 days') >= app.setting_int('sub_flags_pause', 3) then
    update public.cleanguys_fleets set status = 'paused', paused_at = now(), paused_reason = 'quality', updated_at = now() where id = p_fleet;
    update app.job_offer set status = 'withdrawn', decided_at = now() where fleet_id = p_fleet and status = 'open';
    perform app.sub_tell(p_fleet, 'subcontractor_paused', 'Offers are paused while quality concerns are reviewed', '', jsonb_build_object('reason', 'quality'), 'quality:' || x.id);
  end if;
  return x.id;
end $$;
create function app.sub_rate(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform app.sub_rate_do((p ->> 'id')::uuid, 'staff', case when coalesce(p ->> 'stars', '') ~ '^[1-5]$' then (p ->> 'stars')::integer end, p ->> 'note');
  return jsonb_build_object('ok', true);
end $$;
create function app.sub_flag_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_fleet uuid := (p ->> 'fleet_id')::uuid; v_job uuid;
begin
  if nullif(p ->> 'job_id', '') is not null then
    select id, fleet_id into v_job, v_fleet from public.cleanguys_jobs where id = (p ->> 'job_id')::uuid;
    if v_fleet is null then raise exception 'This job has no company.' using errcode = 'P0001'; end if;
  end if;
  if not exists (select 1 from public.cleanguys_fleets where id = v_fleet) then raise exception 'That company was not found.' using errcode = 'P0001'; end if;
  if p ->> 'kind' not in ('late', 'no_show', 'quality', 'damage', 'conduct', 'photos') then raise exception 'Choose what the concern is about.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'note', ''))) < 3 then raise exception 'Write what happened. It goes to the company.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'id', app.sub_flag_do(v_fleet, v_job, p ->> 'kind', case when p ->> 'severity' = 'major' then 'major' else 'minor' end, p ->> 'note', app.actor()));
end $$;
create function app.sub_flag_close(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare x app.sub_flag;
begin
  update app.sub_flag set status = 'closed', answer = nullif(left(btrim(p ->> 'answer'), 1000), ''), closed_by = app.actor(), closed_at = now() where id = (p ->> 'id')::uuid and status = 'open' returning * into x;
  if not found then raise exception 'That flag is not open.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['subs']);
  return jsonb_build_object('ok', true);
end $$;
create function app.job_issue_close(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare i app.job_issue;
begin
  if length(btrim(coalesce(p ->> 'answer', ''))) < 2 then raise exception 'Write the answer. It goes to the company.' using errcode = 'P0001'; end if;
  update app.job_issue set status = 'closed', answer = left(btrim(p ->> 'answer'), 1000), closed_by = app.actor(), closed_at = now() where id = (p ->> 'id')::uuid and status = 'open' returning * into i;
  if not found then raise exception 'That problem is already answered.' using errcode = 'P0001'; end if;
  update app.todo set done_at = now(), closed_by = 'rule' where job_id = i.job_id and kind = 'job_issue' and done_at is null and not exists (select 1 from app.job_issue x where x.job_id = i.job_id and x.status = 'open');
  perform app.sub_tell(i.fleet_id, 'subcontractor_issue_answered', 'Dispatch answered your report on job ' || (select job_number from public.cleanguys_jobs where id = i.job_id), '/jobs/' || i.job_id,
    jsonb_build_object('job_number', (select job_number from public.cleanguys_jobs where id = i.job_id), 'answer', i.answer), i.id::text);
  perform app.live_bump(array['jobs', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

-- Payouts waiting for approval, newest first, with what blocks each one.
create function app.sub_payouts_list(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('limit_cents', app.setting_int('sub_payout_finance_limit_cents', 150000), 'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'job_id', s.job_id,
      'job_number', j.job_number, 'company', f.name, 'fleet_id', f.id, 'gross_cents', s.gross_cents, 'payout_cents', s.payout_cents, 'kept_cents', s.kept_cents, 'rule', s.rule, 'status', s.status,
      'sent', y.status = 'sent', 'eligible_at', y.eligible_at, 'note', s.note, 'created_at', s.created_at, 'decided_by', (select name from app.staff where id = s.decided_by),
      'payouts_ready', exists (select 1 from app.connect_account a where a.party_id = f.id and a.payouts_enabled),
      'blocked', case when exists (select 1 from app.job_issue i where i.job_id = j.id and i.status = 'open') then 'A problem on this job is open'
                      when exists (select 1 from app.sub_flag x where x.job_id = j.id and x.status = 'open' and x.severity = 'major') then 'A major quality flag on this job is open' end)
      order by (s.status = 'waiting') desc, s.created_at desc), '[]'::jsonb)
    from (select * from app.sub_payout order by created_at desc limit 300) s join public.cleanguys_jobs j on j.id = s.job_id join public.cleanguys_fleets f on f.id = s.fleet_id left join app.payout y on y.id = s.payout_id)) $$;

-- Approve (queued in the kit's payout ledger, sent after the hold), hold or cancel. Finance approve up to the limit,
-- an Admin above it; nothing is approved while a problem or a major flag on the job is open.
create function app.sub_payout_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.sub_payout; j public.cleanguys_jobs; v_do text := p ->> 'decision'; v_payout uuid;
begin
  select * into s from app.sub_payout where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That payout was not found.' using errcode = 'P0001'; end if;
  if s.status not in ('waiting', 'held') then raise exception 'This payout was already decided.' using errcode = 'P0001'; end if;
  select * into j from public.cleanguys_jobs where id = s.job_id;
  if v_do = 'approve' then
    if current_setting('app.staff_role', true) <> 'admin' and s.payout_cents > app.setting_int('sub_payout_finance_limit_cents', 150000) then
      raise exception 'This payout is above the Finance limit of %. An Admin approves it.', app.money(app.setting_int('sub_payout_finance_limit_cents', 150000)) using errcode = 'P0001';
    end if;
    if exists (select 1 from app.job_issue where job_id = j.id and status = 'open') then raise exception 'A problem on this job is still open. Answer it first.' using errcode = 'P0001'; end if;
    if exists (select 1 from app.sub_flag where job_id = j.id and status = 'open' and severity = 'major') then raise exception 'A major quality flag on this job is open. Close it first.' using errcode = 'P0001'; end if;
    v_payout := app.payout_queue(jsonb_build_object('party_id', s.fleet_id, 'reference', j.job_number, 'amount_cents', s.payout_cents, 'hold', app.setting_int('sub_payout_hold_days', 3) || ' days'));
    update app.sub_payout set status = 'approved', payout_id = v_payout, decided_by = app.actor(), decided_at = now(), note = nullif(left(btrim(p ->> 'note'), 300), '') where id = s.id;
    perform app.sub_tell(s.fleet_id, 'subcontractor_payout_approved', 'Payout approved for job ' || j.job_number || ': ' || app.money(s.payout_cents), '/earnings',
      jsonb_build_object('job_number', j.job_number, 'amount', app.money(s.payout_cents), 'date', to_char((select eligible_at from app.payout where id = v_payout) at time zone 'America/Toronto', 'FMMonth FMDD')), s.id::text);
  elsif v_do in ('hold', 'cancel') then
    if length(btrim(coalesce(p ->> 'note', ''))) < 3 then raise exception 'Write the reason.' using errcode = 'P0001'; end if;
    if v_do = 'cancel' and current_setting('app.staff_role', true) <> 'admin' then raise exception 'Only an Admin cancels a payout.' using errcode = '42501'; end if;
    update app.sub_payout set status = case when v_do = 'hold' then 'held' else 'cancelled' end, decided_by = app.actor(), decided_at = now(), note = left(btrim(p ->> 'note'), 300) where id = s.id;
  else
    raise exception 'Choose approve, hold or cancel.' using errcode = 'P0001';
  end if;
  update app.todo set done_at = now(), closed_by = 'rule' where job_id = j.id and kind = 'sub_payout' and done_at is null and v_do <> 'hold';
  perform app.live_bump(array['payouts', 'todos', 'sub:' || s.fleet_id::text]);
  return jsonb_build_object('ok', true);
end $$;
-- A payout the tick sent: the company is told.
create function app.payout_sent_notice() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'sent' and old.status is distinct from 'sent' and exists (select 1 from public.cleanguys_fleets where id = new.party_id) then
    perform app.sub_tell(new.party_id, 'subcontractor_payout_sent', 'Payout sent: ' || app.money(new.amount_cents) || ' for job ' || new.reference, '/earnings',
      jsonb_build_object('job_number', new.reference, 'amount', app.money(new.amount_cents)), new.id::text);
  end if;
  return new;
end $$;
create trigger payout_sent_notice after update of status on app.payout for each row execute function app.payout_sent_notice();

-- The client rates the company from their account (a job of theirs that is done).
create function app.client_rate_job(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.cleanguys_jobs := app.client_job_of(p ->> 'email', (p ->> 'job_id')::uuid);
begin
  if j.id is null then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  perform app.sub_rate_do(j.id, 'client', case when coalesce(p ->> 'stars', '') ~ '^[1-5]$' then (p ->> 'stars')::integer end, p ->> 'note');
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ the tick
-- Offers past their time close; a job left with no company gets a Dispatch To-do. Documents near their expiry are
-- flagged to the company once; expired ones pause it (sub_refresh).
create function app.job_sub_watch() returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; n_exp integer := 0; n_warn integer := 0;
begin
  for r in update app.job_offer set status = 'expired', decided_at = now() where status = 'open' and expires_at <= now() returning job_id loop
    n_exp := n_exp + 1;
  end loop;
  for r in select j.* from public.cleanguys_jobs j where j.fleet_id is null and j.site_id is null and j.status in ('quote_accepted', 'requested', 'scheduled')
             and exists (select 1 from app.job_offer o where o.job_id = j.id) and not exists (select 1 from app.job_offer o where o.job_id = j.id and o.status in ('open', 'accepted'))
             and not exists (select 1 from app.todo t where t.job_id = j.id and t.kind = 'offer_unfilled' and t.done_at is null) loop
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
    values ('Find a subcontractor for job ' || r.job_number, 'The offers closed with no yes.', 1, 'subcontractor', 'offer_unfilled', 'dispatch', now() + interval '2 hours', (now() at time zone 'America/Toronto')::date, r.id, '/staff/jobs/' || r.id);
    perform app.notify_staff('staff_offer_unfilled', array['dispatch'], 'No subcontractor took job ' || r.job_number, '/staff/jobs/' || r.id, jsonb_build_object('job_number', r.job_number), 'urgent', 'staff_offer_unfilled:' || r.id || ':watch');
  end loop;
  for r in select d.* from app.sub_document d join public.cleanguys_fleets f on f.id = d.fleet_id
            where d.status = 'approved' and d.warned_at is null and f.status in ('active', 'onboarding', 'paused')
              and d.expires_on <= (now() at time zone 'America/Toronto')::date + app.setting_int('sub_doc_warn_days', 30)
              and not exists (select 1 from app.sub_document x where x.fleet_id = d.fleet_id and x.kind = d.kind and x.status in ('waiting', 'approved') and x.expires_on > d.expires_on) loop
    update app.sub_document set warned_at = now() where id = r.id;
    perform app.sub_tell(r.fleet_id, 'subcontractor_document_due', 'Your ' || case r.kind when 'insurance' then 'insurance' else 'WSIB' end || ' proof expires on ' || to_char(r.expires_on, 'FMMonth FMDD'), '/onboarding',
      jsonb_build_object('kind', case r.kind when 'insurance' then 'insurance' else 'WSIB' end, 'expires_on', to_char(r.expires_on, 'FMMonth FMDD, YYYY')), r.id::text);
    n_warn := n_warn + 1;
  end loop;
  for r in select f.id from public.cleanguys_fleets f where f.status = 'active' and not f.is_cleanguys and not (app.sub_doc_ok(f.id, 'insurance') and app.sub_doc_ok(f.id, 'wsib')) loop
    perform app.sub_refresh(r.id);
  end loop;
  delete from app.sub_login where expires_at < now() - interval '1 day';
  delete from app.sub_session where expires_at < now() - interval '7 days' or ended_at < now() - interval '7 days';
  return jsonb_build_object('expired', n_exp, 'warned', n_warn);
end $$;

-- ------------------------------------------------------------------ texts: a company's phone for its urgent notices
select pg_temp.patch_fn('app.outbox_urgent_text()'::regprocedure, $old$  if v_phone is null then return new; end if;$old$,
  $new$  if v_phone is null then select app.phone_e164(phone) into v_phone from public.cleanguys_fleets where lower(owner_email) = new.to_address and phone is not null and status not in ('declined', 'suspended') order by created_at limit 1; end if;
  if v_phone is null then return new; end if;$new$);

-- ------------------------------------------------------------------ notices
insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('subcontractor_application_received', 'crew', 'transactional', 'We got your application', 'A company applies to work with CleanGuys.', false),
  ('subcontractor_onboarding', 'crew', 'transactional', 'Your application is approved', 'Dispatch approve an application: the company can sign in and onboard.', false),
  ('subcontractor_application_declined', 'crew', 'transactional', 'About your application', 'Dispatch decline an application.', false),
  ('subcontractor_document_approved', 'crew', 'transactional', 'Your document is approved', 'Dispatch approve insurance or WSIB proof.', false),
  ('subcontractor_document_rejected', 'crew', 'transactional', 'Your document needs another look', 'Dispatch reject insurance or WSIB proof.', false),
  ('subcontractor_document_due', 'crew', 'transactional', 'Your document expires soon', 'Days before approved insurance or WSIB proof expires, once.', false),
  ('subcontractor_agreement_signed', 'crew', 'transactional', 'Your agreement is signed', 'The company signs the subcontractor agreement.', false),
  ('subcontractor_paused', 'crew', 'transactional', 'Offers are paused', 'A document expired, quality flags reached the limit, or Dispatch paused the company.', false),
  ('subcontractor_resumed', 'crew', 'transactional', 'Offers are back on', 'The company is active again.', false),
  ('subcontractor_job_offer', 'crew', 'transactional', 'New job offer', 'Dispatch offer a job to every matching company.', false),
  ('subcontractor_job_assigned', 'crew', 'transactional', 'A job is offered to you', 'Dispatch offer a job to this company only.', true),
  ('subcontractor_job_confirmed', 'crew', 'transactional', 'The job is yours', 'The company accepts an offer.', false),
  ('subcontractor_job_removed', 'crew', 'transactional', 'A job was taken back', 'Dispatch take a job back from the company.', true),
  ('subcontractor_issue_answered', 'crew', 'transactional', 'Dispatch answered your report', 'Dispatch answer a problem reported on a job.', false),
  ('subcontractor_quality_flag', 'crew', 'transactional', 'A quality concern', 'A low rating or a quality flag on the company.', false),
  ('subcontractor_payout_approved', 'crew', 'transactional', 'Payout approved', 'Finance approve the payout of a job.', false),
  ('subcontractor_payout_sent', 'crew', 'transactional', 'Payout sent', 'The payout of a job is sent.', false),
  ('staff_subcontractor_application', 'staff', 'staff', 'New subcontractor application', 'A company applies.', false),
  ('staff_subcontractor_document', 'staff', 'staff', 'A subcontractor document', 'A company uploads insurance or WSIB proof, or one expires.', false),
  ('staff_offer_accepted', 'staff', 'staff', 'A subcontractor took a job', 'A company accepts an offer.', false),
  ('staff_offer_unfilled', 'staff', 'staff', 'No subcontractor took a job', 'Every offer of a job was declined or expired.', false),
  ('staff_job_issue', 'staff', 'staff', 'A subcontractor reports a problem', 'A company reports a problem on a job.', false),
  ('staff_job_done', 'staff', 'staff', 'A subcontractor finished a job', 'A company completes a job.', false),
  ('staff_payout_approval', 'staff', 'staff', 'A payout to approve', 'A company completes a job.', false),
  ('staff_quality_flag', 'staff', 'staff', 'A quality flag', 'A low rating or a flag raised on a company.', false);
update app.notification_catalogue set label = 'Your company is active', trigger = 'A company finishes onboarding (or an Admin activates it).' where code = 'crew_company_approved';
-- the welcome when a company becomes active links to the portal
select pg_temp.patch_fn('app.fleet_notice()'::regprocedure, $old$jsonb_build_object('name', new.name)$old$,
  $new$jsonb_build_object('name', new.name, 'first_name', split_part(coalesce(new.contact_name, ''), ' ', 1), 'url', app.sub_portal_url())$new$);

-- the staff job page knows a partner-site job
select pg_temp.patch_fn('app.job_get(jsonb)'::regprocedure, $old$'fleet_id', j.fleet_id,$old$, $new$'fleet_id', j.fleet_id, 'site', j.site_id is not null,$new$);

-- ------------------------------------------------------------------ entries
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_read:subs' then perform app.require_role('dispatch', 'finance', 'sales'); return app.subs_list(p);
    when 'staff_read:sub' then perform app.require_role('dispatch', 'finance', 'sales'); return app.sub_get(p);
    when 'staff_read:job_subs' then perform app.require_role('dispatch', 'finance', 'sales'); return app.job_subs(p);
    when 'staff_read:sub_payouts' then perform app.require_role('finance'); return app.sub_payouts_list(p);
    when 'staff_do:sub_decide' then perform app.require_role('dispatch'); return app.sub_decide(p);
    when 'staff_do:sub_document_review' then perform app.require_role('dispatch'); return app.sub_document_review(p);
    when 'staff_do:sub_status' then perform app.require_role('dispatch'); return app.sub_set_status(p);
    when 'staff_do:job_offer' then perform app.require_role('dispatch'); return app.job_offer_make(p);
    when 'staff_do:job_offer_withdraw' then perform app.require_role('dispatch'); return app.job_offer_withdraw(p);
    when 'staff_do:sub_rate' then perform app.require_role('dispatch'); return app.sub_rate(p);
    when 'staff_do:sub_flag' then perform app.require_role('dispatch'); return app.sub_flag_add(p);
    when 'staff_do:sub_flag_close' then perform app.require_role('dispatch'); return app.sub_flag_close(p);
    when 'staff_do:job_issue_close' then perform app.require_role('dispatch'); return app.job_issue_close(p);
    when 'staff_do:sub_payout_decide' then perform app.require_role('finance'); return app.sub_payout_decide(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'live_poll' then return app.live_poll(p);$old$,
  $new$    when 'live_poll' then return app.live_poll(p);
    when 'sub_apply' then return app.sub_apply(p);
    when 'sub_login_begin' then return app.sub_login_begin(p);
    when 'sub_login_finish' then return app.sub_login_finish(p);
    when 'sub_logout' then return coalesce(app.sub_logout(p), '{}'::jsonb);
    when 'sub_home' then return app.sub_home(p);
    when 'sub_jobs' then return app.sub_jobs(p);
    when 'sub_job' then return app.sub_job(p);
    when 'sub_earnings' then return app.sub_earnings(p);
    when 'sub_profile_save' then return app.sub_profile_save(p);
    when 'sub_document_add' then return app.sub_document_add(p);
    when 'sub_agreement_begin' then return app.sub_agreement_begin(p);
    when 'sub_agreement_link' then return app.sub_agreement_link(p);
    when 'sub_payout_party' then return app.sub_payout_party(p);
    when 'sub_offer_answer' then return app.sub_offer_answer(p);
    when 'sub_checklist_save' then return app.sub_checklist_save(p);
    when 'sub_photo_add' then return app.sub_photo_add(p);
    when 'sub_job_status' then return app.sub_job_status(p);
    when 'sub_issue_add' then return app.sub_issue_add(p);
    when 'sub_notices_read' then return app.sub_notices_read(p);
    when 'sub_file_ok' then return app.sub_file_ok(p);
    when 'sub_live' then return app.sub_live(p);
    when 'client_rate_job' then return app.client_rate_job(p);
    when 'job_sub_watch' then return app.job_sub_watch();
    when 'kit_payout_claim' then return app.payout_claim(coalesce((p ->> 'p_limit')::integer, 20));
    when 'kit_payout_sent' then perform app.payout_sent((p ->> 'p_id')::uuid, p ->> 'p_transfer'); return '{}'::jsonb;
    when 'kit_payout_failed' then return to_jsonb(app.payout_failed((p ->> 'p_id')::uuid, p ->> 'p_error'));$new$);

-- every function made here stays off the browser roles and the service role (the three entries only)
do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f'
             and p.oid::regprocedure::text not in ('app.gsc_token()', 'app.gsc_token_set(text)') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 37, applied_at = now();
