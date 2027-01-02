-- 0247: one person with several accounts becomes one, nothing is lost, every address signs in, and it can be taken back.
select test.suite('accounts merged');
\ir _jobs.psql
create function pg_temp.dv(p_who text, p_call text, p_name text, p jsonb default '{}') returns text language plpgsql as $$ begin return coalesce(public.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p)::text, 'null'); exception when others then return sqlerrm; end $$;
create temp table a as select pg_temp.booked('am1@example.test', 10) job1, pg_temp.booked('am2@example.test', 11) job2, null::uuid k, null::uuid g;
update a set k = (select customer_id from public.cleanguys_jobs where id = job1), g = (select customer_id from public.cleanguys_jobs where id = job2) where true;
update public.cleanguys_customers set name = 'Test Client', phone = null, city = null, texts_on = true, refer_code = 'AMKEEP01' where id = (select k from a);
update public.cleanguys_customers set name = 'Test Client', phone = '+14165550190', city = 'Ajax', texts_on = false, refer_code = 'AMGONE01', birthday = '05-06' where id = (select g from a);
insert into public.cleanguys_invoices (job_id, customer_email, amount_cad, status) select job2, 'am2@example.test', 100, 'sent' from a;
insert into app.payment_customer (party_id, customer_id, method_id, card_last4) select g, 'cus_am2', 'pm_am2', '4242' from a;
insert into app.document (kind, subject, party_id, storage_key, sha256, bytes) select 'agreement', 'quote:AM', g, 'am/doc.pdf', repeat('a', 64), 10 from a;
insert into app.referral (referrer_id, friend_key) select g, 'am-friend@example.test' from a;
insert into app.promo_code (code, kind, customer_id, label, amount_cents) select 'AMCODE', 'referral', g, 'Thank you', 1000 from a;
insert into app.chat_conversation (client_email, email, name, token) values ('am2@example.test', 'am2@example.test', 'Test Client', 'am-chat-token');
select public.server('submit_quote_request', '{"service": "gutter-cleaning", "email": "am2@example.test", "name": "Test Client", "city": "Ajax"}');
select public.server('client_signed_in', '{"email": "am2@example.test", "device": "am-device"}');
insert into app.email_suppression (address, reason) values ('am2@example.test', 'unsubscribe');
create temp table before as select pg_temp.sv('client_account', '{"email": "am2@example.test"}') g2, pg_temp.sv('client_account', '{"email": "am1@example.test"}') k1, (select to_jsonb(c) from public.cleanguys_customers c, a where c.id = a.g) row, (select to_jsonb(c) from public.cleanguys_customers c, a where c.id = a.k) kept_row, (select count(*) from app.notification_outbox) mails;

-- ---- who may, and what is refused
select test.eq('only an Admin: ' || r || ' ' || n, pg_temp.dv(r, case when n like '%merges' or n like '%preview' then 'admin_read' else 'admin_do' end, n, jsonb_build_object('keep', k, 'gone', g)), 'This is for administrators.')
  from a, unnest(array['js', 'jd', 'jf']) r, unnest(array['account_merges', 'account_merge_preview', 'account_merge', 'account_merge_undo']) n;
select test.throws('the second step is needed', $$select public.door(test.id('staff:ja'), 'aal1', 'admin_do', 'account_merge', '{}')$$, 'second step');
select test.eq('two accounts, not one twice', pg_temp.dv('ja', 'admin_read', 'account_merge_preview', jsonb_build_object('keep', k, 'gone', k)), 'Choose two different accounts.') from a;
select test.eq('both are there', pg_temp.dv('ja', 'admin_read', 'account_merge_preview', jsonb_build_object('keep', k, 'gone', gen_random_uuid())), 'That client was not found.') from a;
select test.eq('no merge without the preview', pg_temp.dv('ja', 'admin_do', 'account_merge', jsonb_build_object('keep', k, 'gone', g)), 'Something changed since you looked. Look at the preview again.') from a;
select test.eq('the browser reads neither table: ' || t, has_table_privilege(r, t, 'select'), false) from unnest(array['anon', 'authenticated']) r, unnest(array['app.account_merge', 'app.client_alias']) t;

-- ---- the preview
create temp table pv as select pg_temp.d('ja', 'admin_read', 'account_merge_preview', jsonb_build_object('keep', k, 'gone', g)) v from a;
select test.eq('it counts what moves', (select string_agg(x ->> 'label' || ' ' || (x ->> 'n'), ', ' order by x ->> 'label') from jsonb_array_elements(v -> 'moves') x),
  'chats 1, friends told 1, invoices 1, jobs 1, payment links 1, payments 1, quote requests 2, quotes 1, reward codes 1, signed papers ' || (select count(*) from app.document d, a where d.party_id = a.g)) from pv;
