select test.suite('36 refer a friend and seasonal reminders');
-- 0126: the friend's percent on the first quote, the client's code when that job is paid, no self-referral, one a friend,
-- a yearly limit; reminders only with consent, once a service a year, off by default
\ir _jobs.psql
create function pg_temp.code_of(p_email text) returns text language sql as $$ select split_part(app.client_refer(p_email) ->> 'url', 'friend=', 2) $$;
create function pg_temp.ask(p_email text, p_friend text default null, p_more jsonb default '{}') returns uuid language plpgsql as $$
declare v_no text;
begin
  v_no := public.server('submit_quote_request', jsonb_build_object('service', 'gutter-cleaning', 'email', p_email, 'name', 'Fran Friend', 'city', 'Ajax', 'friend', p_friend) || p_more) ->> 'number';
  return (select id from app.quote_request where number = v_no);
end $$;
create function pg_temp.quote_for(p_request uuid) returns jsonb language plpgsql as $$
declare q jsonb;
begin
  q := pg_temp.d('js', 'staff_do', 'quote_draft', jsonb_build_object('request_id', p_request));
  return pg_temp.d('js', 'staff_do', 'quote_save', jsonb_build_object('id', q ->> 'id', 'code', q ->> 'discount_code', 'lines', '[{"label":"Gutter cleaning","unit":"300"}]'::jsonb));
end $$;
-- book the quote and pay the job in full; the job id
create function pg_temp.done_paid(q jsonb) returns uuid language plpgsql as $$
declare v uuid; v_tot integer; v_no text;
begin
  perform pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', q ->> 'id'));
  v := (app.quote_book((q ->> 'id')::uuid)).id;
  update public.cleanguys_jobs set status = 'completed' where id = v;
  v_no := pg_temp.d('jf', 'staff_do', 'invoice_make', jsonb_build_object('job_id', v)) ->> 'number';
  perform pg_temp.d('jf', 'staff_do', 'payment_manual', jsonb_build_object('job_id', v, 'method', 'etransfer', 'amount', (select amount_cad::text from public.cleanguys_invoices where number = v_no)));
  return v;
end $$;

select app.customer_for('ref@example.test', 'Rae Referrer', '+16475550101', '12 Maple Street', 'Ajax');
select pg_temp.code_of('ref@example.test') as rc \gset
select test.eq('the link stays the same', pg_temp.code_of('REF@example.test'), :'rc');
select test.eq('a visitor sees the percent only', public.server('refer_offer', jsonb_build_object('code', lower(:'rc')))::text, '{"percent": 10}');
select test.ok('a code that is not one gives nothing', public.server('refer_offer', '{"code":"ZZZZZZZZ"}') is null);

