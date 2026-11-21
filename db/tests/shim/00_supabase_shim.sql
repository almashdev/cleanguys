-- What the self-hosted Supabase stack provides before any migration runs: the three API roles and the auth helpers.
-- Local stack and tests only; never applied to the live database. As on the Almash server, the service role has no
-- BYPASSRLS: it sees a table only through a policy or a security definer function.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;
alter role service_role nobypassrls;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz not null default now());
create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- the role the web app connects as (on the server: cg_app, a member of service_role)
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'cg_app') then create role cg_app login in role service_role; end if;
end $$;
-- the storage service's bucket list (on the server the storage service owns it)
create schema if not exists storage;
create table if not exists storage.buckets (id text primary key, name text not null, public boolean not null default false);
