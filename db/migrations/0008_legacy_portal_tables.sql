-- The tables the existing client portal, crew portal and admin screens use (imported from the old site's
-- 001_core_tables, 002_rls_policies, 003_indexes), kept so nothing the old site does is lost. They move onto the door
-- release by release (client portal R2, crews R3, invoices R4). Changes from the old files:
--   photos carry a private storage key (the public URL column stays for old rows until cutover copies the files);
--   every foreign key has an index; grants are explicit (nothing for anon except the service list).
create table public.cleanguys_fleets (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  owner_email text not null,
  phone text,
  logo_url text,
  logo_key text,
  plan text not null default 'free',
  platform_fee_pct integer not null default 7,
  stripe_account_id text,
  stripe_customer_id text,
  services text[],
  service_areas text[],
  is_cleanguys boolean not null default false,
  status text not null default 'pending',
  rating numeric,
  review_count integer default 0,
  created_at timestamptz default now()
);
create index cleanguys_fleets_owner_email on public.cleanguys_fleets (owner_email);
create table public.cleanguys_customers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid,
  email text not null,
  name text,
  phone text,
  address text,
  city text,
  is_commercial boolean default false,
  company_name text,
  created_at timestamptz default now()
);
create index cleanguys_customers_email on public.cleanguys_customers (email);
create index cleanguys_customers_phone on public.cleanguys_customers (phone);
create table public.cleanguys_services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  category text,
  base_price_cad numeric,
  unit text,
  active boolean default true
);
create table public.cleanguys_jobs (
  id uuid primary key default gen_random_uuid(),
  job_number text unique,
  customer_id uuid references public.cleanguys_customers (id),
  customer_email text not null,
  fleet_id uuid references public.cleanguys_fleets (id),
  service_id uuid references public.cleanguys_services (id),
  status text not null default 'requested',
  service_address jsonb not null,
  service_type text not null,
  scheduled_date date,
  scheduled_time_start time,
  scheduled_time_end time,
  estimated_duration_mins integer,
  quoted_amount_cad numeric,
  final_amount_cad numeric,
  platform_fee_pct integer default 7,
  fleet_payout_cad numeric,
  stripe_payment_intent_id text,
  notes text,
  internal_notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index cleanguys_jobs_fleet_id on public.cleanguys_jobs (fleet_id);
create index cleanguys_jobs_customer_id on public.cleanguys_jobs (customer_id);
create index cleanguys_jobs_service_id on public.cleanguys_jobs (service_id);
create index cleanguys_jobs_customer_email on public.cleanguys_jobs (customer_email);
create index cleanguys_jobs_status on public.cleanguys_jobs (status);
create index cleanguys_jobs_scheduled_date on public.cleanguys_jobs (scheduled_date);
create table public.cleanguys_job_items (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.cleanguys_jobs (id),
  service_id uuid references public.cleanguys_services (id),
  description text,
  quantity numeric default 1,
  unit_price_cad numeric,
  total_cad numeric
);
create index cleanguys_job_items_job_id on public.cleanguys_job_items (job_id);
create index cleanguys_job_items_service_id on public.cleanguys_job_items (service_id);
create table public.cleanguys_job_photos (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.cleanguys_jobs (id),
  fleet_id uuid references public.cleanguys_fleets (id),
  photo_type text not null,
  url text,
  storage_key text,
  uploaded_at timestamptz default now(),
  check (url is not null or storage_key is not null)
);
create index cleanguys_job_photos_job_id on public.cleanguys_job_photos (job_id);
create index cleanguys_job_photos_fleet_id on public.cleanguys_job_photos (fleet_id);
create table public.cleanguys_time_entries (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.cleanguys_jobs (id),
  fleet_id uuid references public.cleanguys_fleets (id),
  clock_in timestamptz,
  clock_out timestamptz,
  duration_mins integer,
  gps_location_start jsonb,
  gps_location_end jsonb,
  notes text
);
create index cleanguys_time_entries_job_id on public.cleanguys_time_entries (job_id);
create index cleanguys_time_entries_fleet_id on public.cleanguys_time_entries (fleet_id);
create table public.cleanguys_quotes (
  id uuid primary key default gen_random_uuid(),
  customer_email text not null,
  customer_name text,
  service_type text,
  service_address jsonb,
  preferred_date date,
  notes text,
  status text default 'pending',
  quoted_amount_cad numeric,
  valid_until date,
  created_at timestamptz default now()
);
create index cleanguys_quotes_customer_email on public.cleanguys_quotes (customer_email);
create table public.cleanguys_invoices (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.cleanguys_jobs (id),
  customer_email text not null,
  amount_cad numeric not null,
  status text default 'pending',
  due_date date,
  paid_at timestamptz,
  stripe_payment_intent_id text,
  created_at timestamptz default now()
);
create index cleanguys_invoices_job_id on public.cleanguys_invoices (job_id);
create index cleanguys_invoices_customer_email on public.cleanguys_invoices (customer_email);
create table public.cleanguys_fleet_applications (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  contact_email text not null,
  contact_phone text,
  services_offered text[],
  service_areas text[],
  years_experience integer,
  insurance_confirmed boolean default false,
  status text default 'pending',
  created_at timestamptz default now()
);
create table public.cleanguys_messages (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.cleanguys_jobs (id),
  sender_type text not null,
  sender_email text not null,
  message text not null,
  created_at timestamptz default now()
);
create index cleanguys_messages_job_id on public.cleanguys_messages (job_id);
-- Stripe events already applied: a retried webhook applies once.
create table public.cleanguys_stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['cleanguys_fleets', 'cleanguys_customers', 'cleanguys_services', 'cleanguys_jobs', 'cleanguys_job_items', 'cleanguys_job_photos',
    'cleanguys_time_entries', 'cleanguys_quotes', 'cleanguys_invoices', 'cleanguys_fleet_applications', 'cleanguys_messages', 'cleanguys_stripe_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- Signed-in clients and crews read their own rows (the old policies, unchanged in meaning).
grant select on public.cleanguys_fleets, public.cleanguys_jobs, public.cleanguys_job_photos, public.cleanguys_time_entries,
  public.cleanguys_quotes, public.cleanguys_invoices, public.cleanguys_messages, public.cleanguys_services to authenticated;
grant update (name, phone, logo_key, services, service_areas) on public.cleanguys_fleets to authenticated;
grant insert on public.cleanguys_job_photos to authenticated;
grant insert, update on public.cleanguys_time_entries to authenticated;
grant select on public.cleanguys_services to anon;

create policy fleet_reads_own on public.cleanguys_fleets for select to authenticated using (owner_email = auth.jwt() ->> 'email');
create policy fleet_updates_own on public.cleanguys_fleets for update to authenticated using (owner_email = auth.jwt() ->> 'email') with check (owner_email = auth.jwt() ->> 'email');
create policy fleet_sees_assigned_jobs on public.cleanguys_jobs for select to authenticated
  using (fleet_id in (select id from public.cleanguys_fleets where owner_email = auth.jwt() ->> 'email'));
create policy client_sees_own_jobs on public.cleanguys_jobs for select to authenticated using (customer_email = auth.jwt() ->> 'email');
create policy fleet_adds_photos on public.cleanguys_job_photos for insert to authenticated
  with check (fleet_id in (select id from public.cleanguys_fleets where owner_email = auth.jwt() ->> 'email')
    and job_id in (select id from public.cleanguys_jobs where fleet_id = cleanguys_job_photos.fleet_id));
create policy fleet_reads_photos on public.cleanguys_job_photos for select to authenticated
  using (fleet_id in (select id from public.cleanguys_fleets where owner_email = auth.jwt() ->> 'email'));
create policy client_sees_photos on public.cleanguys_job_photos for select to authenticated
  using (job_id in (select id from public.cleanguys_jobs where customer_email = auth.jwt() ->> 'email'));
create policy fleet_time_entries on public.cleanguys_time_entries for all to authenticated
  using (fleet_id in (select id from public.cleanguys_fleets where owner_email = auth.jwt() ->> 'email'))
  with check (fleet_id in (select id from public.cleanguys_fleets where owner_email = auth.jwt() ->> 'email'));
create policy client_sees_own_quotes on public.cleanguys_quotes for select to authenticated using (customer_email = auth.jwt() ->> 'email');
create policy client_sees_own_invoices on public.cleanguys_invoices for select to authenticated using (customer_email = auth.jwt() ->> 'email');
create policy anyone_reads_services on public.cleanguys_services for select to anon, authenticated using (active);
create policy fleet_sees_job_messages on public.cleanguys_messages for select to authenticated
  using (job_id in (select j.id from public.cleanguys_jobs j join public.cleanguys_fleets f on f.id = j.fleet_id where f.owner_email = auth.jwt() ->> 'email'));
create policy client_sees_job_messages on public.cleanguys_messages for select to authenticated
  using (job_id in (select id from public.cleanguys_jobs where customer_email = auth.jwt() ->> 'email'));

update app.schema_marker set version = 8, applied_at = now();
