select test.suite('99 price guard');
-- 0185: a hand-set price or a discount of more than 30 percent needs an Admin
\ir _jobs.psql
select public.server('submit_quote_request', '{"service": "gutter-cleaning", "email": "gwen.guard@example.test", "name": "Gwen Test", "phone": "+15550100177", "city": "Ajax"}') ->> 'number' as number \gset
create temp table g as select pg_temp.d('js', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = :'number'))) ->> 'id' as id;
create function pg_temp.save(p_who text, p_total text, p_unit text default '500') returns integer language sql as $$
  select (pg_temp.d(p_who, 'staff_do', 'quote_save', jsonb_build_object('id', (select id from g), 'total', p_total, 'lines', jsonb_build_array(jsonb_build_object('label', 'Gutter cleaning', 'unit', p_unit)))) ->> 'override_cents')::integer $$;
select test.throws('5 typed for 500: Sales cannot save it', $$select pg_temp.save('js', '5')$$, 'needs an Admin');
select test.eq('30 percent is still theirs', pg_temp.save('js', '350'), 35000);
select test.throws('one dollar more is not', $$select pg_temp.save('js', '349')$$, 'needs an Admin');
select test.eq('an Admin may', pg_temp.save('ja', '200'), 20000);
select test.eq('and Sales can save that quote again', pg_temp.save('js', '200'), 20000);
select test.eq('also with less work under it: the client pays the same', pg_temp.save('js', '200', '450'), 20000);
select test.throws('but not a lower price', $$select pg_temp.save('js', '100', '250')$$, 'needs an Admin');
select pg_temp.save('ja', '200');
select test.eq('a hand-set price above the lines is fine', pg_temp.save('js', '900'), 90000);
-- a quote that is out
select pg_temp.save('js', '');
select pg_temp.d('js', 'staff_do', 'quote_send', jsonb_build_object('id', (select id from g)));
select test.throws('5 typed for 500 on a line of a sent quote', $$select pg_temp.save('js', '', '5')$$, 'needs an Admin');
select test.throws('a cut on the line and a hand-set price count together', $$select pg_temp.save('js', '340', '400')$$, 'needs an Admin');
select pg_temp.save('js', '', '400');
select test.eq('a smaller cut on the line is theirs', (select subtotal_cents from public.cleanguys_quotes where id = (select id::uuid from g)), 40000);
-- two lines of one name
create function pg_temp.two(p_who text, a text, b text, n text) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_do', 'quote_save', jsonb_build_object('id', (select id from g), 'note', n, 'lines', jsonb_build_array(jsonb_build_object('label', 'Gutter cleaning', 'unit', a), jsonb_build_object('label', 'Gutter cleaning', 'unit', b)))) $$;
select pg_temp.two('ja', '500', '100', 'Two sides');
select pg_temp.d('ja', 'staff_do', 'quote_send', jsonb_build_object('id', (select id from g)));
select pg_temp.two('js', '500', '100', 'Two sides, both on one day');
select test.throws('one of two lines of the same name typed too low', $$select pg_temp.two('js', '5', '100', 'x')$$, 'needs an Admin');
select pg_temp.save('js', '', '100');
select test.eq('taking the dearer of two lines off is less work, no cut', (select subtotal_cents from public.cleanguys_quotes where id = (select id::uuid from g)), 10000);

create temp table j as select pg_temp.booked('hal.guard@example.test', 5) as id;
create function pg_temp.price(p_who text, p_kind text, p_amount text) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_do', 'job_charge_add', jsonb_build_object('job_id', (select id from j), 'kind', p_kind, 'label', 'Price change ' || p_amount, 'amount', p_amount)) $$;
select test.throws('900 typed for 90: Dispatch cannot take it off', $$select pg_temp.price('jd', 'less', '900')$$, 'needs an Admin');
select pg_temp.price('jd', 'less', '200');
select test.throws('the discounts of a job count together', $$select pg_temp.price('jd', 'less', '150')$$, 'needs an Admin');
select pg_temp.price('jd', 'less', '100');
select pg_temp.price('ja', 'less', '150');
select test.eq('an Admin gives more', (select count(*) from app.job_charge where job_id = (select id from j) and kind = 'less'), 3::bigint);
select pg_temp.price('jd', 'extra', '10');
select test.ok('the check is not open to a browser', not has_function_privilege('anon', 'app.price_drop_check(bigint, bigint)', 'execute') and not has_function_privilege('authenticated', 'app.price_drop_check(bigint, bigint)', 'execute'));
