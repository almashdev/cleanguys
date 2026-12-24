-- Money taken on a card link that had closed books nothing on old facts; Finance gets one to-do.
select test.suite('99_closed_link_money');
\ir _jobs.psql
select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"closed@example.test","name":"Cleo Closed","phone":"+14165550143","city":"Ajax"}'::jsonb) ->> 'number' as rq \gset
select public.door(test.id('staff:js'), 'aal2', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where number = :'rq'))) as q \gset
select public.door(test.id('staff:js'), 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', :'q'::jsonb ->> 'id', 'lines', '[{"label":"Gutter cleaning","unit":"1000"}]'::jsonb));
select public.door(test.id('staff:js'), 'aal2', 'staff_do', 'quote_send', jsonb_build_object('id', :'q'::jsonb ->> 'id'));
update public.cleanguys_quotes set signed_at = now(), chosen_date = (now() at time zone 'America/Toronto')::date + 9 where id = (:'q'::jsonb ->> 'id')::uuid;
select public.server('deposit_begin', jsonb_build_object('token', :'q'::jsonb ->> 'token', 'token_sha256', repeat('5c', 32)));
select id as old, amount_cents as cents from app.payment_request where token_sha256 = repeat('5c', 32) \gset
select public.server('kit_payreq_attach', jsonb_build_object('p_id', :'old', 'p_intent', 'pi_closed_1'));
select public.server('deposit_begin', jsonb_build_object('token', :'q'::jsonb ->> 'token', 'token_sha256', repeat('5d', 32)));
select test.eq('pressing Pay again closes the older link', (select status from app.payment_request where id = :'old'), 'canceled');
create function pg_temp.settle(p_id uuid, p_status text, p_cents bigint) returns jsonb language sql as $$
  select app.payreq_settle(p_id, jsonb_build_object('id', 'pi_closed_1', 'status', p_status, 'amount', p_cents, 'amount_received', p_cents, 'charge_id', 'ch_closed_1')) $$;
select test.eq('a card only authorized on it books nothing', pg_temp.settle(:'old', 'requires_capture', :cents) ->> 'ok', 'false');
select test.eq('and opens no to-do', (select count(*) from app.todo where kind = 'closed_link_paid'), 0::bigint);
select test.eq('money taken on it books nothing', pg_temp.settle(:'old', 'succeeded', :cents) ->> 'reason', 'canceled');
select pg_temp.settle(:'old', 'succeeded', :cents);
select test.ok('the quote stays unpaid', (select deposit_paid_at is null and job_id is null from public.cleanguys_quotes where id = (:'q'::jsonb ->> 'id')::uuid));
select test.eq('Finance gets one to-do', (select count(*) from app.todo where kind = 'closed_link_paid' and role = 'finance' and done_at is null), 1::bigint);
