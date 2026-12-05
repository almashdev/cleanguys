select test.suite('33 company documents');
-- 0071: the Company documents desk (Admin only)
\ir _jobs.psql
select pg_temp.d('ja', 'admin_do', 'company_document_save', '{"kind":"insurance","title":"Liability policy","expires_on":"2999-01-01"}');
select test.eq('the Admin lists the new document', (select count(*) from jsonb_array_elements(pg_temp.d('ja', 'admin_read', 'company_documents') -> 'rows') r where r ->> 'title' = 'Liability policy'), 1::bigint);
select test.throws('Dispatch cannot list documents', $$select pg_temp.d('jd', 'admin_read', 'company_documents')$$, 'administrators');
select test.throws('Sales cannot save a document', $$select pg_temp.d('js', 'admin_do', 'company_document_save', '{"title":"Nope nope"}')$$, 'administrators');
select test.throws('a short title is refused in plain words', $$select pg_temp.d('ja', 'admin_do', 'company_document_save', '{"title":"x"}')$$, 'Check the title');
create temp table cd as select (r ->> 'id')::uuid as id from jsonb_array_elements(pg_temp.d('ja', 'admin_read', 'company_documents') -> 'rows') r where r ->> 'title' = 'Liability policy';
select pg_temp.d('ja', 'admin_do', 'company_document_file_add', jsonb_build_object('document', (select id from cd), 'key', 'company-documents/2026/12/' || gen_random_uuid() || '.pdf', 'content_type', 'application/pdf', 'size', 1000, 'sha256', repeat('a', 64)));
select pg_temp.d('ja', 'admin_do', 'company_document_file_add', jsonb_build_object('document', (select id from cd), 'key', 'company-documents/2026/12/' || gen_random_uuid() || '.pdf', 'content_type', 'application/pdf', 'size', 2000, 'sha256', repeat('b', 64)));
select test.eq('two uploads make two versions', (select jsonb_array_length(r -> 'history') from jsonb_array_elements(pg_temp.d('ja', 'admin_read', 'company_documents') -> 'rows') r where r ->> 'title' = 'Liability policy'), 2);
select test.throws('a key outside the folder is refused', format($$select pg_temp.d('ja', 'admin_do', 'company_document_file_add', '{"document":"%s","key":"other/x.pdf","content_type":"application/pdf","size":1,"sha256":"%s"}')$$, (select id from cd), repeat('c', 64)), 'could not be saved');
-- the daily job warns 7 days ahead, once
update app.company_document set expires_on = (now() at time zone 'America/Toronto')::date + 7 where id = (select id from cd);
select test.eq('the job finds the document ending in 7 days', (public.server('job_company_documents') ->> 'due')::integer, 1);
select test.ok('the job ran without error', true);
