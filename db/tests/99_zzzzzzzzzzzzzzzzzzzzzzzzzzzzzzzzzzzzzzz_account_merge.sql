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
insert into public.cleanguys_invoices (job_id, customer_email, customer_id, amount_cad, status, kind, title, net_cents, tax_cents) select null, 'am2@example.test', g, 113, 'sent', 'free', 'A talk', 10000, 1300 from a;
insert into app.job_series (number, source_job_id, customer_id, customer_email, service_type, every_weeks, next_on, total_cents) select 'CG-R-AM', job2, g, 'am2@example.test', 'gutter_cleaning', 4, (now() at time zone 'America/Toronto')::date + 20, 11300 from a;
with b as (insert into app.billing_schedule (series_id, bill, starts_on, next_on) select s.id, 'month', s.next_on, s.next_on from app.job_series s, a where s.customer_id = a.g returning id),
  r as (insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, reason, expires_at) select pg_temp.sha('am-card'), 'AM-CARD', g, 'charge', 100, 'x', now() from a returning id, party_id)
  insert into app.card_consent (billing_id, party_id, email, words, payment_request_id, status, customer_id, method_id, given_at) select b.id, r.party_id, 'am2@example.test', 'x', r.id, 'on', 'cus_am2', 'pm_am2', now() from b, r;
insert into app.season_notice (email, service_slug, year) values ('am2@example.test', 'gutter-cleaning', 2020), ('am2@example.test', 'gutter-cleaning', 2021), ('am1@example.test', 'gutter-cleaning', 2021);
insert into app.notice_choice (who, kind, email) select 'client:' || e, k, w from (values ('am2@example.test', 1, 'off'), ('am2@example.test', 2, 'day'), ('am1@example.test', 2, 'off')) x(e, n, w) join (select key k, row_number() over (order by key) n from app.notice_kind where audience = 'client') q using (n);
with d as (insert into app.sign_doc (title, desk, file_key, file_sha256, bytes, pages, created_by) select 'AM paper', 'admin', 'sign/2020/01/' || gen_random_uuid() || '.pdf', repeat('c', 64), 10, 1, test.id('staff:ja') returning id) insert into app.sign_doc_signer (doc_id, place, party_kind, party_id, name, email) select d.id, 0, 'client', g, 'Test Client', 'am2@example.test' from d, a;
insert into app.gift_card (code, source, status, amount_cents, balance_cents, buyer_name, buyer_email, to_email) values ('A1B2C3D4A1B2C3D4', 'sold', 'active', 2500, 2500, 'Test Client', 'am2@example.test', 'am2@example.test');
create function pg_temp.newer() returns text language sql as $$ select concat_ws('|',
  (select string_agg(customer_email || ' ' || (customer_id = a.k), ',') from public.cleanguys_invoices, a where title = 'A talk'), (select email || ' ' || (party_id = a.k) from app.card_consent, a where customer_id = 'cus_am2'),
  (select string_agg(email || ' ' || year, ',' order by email, year) from app.season_notice where email like 'am_@example.test'),
  (select string_agg(substr(who, 8, 3) || ' ' || email, ',' order by who, kind) from app.notice_choice where who like 'client:am_@example.test'), (select s.email || ' ' || (s.party_id = a.k) from app.sign_doc_signer s join app.sign_doc d on d.id = s.doc_id, a where d.title = 'AM paper')) $$;
create temp table newer as select pg_temp.newer() t;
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
  'chats 1, friends told 1, invoices 2, jobs 1, papers to sign 1, payment links 2, payments 1, quote requests 2, quotes 1, repeat plans 1, reward codes 1, signed papers ' || (select count(*) from app.document d, a where d.party_id = a.g)) from pv;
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

select test.eq('invoices with no job, the card that is charged, the notices, the choices and the papers', pg_temp.newer(), 'am1@example.test true|am1@example.test true|am1@example.test 2020,am1@example.test 2021,am2@example.test 2021|am1 off,am1 off,am2 day|am2@example.test true');
select test.eq('a gift card keeps its addresses and works by its code', (select buyer_email || ' ' || to_email from app.gift_card where code = 'A1B2C3D4A1B2C3D4') || ' ' || (pg_temp.sv('gift_balance', jsonb_build_object('code', 'A1B2C3D4A1B2C3D4')) ->> 'balance_cents'), 'am2@example.test am2@example.test 2500');

