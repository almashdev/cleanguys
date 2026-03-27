-- Migration 003: Indexes

CREATE INDEX ON cleanguys_jobs(fleet_id);
CREATE INDEX ON cleanguys_jobs(customer_email);
CREATE INDEX ON cleanguys_jobs(status);
CREATE INDEX ON cleanguys_jobs(scheduled_date);
CREATE INDEX ON cleanguys_job_photos(job_id);
CREATE INDEX ON cleanguys_time_entries(job_id);
CREATE INDEX ON cleanguys_time_entries(fleet_id);
CREATE INDEX ON cleanguys_messages(job_id);
CREATE INDEX ON cleanguys_invoices(job_id);