select test.eq('and names what is filled', v -> 'fills', '["birthday", "city", "phone"]'::jsonb) from pv;
select test.ok('it says that the no to offers holds', v ->> 'warnings' like '%said no to offers%') from pv;
select test.eq('a look changes nothing', (select count(*) from public.cleanguys_customers c, a where c.id in (a.k, a.g)), 2::bigint);
update public.cleanguys_customers set city = 'Whitby' where id = (select g from a);
select test.eq('a change after the look stops the press', pg_temp.dv('ja', 'admin_do', 'account_merge', jsonb_build_object('keep', k, 'gone', g, 'fingerprint', v ->> 'fingerprint')), 'Something changed since you looked. Look at the preview again.') from a, pv;
update public.cleanguys_customers set city = 'Ajax' where id = (select g from a);
select test.ok('the page finds the pair by a search', pg_temp.d('ja', 'admin_read', 'account_merges', '{"q": "am2@"}') #>> '{found,0,email}' = 'am2@example.test');

-- ---- the merge: nothing lost
create temp table done as select pg_temp.d('ja', 'admin_do', 'account_merge', jsonb_build_object('keep', k, 'gone', g, 'fingerprint', v ->> 'fingerprint')) r from a, pv;
create temp table after as select pg_temp.sv('client_account', '{"email": "am1@example.test"}') v;
select test.eq('the account has both lists: ' || x, jsonb_array_length(after.v -> x), jsonb_array_length(g2 -> x) + jsonb_array_length(k1 -> x)) from after, before, unnest(array['jobs', 'quotes', 'requests', 'invoices', 'documents', 'series']) x;
select test.eq('what was empty is filled', (select concat_ws('|', c.phone, c.city, c.birthday, c.texts_on, c.refer_code) from public.cleanguys_customers c, a where c.id = a.k), '+14165550190|Ajax|05-06|f|AMKEEP01');
select test.eq('the card, the code and the friend came along', (select concat_ws('|', (select count(*) from app.payment_customer where party_id = k), (select count(*) from app.promo_code where customer_id = k), (select count(*) from app.referral where referrer_id = k)) from a), '1|1|1');
select test.eq('no row names the account that went', (select count(*) from a, lateral (select 1 from public.cleanguys_jobs where customer_id = g or customer_email = 'am2@example.test' union all select 1 from public.cleanguys_quotes where customer_id = g or customer_email = 'am2@example.test' union all select 1 from public.cleanguys_invoices where customer_email = 'am2@example.test' union all select 1 from app.document where party_id = g) x), 0::bigint);
select test.ok('the no to offers holds', not app.email_may_send('am1@example.test', 'marketing') and app.email_may_send('am1@example.test', 'transactional'));
select test.eq('both addresses are told, and nothing else is sent', (select string_agg(o.template || ' ' || o.to_address, ', ' order by o.to_address) from app.notification_outbox o where o.created_at >= now() - interval '1 minute' and o.dedupe_key like 'account_merged:%'), 'account_merged am1@example.test, account_merged am2@example.test');
select test.eq('no other letter', (select count(*) from app.notification_outbox) - mails, 2::bigint) from before;
select test.eq('the audit log has it', (select x.actor || '|' || x.subject from app.audit_log x where action = 'account.merged'), test.id('staff:ja') || '|client:' || k) from a;
select test.eq('once', (select count(*) from app.audit_log where action like '%account\_merge%'), 0::bigint);
select test.eq('the same press again does nothing', pg_temp.dv('ja', 'admin_do', 'account_merge', jsonb_build_object('keep', k, 'gone', g, 'fingerprint', v ->> 'fingerprint')), 'That client was not found.') from a, pv;

-- ---- every address signs in to it
select test.eq('the other address opens the same account', pg_temp.sv('client_account', '{"email": "AM2@example.test"}'), v) from after;
select test.eq('and its job', pg_temp.sv('client_job', jsonb_build_object('email', 'am2@example.test', 'id', job1)) ->> 'job_number', (select job_number from public.cleanguys_jobs where id = job1)) from a;
select test.eq('a stranger still reads nothing', jsonb_array_length(pg_temp.sv('client_account', '{"email": "am3@example.test"}') -> 'jobs'), 0);
select pg_temp.sv('client_profile_save', '{"email": "am2@example.test", "name": "Test Client", "phone": "416-555-0190", "city": "Ajax", "texts_on": "false"}');
select test.eq('saving the profile makes no new account', (select count(*) from public.cleanguys_customers where lower(email) = 'am2@example.test'), 0::bigint);
select test.ok('the chat opens by either', app.chat_mine('{"token": "am-chat-token", "client": "am2@example.test"}') and app.chat_mine('{"token": "am-chat-token", "client": "am1@example.test"}') and not app.chat_mine('{"token": "am-chat-token", "client": "am3@example.test"}'));
select pg_temp.booked('Am2@example.test', 12);
select test.eq('a new booking with the other address is theirs', (select count(*) from public.cleanguys_jobs, a where customer_id = k and customer_email = 'am1@example.test'), 3::bigint);
select test.eq('an email from it is filed with the account', app._mail_person('am2@example.test'), 'customer:' || k) from a;
select test.eq('the books still name the person', app.ledger_party(g), 'Test Client') from a;

-- ---- taken back
select test.eq('the page shows it, with an undo', (pg_temp.d('ja', 'admin_read', 'account_merges') #> '{merges,0}') -> 'can_undo', 'true'::jsonb);
select pg_temp.d('ja', 'admin_do', 'account_merge_undo', jsonb_build_object('id', r ->> 'id')) from done;
select test.eq('the account that went is as it was', (select to_jsonb(c) from public.cleanguys_customers c, a where c.id = a.g), row) from before;
select test.eq('and the one that was kept', (select to_jsonb(c) - 'welcomed_at' from public.cleanguys_customers c, a where c.id = a.k), kept_row - 'welcomed_at') from before;
select test.eq('each list is back: ' || x, pg_temp.sv('client_account', '{"email": "am2@example.test"}') -> x, g2 -> x) from before, unnest(array['jobs', 'quotes', 'requests', 'invoices', 'documents']) x;
select test.eq('what came after stays with the account that was kept', jsonb_array_length(pg_temp.sv('client_account', '{"email": "am1@example.test"}') -> 'jobs'), 2);
select test.eq('both are told', (select count(*) from app.notification_outbox where template = 'account_merged' and (vars ->> 'undone')::boolean), 2::bigint);
select test.eq('an undo is once', pg_temp.dv('ja', 'admin_do', 'account_merge_undo', jsonb_build_object('id', r ->> 'id')), 'This merge was undone already.') from done;

-- ---- one merge after another
create function pg_temp.merge(p_keep uuid, p_gone uuid) returns text language sql as $$
  select pg_temp.d('ja', 'admin_do', 'account_merge', jsonb_build_object('keep', p_keep, 'gone', p_gone, 'fingerprint', pg_temp.d('ja', 'admin_read', 'account_merge_preview', jsonb_build_object('keep', p_keep, 'gone', p_gone)) ->> 'fingerprint')) ->> 'id' $$;
create temp table c3 as select app.customer_for('am3@example.test', 'Test Client') id;
create temp table m1 as select pg_temp.merge(k, g) id from a;
create temp table m2 as select pg_temp.merge(c3.id, k) id from a, c3;
select test.eq('all three addresses are one person', array_length(app.client_addresses('am3@example.test'), 1), 3);
select test.eq('the oldest address opens the newest account', jsonb_array_length(pg_temp.sv('client_account', '{"email": "am2@example.test"}') -> 'jobs'), 3);
select test.eq('the later merge is undone first', pg_temp.dv('ja', 'admin_do', 'account_merge_undo', jsonb_build_object('id', id)), 'This account was merged again later. Undo the later merge first.') from m1;
select pg_temp.d('ja', 'admin_do', 'account_merge_undo', jsonb_build_object('id', id)) from m2;
select pg_temp.d('ja', 'admin_do', 'account_merge_undo', jsonb_build_object('id', id)) from m1;
select test.eq('then each is itself again', (select string_agg(jsonb_array_length(pg_temp.sv('client_account', jsonb_build_object('email', e)) -> 'jobs')::text, ',' order by e) from unnest(array['am1@example.test', 'am2@example.test', 'am3@example.test']) e), '2,1,0');

-- ---- delete my account takes it all
create temp table m3 as select pg_temp.merge(c3.id, app.customer_for('am4@example.test', 'Test Other', '+14165550191')) id from c3;
select test.eq('the answer names every sign-in', pg_temp.sv('client_delete', '{"email": "am4@example.test"}') -> 'also', '["am3@example.test", "am4@example.test"]'::jsonb);
select test.ok('nothing of the account that went is kept', gone_row - 'id' = '{}' and erased_at is not null and gone_email = 'deleted') from app.account_merge, m3 where account_merge.id = m3.id::uuid;
select test.eq('and there is no undo', pg_temp.dv('ja', 'admin_do', 'account_merge_undo', jsonb_build_object('id', id)), 'The client deleted this account, so there is nothing to bring back.') from m3;
