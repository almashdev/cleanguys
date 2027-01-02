select test.suite('99 files kept for their time');
-- 0273: a keep time per kind, files with an open matter stay, the list is seen before the switch, and nothing goes while it is off.
\ir _jobs.psql
create temp table jj as select pg_temp.booked('kept.a@example.test', 8) as a, pg_temp.booked('kept.b@example.test', 8) as b;
update public.cleanguys_jobs set status = 'cancelled', cancelled_at = now() - interval '30 months', created_at = now() - interval '31 months' where id in (select a from jj union select b from jj);
insert into public.cleanguys_job_photos (job_id, photo_type, storage_key, uploaded_at) select x.j, 'before', 'ops-kept/' || x.n, now() - interval '30 months' from (select a, 'a1' from jj union all select a, 'a2' from jj union all select b, 'b1' from jj) x(j, n);
create function pg_temp.kept() returns jsonb language sql as $$ select pg_temp.d('ja', 'admin_read', 'files_kept') $$;
create function pg_temp.goes(p text) returns boolean language sql as $$ select exists (select 1 from jsonb_array_elements(pg_temp.kept() -> 'would_go') x where x ->> 'key' = p) $$;
create function pg_temp.why(p text) returns text language sql as $$ select x ->> 'why' from jsonb_array_elements(pg_temp.kept() -> 'stays') x where x ->> 'key' = p $$;
select test.eq('it ships off', pg_temp.kept() ->> 'on', 'false');
select test.ok('the list shows what would go', pg_temp.goes('ops-kept/a1') and pg_temp.goes('ops-kept/b1'));
select test.eq('and while it is off nothing is given to delete', pg_temp.sv('files_to_delete'), '[]'::jsonb);
select test.throws('Dispatch do not see the page', $$select pg_temp.d('jd', 'admin_read', 'files_kept')$$, 'Admin');
select test.throws('Dispatch do not switch it', $$select pg_temp.d('jd', 'admin_do', 'files_switch', '{"on":true}')$$, 'Admin');
select test.throws('not without the number that was seen', $$select pg_temp.d('ja', 'admin_do', 'files_switch', '{"on":true}')$$, 'list changed');
select test.throws('not from the settings page', $$select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"files_delete_on","value":"true"}')$$, 'Files kept');
select test.throws('a keep time of two months is refused', $$select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"files_keep_job_photos_months","value":"2"}')$$, '6 to 120');
-- a hold, a problem, a claim, a refund, a dispute, money
select test.throws('a hold needs a reason', $$select pg_temp.d('jd', 'staff_do', 'file_hold', jsonb_build_object('job_id', (select a from jj), 'reason', ''))$$, 'Write why');
select test.throws('Sales put no hold', $$select pg_temp.d('js', 'staff_do', 'file_hold', jsonb_build_object('job_id', (select a from jj), 'reason', 'A letter from a lawyer'))$$, 'role');
select pg_temp.d('jd', 'staff_do', 'file_hold', jsonb_build_object('job_id', (select a from jj), 'reason', 'A letter from a lawyer'));
select test.throws('one hold at a time', $$select pg_temp.d('jf', 'staff_do', 'file_hold', jsonb_build_object('job_id', (select a from jj), 'reason', 'A letter from a lawyer'))$$, 'on hold already');
select test.eq('held files stay, with the reason', pg_temp.why('ops-kept/a1'), 'Legal hold: A letter from a lawyer');
select test.eq('the job page shows it', pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', (select a from jj))) #>> '{file_hold,by}', 'Jai Dispatch');
select test.throws('Dispatch cannot end it', $$select pg_temp.d('jd', 'admin_do', 'file_hold_end', jsonb_build_object('id', (select id from app.file_hold where job_id = (select a from jj)), 'reason', 'It is settled'))$$, 'Admin');
select pg_temp.d('ja', 'admin_do', 'file_hold_end', jsonb_build_object('id', (select id from app.file_hold where job_id = (select a from jj)), 'reason', 'It is settled'));
select test.ok('ended: the files are on the list again', pg_temp.goes('ops-kept/a1'));
insert into app.job_issue (job_id, kind, by_kind, body, status) select a, 'client', 'client', 'The downspout leaks', 'open' from jj;
select test.eq('an open problem keeps them', pg_temp.why('ops-kept/a2'), 'A problem on the job is open');
update app.job_issue set status = 'closed', closed_at = now() - interval '29 months' where job_id = (select a from jj);
update public.cleanguys_jobs set status = 'completed', sub_done_at = now() - interval '30 months' where id = (select a from jj);
select test.eq('money to pay keeps them', pg_temp.why('ops-kept/a1'), 'Money is still to be paid');
update public.cleanguys_jobs set status = 'in_progress' where id = (select a from jj);
select test.eq('an open job keeps them', pg_temp.why('ops-kept/a1'), 'The job is not finished');
update public.cleanguys_jobs set status = 'cancelled' where id = (select a from jj);
-- a visit that makes the job right is one case with it
update public.cleanguys_jobs set redo_of = (select a from jj), status = 'scheduled' where id = (select b from jj);
select test.eq('an open second visit keeps the first job too', pg_temp.why('ops-kept/a1'), 'The job is not finished');
update public.cleanguys_jobs set redo_of = null, status = 'cancelled' where id = (select b from jj);
-- time 0 keeps for ever
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"files_keep_job_photos_months","value":"0"}');
select test.eq('0 keeps them for ever', pg_temp.goes('ops-kept/a1'), false);
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"files_keep_job_photos_months","value":"24"}');
-- on, for what was seen; a changed time puts it off again
select pg_temp.d('ja', 'admin_do', 'files_switch', jsonb_build_object('on', true, 'seen', pg_temp.kept() ->> 'due'));
select test.ok('on: the tick is given the files', pg_temp.sv('files_to_delete') ? 'ops-kept/b1');
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"files_keep_quote_photos_months","value":"18"}');
select test.eq('another keep time puts it off', pg_temp.kept() ->> 'on', 'false');
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"files_keep_quote_photos_months","value":"12"}');
select test.eq('a file that went is written down once', pg_temp.sv('files_gone', '{"keys":["ops-kept/b1","ops-kept/unknown"]}') ->> 'n', '1');
select test.eq('and again is nothing', pg_temp.sv('files_gone', '{"keys":["ops-kept/b1"]}') ->> 'n', '0');
select test.ok('it is off the list, and the page can say so', not pg_temp.goes('ops-kept/b1') and pg_temp.sv('file_is_gone', '{"key":"ops-kept/b1"}') = 'true'::jsonb);
select test.eq('the record of the photo stays', (select count(*) from public.cleanguys_job_photos where storage_key = 'ops-kept/b1'), 1::bigint);
select test.eq('visitors read neither table', has_table_privilege('anon', 'app.file_hold', 'select') or has_table_privilege('service_role', 'app.file_gone', 'select'), false);
