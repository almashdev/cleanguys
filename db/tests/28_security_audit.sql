select test.suite('28 security audit');
-- 12: no view can show rows past its reader's own rights
select test.eq('every view in app and public runs as its reader (security_invoker)',
  (select coalesce(string_agg(c.oid::regclass::text, ', '), 'none') from pg_class c
    where c.relkind in ('v', 'm') and c.relnamespace in ('app'::regnamespace, 'public'::regnamespace)
      and not coalesce('security_invoker=true' = any (c.reloptions) or 'security_invoker=on' = any (c.reloptions), false)), 'none');
select test.eq('no view is readable by a browser role or PUBLIC',
  (select coalesce(string_agg(distinct table_schema || '.' || table_name, ', '), 'none') from information_schema.role_table_grants g
    join pg_class c on c.relname = g.table_name and c.relnamespace = g.table_schema::regnamespace
   where c.relkind in ('v', 'm') and g.table_schema in ('app', 'public') and g.grantee in ('anon', 'authenticated', 'PUBLIC')), 'none');
-- 12: every security definer function anywhere we own pins its search_path (02 covers app and public; this covers every schema)
select test.eq('every security definer function in every schema has a fixed search_path',
  (select coalesce(string_agg(p.oid::regprocedure::text, ', '), 'none') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname not in ('pg_catalog', 'information_schema', 'auth', 'storage', 'test') and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), 'none');
-- private files: the bucket exists and is private
select test.eq('the private bucket is private', (select public from storage.buckets where id = 'cleanguys-private'), false);
-- 11 and the rate limits: a public form with a rate key is limited (02 covers contact); the quote form too
do $$ begin
  for i in 1..10 loop perform public.server('submit_quote_request', jsonb_build_object('email', 'q' || i || '@example.test', 'name', 'Dana Example', 'service', 'window-cleaning', 'city', 'Toronto', 'rate_key', 'audit-k1')); end loop;
end $$;
select test.throws('the 11th quote request in an hour from one address is refused',
  $$select public.server('submit_quote_request', '{"email":"q11@example.test","name":"Dana Example","service":"window-cleaning","city":"Toronto","rate_key":"audit-k1"}')$$, 'several requests');
-- definer functions that name app or public on their search_path are safe only while no browser role can add objects there
select test.eq('no browser role may create objects in app or public',
  (select count(*) from pg_namespace n, unnest(array['anon', 'authenticated', 'service_role']) r
    where n.nspname in ('app', 'public') and has_schema_privilege(r, n.oid, 'create')), 0::bigint);
