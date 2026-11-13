-- server_role_access: on the Almash server the service role has no BYPASSRLS, so everything the server touches is
-- either a function it may call or a table with a policy written for it.
--   app tables      reached only through public.server and public.door (security definer). The direct table grants the
--                   kit upgrade gave the service role are taken back here: with row-level security on and no policy
--                   they returned nothing anyway, and this business does not read tables from the web app.
--   portal tables   the existing admin, client and crew screens still read public.cleanguys_* through the REST API as
--                   the service role, so each gets one policy for that role (until those screens move onto the door).
do $$
declare t text; f text;
begin
  for t in select tablename from pg_tables where schemaname = 'app' loop
    if t not like 'gsc\_%' then execute format('revoke all on app.%I from service_role', t); end if;
  end loop;
  -- the service role calls the two entries and the Search Console helpers; every other app function is internal
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f' and p.proname not in ('gsc_token', 'gsc_token_set') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'cleanguys\_%' loop
    execute format('create policy server_all on public.%I for all to service_role using (true) with check (true)', t);
  end loop;
end $$;
-- the door keeps the search_path it was written for (every name in it is schema-qualified)
alter function app.door(uuid, text, text, text, jsonb) set search_path = '';

update app.schema_marker set version = 19, applied_at = now();
