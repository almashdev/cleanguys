-- REQ-148: book by service. A set price is the quote; everything else stays a request.
select test.suite('99 book by service');
-- the owner's prices of Jan 1 2027 (0217), worked by hand: windows (149 + 50) x 1.25 = 248.75, gutters (149 + 40) x 1.2 = 226.80, snow 60 x 1.35 = 81, each up to the 5 dollar step
create function pg_temp.price(p_slug text, p_details text) returns jsonb language sql as $$ select e -> 'low_cents' || coalesce(e -> 'set', 'null') || coalesce(e -> 'lines' -> 0 -> 'covers', 'null') from public.server('quote_estimate', jsonb_build_object('services', jsonb_build_array(p_slug), 'details', p_details::jsonb, 'property_type', 'house')) e $$;
select test.eq('outside windows, 2 storeys, medium', pg_temp.price('window-cleaning', '{"storeys":"2","property":"medium"}'), '[25000,true,"outside only"]'::jsonb);
select test.eq('outside windows, the smallest home', pg_temp.price('window-cleaning', '{"storeys":"1","property":"small"}'), '[15000,true,"outside only"]'::jsonb);
select test.eq('outside windows, the largest home with a price: (149 + 100) x 1.6 = 398.40', pg_temp.price('window-cleaning', '{"storeys":"3","property":"large"}'), '[40000,true,"outside only"]'::jsonb);
select test.eq('gutters, 2 storeys, medium', pg_temp.price('gutter-cleaning', '{"storeys":"2","property":"medium"}'), '[23000,true,null]'::jsonb);
select test.eq('snow, one car', pg_temp.price('snow-removal', '{"driveway":"small"}'), '[6000,true,"one visit"]'::jsonb);
select test.eq('snow, two cars', pg_temp.price('snow-removal', '{"driveway":"medium"}'), '[8500,true,"one visit"]'::jsonb);
select test.ok('over 4,000 sq ft waits for a quote', public.server('quote_estimate', '{"services":["window-cleaning"],"details":{"storeys":"1","property":"xlarge"},"property_type":"house"}') is null);
select test.eq('nothing else has a price', (select array_agg(service_slug order by service_slug) from app.quote_rate where base_cents is not null), array['gutter-cleaning', 'snow-removal', 'window-cleaning']);
create temp table keep_rates as select * from app.quote_rate;
delete from app.quote_rate where true;
insert into app.quote_rate (service_slug, base_cents, storey_cents, medium_pct, large_pct, spread_pct, covers) values
  ('window-cleaning', 14900, 6000, 25, 60, 0, 'outside only'), ('gutter-cleaning', 12000, 5000, 20, 50, 15, null), ('junk-removal', 9900, null, 100, 200, 0, null);
create function pg_temp.req(p_email text, p jsonb default '{}') returns jsonb language sql as $$
  select public.server('submit_quote_request', '{"services":["window-cleaning"],"details":{"storeys":"2","property":"medium"},"property_type":"house","name":"Ada Window","phone":"+15550100188","city":"Toronto","address":"9 Test Road"}'::jsonb
    || jsonb_build_object('email', p_email) || p) $$;

-- the price before the request: (149 + 60) * 1.25 = 261.25, rounded up to the 5 dollar step
select test.eq('a set price is one number, rounded up', (select e - 'lines' from public.server('quote_estimate', '{"services":["window-cleaning"],"details":{"storeys":"2","property":"medium"},"property_type":"house"}') e),
  '{"low_cents":26500,"high_cents":26500,"needs":[],"later":[],"set":true}'::jsonb);
select test.eq('a rate with a spread is a range, not a set price', (select public.server('quote_estimate', '{"services":["window-cleaning","gutter-cleaning"],"details":{"storeys":"1","property":"small"},"property_type":"house"}') ? 'set'), false);
select test.eq('an unanswered size is not a set price', (select public.server('quote_estimate', '{"services":["window-cleaning"],"details":{"storeys":"1"},"property_type":"house"}') ? 'set'), false);

-- the request answers with the quote
create temp table a as select pg_temp.req('ada.window@example.test', jsonb_build_object('preferred_date', (now() at time zone 'America/Toronto')::date + 5)) as j;
create temp table aq as select q.* from public.cleanguys_quotes q, a where q.view_token::text = j -> 'quote' ->> 'token';
select test.eq('the quote is with the client at once', (select status from aq), 'sent');
select test.eq('the quote they sign says what the price covers', (select array_agg(l.label) from app.quote_line l, aq where l.quote_id = aq.id), array['Window Cleaning (outside only)']);
select test.eq('so does the email, and the job and agreement after it', (select (select vars ->> 'service' from app.notification_outbox where to_address = 'ada.window@example.test' and template = 'client_quote_ready') || ', ' || app.services_of(id, service_type) from aq), 'Window Cleaning (outside only), Window Cleaning (outside only)');
select test.eq('its price is the one shown, with tax: 265.00 + 13 percent', (select array[subtotal_cents, tax_cents, total_cents] from aq), array[26500, 3445, 29945]);
select test.eq('the answer says the same total', (select (j -> 'quote' ->> 'total_cents')::integer from a), 29945);
select test.eq('the client gets the quote email and no second one', (select array_agg(template order by template) from app.notification_outbox where to_address = 'ada.window@example.test'), array['client_quote_ready']);
select test.ok('nobody is asked to price it', not exists (select 1 from app.todo where done_at is null and concat(title, detail) like '%' || (select number from aq) || '%'));
select test.eq('the page opens on the day they asked for', (select (public.server('quote_view', jsonb_build_object('token', view_token)) ->> 'preferred_date')::date from aq), (now() at time zone 'America/Toronto')::date + 5);
select test.lives('and takes the day and the terms', (select format($$select public.server('quote_accept_begin', '{"token":"%s","date":"%s","terms":true}')$$, view_token, (now() at time zone 'America/Toronto')::date + 5) from aq));
select test.eq('two set prices add up', (select (pg_temp.req('two.jobs@example.test', '{"services":["window-cleaning","junk-removal"],"details":{"storeys":"1","property":"small","load":"small"}}') -> 'quote' ->> 'total_cents')::integer), round((15000 + 10000) * 1.13)::integer);

