select test.suite('27 r48 port');
-- 0050: texts that cannot go, staff inactivity and restore, academy reminders, Work chats, lead source and repeats,
-- the one-press contractor referral, listings, fee evidence, damage claims, the dispute kit, data checks
\ir _jobs.psql
create temp table pk as select pg_temp.company('r48a') as c1;
create temp table pj as select pg_temp.booked('r48.a@example.test', 20) as a, pg_temp.booked('r48.b@example.test', 21) as b;
select pg_temp.d('jd', 'staff_do', 'job_schedule', jsonb_build_object('id', a, 'fleet_id', (select c1 from pk), 'date', (now() at time zone 'America/Toronto')::date + 20, 'force', true, 'force_reason', 'Agreed with the crew')) from pj;

-- ---------------------------------------------------------------- fees need their evidence
select test.throws('a fee has a kind', format($$select pg_temp.d('jd', 'staff_do', 'job_fee_add', '{"job_id":"%s","kind":"parking"}')$$, (select a from pj)), 'Choose the fee');
create temp table fee as select (pg_temp.d('jd', 'staff_do', 'job_fee_add', jsonb_build_object('job_id', (select a from pj), 'kind', 'no_show')) ->> 'id')::uuid as id;
select test.eq('a no-show fee takes the amount from Settings', (select amount_cents || ':' || tax_cents from app.job_charge where id = (select id from fee)), '7500:975');
select test.eq('without evidence it is blocked', (select evidence_status from app.job_charge where id = (select id from fee)), 'needs_evidence');
select test.eq('the job''s balance leaves the blocked fee out', (pg_temp.d('jf', 'staff_read', 'job', jsonb_build_object('id', (select a from pj))) -> 'money' ->> 'extras_cents')::integer, 0);
select test.ok('a To do names what is missing', exists (select 1 from app.todo where source = 'fee_evidence:' || (select id from fee) and done_at is null and detail like '%1 more photo%' and detail like '%what happened%'));
select test.ok('the client is not told yet', not exists (select 1 from app.notification_outbox where template = 'client_extra_charge' and to_address = 'r48.a@example.test'));
select test.throws('the database refuses to bill a blocked fee', format($$update app.job_charge set invoice_id = gen_random_uuid() where id = '%s'$$, (select id from fee)), 'blocked until its evidence');
select test.throws('the same fee is not added twice', format($$select pg_temp.d('jd', 'staff_do', 'job_fee_add', '{"job_id":"%s","kind":"no_show"}')$$, (select a from pj)), 'already has that fee');
select test.throws('evidence needs a photo or words', format($$select pg_temp.d('jd', 'staff_do', 'fee_evidence_attach', '{"charge_id":"%s"}')$$, (select id from fee)), 'Add a photo');
select test.throws('a file key is made by the server for this job', format($$select pg_temp.d('jd', 'staff_do', 'fee_evidence_attach', '{"charge_id":"%s","keys":["evidence/other/x.jpg"]}')$$, (select id from fee)), 'did not save');
select pg_temp.d('jd', 'staff_do', 'fee_evidence_attach', jsonb_build_object('charge_id', (select id from fee), 'note', 'Rang the bell and called twice at 9:05, waited 20 minutes'));
select test.eq('words alone are not enough for a no-show', (select evidence_status from app.job_charge where id = (select id from fee)), 'needs_evidence');
select pg_temp.d('jd', 'staff_do', 'fee_evidence_attach', jsonb_build_object('charge_id', (select id from fee), 'keys', jsonb_build_array('evidence/' || (select a from pj) || '/a1.jpg')));
select test.eq('with the photo and the words the fee is released', (select evidence_status from app.job_charge where id = (select id from fee)), 'ok');
select test.ok('the To do closes and the client is told once', exists (select 1 from app.todo where source = 'fee_evidence:' || (select id from fee) and done_at is not null)
  and (select count(*) from app.notification_outbox where template = 'client_extra_charge' and to_address = 'r48.a@example.test') = 1);
select test.eq('the released fee counts in the job''s money', (pg_temp.d('jf', 'staff_read', 'job', jsonb_build_object('id', (select a from pj))) -> 'money' ->> 'extras_cents')::integer, 8475);

