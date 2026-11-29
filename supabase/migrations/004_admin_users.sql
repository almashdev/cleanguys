-- Migration 004: Admin sign-in (Supabase Auth plus admin_users), REQ "Admin sign-in cannot be forged".
-- The Admin portal reads and writes with the signed-in Admin's own client, so
-- these policies are what give an Admin the rows; everyone else keeps only the
-- fleet and customer policies from 002.

-- Admin users and the is_admin() check. Copied from the tokenrocket.ca build
-- (supabase/migrations/001_leads_admin_email.sql). The same definition is in
-- the other Almash builds, so it is safe to run on a shared database.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- True when the signed-in user is an Admin. Security definer so the
-- policies can read admin_users without granting it more widely.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

alter table public.admin_users enable row level security;
-- Supabase grants the browser roles everything on public tables by default.
-- A user may only see their own row; nobody but the service role writes it.
revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;
grant all on public.admin_users to service_role;

drop policy if exists admin_users_self_select on public.admin_users;
create policy admin_users_self_select on public.admin_users
  for select to authenticated using (user_id = auth.uid());

-- Admins: full access to the CleanGuys tables.
drop policy if exists cleanguys_fleets_admin_all on public.cleanguys_fleets;
create policy cleanguys_fleets_admin_all on public.cleanguys_fleets
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cleanguys_customers_admin_all on public.cleanguys_customers;
create policy cleanguys_customers_admin_all on public.cleanguys_customers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cleanguys_services_admin_all on public.cleanguys_services;
create policy cleanguys_services_admin_all on public.cleanguys_services
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cleanguys_jobs_admin_all on public.cleanguys_jobs;
create policy cleanguys_jobs_admin_all on public.cleanguys_jobs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cleanguys_job_items_admin_all on public.cleanguys_job_items;
create policy cleanguys_job_items_admin_all on public.cleanguys_job_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cleanguys_job_photos_admin_all on public.cleanguys_job_photos;
create policy cleanguys_job_photos_admin_all on public.cleanguys_job_photos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cleanguys_time_entries_admin_all on public.cleanguys_time_entries;
create policy cleanguys_time_entries_admin_all on public.cleanguys_time_entries
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cleanguys_quotes_admin_all on public.cleanguys_quotes;
create policy cleanguys_quotes_admin_all on public.cleanguys_quotes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cleanguys_invoices_admin_all on public.cleanguys_invoices;
create policy cleanguys_invoices_admin_all on public.cleanguys_invoices
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cleanguys_fleet_applications_admin_all on public.cleanguys_fleet_applications;
create policy cleanguys_fleet_applications_admin_all on public.cleanguys_fleet_applications
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cleanguys_messages_admin_all on public.cleanguys_messages;
create policy cleanguys_messages_admin_all on public.cleanguys_messages
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
