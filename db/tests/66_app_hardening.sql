select test.suite('66 app hardening');
-- 0079: the app's phone check is on by default and readable by the server; fee evidence is checked before any file is stored.
\ir _jobs.psql
select test.eq('the phone check is on by default', public.server('app_attest_policy', '{}') ->> 'required', 'true');
update app.settings set value = 'false' where key = 'app_attest_required';
select test.eq('an Admin can turn it off', public.server('app_attest_policy', '{}') ->> 'required', 'false');
update app.settings set value = 'true' where key = 'app_attest_required';
select test.ok('the policy is not callable by visitors', not has_function_privilege('anon', 'app.app_attest_policy(jsonb)', 'execute') and not has_function_privilege('authenticated', 'app.app_attest_policy(jsonb)', 'execute'));

create temp table hj as select pg_temp.booked('hard.a@example.test', 22) as a;
create temp table hf as select (pg_temp.d('jd', 'staff_do', 'job_fee_add', jsonb_build_object('job_id', (select a from hj), 'kind', 'no_show')) ->> 'id')::uuid as id;
select test.eq('a check-only call names the fee''s job', pg_temp.d('jd', 'staff_do', 'fee_evidence_attach', jsonb_build_object('charge_id', (select id from hf), 'check_only', 'true')) ->> 'job_id', (select a::text from hj));
select test.ok('and adds no evidence', not exists (select 1 from app.evidence where charge_id = (select id from hf)));
select test.throws('a role without fee evidence is refused before anything is stored', format($$select pg_temp.d('js', 'staff_do', 'fee_evidence_attach', '{"charge_id":"%s","check_only":"true"}')$$, (select id from hf)), 'role does not include');
select test.throws('an unknown fee is refused', $$select pg_temp.d('jd', 'staff_do', 'fee_evidence_attach', '{"charge_id":"00000000-0000-4000-8000-000000000000","check_only":"true"}')$$, 'not found');
