-- RLS tests for 004_admin_users.sql. Each block raises on failure.
\set ON_ERROR_STOP 1

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'user@example.test');
insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000a1');

begin;
set local role service_role;
insert into public.cleanguys_jobs (id, customer_email, service_address, service_type)
  values ('00000000-0000-0000-0000-00000000c0c0', 'customer@example.test', '{}', 'pressure_wash');
insert into public.cleanguys_invoices (job_id, customer_email, amount_cad)
  values ('00000000-0000-0000-0000-00000000c0c0', 'customer@example.test', 100);
commit;

-- 1. anon sees no jobs, invoices or Admins, and cannot add an Admin.
do $$ declare n int; begin
  set local role anon;
  select count(*) into n from public.cleanguys_jobs;
  if n <> 0 then raise exception 'FAIL anon sees % jobs', n; end if;
  select count(*) into n from public.cleanguys_invoices;
  if n <> 0 then raise exception 'FAIL anon sees % invoices', n; end if;
  begin
    insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000b2');
    raise exception 'FAIL anon made itself an admin';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;

-- 2. a signed-in user who is not an Admin sees and changes nothing.
do $$ declare n int; begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', true);
  perform set_config('request.jwt.claims', '{"email":"user@example.test"}', true);
  if public.is_admin() then raise exception 'FAIL non-admin is_admin() true'; end if;
  select count(*) into n from public.cleanguys_jobs;
  if n <> 0 then raise exception 'FAIL non-admin sees % jobs', n; end if;
  select count(*) into n from public.admin_users;
  if n <> 0 then raise exception 'FAIL non-admin sees % admin rows', n; end if;
  update public.cleanguys_jobs set status = 'paid';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL non-admin updated % jobs', n; end if;
  begin
    insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000b2');
    raise exception 'FAIL non-admin made itself an admin';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.cleanguys_services (name) values ('x');
    raise exception 'FAIL non-admin added a service';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;

-- 3. an Admin reads and works every Admin page's rows.
do $$ declare n int; s text; begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
  perform set_config('request.jwt.claims', '{"email":"admin@example.test"}', true);
  if not public.is_admin() then raise exception 'FAIL admin is_admin() false'; end if;
  select count(*) into n from public.cleanguys_jobs;
  if n <> 1 then raise exception 'FAIL admin sees % jobs, expected 1', n; end if;
  select count(*) into n from public.cleanguys_invoices;
  if n <> 1 then raise exception 'FAIL admin sees % invoices, expected 1', n; end if;
  update public.cleanguys_jobs set status = 'scheduled' where id = '00000000-0000-0000-0000-00000000c0c0';
  select status into s from public.cleanguys_jobs where id = '00000000-0000-0000-0000-00000000c0c0';
  if s <> 'scheduled' then raise exception 'FAIL admin update did not apply: %', s; end if;
  insert into public.cleanguys_messages (job_id, sender_type, sender_email, message)
    values ('00000000-0000-0000-0000-00000000c0c0', 'admin', 'admin@example.test', 'on the way');
  insert into public.cleanguys_services (name) values ('Test service');
  insert into public.cleanguys_fleets (slug, name, owner_email) values ('t', 'T', 'fleet@example.test');
  begin
    insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000b2');
    raise exception 'FAIL admin added an admin from the browser role';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;

-- 4. every table in public has RLS on.
do $$ declare t text; begin
  select string_agg(relname, ', ') into t from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
   where ns.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
  if t is not null then raise exception 'FAIL tables without RLS: %', t; end if;
end $$;

select 'PASS admin rls: 4 groups' as result;