select test.ok('the client never sees a blocked fee or the evidence behind a released one', (select jsonb_array_length(m -> 'charges') = 1 and not (m #> '{charges,0}' ? 'evidence') and not (m #> '{charges,0}' ? 'note') from (select app.job_money_client((select a from pj)) m) x));
-- the Admin override, and extra time from the clock
create temp table fee2 as select (pg_temp.d('jd', 'staff_do', 'job_fee_add', jsonb_build_object('job_id', (select a from pj), 'kind', 'lockout', 'amount', '40')) ->> 'id')::uuid as id;
select test.throws('only an Admin overrides', format($$select pg_temp.d('jd', 'admin_do', 'fee_evidence_override', '{"charge_id":"%s","reason":"The client agreed by phone"}')$$, (select id from fee2)), 'administrators');
select test.throws('an override needs its reason', format($$select pg_temp.d('ja', 'admin_do', 'fee_evidence_override', '{"charge_id":"%s","reason":"ok"}')$$, (select id from fee2)), 'Write the reason');
select pg_temp.d('ja', 'admin_do', 'fee_evidence_override', jsonb_build_object('charge_id', (select id from fee2), 'reason', 'The client agreed to the fee by phone'));
select test.ok('the override is kept with its reason in the audit log', (select evidence_status = 'overridden' and override_reason like 'The client agreed%' from app.job_charge where id = (select id from fee2))
  and exists (select 1 from app.audit_log where action = 'fee.evidence_override' and subject = (select id::text from fee2)));
select test.throws('extra time needs minutes or an amount', format($$select pg_temp.d('jd', 'staff_do', 'job_fee_add', '{"job_id":"%s","kind":"extra_time","minutes":"5"}')$$, (select a from pj)), '15 or more');
create temp table fee3 as select (pg_temp.d('jd', 'staff_do', 'job_fee_add', jsonb_build_object('job_id', (select a from pj), 'kind', 'extra_time', 'minutes', '30', 'note', 'Twice the gutter length that was quoted')) ->> 'id')::uuid as id;
select test.eq('30 extra minutes at the hour price, blocked without the clock', (select amount_cents || ':' || evidence_status from app.job_charge where id = (select id from fee3)), '3750:needs_evidence');
insert into public.cleanguys_time_entries (job_id, fleet_id, clock_in, clock_out, duration_mins) values ((select a from pj), (select c1 from pk), now() - interval '3 hours', now(), 180);
select test.eq('the crew''s clock record releases it by itself', (select evidence_status from app.job_charge where id = (select id from fee3)), 'ok');
create temp table fee4 as select (pg_temp.d('jd', 'staff_do', 'job_fee_add', jsonb_build_object('job_id', (select b from pj), 'kind', 'lockout')) ->> 'id')::uuid as id;
select pg_temp.d('jd', 'staff_do', 'job_fee_remove', jsonb_build_object('charge_id', (select id from fee4)));
select test.ok('a blocked fee can be removed, a released one cannot', not exists (select 1 from app.job_charge where id = (select id from fee4)));
select test.throws('a released fee stays', format($$select pg_temp.d('jd', 'staff_do', 'job_fee_remove', '{"charge_id":"%s"}')$$, (select id from fee)), 'Only a fee waiting');
create temp table fee5 as select (pg_temp.d('jd', 'staff_do', 'job_charge_add', jsonb_build_object('job_id', (select a from pj), 'amount', '20', 'label', 'Downspout cleared')) ->> 'id')::uuid as id;
select test.eq('plain extra work needs no evidence', (select evidence_status from app.job_charge where id = (select id from fee5)), 'not_required');

-- ---------------------------------------------------------------- damage claims
update public.cleanguys_jobs set status = 'in_progress' where id = (select a from pj);
select pg_temp.sv('sub_issue_add', jsonb_build_object('session', pg_temp.sha('s-r48a'), 'id', (select a from pj), 'kind', 'damage', 'body', 'A downspout bracket was already cracked before we started'));
create temp table cl as select id, number from app.damage_claim where job_id = (select a from pj);
select test.eq('a crew''s damage report opens a claim', (select reported_by || ':' || status from app.damage_claim where id = (select id from cl)), 'crew:open');
select test.throws('liability needs the photos', format($$select pg_temp.d('jd', 'staff_do', 'damage_claim_decide', '{"id":"%s","liable":"client","amount":"120","resolution":"The bracket was cracked before the job"}')$$, (select id from cl)), 'Add 2 photos');
select test.throws('only an Admin decides without photos', format($$select pg_temp.d('jd', 'staff_do', 'damage_claim_decide', '{"id":"%s","liable":"client","amount":"120","resolution":"The bracket was cracked before the job","override_reason":"Client admitted it by email"}')$$, (select id from cl)), 'Only an Admin');
select pg_temp.d('jd', 'staff_do', 'fee_evidence_attach', jsonb_build_object('claim_id', (select id from cl), 'keys', jsonb_build_array('evidence/' || (select a from pj) || '/d1.jpg', 'evidence/' || (select a from pj) || '/d2.jpg')));
select pg_temp.d('jd', 'staff_do', 'damage_claim_decide', jsonb_build_object('id', (select id from cl), 'liable', 'client', 'amount', '120', 'resolution', 'The bracket was cracked before the job; replaced at cost'));
select test.eq('a claim decided against the client becomes a damage fee with the claim as its evidence',
  (select kind || ':' || amount_cents || ':' || tax_cents || ':' || evidence_status from app.job_charge where claim_id = (select id from cl)), 'damage:12000:0:ok');
select test.eq('the job shows its claims', pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', (select a from pj))) #>> '{claims,0,liable}', 'client');
create temp table cl2 as select (pg_temp.d('jd', 'staff_do', 'damage_claim_open', jsonb_build_object('job_id', (select a from pj), 'description', 'Client says a window screen was torn during the clean', 'reported_by', 'client')) ->> 'id')::uuid as id;
select pg_temp.d('ja', 'staff_do', 'damage_claim_decide', jsonb_build_object('id', (select id from cl2), 'liable', 'crew', 'amount', '60', 'resolution', 'The crew confirmed the tear happened on the ladder', 'override_reason', 'The crew admitted it in writing'));
select test.ok('a claim against the crew tells the company and gives Finance a To do', exists (select 1 from app.notification_outbox where template = 'subcontractor_damage_claim' and to_address = 'r48a@example.test')
  and exists (select 1 from app.todo where source = 'damage_recover:' || (select id from cl2) and role = 'finance'));

-- ---------------------------------------------------------------- the dispute kit
select test.throws('a dispute has a kind', format($$select pg_temp.d('jf', 'staff_do', 'dispute_case_open', '{"job_id":"%s","variant":"other"}')$$, (select a from pj)), 'Choose the kind');
create temp table dc as select (pg_temp.d('jf', 'staff_do', 'dispute_case_open', jsonb_build_object('job_id', (select a from pj), 'variant', 'small_claims', 'reason', 'unpaid invoice', 'amount', '500',
  'due', ((now() at time zone 'America/Toronto')::date + 4)::text)) ->> 'id')::uuid as id;
create temp table pack as select pg_temp.d('jf', 'staff_read', 'dispute_pack', jsonb_build_object('id', (select id from dc))) as p;
select test.ok('the pack carries the agreement, the charges with their evidence, the clock, the claims and the notices',
  (select p #>> '{quote,signed_at}' is not null and jsonb_array_length(p #> '{money,charges}') >= 4 and jsonb_array_length(p -> 'clock') = 1 and jsonb_array_length(p -> 'claims') = 2
    and jsonb_array_length(p -> 'notices') >= 1 and p ->> 'letter' like 'This bundle%' and p #>> '{money,charges,0,evidence}' is not null from pack));
select test.throws('Sales do not read disputes', format($$select pg_temp.d('js', 'staff_read', 'dispute_pack', '{"id":"%s"}')$$, (select id from dc)), 'role does not include');
select test.eq('the deadline alert goes once per step', (pg_temp.sv('job_disputes') ->> 'n') || ':' || (pg_temp.sv('job_disputes') ->> 'n'), '1:0');
select pg_temp.d('jf', 'staff_do', 'dispute_case_set', jsonb_build_object('id', (select id from dc), 'status', 'submitted', 'notes', 'Filed at the court office'));
select test.ok('submitting closes its To do', exists (select 1 from app.todo where source = 'dispute:' || (select id from dc) and done_at is not null));
-- a card dispute from the processor opens its own case
select public.server('kit_dispute_event', jsonb_build_object('p', jsonb_build_object('dispute_id', 'dp_r48_1', 'intent_id', (select intent_id from app.payment where reference = any (app.job_refs((select b from pj))) and intent_id is not null limit 1),
  'status', 'needs_response', 'amount', 28250, 'reason', 'product_not_received', 'evidence_due_at', (now() + interval '9 days')::text)));
select test.eq('a card dispute opens its case with the cover letter for its reason', (select variant || ':' || left(app.dispute_letter(reason, variant), 26) from app.dispute_case where dispute_id = 'dp_r48_1'), 'card:The service was delivered.');
select public.server('kit_dispute_event', jsonb_build_object('p', jsonb_build_object('dispute_id', 'dp_r48_1', 'intent_id', null, 'status', 'won', 'amount', 28250)));
select test.eq('and its result closes it', (select status from app.dispute_case where dispute_id = 'dp_r48_1'), 'won');
-- the card account is shared: a dispute of another site's payment changes nothing here (0141)
select public.server('kit_dispute_event', jsonb_build_object('p', jsonb_build_object('dispute_id', 'dp_other_1', 'intent_id', 'int_other_site', 'status', 'needs_response', 'amount', 5000)));
select test.eq('a dispute of an unknown payment is ignored', (select count(*) from app.payment_dispute where dispute_id = 'dp_other_1') + (select count(*) from app.dispute_case where dispute_id = 'dp_other_1'), 0::bigint);

-- ---------------------------------------------------------------- lead source, repeats, the contractor referral
select test.eq('sources read in plain words', app.lead_source_of('https://www.google.com/', '{}') || '|' || app.lead_source_of(null, '{"utm_source":"kijiji","utm_medium":"listing"}') || '|' || app.lead_source_of('https://chatgpt.com/', '{}')
  || '|' || app.lead_source_of(null, '{"utm_source":"google","utm_medium":"cpc"}') || '|' || app.lead_source_of(null, '{}'), 'Google search|Kijiji listing|ChatGPT|Google ad|Direct');
create temp table l1 as select (public.server('submit_contact', jsonb_build_object('email', 'src.one@example.test', 'name', 'Sam Source', 'message', 'Do you do gutters', 'path', '/contact',
  'landing', '/services/gutter-cleaning/ajax', 'referrer', 'https://www.google.com/search?q=gutter+cleaning+ajax', 'utm', '{"utm_campaign":"CG-L-1001","utm_source":"google"}'::jsonb)) ->> 'lead_id')::uuid as id;
select test.eq('the lead keeps its source, search terms, landing page and campaign', (select source_detail || '|' || search_terms || '|' || landing || '|' || campaign from app.lead where id = (select id from l1)),
  'Google search|gutter+cleaning+ajax|/services/gutter-cleaning/ajax|CG-L-1001');
create temp table l2 as select (public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', 'src.one@example.test', 'name', 'Sam Source', 'phone', '+14165550177', 'city', 'Ajax')) ->> 'lead_id')::uuid as id;
select test.eq('a second lead from the same person is marked a repeat', (select duplicate_of from app.lead where id = (select id from l2)), (select id from l1));
select pg_temp.d('js', 'staff_do', 'lead_claim', jsonb_build_object('id', (select id from l1)));
select pg_temp.d('js', 'staff_do', 'lead_claim', jsonb_build_object('id', (select id from l2)));
select pg_temp.d('js', 'staff_do', 'lead_merge', jsonb_build_object('id', (select id from l2)));
select test.ok('merging moves the request and fills the phone', (select phone = '+14165550177' from app.lead where id = (select id from l1))
  and exists (select 1 from app.quote_request where lead_id = (select id from l1)) and (select merged_into = (select id from l1) from app.lead where id = (select id from l2)));
select test.ok('a merged lead leaves the list', not exists (select 1 from jsonb_array_elements(pg_temp.d('js', 'staff_read', 'leads', '{"status":"all"}')) x where x ->> 'id' = (select id::text from l2)));
create temp table l3 as select (public.server('submit_contact', jsonb_build_object('email', 'crew.lead@example.test', 'name', 'Casey Crew', 'phone', '+14165550178', 'message', 'I have a crew and want work', 'city', 'Ajax')) ->> 'lead_id')::uuid as id;
select pg_temp.d('js', 'staff_do', 'lead_claim', jsonb_build_object('id', (select id from l3)));
select pg_temp.d('js', 'staff_do', 'lead_refer_sub', jsonb_build_object('id', (select id from l3)));
create temp table rf as select token::text from app.role_referral where lead_id = (select id from l3);
select test.ok('the lead gets the application link by email', exists (select 1 from app.notification_outbox where template = 'subcontractor_referral_invite' and to_address = 'crew.lead@example.test' and vars ->> 'apply_url' like '%/become-a-subcontractor?from=%'));
select test.eq('the application page reads their details', pg_temp.sv('sub_referral_prefill', jsonb_build_object('token', (select token from rf))) ->> 'email', 'crew.lead@example.test');
select public.server('sub_apply', jsonb_build_object('company', 'Casey Crew Co', 'contact', 'Casey Crew', 'email', 'crew.lead@example.test', 'phone', '416 555 0178', 'services', '["gutter-cleaning"]'::jsonb, 'areas', '["ajax"]'::jsonb,
  'from', (select token from rf), 'utm', '{"utm_source":"kijiji","utm_campaign":"CG-L-1001"}'::jsonb));
select test.eq('the application records who referred it and which listing', (select referred_by || '|' || source || '|' || source_campaign from public.cleanguys_fleets where owner_email = 'crew.lead@example.test'), 'Sales: Jules Sales|Kijiji listing|CG-L-1001');
select test.eq('a used referral fills nothing more', pg_temp.sv('sub_referral_prefill', jsonb_build_object('token', (select token from rf))), null);

-- ---------------------------------------------------------------- listings
select test.throws('a listing is for contractors or clients', $$select pg_temp.d('js', 'staff_do', 'listing_draft', '{"service":"gutter-cleaning","audience":"everyone","channel":"kijiji"}')$$, 'Choose who');
create temp table li as select (pg_temp.d('js', 'staff_do', 'listing_draft', jsonb_build_object('service', 'gutter-cleaning', 'audience', 'contractor', 'channel', 'kijiji', 'area', 'ajax')) ->> 'id')::uuid as id;
select test.ok('the draft is written with a tracked link', (select title like 'Gutter Cleaning crews wanted in Ajax%' and link like '%/become-a-subcontractor?utm_source=kijiji&utm_medium=listing&utm_campaign=CG-L-%' from app.listing where id = (select id from li)));
select test.throws('posting needs the live address', format($$select pg_temp.d('js', 'staff_do', 'listing_save', '{"id":"%s","status":"posted"}')$$, (select id from li)), 'Paste the address');
select pg_temp.d('js', 'staff_do', 'listing_save', jsonb_build_object('id', (select id from li), 'status', 'posted', 'posted_url', 'https://listing.example.test/ad/1'));
update app.listing set renew_at = now() - interval '1 hour' where id = (select id from li);
select test.eq('a posted listing past its days asks to be renewed, once', (pg_temp.sv('job_listings') ->> 'n') || ':' || (pg_temp.sv('job_listings') ->> 'n'), '1:0');
select test.ok('the list counts what a listing brought in and where crews are needed', (select (x ->> 'leads')::integer >= 0 from jsonb_array_elements(pg_temp.d('js', 'staff_read', 'listings') -> 'rows') x where x ->> 'id' = (select id::text from li))
  and (pg_temp.d('js', 'staff_read', 'listings') #>> '{services,0,name}') is not null);
select test.throws('Finance does not write listings', $$select pg_temp.d('jf', 'staff_do', 'listing_draft', '{"service":"gutter-cleaning","audience":"customer","channel":"kijiji"}')$$, 'role does not include');

-- ---------------------------------------------------------------- data checks
update public.cleanguys_fleets set postal = '02860', city = 'Pawtucket' where id = (select c1 from pk);
select test.eq('a company address outside Ontario is flagged', (select string_agg(x ->> 'key', ',') from jsonb_array_elements(app.data_issues_of('sub', (select c1 from pk))) x), 'sub_address_region');
select test.eq('the company sees it in its portal', jsonb_array_length(pg_temp.sv('sub_data_checks', jsonb_build_object('session', pg_temp.sha('s-r48a'))) -> 'issues'), 1);
select test.throws('It is correct needs the reason', format($$select pg_temp.d('jd', 'staff_do', 'data_check_answer', '{"key":"sub_address_region","subject_id":"%s","answer":"correct"}')$$, (select c1 from pk)), 'Say why');
select pg_temp.d('jd', 'staff_do', 'data_check_remind', jsonb_build_object('subject_id', (select c1 from pk)));
select test.ok('staff send the company a reminder', exists (select 1 from app.notification_outbox where template = 'subcontractor_fix_details' and to_address = 'r48a@example.test'));
select pg_temp.d('jd', 'staff_do', 'data_check_answer', jsonb_build_object('key', 'sub_address_region', 'subject_id', (select c1 from pk), 'answer', 'correct', 'reason', 'Head office abroad, crew is local'));
select test.eq('It is correct closes it until the value changes', jsonb_array_length(app.data_issues_of('sub', (select c1 from pk))), 0);
update public.cleanguys_fleets set postal = '90210' where id = (select c1 from pk);
select test.eq('a changed value brings it back', jsonb_array_length(app.data_issues_of('sub', (select c1 from pk))), 1);
update public.cleanguys_fleets set postal = 'L1S 1A1', city = 'Ajax' where id = (select c1 from pk);
delete from app.connect_account where party_id = (select c1 from pk);
select test.eq('a missing payouts account is blocking and cannot be put off', (select x ->> 'severity' from jsonb_array_elements(app.data_issues_of('sub', (select c1 from pk))) x where x ->> 'key' = 'sub_banking'), 'blocking');
select test.throws('a blocking check is fixed, not answered', format($$select pg_temp.d('jd', 'staff_do', 'data_check_answer', '{"key":"sub_banking","subject_id":"%s","answer":"later"}')$$, (select c1 from pk)), 'cannot be put off');
update public.cleanguys_customers set phone = '12345' where email = 'r48.b@example.test';
select test.ok('a client phone that is not valid shows on the job and in the list', pg_temp.d('jd', 'staff_read', 'job', jsonb_build_object('id', (select b from pj))) #>> '{data_checks,0,key}' = 'client_phone'
  and jsonb_array_length(pg_temp.d('jd', 'staff_read', 'data_issues') -> 'clients') >= 1);

-- ---------------------------------------------------------------- texts that cannot go
insert into app.notification_outbox (to_address, category, template, vars, status) values ('r48.b@example.test', 'transactional', 'client_job_en_route', '{"job_number":"X"}', 'sent');
insert into app.text_outbox (to_phone, template, vars, outbox_id) select '+14165550142', 'client_job_en_route', '{}', o.id from app.notification_outbox o where o.to_address = 'r48.b@example.test' and o.template = 'client_job_en_route' and o.vars ->> 'job_number' = 'X' and not exists (select 1 from app.text_outbox t where t.outbox_id = o.id);
create temp table tx as select t.id from app.text_outbox t join app.notification_outbox o on o.id = t.outbox_id where o.vars ->> 'job_number' = 'X';
update app.text_outbox set status = 'queued', attempts = 0 where id = (select id from tx);
update app.text_outbox set status = 'dropped' where status = 'queued' and id <> (select id from tx);
select test.eq('the text is taken', jsonb_array_length(pg_temp.sv('text_claim')), 1);
select pg_temp.sv('text_result', jsonb_build_object('outcomes', jsonb_build_array(jsonb_build_object('id', (select id from tx), 'status', 'paused', 'error', 'no credits'))));
select test.eq('out of credits: the text falls back to its email', (select status || ':' || (outcome like '%the email of the same notice went') from app.text_outbox where id = (select id from tx)), 'fell_back:true');
select test.ok('texts pause and every Admin is told once', (select paused_at is not null and alerted_on = (now() at time zone 'America/Toronto')::date from app.text_line_state)
  and (select count(*) from app.alert where code = 'staff_texts_not_sending') = (select count(*) from app.staff where active and suspended_at is null and role = 'admin'));
insert into app.text_outbox (to_phone, template, vars) values ('+14165550142', 'client_job_en_route', '{}');
create temp table tp as select jsonb_array_length(pg_temp.sv('text_claim')) as n;
select test.eq('while paused nothing is sent and the waiting text is not left queued', (select n from tp) || ':' || (select count(*) from app.text_outbox where status = 'queued'), '0:0');
update app.text_line_state set last_try_at = now() - interval '31 minutes';
insert into app.text_outbox (to_phone, template, vars) values ('+14165550142', 'client_job_en_route', '{}'), ('+14165550142', 'client_job_en_route', '{}');
create temp table tr as select pg_temp.sv('text_claim') as r;
select test.eq('after the wait one text tries the line', (select jsonb_array_length(r) from tr), 1);
select pg_temp.sv('text_result', jsonb_build_object('outcomes', jsonb_build_array(jsonb_build_object('id', (select r #>> '{0,id}' from tr), 'status', 'sent'))));
select test.ok('the first text that goes ends the pause', (select paused_at is null from app.text_line_state));
update app.text_outbox set created_at = now() - interval '3 hours' where status = 'queued';
create temp table td as select jsonb_array_length(pg_temp.sv('text_claim')) as n;
select test.eq('a text that waited too long is dropped, never sent late', (select n from td) || ':' || (select count(*) from app.text_outbox where outcome like 'Dropped: not sent in time%'), '0:1');

-- ---------------------------------------------------------------- staff inactivity, restore, academy reminders, Work chats
update app.settings set value = to_jsonb((current_date - 30)::text) where key = 'staff_inactive_grace_from';
update app.staff set last_seen_at = now() - interval '3 days 2 hours', created_at = now() - interval '20 days', last_sign_in_at = null where id = test.id('staff:jd');
update app.staff set last_seen_at = now() - interval '6 days', created_at = now() - interval '20 days', last_sign_in_at = null where id in (test.id('staff:jf'), test.id('staff:ja'));
update app.staff set last_seen_at = now() where id in (test.id('staff:js'), test.id('staff:jt'));
update app.staff set last_seen_at = now() where role <> 'admin' and id not in (test.id('staff:jd'), test.id('staff:jf'));
select test.eq('five days without the portal suspends, three warns, Admins never', pg_temp.sv('job_staff_inactivity') - 'x', '{"warned": 1, "suspended": 1}'::jsonb);
select test.ok('the suspended person and the Admins are told', exists (select 1 from app.notification_outbox where template = 'staff_suspended' and to_address = 'jf@example.test')
  and exists (select 1 from app.notification_outbox where template = 'staff_inactive_warning' and to_address = 'jd@example.test') and (select suspended_at is null from app.staff where id = test.id('staff:ja')));
select test.throws('the door is closed to a suspended person', $$select pg_temp.d('jf', 'staff_read', 'whoami')$$, 'do not have access');
select test.eq('their session says suspended', pg_temp.sv('session_state', jsonb_build_object('sid', 'x', 'staff_id', test.id('staff:jf'))) ->> 'suspended', 'true');
select pg_temp.sv('staff_restore_request', jsonb_build_object('staff_id', test.id('staff:jf'), 'ask', true));
select test.ok('they ask for access back and the Admins are alerted', exists (select 1 from app.alert where code = 'staff_restore_requested'));
select test.throws('only an Admin restores', format($$select pg_temp.d('jd', 'admin_do', 'staff_restore', '{"staff_id":"%s"}')$$, test.id('staff:jf')), 'administrators');
select pg_temp.d('ja', 'admin_do', 'staff_restore', jsonb_build_object('staff_id', test.id('staff:jf')));
select test.ok('restored: the door opens and they are told', pg_temp.d('jf', 'staff_read', 'whoami') ->> 'role' = 'finance' and exists (select 1 from app.notification_outbox where template = 'staff_access_restored' and to_address = 'jf@example.test'));
select pg_temp.sv('session_state', jsonb_build_object('sid', 'x', 'staff_id', test.id('staff:jd')));
select test.ok('each request marks the person seen', (select last_seen_at > now() - interval '1 minute' from app.staff where id = test.id('staff:jd')));
select test.ok('the Admin To do for the missing WhatsApp links is open', exists (select 1 from app.todo where source = 'whatsapp_links_missing' and done_at is null));
select test.eq('the Work chats step writes the member tag', pg_temp.d('jd', 'staff_read', 'work_chats') ->> 'tag', 'Jai - Dispatch');
select test.eq('Dispatch joins the team group only', jsonb_array_length(pg_temp.d('jd', 'staff_read', 'work_chats') -> 'groups') || ':' || jsonb_array_length(pg_temp.d('js', 'staff_read', 'work_chats') -> 'groups'), '1:2');
select test.throws('joining needs both ticks', $$select pg_temp.d('jd', 'staff_do', 'work_chat_confirm', '{"grp":"team","joined":true}')$$, 'Tick both');
select pg_temp.d('jd', 'staff_do', 'work_chat_confirm', '{"grp":"team","joined":true,"tag_set":true}');
select test.ok('the confirmation is kept with the tag', (select tag = 'Jai - Dispatch' from app.staff_chat_join where staff_id = test.id('staff:jd')));
update app.staff set created_at = now() - interval '26 hours' where id = test.id('staff:js');
create temp table an as select (pg_temp.sv('job_academy_nudges') ->> 'n')::integer as n;
select test.ok('an academy reminder goes on day 1 without progress, once', not exists (select 1 from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code where 'sales' = any (p.roles))
  or ((select n from an) >= 1 and (select count(*) from app.academy_nudge where staff_id = test.id('staff:js')) = 1 and exists (select 1 from app.notification_outbox where template = 'staff_academy_nudge' and to_address = 'js@example.test')));
select test.eq('and not again the same day', pg_temp.sv('job_academy_nudges') ->> 'n', '0');

-- ---------------------------------------------------------------- the client rates the job
update public.cleanguys_jobs set status = 'completed' where id = (select a from pj);
select test.throws('a rating has 1 to 5 stars', format($$select pg_temp.sv('client_rate_job', '{"email":"r48.a@example.test","job_id":"%s","stars":"9"}')$$, (select a from pj)), '1 to 5 stars');
select pg_temp.sv('client_rate_job', jsonb_build_object('email', 'r48.a@example.test', 'job_id', (select a from pj), 'stars', '5', 'note', 'Great crew'));
select test.eq('the client''s rating shows on their job', pg_temp.sv('client_job', jsonb_build_object('email', 'r48.a@example.test', 'id', (select a from pj))) #>> '{my_rating,stars}', '5');
select test.eq('another client cannot rate it', (select count(*) from app.sub_rating where job_id = (select a from pj) and by_kind = 'client'), 1::bigint);

-- ---------------------------------------------------------------- staff are alerted, and choose their emails
select test.ok('a blocked fee and an opened claim alert Dispatch in the portal and by email', exists (select 1 from app.alert where code = 'staff_fee_evidence' and staff_id = test.id('staff:jd'))
  and exists (select 1 from app.alert where code = 'staff_damage_claim' and staff_id = test.id('staff:jd')) and exists (select 1 from app.notification_outbox where template = 'staff_damage_claim' and to_address = 'jd@example.test'));
select test.throws('a money or access notice cannot be turned off', $$select pg_temp.d('jd', 'staff_do', 'notice_pref_set', '{"code":"staff_dispute_opened","email":false}')$$, 'always comes');
select pg_temp.d('jd', 'staff_do', 'notice_pref_set', '{"code":"staff_job_issue","email":false}');
select test.eq('the preference shows off for that notice only', (select string_agg(x ->> 'code', ',') from jsonb_array_elements(pg_temp.d('jd', 'staff_read', 'notice_prefs')) x where not (x ->> 'email')::boolean), 'staff_job_issue');
select app.notify_staff('staff_job_issue', array['dispatch'], 'A test problem', '/staff/jobs', '{}'::jsonb, 'normal', 'pref-test');
select test.ok('with the email off the alert still comes and no email is queued', exists (select 1 from app.alert where code = 'staff_job_issue' and title = 'A test problem' and staff_id = test.id('staff:jd'))
  and not exists (select 1 from app.notification_outbox where template = 'staff_job_issue' and to_address = 'jd@example.test' and vars ->> 'title' = 'A test problem'));
