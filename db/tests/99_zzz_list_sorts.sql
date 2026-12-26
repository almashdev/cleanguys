-- 0173 (REQ-112): each person's sort of each staff list, reached only through public.server.
select test.suite('list sorts');
select test.mk_staff('ls_' || r, r) from unnest(array['admin', 'sales', 'dispatch', 'finance']) r;
create function pg_temp.sorts(p_role text) returns jsonb language sql as $$ select public.server('list_sorts', jsonb_build_object('staff', test.id('staff:ls_' || p_role))) $$;
create function pg_temp.save(p_role text, p_list text, p_sort text) returns jsonb language sql as $$ select public.server('list_sort_save', jsonb_build_object('staff', test.id('staff:ls_' || p_role), 'list', p_list, 'sort', p_sort)) $$;
select test.eq('nobody chose yet: ' || r, pg_temp.sorts(r), '{}'::jsonb) from unnest(array['admin', 'sales', 'dispatch', 'finance']) r;
select test.eq('each role keeps its own: ' || r, pg_temp.save(r, 'leads', s) ->> 'ok', 'true') from (values ('admin', 'az'), ('sales', 'oldest'), ('dispatch', 'newest'), ('finance', 'usual')) v(r, s);
select pg_temp.save('sales', 'leads', 'az'), pg_temp.save('sales', 'staff-jobs', 'newest');
select test.eq('one sort for each list, the last one', pg_temp.sorts('sales'), '{"leads": "az", "staff-jobs": "newest"}'::jsonb);
select test.eq('another person''s stays', pg_temp.sorts('finance'), '{"leads": "usual"}'::jsonb);
select test.throws('a sort that does not exist is refused', $$select pg_temp.save('sales', 'leads', 'price')$$, 'check constraint');
select test.throws('a list name with other signs is refused', $$select pg_temp.save('sales', 'Leads; x', 'az')$$, 'check constraint');
select test.throws('no person, no sort', $$select public.server('list_sort_save', '{"list": "leads", "sort": "az"}')$$, 'null value');
select test.eq('no browser role and not the server role calls them past the entry', (select count(*) from pg_proc p, unnest(array['anon', 'authenticated', 'service_role']) r
  where p.pronamespace = 'app'::regnamespace and p.proname in ('list_sorts', 'list_sort_save') and has_function_privilege(r, p.oid, 'execute')), 0::bigint);
