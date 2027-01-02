-- 0268: an expense with its receipt: sent by staff, booked or declined by Finance, paid back once, undone, reversed; subscriptions and the monthly reminder.
set timezone to 'America/Toronto';
select test.suite('expenses and receipts');
\ir _jobs.psql
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
create function pg_temp.body(p jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_object('request_key', gen_random_uuid(), 'spent_on', pg_temp.today(), 'vendor', 'Ladder Shop', 'memo', 'Rope for the crew', 'amount', '56.50', 'tax', '6.50', 'paid_from', 'me',
  'receipt_key', 'receipts/2027/abcdef123456.jpg', 'receipt_name', 'rope.jpg', 'receipt_type', 'image/jpeg') || p $$;
create function pg_temp.send(p_who text, p jsonb default '{}') returns uuid language sql as $$ select (pg_temp.d(p_who, 'staff_do', 'expense_send', pg_temp.body(p)) ->> 'id')::uuid $$;
create function pg_temp.dec(p_who text, p uuid, p_more jsonb) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_do', 'expense_decide', jsonb_build_object('id', p) || p_more) $$;
create function pg_temp.back(p_who text, p uuid, p_more jsonb default '{"from":"1010"}') returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_do', 'expense_reimburse', jsonb_build_object('id', p) || p_more) $$;
-- what the books hold for this expense, by account
create function pg_temp.books(p uuid) returns text language sql as $$ select coalesce(string_agg(a || ':' || c, ' ' order by a), 'nothing') from (select l.account_code a, sum(l.debit_cents - l.credit_cents) c from app.journal j join app.journal_line l on l.journal_id = j.id where j.source_key like '%' || p || '%' or j.source_key in (select 'reverse:' || x.id from app.journal x where x.source_key = 'expense:' || p) group by 1 having sum(l.debit_cents - l.credit_cents) <> 0) x $$;
create function pg_temp.owed() returns bigint language sql as $$ select coalesce(sum(credit_cents - debit_cents), 0)::bigint from app.journal_line where account_code = '2230' $$;

-- ---- sent in: 56.50 with 6.50 HST, from the person's own pocket
create temp table b as select pg_temp.body() as p;
create temp table e as select (pg_temp.d('js', 'staff_do', 'expense_send', p) ->> 'id')::uuid as id from b;
select test.eq('pressed twice it is the same one', (select (pg_temp.d('js', 'staff_do', 'expense_send', p) ->> 'id')::uuid from b), (select id from e));
select test.eq('it waits and is not in the books', (select status || ' ' || paid_from from app.expense where id = (select id from e)) || ' ' || pg_temp.books((select id from e)), 'waiting 2230 nothing');
select pg_temp.sv('job_ledger');
select test.eq('the sweep leaves it alone', pg_temp.books((select id from e)), 'nothing');
select test.eq('Finance has one To do and one alert', (select count(*)::integer from app.todo where source = 'expense:' || (select id from e) and role = 'finance' and done_at is null) || ' ' || (select count(distinct url) from app.alert where code = 'staff_expense_waiting' and url like '%' || (select id from e)), '1 1');
select test.throws('no receipt', $$select pg_temp.send('js', '{"receipt_key":""}')$$, 'picture or PDF of the receipt');
select test.throws('a key of somewhere else', $$select pg_temp.send('js', '{"receipt_key":"sub-docs/x/ins.pdf"}')$$, 'could not be read');
select test.throws('no amount', $$select pg_temp.send('js', '{"amount":"0"}')$$, 'Enter the total');
select test.throws('tax as large as the total', $$select pg_temp.send('js', '{"tax":"56.50"}')$$, 'less than the total');
select test.throws('a day to come', $$select pg_temp.send('js', jsonb_build_object('spent_on', pg_temp.today() + 1))$$, 'today or before');
select test.throws('who paid', $$select pg_temp.send('js', '{"paid_from":"1000"}')$$, 'Choose who paid');
select test.throws('what for', $$select pg_temp.send('js', '{"memo":""}')$$, 'what it was for');

-- ---- who sees and decides
select test.eq('Sales sees its own only', jsonb_array_length(pg_temp.d('js', 'staff_read', 'expenses') -> 'expenses') || ' ' || jsonb_array_length(pg_temp.d('jd', 'staff_read', 'expenses') -> 'expenses') || ' ' || jsonb_array_length(pg_temp.d('js', 'staff_read', 'expenses') -> 'staff'), '1 0 0');
select test.ok('the file goes to its sender and to Finance, not to others', pg_temp.d('js', 'staff_read', 'expense_file', jsonb_build_object('id', (select id from e))) ->> 'key' is not null and pg_temp.d('jf', 'staff_read', 'expense_file', jsonb_build_object('id', (select id from e))) ->> 'key' is not null and coalesce(pg_temp.d('jd', 'staff_read', 'expense_file', jsonb_build_object('id', (select id from e))) ->> 'key', '') = '');
select test.throws('Sales does not book it', $$select pg_temp.dec('js', (select id from e), '{"do":"book","account":"5200"}')$$, 'Your role does not include this');
select test.throws('Sales does not pay it back', $$select pg_temp.back('js', (select id from e))$$, 'Your role does not include this');
select test.throws('what it was for is chosen', $$select pg_temp.dec('jf', (select id from e), '{"do":"book","account":"4000"}')$$, 'what the expense was for');
select test.throws('not paid back before it is booked', $$select pg_temp.back('jf', (select id from e))$$, 'Book the expense first');
select pg_temp.dec('jf', (select id from e), '{"do":"book","account":"5200"}');
select test.eq('booked: 50.00 of supplies, 6.50 HST back, 56.50 owed to the person', pg_temp.books((select id from e)) || ' ' || pg_temp.owed(), '1300:650 2230:-5650 5200:5000 5650');
select test.throws('once', $$select pg_temp.dec('jf', (select id from e), '{"do":"book","account":"5200"}')$$, 'already answered');
select test.eq('the person hears it', (select count(*)::integer from app.alert where staff_id = test.id('staff:js') and title like 'Your expense of $56.50%is booked'), 1);

-- ---- paid back: once, undone, and again
select test.throws('not before it was spent', $$select pg_temp.back('jf', (select id from e), jsonb_build_object('from', '1010', 'on', pg_temp.today() - 1))$$, 'not before it was spent');
select test.throws('from where', $$select pg_temp.back('jf', (select id from e), '{}')$$, 'where the money came from');
select pg_temp.back('jf', (select id from e));
select test.throws('pressed twice', $$select pg_temp.back('jf', (select id from e))$$, 'paid back already');
select test.eq('nothing is owed any more', pg_temp.books((select id from e)) || ' ' || pg_temp.owed(), '1010:-5650 1300:650 5200:5000 0');
select test.throws('an expense that was paid back is not reversed', $$select pg_temp.d('jf', 'staff_do', 'ledger_entry', jsonb_build_object('action', 'reverse', 'id', (select j.id from app.journal j where j.source_key = 'expense:' || (select id from e))))$$, 'Undo that on Expenses first');
select pg_temp.back('jf', (select id from e), '{"do":"undo"}');
select test.eq('undone: owed again', pg_temp.owed(), 5650::bigint);
select pg_temp.back('jf', (select id from e), '{"from":"1020"}');
select test.eq('and paid back in cash', pg_temp.books((select id from e)) || ' ' || pg_temp.owed(), '1020:-5650 1300:650 5200:5000 0');
select pg_temp.back('jf', (select id from e), '{"do":"undo"}');
select pg_temp.d('jf', 'staff_do', 'ledger_entry', jsonb_build_object('action', 'reverse', 'id', (select j.id from app.journal j where j.source_key = 'expense:' || (select id from e))));
select test.eq('reversed: nothing is left in the books', pg_temp.books((select id from e)) || ' ' || pg_temp.owed() || ' ' || (select status from app.expense where id = (select id from e)), 'nothing 0 reversed');
select test.throws('and nobody is paid for it', $$select pg_temp.back('jf', (select id from e))$$, 'Book the expense first');

-- ---- declined, and one's own
create temp table e2 as select pg_temp.send('js', '{"paid_from":"1010"}') as id, pg_temp.send('jf', '{}') as own;
select test.throws('a reason', $$select pg_temp.dec('jf', (select id from e2), '{"do":"decline"}')$$, 'Say why');
select pg_temp.dec('jf', (select id from e2), '{"do":"decline","answer":"This is not ours to pay"}');
select pg_temp.sv('job_ledger');
select test.eq('declined: never in the books', pg_temp.books((select id from e2)), 'nothing');
select test.throws('Finance does not book its own', $$select pg_temp.dec('jf', (select own from e2), '{"do":"book","account":"5200"}')$$, 'another person books it');
select pg_temp.dec('ja', (select own from e2), '{"do":"book","account":"5200"}');
select test.throws('nor pay itself back', $$select pg_temp.back('jf', (select own from e2))$$, 'another person records it');
select test.throws('CleanGuys paid: nobody gets money back', $$select pg_temp.back('jf', (select id from e2))$$, 'nobody gets money back');

-- ---- Finance types one in: who paid, no receipt yet, a subscription
select test.throws('who paid is a person', $$select pg_temp.d('jf', 'staff_do', 'expense_add', jsonb_build_object('spent_on', pg_temp.today(), 'account', '5230', 'vendor', 'Hosting Co', 'amount', '11.30', 'paid_from', '2230'))$$, 'which staff member');
create temp table e3 as select (pg_temp.d('jf', 'staff_do', 'expense_add', jsonb_build_object('spent_on', pg_temp.today() - 40, 'account', '5230', 'vendor', 'Hosting Co', 'amount', '11.30', 'tax', '1.30', 'paid_from', '2230', 'paid_by', test.id('staff:jd'), 'repeats', 'month')) ->> 'id')::uuid as id;
select test.eq('owed to that person', pg_temp.books((select id from e3)), '1300:130 2230:-1130 5230:1000');
select test.ok('the books name what is owed', (select pg_temp.d('jf', 'staff_read', 'accounting', '{"view":"payouts"}')::text like '%Jai Dispatch%'));
select test.eq('the next bill is late', (select vendor || ' ' || repeats from app.subscriptions_due() where vendor = 'Hosting Co'), 'Hosting Co month');
select pg_temp.d('jf', 'staff_do', 'expense_receipt', jsonb_build_object('id', (select id from e3), 'receipt_key', 'receipts/2027/late123456.pdf', 'receipt_name', 'host.pdf', 'receipt_type', 'application/pdf'));
select test.eq('its receipt came later', (select receipt_name from app.expense where id = (select id from e3)), 'host.pdf');
select test.throws('a stranger adds none', $$select pg_temp.d('js', 'staff_do', 'expense_receipt', jsonb_build_object('id', (select id from e3), 'receipt_key', 'receipts/2027/late123457.pdf', 'receipt_type', 'application/pdf'))$$, 'not found');
select pg_temp.d('jf', 'staff_do', 'expense_add', jsonb_build_object('spent_on', pg_temp.today(), 'account', '5230', 'vendor', 'hosting co', 'amount', '11.30', 'paid_from', '1010'));
select test.eq('this month''s bill is in, and it is no subscription any more', (select count(*)::integer from app.subscriptions_due() where lower(vendor) = 'hosting co'), 0);

-- ---- Finance types in what came from its own pocket: 56.50 waits for somebody else, like everybody's
create temp table o as select pg_temp.body(jsonb_build_object('paid_from', '2230', 'paid_by', test.id('staff:jf'), 'account', '5200', 'repeats', 'month')) as p, pg_temp.owed() as before;
create temp table oe as select pg_temp.d('jf', 'staff_do', 'expense_add', p) as r from o;
select test.eq('it waits, is not in the books and nothing more is owed', (select (r ->> 'waits') || ' ' || (select status || ' ' || repeats from app.expense where id = (r ->> 'id')::uuid) || ' ' || pg_temp.books((r ->> 'id')::uuid) || ' ' || (pg_temp.owed() - before) from oe, o), 'true waiting month nothing 0');
select test.eq('pressed twice it is the same one', (select (pg_temp.d('jf', 'staff_do', 'expense_add', p) ->> 'id') || ' ' || (pg_temp.d('jf', 'staff_do', 'expense_add', p) ->> 'waits') from o), (select (r ->> 'id') || ' true' from oe));
select test.throws('Finance does not book it', $$select pg_temp.dec('jf', (select (r ->> 'id')::uuid from oe), '{"do":"book","account":"5200"}')$$, 'another person books it');
select test.throws('it needs its receipt', $$select pg_temp.d('jf', 'staff_do', 'expense_add', pg_temp.body(jsonb_build_object('paid_from', '2230', 'paid_by', test.id('staff:jf'), 'account', '5200', 'receipt_key', '')))$$, 'picture or PDF of the receipt');
select pg_temp.dec('ja', (select (r ->> 'id')::uuid from oe), '{"do":"book","account":"5200"}');
select test.eq('an Admin books it', (select pg_temp.books((r ->> 'id')::uuid) || ' ' || (pg_temp.owed() - before) from oe, o), '1300:650 2230:-5650 5200:5000 5650');
update app.staff set owner = true where id = test.id('staff:ja');
select test.eq('an owner works alone', pg_temp.books((pg_temp.d('ja', 'staff_do', 'expense_add', pg_temp.body(jsonb_build_object('paid_from', '2230', 'paid_by', test.id('staff:ja'), 'account', '5200'))) ->> 'id')::uuid), '1300:650 2230:-5650 5200:5000');
update app.staff set owner = false where id = test.id('staff:ja');

-- ---- the reminder: once a month, only to our staff
update app.settings set value = '1' where key = 'expense_reminder_day';
update app.settings set value = 'false' where key = 'expense_reminder_on';
select test.eq('off: nobody', pg_temp.sv('job_expense_reminder') ->> 'told', '0');
update app.settings set value = 'true' where key = 'expense_reminder_on';
delete from app.alert where code = 'staff_receipts_due';
select test.ok('on: everybody once', (pg_temp.sv('job_expense_reminder') ->> 'told')::integer >= 3);
select test.eq('again: nobody', pg_temp.sv('job_expense_reminder') ->> 'told', '0');
select test.eq('each person has one', (select max(n)::integer from (select count(*) n from app.alert where code = 'staff_receipts_due' group by staff_id) x), 1);
select pg_temp.sv('job_ledger');
select test.ok('every entry balances', not exists (select 1 from app.journal_line group by journal_id having sum(debit_cents) <> sum(credit_cents)));
select test.eq('nothing failed to post', (select count(*)::integer from app.todo where kind = 'ledger_failed' and done_at is null and title !~ 'sub_cost:'), 0); -- crew payouts other suites left without a day are not ours
