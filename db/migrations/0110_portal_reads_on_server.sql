-- 0110 The client and crew pages read through the server only. The server checks the signed-in email and picks the
-- columns, so the browser roles need no grant on the portal tables: only the public service list stays readable.
do $$ declare r record; begin
  for r in select tablename, policyname from pg_policies where schemaname = 'public' and roles && '{anon,authenticated}'::name[] and tablename <> 'cleanguys_services' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
  for r in select distinct table_name from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated') and table_name <> 'cleanguys_services' loop
    execute format('revoke all on public.%I from anon, authenticated', r.table_name);
  end loop;
end $$;
update app.schema_marker set version = 110, applied_at = now();
