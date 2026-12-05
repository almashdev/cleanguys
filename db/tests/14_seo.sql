select test.suite('14 SEO pages and the quality gate');
create function pg_temp.pg(p_term text, p_place text) returns jsonb language sql as $$ select public.server('seo_page', jsonb_build_object('family', 'cg1', 'term', p_term, 'place', p_place)) $$;
select test.eq('a real service in a real place answers', pg_temp.pg('gutter-cleaning', 'oakville') ->> 'status', 'ok');
select test.eq('with no local data the page is not indexable (gate on)', pg_temp.pg('gutter-cleaning', 'oakville') ->> 'indexable', 'false');
select test.eq('a synonym answers a redirect to its group in one hop', pg_temp.pg('eavestrough-cleaning', 'oakville') ->> 'to', '/services/gutter-cleaning/oakville');
select test.eq('the group page lists what it is also searched as', pg_temp.pg('gutter-cleaning', 'oakville') -> 'also_searched' ->> 0, 'Eavestrough cleaning');
select test.eq('an unknown place is gone', pg_temp.pg('gutter-cleaning', 'atlantis') ->> 'status', 'gone');
select test.eq('an unknown term is gone', pg_temp.pg('boat-storage', 'oakville') ->> 'status', 'gone');
update app.service_area set active = false where slug = 'brock';
select test.eq('a switched-off place is gone', pg_temp.pg('gutter-cleaning', 'brock') ->> 'status', 'gone');
insert into app.seo_term (slug, label, service_slug, canonical_slug) values ('eaves-cleaning', 'Eaves cleaning', 'gutter-cleaning', 'eavestrough-cleaning');
select test.eq('a synonym of a synonym is repointed at the group', (select canonical_slug from app.seo_term where slug = 'eaves-cleaning'), 'gutter-cleaning');
select test.eq('the sitemap holds no gated page', jsonb_array_length(public.server('seo_sitemap')), 0);

-- the median appears only from 5 accepted quotes
insert into public.cleanguys_jobs (customer_email, service_address, service_type, status, quoted_amount_cad)
select 'm' || i || '@example.test', '{"city":"Oakville"}', 'Gutter Cleaning', 'paid', 100 + i * 10 from generate_series(1, 4) i;
select public.server('job_seo_stats');
select test.ok('with 4 accepted quotes there is no median fact', not exists (select 1 from jsonb_array_elements(pg_temp.pg('gutter-cleaning', 'oakville') -> 'facts') f where f ->> 'key' = 'median_quote_cents'));
select test.ok('with 4 jobs the nearby count shows (3 or more)', exists (select 1 from jsonb_array_elements(pg_temp.pg('gutter-cleaning', 'oakville') -> 'facts') f where f ->> 'key' = 'jobs_12m' and f ->> 'value' = '4'));
insert into public.cleanguys_jobs (customer_email, service_address, service_type, status, quoted_amount_cad) values ('m5@example.test', '{"city":"Oakville"}', 'Gutter Cleaning', 'paid', 150);
select public.server('job_seo_stats');
select test.eq('with 5 it appears, as the real median in cents', (select f ->> 'value' from jsonb_array_elements(pg_temp.pg('gutter-cleaning', 'oakville') -> 'facts') f where f ->> 'key' = 'median_quote_cents'), '13000');
select test.eq('two facts are still below the gate', pg_temp.pg('gutter-cleaning', 'oakville') ->> 'indexable', 'false');

-- the gate opens only with 8 facts including the operating facts (inside the radius, a crew date)
update app.settings set value = '43.65' where key = 'crew_base_lat';
update app.settings set value = '-79.38' where key = 'crew_base_lng';
-- the place's own facts come from the shared place set (migration 0064 loads them from named sources)
select test.eq('all 25 served municipalities point at the shared Ontario place set', (select count(*) from app.service_area where kind = 'municipality' and place_slug is not null), 25::bigint);
select test.eq('the shared set holds the 444 Ontario municipalities', (select count(*) from app.place), 444::bigint);
select test.ok('the 2021 census facts are loaded for most places, none for upper tier', (select count(*) from app.place where population is not null and lat is not null) >= 400 and (select count(*) from app.place where tier = 'upper' and population is not null) = 0);
select test.eq('Oakville has its census population', (select population from app.place where slug = 'oakville'), 213759);
update app.place set population = 12345, lat = 43.45, lng = -79.68 where slug = 'oakville';   -- test fixture, replaces the loaded figure so the gate rows below are exact
update app.service_area set facts_source = 'test fixture', facts_updated_at = now(),
  facts = '{"f1":{"label":"Fact one","value":1},"f2":{"label":"Fact two","value":2},"f3":{"label":"Fact three","value":3}}' where slug = 'oakville';