-- sent twice, or by somebody who only knows the address
select test.eq('the same request again is the same quote, and its link stays in the inbox', (select (x ->> 'number') || ' ' || (x -> 'quote') || ' ' || coalesce(x ->> 'token', 'none') from pg_temp.req('ada.window@example.test', jsonb_build_object('preferred_date', (now() at time zone 'America/Toronto')::date + 5)) x), (select number || ' {} none' from aq));
select test.eq('another request for an email we know: a quote by email, no link on the page', (select x -> 'quote' from pg_temp.req('ada.window@example.test', '{"address":"44 Other Street"}') x), '{}'::jsonb);
select test.ok('the signed-in client gets the link at once', (select (x -> 'quote' ->> 'token') is not null from pg_temp.req('ada.window@example.test', '{"address":"45 Third Street","verified":true}') x));
select test.eq('each of those was emailed', (select count(*) from app.notification_outbox where to_address = 'ada.window@example.test' and template = 'client_quote_ready'), 3::bigint);
select test.ok('extra work in the details is priced by a person', (select pg_temp.req('extra@example.test', '{"message":"Also six skylights"}') -> 'quote') = 'null');
select test.eq('and the quote that person opens says what it covers', (select string_agg(l ->> 'label', ',') from app.quote_request r, jsonb_array_elements(app.quote_draft(jsonb_build_object('request_id', r.id)) -> 'lines') l where r.email = 'extra@example.test'), 'Window Cleaning (outside only)');
select test.ok('a prize code the form wrote is not extra work', (select pg_temp.req('prize@example.test', '{"message":"Prize code CGABC123"}') -> 'quote') ? 'token');
select test.ok('staff read that it was priced by itself, at normal urgency', exists (select 1 from app.notification_outbox where template = 'staff_quote_request_new' and vars ->> 'priced' = 'true') or not exists (select 1 from app.staff where active and role = 'sales'));

-- everything else stays a request
select test.ok('no address', (select pg_temp.req('no.address@example.test', '{"address":""}') -> 'quote') = 'null');
select test.ok('outside the area', (select pg_temp.req('far.away@example.test', '{"city":"Vancouver"}') -> 'quote') = 'null');
select test.ok('a phone number only', (select pg_temp.req('', '{"phone":"+15550100189"}') -> 'quote') = 'null');
select test.ok('a commercial site', (select pg_temp.req('shop@example.test', '{"property_type":"commercial"}') -> 'quote') = 'null');
select test.ok('a size without a percent', (select pg_temp.req('big.house@example.test', '{"details":{"storeys":"1","property":"xlarge"}}') -> 'quote') = 'null');
select test.ok('one service without a set price', (select pg_temp.req('mixed@example.test', '{"services":["window-cleaning","gutter-cleaning"]}') -> 'quote') = 'null');
select test.eq('those get the request email', (select count(*)::integer from app.notification_outbox where template = 'client_request_received' and to_address in ('no.address@example.test', 'far.away@example.test', 'shop@example.test', 'big.house@example.test', 'mixed@example.test')), 5);
select test.ok('and a person follows up', exists (select 1 from app.todo t join app.quote_request r on concat(t.title, t.detail) like '%' || r.number || '%' where r.email = 'mixed@example.test' and t.done_at is null));

-- the list for the site and the app, and the To do
select test.eq('a set price shows from the smallest size', (select (k ->> 'from_cents')::integer from jsonb_array_elements(public.server('catalogue') -> 'kinds') k where k ->> 'code' = 'window-cleaning'), 15000);
select test.ok('a range shows no price', (select k -> 'from_cents' = 'null' from jsonb_array_elements(public.server('catalogue') -> 'kinds') k where k ->> 'code' = 'gutter-cleaning'));
select public.server('job_kind_watch'); select public.server('job_kind_watch');
select test.eq('services without a price: one To do, for an Admin', (select array_agg(role || ':' || (detail like 'Pressure Washing%')) from app.todo where source = 'kind_empty:price' and done_at is null), array['admin:true']);
insert into app.quote_rate (service_slug, base_cents, spread_pct) select slug, 10000, 15 from app.service on conflict (service_slug) do nothing;
select public.server('job_kind_watch');
select test.ok('it closes by itself', not exists (select 1 from app.todo where source = 'kind_empty:price' and done_at is null));
delete from app.quote_rate where base_cents = 10000;
select public.server('job_kind_watch');
select test.ok('a price taken off opens a new one', exists (select 1 from app.todo where source = 'kind_empty:price' and done_at is null));
update app.todo set done_at = now(), closed_by = 'person' where source = 'kind_empty:price'; select public.server('job_kind_watch');
select test.ok('closed by a person: quiet for 30 days', not exists (select 1 from app.todo where source = 'kind_empty:price' and done_at is null));

delete from app.quote_rate where true;
insert into app.quote_rate select * from keep_rates;