-- ---- every column that holds a client is moved, or is here with the reason it stays. A new column fails this until somebody decides
create temp table stays (col text, why text);
insert into stays values
  ('public.cleanguys_customers.email', 'the account itself'), ('app.account_merge.kept_email', 'the record of the merge'), ('app.account_merge.gone_email', 'the record of the merge'), ('app.client_alias.email', 'the other addresses'),
  ('app.payment_customer.party_id', 'moved by account_merge itself when there is no card yet'), ('app.payment_customer.customer_id', 'the card provider''s own id'), ('app.card_consent.customer_id', 'the card provider''s own id'), ('app.known_device.who', 'copied by account_merge itself'),
  ('app.contact_consent.email', 'a yes or no belongs to one address; a no is written again for the account that is kept'), ('app.email_suppression.address', 'the same'), ('app.unsubscribe_token.address', 'the same: the link of a sent email'),
  ('app.notification_outbox.to_address', 'where an email went; the account reads all its addresses'), ('app.notice_day_line.to_address', 'the summary goes out once more to where it was going'), ('app.greeting_send.email', 'the list of one holiday, over the same day'),
  ('app.inbound_mail.from_address', 'who wrote it'), ('app.inbound_mail.to_address', 'our own address'), ('app.chat_conversation.email', 'what the visitor typed; client_email moves'), ('app.inbox_row.email', 'built again after a merge'), ('app.inbox_row.link', 'built again after a merge'),
  ('app.client_login.email', 'a sign-in link of minutes, for that address'), ('app.guide_me_pref.person_id', 'the sign-in, and each address keeps its own'), ('app.guide_me_run.person_id', 'the same'), ('app.guide_me_pref.person_kind', 'a kind'), ('app.guide_me_run.person_kind', 'a kind'),
  ('app.journal_line.party_id', 'the books are never rewritten; ledger_party names the account that was kept'),
  ('app.sign_doc_signer.email', 'where the paper was sent, part of what was signed'), ('app.sign_doc_signature.signer_email', 'the proof of a signature'), ('app.sign_request.signer_email', 'the proof of a signature'), ('app.sign_doc_signer.party_kind', 'a kind'),
  ('app.gift_card.buyer_email', 'who paid: a refund of the card is written there, and no page lists cards by address'), ('app.gift_card.to_email', 'where the card was sent; whoever has the code uses it'),
  ('app.lead.email', 'as the person wrote it; the inbox puts it with the account'), ('app.lead_capture.email', 'as typed, before a lead is made'), ('app.game_claim.email', 'one prize per address, as typed'), ('app.payment_unlinked.email', 'what the card provider reported, until Finance links it'),
  ('app.referral_partner.email', 'a partner has a page and payouts of their own, apart from a client account'),
  ('public.cleanguys_messages.sender_email', 'who wrote it'),
  ('app.crew_lead.email', 'a crew company'), ('app.connect_account.party_id', 'a crew company'), ('app.payout.party_id', 'a crew company or a partner'), ('app.payout_bank.party_id', 'a crew company or a partner'), ('app.plan_subscription.party_id', 'a crew company'), ('app.plan_subscription.email', 'a crew company'), ('app.plan_subscription.subject', 'a crew company'),
  ('app.sub_site.email', 'a crew company'), ('app.sub_site.domain_customer_id', 'the domain provider''s own id'), ('app.sub_lead.email', 'a client of a crew company''s own site, not ours'), ('app.sub_lead.address', 'the same'), ('app.outreach.address', 'a crew company'), ('app.outreach_basis.address', 'a crew company'), ('app.sourcing_supplier.contact_email', 'a supplier'),
  ('public.cleanguys_fleets.owner_email', 'a crew company'), ('public.cleanguys_fleets.stripe_customer_id', 'a crew company'), ('public.cleanguys_fleets.address', 'a place'), ('public.cleanguys_fleet_applications.contact_email', 'a crew company'), ('public.cleanguys_customers.address', 'a place'), ('public.cleanguys_invoices.bill_address', 'a place'),
  ('app.staff.email', 'staff'), ('app.investor.email', 'an investor'), ('app.gsc_link.account_email', 'our own account'), ('app.list_sort.person', 'staff'), ('app.note_post.persona_id', 'a writer'), ('app.helcim_intent.customer_code', 'the card provider''s own id'),
  ('app.notice_choice.email', 'now, once a day or off'), ('app.upload_receipt.owner', 'an upload of minutes'), ('app.payment_fix.to_ref', 'a job or a quote');
create temp table holds as select c.table_schema || '.' || c.table_name || '.' || c.column_name col from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
  where t.table_type = 'BASE TABLE' and c.table_schema in ('app', 'public') and c.data_type in ('text', 'uuid', 'character varying')
    and (c.column_name ~ '(email|customer|client|party|person|referrer_id|link_to|address)' or c.column_name = 'who' or c.table_schema || '.' || c.table_name || '.' || c.column_name in (select col from stays))
    and c.column_name not in ('email_id', 'address_line', 'customer_name')
  union select case when f.conrelid::regclass::text like 'app.%' then '' else 'public.' end || f.conrelid::regclass || '.' || a.attname from pg_constraint f join pg_attribute a on a.attrelid = f.conrelid and a.attnum = any (f.conkey) where f.contype = 'f' and f.confrelid = 'public.cleanguys_customers'::regclass;
create temp table moves as select case when tbl::text like 'app.%' then '' else 'public.' end || tbl || '.' || col col from app._merge_columns();
select test.eq('every column with a client is moved or stays for a reason', (select string_agg(col, ', ' order by col) from holds where col not in (select col from moves union select col from stays)), null);
select test.eq('none is in both, and none is gone', (select string_agg(col, ', ' order by col) from stays where col in (select col from moves) or col not in (select col from holds)), null);

-- ---- every address signs in to it
select test.eq('the other address opens the same account', pg_temp.sv('client_account', '{"email": "AM2@example.test"}'), v) from after;
insert into public.cleanguys_invoices (job_id, customer_email, amount_cad, status, kind, title, net_cents, tax_cents) values (null, 'am2@example.test', 113, 'sent', 'free', 'A later one', 10000, 1300);
select test.eq('a later invoice for the other address is theirs', (select customer_email || ' ' || (customer_id = a.k) from public.cleanguys_invoices, a where title = 'A later one'), 'am1@example.test true');
delete from public.cleanguys_invoices where title = 'A later one';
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
select test.eq('the newer rows are back', pg_temp.newer(), t) from newer;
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