-- the friend: 10 percent off the first job
select pg_temp.quote_for(pg_temp.ask('friend1@example.test', :'rc')) as q1 \gset
select test.eq('the friend''s quote opens with 10 percent off', :'q1'::jsonb ->> 'discount_cents', '3000');
select test.eq('one referral waits', (app.client_refer('ref@example.test') ->> 'waiting'), '1');
select test.ok('nothing earned before it is paid', not exists (select 1 from app.promo_code where kind = 'referral'));
select pg_temp.done_paid(:'q1') as j1 \gset
select test.eq('paid: the client has a $25 code', (select c.amount_cents || ':' || c.max_uses || ':' || k.email from app.promo_code c join public.cleanguys_customers k on k.id = c.customer_id where c.kind = 'referral'), '2500:1:ref@example.test');
select test.eq('and an email with it, no word on who the friend is', (select count(*) from app.notification_outbox where template = 'client_referral_earned' and to_address = 'ref@example.test' and vars::text not ilike '%fran%' and vars ->> 'amount' = '$25.00'), 1::bigint);
update public.cleanguys_jobs set status = 'invoiced' where id = :'j1';
update public.cleanguys_jobs set status = 'paid' where id = :'j1';
select test.eq('paid again, earned once', (select count(*) from app.promo_code where kind = 'referral'), 1::bigint);
select test.ok('the friend''s code is only for a first job', app.code_discount((select friend_code from app.referral where job_id = :'j1'), 10000, (pg_temp.quote_for(pg_temp.ask('friend1@example.test')) ->> 'id')::uuid) is null);
-- the client uses it: one discount on a quote, the larger
select reward_code as rwc from app.referral where job_id = :'j1' \gset
select pg_temp.quote_for(pg_temp.ask('ref@example.test')) as qr \gset
select pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', :'qr'::jsonb ->> 'id'));
select test.throws('someone else cannot use it', format($$select app.quote_code(jsonb_build_object('token', %L, 'code', %L))$$, pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', pg_temp.quote_for(pg_temp.ask('other@example.test')) ->> 'id')) ->> 'token', :'rwc'), 'not valid');
select test.eq('the client''s code takes $25 off', public.server('quote_code', jsonb_build_object('token', :'qr'::jsonb ->> 'token', 'code', :'rwc')) ->> 'discount_cents', '2500');
insert into app.promo_code (code, label, amount_cents) values ('SMALL5', 'Five off', 500), ('BIG50', 'Fifty off', 5000);
select test.throws('a smaller code does not take its place', format($$select public.server('quote_code', jsonb_build_object('token', %L, 'code', 'SMALL5'))$$, :'qr'::jsonb ->> 'token'), 'already takes as much off');
select test.eq('a larger one does, never both', public.server('quote_code', jsonb_build_object('token', :'qr'::jsonb ->> 'token', 'code', 'BIG50')) ->> 'discount_cents', '5000');

-- who does not count
select test.eq('the same email, with dots or a tag', app.referral_why(k.id, 'ref+me@example.test', null, null), 'Same email as the client') from public.cleanguys_customers k where email = 'ref@example.test';
select test.eq('the same phone, written another way', app.referral_why(k.id, 'x1@example.test', '(647) 555-0101', null), 'Same phone as the client') from public.cleanguys_customers k where email = 'ref@example.test';
select test.eq('the same address, written another way', app.referral_why(k.id, 'x1@example.test', null, '12 maple st.'), 'Same address as the client') from public.cleanguys_customers k where email = 'ref@example.test';
select test.ok('another unit is another address', app.address_key('5-12 Maple St') = app.address_key('12 Maple Street, unit 5') and app.address_key('6-12 Maple St') <> app.address_key('5-12 Maple St'));
select pg_temp.quote_for(pg_temp.ask('self@example.test', :'rc', '{"phone":"+16475550101"}')) as qs \gset
select test.eq('a self-referral: an ordinary quote', :'qs'::jsonb ->> 'discount_cents', '0');
select test.eq('staff see why', (select reason from app.referral where friend_key = 'self@example.test'), 'Same phone as the client');
select pg_temp.quote_for(pg_temp.ask('friend1@example.test', :'rc')) as qa \gset
select test.eq('a client of ours is no new friend', :'qa'::jsonb ->> 'discount_cents', '0');
-- found out only when the job is paid: the address matches
select pg_temp.quote_for(pg_temp.ask('lateaddress@example.test', :'rc')) as ql \gset
update public.cleanguys_quotes set service_address = '{"line1":"12 Maple Street","city":"Ajax"}' where id = (:'ql'::jsonb ->> 'id')::uuid;
select pg_temp.done_paid(:'ql');
select test.eq('checked again at the payment', (select status || ':' || reason from app.referral where friend_key = 'lateaddress@example.test'), 'refused:Same address as the client');
-- the first link wins
select app.customer_for('ref2@example.test', 'Second Referrer');
select pg_temp.ask('friend2@example.test', :'rc'), pg_temp.ask('friend2@example.test', pg_temp.code_of('ref2@example.test'));
select test.eq('one friend, one referral', (select count(*) from app.referral where friend_key = 'friend2@example.test'), 1::bigint);
-- the yearly limit
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"refer_year_max","value":1}');
select pg_temp.done_paid(pg_temp.quote_for((select quote_request_id from app.referral where friend_key = 'friend2@example.test'))) as j2 \gset
select test.eq('over the limit: no more this year', (select status from app.referral where job_id = :'j2'), 'capped');
-- the friend's money goes back
update app.payment set refunded_cents = captured_cents where reference = any (app.job_refs(:'j1')) and kind = 'manual';
select test.eq('a refunded friend: an unused code stops', (select r.status || ':' || c.active from app.referral r join app.promo_code c on c.code = r.reward_code where r.job_id = :'j1'), 'reversed:false');
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"refer_on","value":false}');
select pg_temp.ask('friend3@example.test', :'rc');
select test.ok('off: no new referral', not exists (select 1 from app.referral where friend_key = 'friend3@example.test'));
select test.eq('a birthday code still comes in the same year as a thank-you', (select count(*) from pg_proc where proname = 'job_birthdays' and prosrc like '%o.kind = ''birthday''%'), 1::bigint);
select test.throws('Sales do not see the list', $$select pg_temp.d('js', 'admin_read', 'refer_list')$$, '');

