-- Migration 001: Core Tables

CREATE TABLE cleanguys_fleets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  owner_email text NOT NULL,
  phone text,
  logo_url text,
  plan text NOT NULL DEFAULT 'free',
  platform_fee_pct integer NOT NULL DEFAULT 7,
  stripe_account_id text,
  stripe_customer_id text,
  services text[],
  service_areas text[],
  is_cleanguys boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending',
  rating numeric,
  review_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE cleanguys_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid,
  email text NOT NULL,
  name text,
  phone text,
  address text,
  city text,
  is_commercial boolean DEFAULT false,
  company_name text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE cleanguys_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  category text,
  base_price_cad numeric,
  unit text,
  active boolean DEFAULT true
);

CREATE TABLE cleanguys_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_number text UNIQUE,
  customer_id uuid REFERENCES cleanguys_customers(id),
  customer_email text NOT NULL,
  fleet_id uuid REFERENCES cleanguys_fleets(id),
  service_id uuid REFERENCES cleanguys_services(id),
  status text NOT NULL DEFAULT 'requested',
  service_address jsonb NOT NULL,
  service_type text NOT NULL,
  scheduled_date date,
  scheduled_time_start time,
  scheduled_time_end time,
  estimated_duration_mins integer,
  quoted_amount_cad numeric,
  final_amount_cad numeric,
  platform_fee_pct integer DEFAULT 7,
  fleet_payout_cad numeric,
  stripe_payment_intent_id text,
  notes text,
  internal_notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE cleanguys_job_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES cleanguys_jobs(id),
  service_id uuid REFERENCES cleanguys_services(id),
  description text,
  quantity numeric DEFAULT 1,
  unit_price_cad numeric,
  total_cad numeric
);

CREATE TABLE cleanguys_job_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES cleanguys_jobs(id),
  fleet_id uuid REFERENCES cleanguys_fleets(id),
  photo_type text NOT NULL,
  url text NOT NULL,
  uploaded_at timestamptz DEFAULT now()
);

CREATE TABLE cleanguys_time_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES cleanguys_jobs(id),
  fleet_id uuid REFERENCES cleanguys_fleets(id),
  clock_in timestamptz,
  clock_out timestamptz,
  duration_mins integer,
  gps_location_start jsonb,
  gps_location_end jsonb,
  notes text
);

CREATE TABLE cleanguys_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_email text NOT NULL,
  customer_name text,
  service_type text,
  service_address jsonb,
  preferred_date date,
  notes text,
  status text DEFAULT 'pending',
  quoted_amount_cad numeric,
  valid_until date,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE cleanguys_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES cleanguys_jobs(id),
  customer_email text NOT NULL,
  amount_cad numeric NOT NULL,
  status text DEFAULT 'pending',
  due_date date,
  paid_at timestamptz,
  stripe_payment_intent_id text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE cleanguys_fleet_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name text NOT NULL,
  contact_email text NOT NULL,
  contact_phone text,
  services_offered text[],
  service_areas text[],
  years_experience integer,
  insurance_confirmed boolean DEFAULT false,
  status text DEFAULT 'pending',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE cleanguys_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES cleanguys_jobs(id),
  sender_type text NOT NULL,
  sender_email text NOT NULL,
  message text NOT NULL,
  created_at timestamptz DEFAULT now()
);
