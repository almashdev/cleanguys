select test.suite('01 row-level security');
-- every table in app and public has row-level security on
select test.eq('every table has row-level security',
  (select coalesce(string_agg(n.nspname || '.' || c.relname, ', '), 'none') from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('app', 'public') and c.relkind = 'r' and not c.relrowsecurity), 'none');
-- nothing in app is readable or writable by the browser roles or PUBLIC
select test.eq('no app table grants to anon, authenticated or PUBLIC',
  (select coalesce(string_agg(distinct table_name, ', '), 'none') from information_schema.role_table_grants
    where table_schema = 'app' and grantee in ('anon', 'authenticated', 'PUBLIC')), 'none');
select test.eq('no policy in app (the service role and the door are the only way in)',
  (select count(*) from pg_policies where schemaname = 'app'), 0::bigint);
-- the pinned list of policies on the imported portal tables; a new one must be added here on purpose
select test.eq('public policies are the pinned list',
  (select string_agg(tablename || ':' || policyname, ',' order by tablename, policyname) from pg_policies where schemaname = 'public' and policyname <> 'server_all'),
  'cleanguys_fleets:fleet_reads_own,cleanguys_fleets:fleet_updates_own,cleanguys_invoices:client_sees_own_invoices,cleanguys_job_photos:client_sees_photos,cleanguys_job_photos:fleet_adds_photos,cleanguys_job_photos:fleet_reads_photos,cleanguys_jobs:client_sees_own_jobs,cleanguys_jobs:fleet_sees_assigned_jobs,cleanguys_messages:client_sees_job_messages,cleanguys_messages:fleet_sees_job_messages,cleanguys_quotes:client_sees_own_quotes,cleanguys_services:anyone_reads_services,cleanguys_time_entries:fleet_time_entries');
select test.eq('each portal table has one policy for the server role, and only for it',
  (select count(*) || ':' || count(*) filter (where roles = '{service_role}') from pg_policies where schemaname = 'public' and policyname = 'server_all'), '12:12');
select test.eq('the server role has no direct grant on any app table but the Search Console ones',
  (select coalesce(string_agg(distinct table_name, ','), 'none') from information_schema.role_table_grants where table_schema = 'app' and grantee = 'service_role' and table_name not like 'gsc\_%'), 'none');
select test.eq('the server role cannot bypass row-level security', (select rolbypassrls from pg_roles where rolname = 'service_role'), false);
select test.eq('anon may read only the service list',
  (select string_agg(distinct table_name, ',') from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon'), 'cleanguys_services');
select test.eq('no browser role may delete',
  (select count(*) from information_schema.role_table_grants where table_schema in ('app', 'public') and grantee in ('anon', 'authenticated') and privilege_type in ('DELETE', 'TRUNCATE')
     and table_name <> 'cleanguys_time_entries'), 0::bigint);
-- every foreign key has an index that starts with its column
select test.eq('every foreign key has an index',
  (select coalesce(string_agg(c.conrelid::regclass::text || '(' || a.attname || ')', ', '), 'none')
     from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.connamespace in ('app'::regnamespace, 'public'::regnamespace)
      and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])), 'none');

-- a client sees only their own jobs; a crew only the jobs assigned to it
insert into public.cleanguys_fleets (id, slug, name, owner_email) values (test.id('fleet:a'), 'crew-a', 'Crew A', 'crew-a@example.test'), (test.id('fleet:b'), 'crew-b', 'Crew B', 'crew-b@example.test');
insert into public.cleanguys_jobs (id, customer_email, fleet_id, service_address, service_type) values
  (test.id('job:1'), 'client-1@example.test', test.id('fleet:a'), '{"city":"Toronto"}', 'Window Cleaning'),
  (test.id('job:2'), 'client-2@example.test', test.id('fleet:b'), '{"city":"Oakville"}', 'Gutter Cleaning');
insert into public.cleanguys_messages (job_id, sender_type, sender_email, message) values (test.id('job:2'), 'admin', 'staff@example.test', 'Gate code is on file');
begin;
  set local role authenticated;
  select set_config('request.jwt.claims', '{"email":"client-1@example.test","role":"authenticated"}', true);
  select test.eq('a client sees their own job only', test.visible('select 1 from public.cleanguys_jobs'), 1::bigint);
  select test.eq('a client sees no message of another job', test.visible('select 1 from public.cleanguys_messages'), 0::bigint);
  select test.eq('a client cannot read app tables', test.visible('select 1 from app.lead'), -1::bigint);
  select test.throws('a client cannot call the door', $$select public.door('00000000-0000-0000-0000-000000000000', 'aal2', 'staff_read', 'whoami')$$, 'permission denied');
  select test.throws('a client cannot call the server entry', $$select public.server('site_facts')$$, 'permission denied');
  select set_config('request.jwt.claims', '{"email":"crew-a@example.test","role":"authenticated"}', true);
  select test.eq('a crew sees the job assigned to it only', test.visible('select 1 from public.cleanguys_jobs'), 1::bigint);
  select test.throws('a crew cannot add a photo to another crew''s job',
    format($$insert into public.cleanguys_job_photos (job_id, fleet_id, photo_type, storage_key) values (%L, %L, 'before', 'job-photos/x.jpg')$$, test.id('job:2'), test.id('fleet:a')), 'row-level security');
commit;
begin;
  set local role anon;
  select test.eq('a visitor cannot read jobs', test.visible('select 1 from public.cleanguys_jobs'), -1::bigint);
  select test.throws('a visitor cannot call the server entry', $$select public.server('site_facts')$$, 'permission denied');
commit;
begin;
  set local role service_role;
  select test.eq('the server role reads portal tables through its policy', test.visible('select 1 from public.cleanguys_jobs'), 2::bigint);
  select test.eq('the server role cannot read an app table directly', test.visible('select 1 from app.lead'), -1::bigint);
  select test.lives('the server role reaches app data through the server entry', $$select public.server('site_facts')$$);
  select test.throws('the server role cannot truncate the audit log', 'truncate app.audit_log', 'permission denied');
commit;
select test.throws('nobody can truncate the audit log', 'truncate app.audit_log', 'cannot be changed');
