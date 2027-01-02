select test.suite('37 after the job');
-- 0127: book again, a problem reported by the client with its answer and free visit, and the documents list
\ir _jobs.psql
create function pg_temp.done(p_email text, p_ago integer default 1) returns uuid language plpgsql as $$
declare v uuid := pg_temp.booked(p_email, 6);
begin
  update public.cleanguys_jobs set fleet_id = coalesce(fleet_id, (select id from public.cleanguys_fleets where status = 'active' limit 1)) where id = v;
  update public.cleanguys_jobs set status = 'completed', sub_done_at = now() - make_interval(days => p_ago) where id = v;
  return v;
end $$;
create function pg_temp.tell(p_email text, p_job uuid, p_more jsonb default '{}') returns jsonb language sql as $$
  select public.server('client_problem_add', jsonb_build_object('email', p_email, 'job_id', p_job, 'kind', 'missed', 'body', 'The back gutter was not cleaned.') || p_more) $$;
select pg_temp.company('after', 'gutter-cleaning') as fl \gset
select pg_temp.done('aj1@example.test') as j1 \gset

-- ------------------------------------------------------------------ book again
select test.throws('not someone else''s job', format($$select public.server('client_book_again', jsonb_build_object('email', 'x@example.test', 'job_id', %L))$$, :'j1'), 'was not found');
select public.server('client_book_again', jsonb_build_object('email', 'AJ1@example.test', 'job_id', :'j1')) as ba \gset
select test.ok('one tap: a request with the same service, address and work', (select r.service_slug = replace(j.service_type, '_', '-') and r.address_line is not distinct from (j.service_address ->> 'line1') and r.city is not distinct from (j.service_address ->> 'city') and r.notes like 'The same as job ' || j.job_number || '%' and r.email = 'aj1@example.test'
  from app.quote_request r, public.cleanguys_jobs j where r.number = :'ba'::jsonb ->> 'number' and j.id = :'j1'));
select test.eq('a second tap gives the same request', public.server('client_book_again', jsonb_build_object('email', 'aj1@example.test', 'job_id', :'j1')) ->> 'number', :'ba'::jsonb ->> 'number');
select pg_temp.booked('aj-open@example.test', 5) as jo \gset
select test.throws('not before the job is done', format($$select public.server('client_book_again', jsonb_build_object('email', 'aj-open@example.test', 'job_id', %L))$$, :'jo'), 'once this job is done');

-- ------------------------------------------------------------------ report a problem
select test.throws('not before the job is done', format($$select pg_temp.tell('aj-open@example.test', %L)$$, :'jo'), 'once the job is done');
select test.throws('not on someone else''s job', format($$select pg_temp.tell('x@example.test', %L)$$, :'j1'), 'was not found');
select test.throws('say what is wrong', format($$select pg_temp.tell('aj1@example.test', %L, '{"body":"bad"}')$$, :'j1'), 'in a sentence or two');
select pg_temp.done('aj-old@example.test', 15) as jold \gset
select test.throws('after the days in Settings it is closed', format($$select pg_temp.tell('aj-old@example.test', %L)$$, :'jold'), 'ended on');
select test.ok('and the page does not offer it', public.server('client_job_more', jsonb_build_object('email', 'aj-old@example.test', 'job_id', :'jold')) ->> 'report_until' is null);
select pg_temp.tell('aj1@example.test', :'j1', '{"photo_keys":["evidence/a/2026/11/x.jpg","evidence/../secret.jpg","https://x.test/a.jpg"]}') ->> 'id' as p1 \gset
select test.eq('only our own photo files are kept', (select photo_keys from app.job_issue where id = :'p1'), array['evidence/a/2026/11/x.jpg']);
select test.throws('one open report a job', format($$select pg_temp.tell('aj1@example.test', %L)$$, :'j1'), 'already have your report');
select test.eq('Dispatch get a To-do and an alert, the client a receipt', (select count(*) from app.todo where job_id = :'j1' and kind = 'job_issue' and done_at is null) || ':' || (select count(distinct template) from app.notification_outbox where template in ('staff_job_issue', 'client_problem_received') and dedupe_key like '%' || :'p1' || '%'), '1:2');
select test.eq('Dispatch see who, what and the photos', (select r ->> 'by' || ':' || jsonb_array_length(r -> 'photos') || ':' || (r ->> 'can_visit') from jsonb_array_elements(pg_temp.d('jd', 'staff_read', 'incidents')) r where r ->> 'id' = :'p1'), 'client:1:true');
select test.eq('the client sees it is open', public.server('client_job_more', jsonb_build_object('email', 'aj1@example.test', 'job_id', :'j1')) -> 'problems' -> 0 ->> 'status', 'open');
select test.ok('someone else sees nothing', public.server('client_job_more', jsonb_build_object('email', 'x@example.test', 'job_id', :'j1')) is null);

