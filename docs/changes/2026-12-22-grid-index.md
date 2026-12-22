# Service pages by place can be listed by Google (REQ-071)

- The sitemap listed every service page in every served place, but the pages said noindex: the page also asked for a crew date. The page and the sitemap now read one list (`gridPlaces`), so a listed page is never noindex.
- Each of those pages now shows local figures from the shared place data: residents, kinds of homes, own or rent, weather, daylight, by-law page (its own only) and public holidays, with the sources. A neighbourhood shows its nearest city's figures under that city's name.
- Canada and Ontario keep their hub pages and leave the /get part of the sitemap.
- "for a apartment building" and "for a office" now read "an".

Test: src/lib/seo/grid.test.ts, tests/e2e/pages.spec.ts (listed pages are not noindex).
