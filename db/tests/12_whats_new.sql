-- 0076: "What's new" marks. Each staff member has their own list; the release name is checked.
select test.suite('12 whats new');
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:wn_sal'), 'email', 'wn-sal@example.test', 'name', 'Sam Sales', 'role', 'sales'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:wn_dis'), 'email', 'wn-dis@example.test', 'name', 'Dee Dispatch', 'role', 'dispatch'));
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
select test.eq('a new person has seen nothing', pg_temp.d('wn_sal', 'staff_read', 'release_seen') -> 'seen', '[]'::jsonb);
select pg_temp.d('wn_sal', 'staff_do', 'release_seen_mark', '{"release":"p2026-12-07"}');
select pg_temp.d('wn_sal', 'staff_do', 'release_seen_mark', '{"release":"p2026-12-07"}');
select test.eq('marking twice keeps one mark', pg_temp.d('wn_sal', 'staff_read', 'release_seen') -> 'seen', '["p2026-12-07"]'::jsonb);
select test.eq('another person is not marked', pg_temp.d('wn_dis', 'staff_read', 'release_seen') -> 'seen', '[]'::jsonb);
select test.throws('a bad release name is refused', format($$select public.door('%s', 'aal2', 'staff_do', 'release_seen_mark', '{"release":"No Good!"}')$$, test.id('staff:wn_sal')), 'not valid');
select test.eq('a browser role cannot run the functions', has_function_privilege('anon', 'app.release_seen(jsonb)', 'execute') or has_function_privilege('authenticated', 'app.release_seen_mark(jsonb)', 'execute'), false);
select test.eq('no browser role can read the table', has_table_privilege('anon', 'app.staff_release_seen', 'select') or has_table_privilege('authenticated', 'app.staff_release_seen', 'select'), false);
