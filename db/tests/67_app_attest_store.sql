select test.suite('67 app attest store');
-- 0080: the kit's key and seen-challenge tables, the failure log, and the log or enforce mode of the phone check.
select test.eq('the phone check starts in log mode', public.server('app_attest_policy', '{}') ->> 'mode', 'log');
update app.settings set value = '"enforce"' where key = 'app_attest_mode';
select test.eq('an Admin can set enforce', public.server('app_attest_policy', '{}') ->> 'mode', 'enforce');
update app.settings set value = '"loq"' where key = 'app_attest_mode';
select test.eq('a word that is not log counts as enforce', public.server('app_attest_policy', '{}') ->> 'mode', 'enforce');
update app.settings set value = '"log"' where key = 'app_attest_mode';
select test.eq('the on switch still answers', public.server('app_attest_policy', '{}') ->> 'required', 'true');

select test.eq('a challenge works the first time', public.server('attest_seen', '{"p_id":"ch-1"}'), 'true'::jsonb);
select test.eq('and never again', public.server('attest_seen', '{"p_id":"ch-1"}'), 'false'::jsonb);

select test.eq('an unknown key is nothing', public.server('attest_key_get', '{"p_key_id":"k-1"}'), null::jsonb);
select public.server('attest_key_put', '{"p":{"key_id":"k-1","public_key":"PEM-1"}}');
select test.eq('a kept key answers its public key and a zero counter', public.server('attest_key_get', '{"p_key_id":"k-1"}'), '{"public_key":"PEM-1","counter":0}'::jsonb);
select public.server('attest_key_put', '{"p":{"key_id":"k-1","public_key":"PEM-2"}}');
select test.eq('a key is never replaced', public.server('attest_key_get', '{"p_key_id":"k-1"}') ->> 'public_key', 'PEM-1');
select test.eq('the counter rises', public.server('attest_key_bump', '{"p":{"key_id":"k-1","counter":3}}'), 'true'::jsonb);
select test.eq('a counter that does not rise is a replay', public.server('attest_key_bump', '{"p":{"key_id":"k-1","counter":3}}'), 'false'::jsonb);

select public.server('app_attest_log', '{"route":"/public/quote","platform":"android","code":"request_hash"}');
select public.server('app_attest_log', '{"route":"/public/quote","platform":"web","code":"Bad Code!"}');
select test.eq('failures are kept by route, platform and code only',
  (select string_agg(route || ' ' || platform || ' ' || code, ',' order by id) from app.app_attest_failure), '/public/quote android request_hash,/public/quote none other');

select test.ok('the tables are closed to every browser role and to the server role',
  not has_table_privilege('anon', 'app.attest_key', 'select') and not has_table_privilege('authenticated', 'app.attest_seen', 'select')
  and not has_table_privilege('service_role', 'app.attest_key', 'select') and not has_table_privilege('service_role', 'app.app_attest_failure', 'select'));
select test.ok('the functions are reached through public.server only',
  not has_function_privilege('service_role', 'app.attest_key_get(text)', 'execute') and not has_function_privilege('service_role', 'app.attest_seen(text)', 'execute')
  and not has_function_privilege('anon', 'app.app_attest_log(jsonb)', 'execute') and not has_function_privilege('service_role', 'app.app_attest_log(jsonb)', 'execute'));