select test.eq('7 facts and no crew date: still not indexable', pg_temp.pg('gutter-cleaning', 'oakville') ->> 'fact_count' || ':' || (pg_temp.pg('gutter-cleaning', 'oakville') ->> 'indexable'), '7:false');
update app.seo_place_stats set next_crew_date = current_date + 3, updated_at = now() where service_slug = 'gutter-cleaning' and area_slug = 'oakville';
select test.eq('8 facts with population, distance and crew date: indexable', pg_temp.pg('gutter-cleaning', 'oakville') ->> 'fact_count' || ':' || (pg_temp.pg('gutter-cleaning', 'oakville') ->> 'indexable'), '8:true');
update app.place set population = null where slug = 'oakville';
select test.eq('without the place population the page is not indexable, whatever else it has', pg_temp.pg('gutter-cleaning', 'oakville') ->> 'indexable', 'false');
update app.place set population = 12345 where slug = 'oakville';
select test.ok('the distance is computed from the crew base (about 32 km)', (select (f ->> 'value')::numeric between 28 and 36 from jsonb_array_elements(pg_temp.pg('gutter-cleaning', 'oakville') -> 'facts') f where f ->> 'key' = 'distance_km'));
select test.eq('the sitemap now lists exactly that page', public.server('seo_sitemap') -> 0 ->> 'path', '/services/gutter-cleaning/oakville');
select test.eq('only one page is listed', jsonb_array_length(public.server('seo_sitemap')), 1);
select test.ok('a neighbour below the gate is never linked', not exists (select 1 from jsonb_array_elements(pg_temp.pg('gutter-cleaning', 'burlington') -> 'nearby') n where n ->> 'slug' <> 'oakville'));
select test.ok('a neighbour that passes is linked', exists (select 1 from jsonb_array_elements(pg_temp.pg('gutter-cleaning', 'burlington') -> 'nearby') n where n ->> 'slug' = 'oakville'));
update app.settings set value = '20' where key = 'service_radius_km';
select test.eq('outside the service radius the page is not indexable', pg_temp.pg('gutter-cleaning', 'oakville') ->> 'indexable', 'false');
update app.settings set value = '60' where key = 'service_radius_km';
update app.settings set value = 'false' where key = 'seo_family_cg1_index';
select test.eq('the family switch turns indexing off', pg_temp.pg('gutter-cleaning', 'oakville') ->> 'indexable', 'false');
update app.settings set value = 'true' where key = 'seo_family_cg1_index';

-- IndexNow: a changed gated page is queued; nothing is handed out without a key; a refusal backs off
update app.seo_place_stats set updated_at = now() where service_slug = 'gutter-cleaning' and area_slug = 'oakville';
insert into public.cleanguys_jobs (customer_email, service_address, service_type, status, quoted_amount_cad) values ('m6@example.test', '{"city":"Oakville"}', 'Gutter Cleaning', 'paid', 400);
select public.server('job_seo_stats');
select test.eq('a changed page that passes the gate is queued', (select count(*) from app.indexnow_queue where url = 'https://cleanguys.ca/services/gutter-cleaning/oakville'), 1::bigint);
select test.eq('without a key nothing is sent', jsonb_array_length(public.server('indexnow_claim') -> 'urls'), 0);
update app.settings set value = '"testkey0123456789"' where key = 'indexnow_key';
select test.eq('with a key the queue is handed out', jsonb_array_length(public.server('indexnow_claim') -> 'urls'), 1);
select public.server('indexnow_result', '{"ok":false,"retry_after":"3600","urls":["https://cleanguys.ca/services/gutter-cleaning/oakville"]}');
select test.eq('a 429 pauses the queue until the wait given', jsonb_array_length(public.server('indexnow_claim') -> 'urls'), 0);
select test.ok('the wait is about an hour', (select next_at between now() + interval '59 minutes' and now() + interval '61 minutes' from app.indexnow_queue));
-- catalogue
select test.eq('the catalogue lists 9 services and 28 places (one switched off)', (select jsonb_array_length(c -> 'services') || '/' || jsonb_array_length(c -> 'areas') from (select public.server('catalogue') c) x), '9/27');
select test.ok('from prices stay hidden while the setting is off', (select bool_and(s -> 'from_price_cents' = 'null'::jsonb) from jsonb_array_elements(public.server('catalogue') -> 'services') s));
