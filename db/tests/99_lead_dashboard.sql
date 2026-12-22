-- The leads dashboard (REQ-112): every lead, request and win of the range counted once, with its money; Sales see their own leads and the
-- open pool, as in the leads list; a role that does not work leads or money is refused; a hot visitor alert says why the visitor is hot.
select test.suite('lead dashboard');
select test.mk_staff('ld_a', 'sales');
select test.mk_staff('ld_b', 'sales');
select test.mk_staff('ld_adm', 'admin');
select test.mk_staff('ld_crew', 'field');
create temp table ld_before as select app.door(test.id('staff:ld_a'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as sales, app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as adm;
insert into app.lead (id, form, name, email, owner_id) values (test.id('ld:l1'), 'quote', 'Dana Dash', 'ld-dana@example.test', test.id('staff:ld_a')), (test.id('ld:l2'), 'contact', 'Hal Held', 'ld-hal@example.test', test.id('staff:ld_b'));
insert into app.quote_request (id, number, lead_id, service_slug) values (test.id('ld:qr'), 'CG-LD01', test.id('ld:l1'), 'window-cleaning');
insert into public.cleanguys_quotes (id, customer_email, quote_request_id, discount_cents) values (test.id('ld:q'), 'ld-dana@example.test', test.id('ld:qr'), 500);
insert into public.cleanguys_jobs (customer_email, service_address, service_type, status, quoted_amount_cad, quote_id) values ('ld-dana@example.test', '{"city":"Oakville"}', 'Window Cleaning', 'scheduled', 150, test.id('ld:q'));
create temp table ld_after as select app.door(test.id('staff:ld_a'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as sales, app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as adm;
create function pg_temp.up(p_who text, p_key text) returns bigint language sql as $$
  select case p_who when 'sales' then (a.sales #>> array['totals', p_key])::bigint - (b.sales #>> array['totals', p_key])::bigint else (a.adm #>> array['totals', p_key])::bigint - (b.adm #>> array['totals', p_key])::bigint end from ld_after a, ld_before b $$;
select test.eq('Sales count their own lead, not the one a colleague holds', pg_temp.up('sales', 'captured'), 1::bigint);
select test.eq('an Admin counts both leads', pg_temp.up('adm', 'captured'), 2::bigint);
select test.eq('the quote request counts once', pg_temp.up('adm', 'requested'), 1::bigint);
select test.eq('and as one job booked', pg_temp.up('adm', 'booked'), 1::bigint);
select test.eq('with its money', pg_temp.up('adm', 'revenue_cents'), 15000::bigint);
select test.eq('and what was taken off or added', pg_temp.up('adm', 'discount_cents'), 500::bigint);
select test.ok('the source is named in words', exists (select 1 from ld_after, jsonb_array_elements(adm -> 'sources') x where x ->> 'label' = 'Quote form'));
select test.eq('30 days has a bar a day', jsonb_array_length(app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"30"}') -> 'series'), 30);
select test.ok('all time adds up to at least today', (app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"all"}') #>> '{totals,captured}')::bigint >= (select (adm #>> '{totals,captured}')::bigint from ld_after));
select test.throws('Field staff cannot open it', $$select app.door(test.id('staff:ld_crew'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}')$$, '');
select test.eq('the server role cannot read it around the door', has_function_privilege('service_role', 'app.lead_dashboard(jsonb)', 'execute'), false);
-- a hot visitor alert says why
insert into app.visitor_signal (visitor, kind, path) values ('ld-visitor-0001', 'contact_click', '/'), ('ld-visitor-0001', 'page_view', '/'), ('ld-visitor-0001', 'page_view', '/contact');
select test.eq('the reasons, strongest first', app.hot_reasons('ld-visitor-0001', 82), 'Score 82: Tapped to call or write; Looked at 2 pages');
