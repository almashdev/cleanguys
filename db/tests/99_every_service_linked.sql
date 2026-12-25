select test.suite('99 every service is linked from every place page');
-- 0135: leaf and spring cleanup have a page, a place page lists all other services, and the desk address answers the public
select test.eq('every active service has its page', (select count(*)::int from app.service where active and not has_page), 0);
select test.eq('a place page links to every other service', (select jsonb_array_length(app.seo_page('{"term":"window-cleaning","place":"oakville"}') -> 'related')),
  (select count(*)::int - 1 from app.service where active and has_page));
select test.eq('and never to its own', (select count(*)::int from jsonb_array_elements(app.seo_page('{"term":"window-cleaning","place":"oakville"}') -> 'related') x where x ->> 'slug' = 'window-cleaning'), 0);
select test.eq('the e-Transfer address did not move', (select value ->> 0 from app.settings where key = 'etransfer_email'), 'book@cleanguys.ca');