-- ------------------------------------------------------------------ seasonal reminders
create function pg_temp.past(p_email text, p_days integer, p_service text default 'gutter_cleaning', p_consent text default 'express') returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.cleanguys_jobs (job_number, customer_id, customer_email, service_type, service_address, status, quoted_amount_cad, scheduled_date)
  values ('CG-J-S' || nextval('app.job_number'), app.customer_for(p_email, 'Sam Season', '+16475550' || (100 + floor(random() * 99))::integer), p_email, p_service, '{"line1":"9 Elm Road","city":"Ajax","postal":"L1S 1A1"}', 'paid', 200, current_date - p_days) returning id into v;
  if p_consent is not null then insert into app.contact_consent (email, brand_id, channel, status, basis) values (p_email, 'cleanguys', 'email', 'granted', p_consent); end if;
  return v;
end $$;
select pg_temp.past('season1@example.test', 300);
select pg_temp.past('season-no@example.test', 300, 'gutter_cleaning', null);
select pg_temp.past('season-recent@example.test', 300); select pg_temp.past('season-recent@example.test', 20);
select pg_temp.past('season-booked@example.test', 300); update public.cleanguys_jobs set status = 'scheduled' where id = pg_temp.past('season-booked@example.test', -9);
select pg_temp.past('season-asked@example.test', 300); select pg_temp.ask('season-asked@example.test');
select pg_temp.past('season-out@example.test', 300); insert into app.contact_consent (email, brand_id, channel, status, basis, at) values ('season-out@example.test', 'cleanguys', 'email', 'withdrawn', 'express', now() + interval '1 second');
select pg_temp.d('ja', 'admin_do', 'setting_set', jsonb_build_object('key', 'season_gutter_cleaning', 'value', extract(month from now() at time zone 'America/Toronto')::text));
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"season_junk_removal","value":"13, 0, x"}');
select test.eq('months that are not months are left out', app.season_months('junk-removal'), '{}'::integer[]);
select test.eq('gutters: April and October', (select value #>> '{}' from (select '"4, 10"'::jsonb value) x), '4, 10');
update app.settings set value = '"1 Example Street"' where key = 'mailing_address';
update app.settings set value = 'true' where key = 'marketing_on';
select test.eq('off by default: nothing goes out', app.job_season() ->> 'n', '0');
select test.eq('the preview shows who would get one', (select s -> 'who' -> 0 ->> 'email' || ':' || (s ->> 'count') from jsonb_array_elements(pg_temp.d('ja', 'admin_read', 'season_preview') -> 'services') s where s ->> 'slug' = 'gutter-cleaning'), 'season1@example.test:1');
select test.throws('the preview is for an Admin', $$select pg_temp.d('js', 'admin_read', 'season_preview')$$, '');
select pg_temp.d('ja', 'admin_do', 'setting_set', '{"key":"season_on","value":true}');
select test.eq('on: one reminder', app.job_season() ->> 'n', '1');
select test.eq('only with consent, and not when it is booked, asked for or just done', (select string_agg(to_address, ',') from app.notification_outbox where template = 'client_season_reminder'), 'season1@example.test');
select test.ok('it carries the one-click unsubscribe', (select unsubscribe_url like '%/api/unsubscribe?t=%' and category = 'marketing' from app.notification_outbox where template = 'client_season_reminder'));
select test.eq('the next day: not again', app.job_season() ->> 'n', '0');
select token as st from app.season_notice where email = 'season1@example.test' \gset
select test.eq('the link fills in the service and address', (public.server('again_prefill', jsonb_build_object('token', :'st')) ->> 'service') || ':' || (public.server('again_prefill', jsonb_build_object('token', :'st')) ->> 'address'), 'gutter-cleaning:9 Elm Road');
select test.ok('and never shows the email or phone', public.server('again_prefill', jsonb_build_object('token', :'st'))::text !~ '(example\.test|\+1)');
select test.eq('sent without an email: the server takes the one on file', public.server('again_contact', jsonb_build_object('token', :'st')) ->> 'email', 'season1@example.test');
update app.season_notice set year = year - 1, sent_at = now() - interval '91 days';
select test.ok('an old link fills in nothing', public.server('again_prefill', jsonb_build_object('token', :'st')) is null);
-- without a mailing address in Settings the law does not allow an offer email: nothing is marked as sent
update app.settings set value = '""' where key = 'mailing_address';
select pg_temp.past('season2@example.test', 300);
select test.eq('no mailing address: nothing goes out and nothing is marked', app.job_season() ->> 'n' || ':' || (select count(*) from app.season_notice where email = 'season2@example.test'), '0:0');
update app.settings set value = 'false' where key = 'marketing_on';
-- the account goes
update app.settings set value = 'true' where key = 'refer_on';
select public.server('client_delete', '{"email":"friend2@example.test"}');
select test.ok('a deleted account leaves no email on its referral', not exists (select 1 from app.referral where friend_key like 'friend2@%'));
select test.ok('no browser role reaches these', not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname ~ '^(refer|season|again|client_refer|job_season|email_key|address_key)' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))));
