-- Migration 002: RLS Policies

ALTER TABLE cleanguys_fleets ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleanguys_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleanguys_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleanguys_job_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleanguys_job_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleanguys_time_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleanguys_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleanguys_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleanguys_fleet_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleanguys_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleanguys_services ENABLE ROW LEVEL SECURITY;

-- Fleets
CREATE POLICY "Fleet can read own record" ON cleanguys_fleets
  FOR SELECT USING (owner_email = auth.jwt()->>'email');

CREATE POLICY "Fleet can update own record" ON cleanguys_fleets
  FOR UPDATE USING (owner_email = auth.jwt()->>'email');

-- Jobs
CREATE POLICY "Fleet sees assigned jobs" ON cleanguys_jobs
  FOR SELECT USING (
    fleet_id IN (SELECT id FROM cleanguys_fleets WHERE owner_email = auth.jwt()->>'email')
  );

CREATE POLICY "Customer sees own jobs" ON cleanguys_jobs
  FOR SELECT USING (customer_email = auth.jwt()->>'email');

-- Job photos
CREATE POLICY "Fleet can insert photos for own jobs" ON cleanguys_job_photos
  FOR INSERT WITH CHECK (
    fleet_id IN (SELECT id FROM cleanguys_fleets WHERE owner_email = auth.jwt()->>'email')
  );

CREATE POLICY "Fleet can read own job photos" ON cleanguys_job_photos
  FOR SELECT USING (
    fleet_id IN (SELECT id FROM cleanguys_fleets WHERE owner_email = auth.jwt()->>'email')
  );

CREATE POLICY "Customer sees photos for own jobs" ON cleanguys_job_photos
  FOR SELECT USING (
    job_id IN (SELECT id FROM cleanguys_jobs WHERE customer_email = auth.jwt()->>'email')
  );

-- Time entries
CREATE POLICY "Fleet manages own time entries" ON cleanguys_time_entries
  FOR ALL USING (
    fleet_id IN (SELECT id FROM cleanguys_fleets WHERE owner_email = auth.jwt()->>'email')
  );

-- Quotes
CREATE POLICY "Customer sees own quotes" ON cleanguys_quotes
  FOR SELECT USING (customer_email = auth.jwt()->>'email');

-- Invoices
CREATE POLICY "Customer sees own invoices" ON cleanguys_invoices
  FOR SELECT USING (customer_email = auth.jwt()->>'email');

-- Services: public read
CREATE POLICY "Anyone can read services" ON cleanguys_services
  FOR SELECT USING (true);

-- Messages
CREATE POLICY "Fleet sees job messages" ON cleanguys_messages
  FOR SELECT USING (
    job_id IN (
      SELECT id FROM cleanguys_jobs WHERE
      fleet_id IN (SELECT id FROM cleanguys_fleets WHERE owner_email = auth.jwt()->>'email')
    )
  );

CREATE POLICY "Customer sees own job messages" ON cleanguys_messages
  FOR SELECT USING (
    job_id IN (SELECT id FROM cleanguys_jobs WHERE customer_email = auth.jwt()->>'email')
  );
