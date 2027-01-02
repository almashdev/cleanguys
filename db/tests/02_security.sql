select test.suite('02 function security');
-- every SECURITY DEFINER function pins its search_path
select test.eq('every security definer function has a fixed search_path',
  (select coalesce(string_agg(p.oid::regprocedure::text, ', '), 'none') from pg_proc p
    where p.pronamespace in ('app'::regnamespace, 'public'::regnamespace) and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), 'none');
-- no function in app or public is executable by PUBLIC, anon or authenticated
select test.eq('no function is callable by a browser role or PUBLIC',
  (select coalesce(string_agg(p.oid::regprocedure::text, ', '), 'none') from pg_proc p
    where p.pronamespace in ('app'::regnamespace, 'public'::regnamespace)
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 'none');
-- the pinned list of what the service role may call; a new entry must be added here on purpose
select test.eq('the service role may call the pinned list only',
  (select string_agg(p.oid::regprocedure::text, ',' order by p.oid::regprocedure::text) from pg_proc p
    where p.pronamespace in ('app'::regnamespace, 'public'::regnamespace)
      and exists (select 1 from aclexplode(p.proacl) a join pg_roles r on r.oid = a.grantee where r.rolname = 'service_role' and a.privilege_type = 'EXECUTE')),
  'app.gsc_token(),app.gsc_token_set(text),app.heal_on_again(),app.heal_tick_count(),app.heal_tidy(timestamp with time zone),app.investor(text,jsonb),app.message_is_closing(text),app.site_words_error(text),door(uuid,text,text,text,jsonb),learn(text,jsonb),server(text,jsonb)');
select test.throws('the server entry refuses a name that is not on its list', $$select public.server('drop_everything')$$, 'not available');
insert into app.audit_log (actor, action) values ('test', 'probe');
select test.throws('the audit log cannot be changed', $$update app.audit_log set action = 'x' where true$$, 'cannot be changed');
-- rate limit: the 11th send in an hour from one visitor is refused in plain words
do $$ begin
  for i in 1..10 loop perform public.server('submit_contact', jsonb_build_object('email', 'rate' || i || '@example.test', 'rate_key', 'k1')); end loop;
end $$;
select test.throws('the 11th message in an hour is refused', $$select public.server('submit_contact', '{"email":"rate11@example.test","rate_key":"k1"}')$$, 'several messages');
select test.lives('another visitor is not affected', $$select public.server('submit_contact', '{"email":"other@example.test","rate_key":"k2"}')$$);