-- ------------------------------------------------------------------ we come back
select test.ok('Dispatch choose from the active crews', pg_temp.d('jd', 'staff_read', 'crews') @> jsonb_build_array(jsonb_build_object('id', :'fl')));
select test.throws('Sales do not book it', format($$select pg_temp.d('js', 'staff_do', 'problem_visit', jsonb_build_object('id', %L))$$, :'p1'), 'role does not include');
select pg_temp.d('jd', 'staff_do', 'problem_visit', jsonb_build_object('id', :'p1', 'date', ((now() at time zone 'America/Toronto')::date + 3)::text, 'fleet_id', :'fl', 'force', true, 'force_reason', 'Agreed with the crew')) ->> 'job_id' as v1 \gset
select test.eq('a new visit on the same address, free', (select v.status || ':' || v.quoted_amount_cad || ':' || (v.service_address = j.service_address) || ':' || (app.job_money(v.id) ->> 'balance_cents') from public.cleanguys_jobs v, public.cleanguys_jobs j where v.id = :'v1' and j.id = :'j1' and v.redo_of = j.id), 'scheduled:0:true:0');
select test.eq('the client is told the day, and that it is free', (select vars ->> 'redo' from app.notification_outbox where template = 'client_job_scheduled' and dedupe_key like 'client_job_scheduled:' || :'v1' || '%'), 'true');
select test.throws('a charge on it is refused', format($$select pg_temp.d('jf', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', %L, 'label', 'Extra work', 'amount', '10'))$$, :'v1'), 'nothing is charged');
select test.eq('booked again: it moves, no second visit', pg_temp.d('jd', 'staff_do', 'problem_visit', jsonb_build_object('id', :'p1', 'date', ((now() at time zone 'America/Toronto')::date + 4)::text, 'fleet_id', :'fl', 'force', true, 'force_reason', 'Agreed with the crew')) ->> 'job_id', :'v1');
select test.eq('the client sees the day', public.server('client_job_more', jsonb_build_object('email', 'aj1@example.test', 'job_id', :'j1')) -> 'problems' -> 0 -> 'visit' ->> 'date', ((now() at time zone 'America/Toronto')::date + 4)::text);
update public.cleanguys_jobs set status = 'completed', sub_done_at = now() where id = :'v1';
select test.eq('done: closed as paid, the problem is closed, the To-do too', (select status from public.cleanguys_jobs where id = :'v1') || ':' || (select status from app.job_issue where id = :'p1') || ':' || (select count(*) from app.todo where job_id = :'j1' and kind = 'job_issue' and done_at is null), 'paid:closed:0');
select test.eq('no invoice, no review and no tip on it', (select count(*) from public.cleanguys_invoices where job_id = :'v1') || ':' || coalesce(public.server('client_job', jsonb_build_object('email', 'aj1@example.test', 'id', :'v1')) ->> 'tip_token', 'none') || ':' || (public.server('client_job', jsonb_build_object('email', 'aj1@example.test', 'id', :'v1')) ->> 'can_rate'), '0:none:false');

-- ------------------------------------------------------------------ an answer without a visit; damage; a crew report as before
select pg_temp.done('aj2@example.test') as j2 \gset
select pg_temp.tell('aj2@example.test', :'j2', '{"kind":"damage","body":"A flower pot by the door is broken."}') ->> 'id' as p2 \gset
select test.eq('damage opens a claim from the client', (select reported_by from app.damage_claim where issue_id = :'p2'), 'client');
select pg_temp.d('jd', 'staff_do', 'job_issue_close', jsonb_build_object('id', :'p2', 'answer', 'We are sorry. We will pay for the pot.'));
select test.eq('the answer goes to the client, not the crew', (select vars ->> 'answer' from app.notification_outbox where template = 'client_problem_answered' and to_address = 'aj2@example.test') || ':' || (select count(*) from app.notification_outbox where template = 'subcontractor_issue_answered' and vars ->> 'answer' like '%the pot%'), 'We are sorry. We will pay for the pot.:0');
select test.ok('the crew does not read the client''s words', app.sub_job_row((select j from public.cleanguys_jobs j where id = :'j2'), true)::text not like '%flower pot%');
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"problem_report_days","value":0}');
select test.throws('0 days turns it off', format($$select pg_temp.tell('aj2@example.test', %L)$$, :'j2'), 'call us');

-- ------------------------------------------------------------------ documents
select pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', :'j2')) ->> 'number' as inv \gset
select pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', :'j2', 'method', 'etransfer', 'amount', (select amount_cad::text from public.cleanguys_invoices where number = :'inv')));
insert into app.document (kind, subject, party_id, storage_key, content_type, sha256, bytes) select 'agreement', 'quote:' || q.number, q.customer_id, 'zz/a.pdf', 'application/pdf', repeat('a', 64), 1 from public.cleanguys_quotes q where q.job_id = :'j2';
select test.eq('all four kinds in one list', (select string_agg(distinct x ->> 'kind', ',' order by x ->> 'kind') from jsonb_array_elements(public.server('client_papers', '{"email":"aj2@example.test"}')) x), 'agreement,invoice,quote,receipt');
select test.eq('nobody else''s', public.server('client_papers', '{"email":"nobody@example.test"}')::text || public.server('client_papers', '{"email":""}')::text, '[][]');
select x ->> 'id' as iid from jsonb_array_elements(public.server('client_papers', '{"email":"aj2@example.test"}')) x where x ->> 'kind' = 'invoice' \gset
select x ->> 'id' as rid from jsonb_array_elements(public.server('client_papers', '{"email":"aj2@example.test"}')) x where x ->> 'kind' = 'receipt' limit 1 \gset
select public.server('client_paper', jsonb_build_object('email', 'aj2@example.test', 'kind', 'invoice', 'id', :'iid')) as ip \gset
select test.eq('the invoice PDF adds up: lines, less discount, plus HST, is the job total', (select sum((l ->> 1)::bigint) from jsonb_array_elements(:'ip'::jsonb -> 'lines') l) + (select coalesce(sum((t ->> 1)::bigint), 0) from jsonb_array_elements(:'ip'::jsonb -> 'totals') t where t ->> 0 not in ('Job total', 'This invoice')),
  (select (t ->> 1)::numeric from jsonb_array_elements(:'ip'::jsonb -> 'totals') t where t ->> 0 = 'Job total'));
select test.eq('the receipt says how it was paid', public.server('client_paper', jsonb_build_object('email', 'aj2@example.test', 'kind', 'receipt', 'id', :'rid')) ->> 'method', 'Interac e-Transfer');
select test.ok('someone else cannot open it', public.server('client_paper', jsonb_build_object('email', 'x@example.test', 'kind', 'invoice', 'id', :'iid')) is null and public.server('client_paper', jsonb_build_object('email', 'x@example.test', 'kind', 'receipt', 'id', :'rid')) is null);
select test.ok('no browser role reaches these', not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname in ('client_book_again', 'client_problem_add', 'client_job_more', 'problem_visit', 'client_papers', 'client_paper', 'job_redo_free', 'job_redo_done') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))));
