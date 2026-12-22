# CleanGuys SEO pages (programmatic)

Exterior property maintenance in the GTA (window, gutter, pressure washing, snow and the rest). Programmatic pages answer "<service> in <place>" searches with data only a company doing the work locally has: real quotes, crew dates, housing stock, weather.

Read first: `docs/handoff/SEO_STRATEGY.md` in the Almash repo (shared approach, the shared place set in `@almash/kit/places`, the shared generator `@almash/kit/seo-pages`, cross-site linking rules, the totals of every business).

| | |
|---|---|
| Addressable URLs | 646.8 million |
| Launch sitemap | 24,750 URLs (CG1 for every GTA place plus CG5 cost pages for the 25 GTA municipalities; priority sitemap = 30 services x 25 municipalities) |
| Quality rule | Index only with at least 8 page-specific facts including one CleanGuys operating fact (distance and drive time from the crew base and next crew date) and a local quote median only from 5 or more real quotes; else noindex. |
| First family ships in | R1 (CG1 GTA), R2 (CG5 cost, CG2) |

## 1. Page families

**Dimensions.**

| Dimension | Examples | Size | Source |
|---|---|---|---|
| Service group | window cleaning, gutter cleaning, pressure washing, soft washing, roof moss removal, deck staining, interlock sanding, snow removal, salting, solar panel cleaning, holiday lights | 30 | Owner confirms the real list (OPEN_QUESTIONS); synonyms about 150 (eavestrough cleaning, power washing ...) 301 to the group |
| Property type | detached, semi, townhouse, condo complex, low-rise apartment, plaza, office, restaurant, industrial unit, place of worship | 10 | Fixed list |
| Modifier (own page) | same-day, emergency, seasonal contract (valid pairs only: emergency for snow and gutters, contracts for recurring services) | 90 valid service pairs | Valid-pairs table |
| Industry (commercial) | property managers, condo corporations, restaurants, dental clinics, dealerships, schools, hotels | 40 (900 valid service pairs) | Fixed list |
| Size band (cost pages) | 1, 2, 3 storeys x 4 floor-area bands | 12 | Fixed list |
| Comparison / alternative | pressure vs soft washing, gutter guard types; competitor brands from the owner list | 40 + 40 | Owner list; alternative wording rule of mig `0522` |
| Place | country > province/state > region > city > neighbourhood, FSA | P | `@almash/kit/places` |

P = places: Canada + US about 120,000 (cities, towns, neighbourhoods, counties and regions, Canadian FSAs and US ZCTAs), Ontario about 5,000, GTA about 800. Planning estimates from SEO_STRATEGY.md section 3; the places build's `counts.json` replaces them.

**Families and counts.** "Addressable" means the URL grammar can answer it (a valid combination of real terms and real places). Combinations that make no sense (for example "emergency deck staining" or "salting for a condo balcony") are excluded by a valid-pairs table, not counted.

| ID | Family | URL pattern | Math (place = P) | Canada + US | Ontario | GTA |
|---|---|---|---|---|---|---|
| CG1 | Service in place | `/services/<service>/<place>` | 30 x P | 3,600,000 | 150,000 | 24,000 |
| CG2 | Service for property type | `/services/<service>/<property-type>/<place>` | 30 x 10 x P | 36,000,000 | 1,500,000 | 240,000 |
| CG3 | Service with modifier | `/services/<service>/<modifier>/<place>` | 90 pairs x P | 10,800,000 | 450,000 | 72,000 |
| CG4 | Commercial: industry x service | `/commercial/<industry>/<service>/<place>` | 900 pairs x P | 108,000,000 | 4,500,000 | 720,000 |
| CG5 | Cost question ("how much does gutter cleaning cost in Oakville") | `/cost/<service>/<place>, /cost/<service>/<size>/<place>` | 30 x (1 + 12) x P | 46,800,000 | 1,950,000 | 312,000 |
| CG6 | Comparisons and alternatives | `/compare/<a>-vs-<b>/<place>, /alternatives/<brand>/<place>` | (40 + 40) x P | 9,600,000 | 400,000 | 64,000 |
| CG7 | Service x property type x modifier | `/services/<service>/<property-type>/<modifier>/<place>` | 90 pairs x 10 x P | 108,000,000 | 4,500,000 | 720,000 |
| CG8 | Commercial x modifier | `/commercial/<industry>/<service>/<modifier>/<place>` | 900 pairs x 3 valid modifiers x P | 324,000,000 | 13,500,000 | 2,160,000 |
| | **Total addressable** | | | **646,800,000** | **26,950,000** | **4,312,000** |

**Honest read.** About 0.65 billion URLs are addressable only if every Canadian and US region were switched on; CleanGuys serves the GTA, so the URLs it can truthfully publish are the GTA column (about 4.3 million) and, with a wider crew radius, Ontario. Pages for places nobody can be sent to would be thin and misleading: those regions stay switched off (404), exactly as CarmaCars switched off everything outside Ontario (mig `2402`). The indexed set will be a small fraction of the GTA column, grown by the gate.

Languages multiply later families once a language reaches 90% string coverage (CarmaCars mig `2004` rule); they are not counted above.

**Launch slice (stage 1 sitemap).**

| Slice | What | URLs |
|---|---|---|
| CG1 x GTA | 30 services x about 800 GTA places | 24,000 |
| CG5 x GTA municipalities | 30 services x 25 municipalities (base cost page) | 750 |
| | **Launch sitemap total** | **24,750** |

## 2. How the pages are served

Read SEO_STRATEGY.md section 4 for the shared machinery; this section is what CleanGuys sets.

**Generated on demand, never pre-built.** Every family is one dynamic route that reads one SQL function (`public.seo_page(family, term_slug, place_id)` returning one JSON row, the CarmaCars `public.place_hub` pattern of mig `0095`). `generateStaticParams` returns nothing; `next build` makes no database call for these routes (CarmaCars inventory row "Build without database timeouts"). A URL whose term, place or region is unknown or switched off answers 404 before the app renders (CarmaCars `l/edge/scraper-guard.ts` `offMarketPlace`, here in the Node entry middleware).

**Cache layers (the CarmaCars cost guards, translated from the Worker to our Node + Caddy + Cloudflare free stack).**

| Layer | Rule for CleanGuys | CarmaCars source |
|---|---|---|
| Cloudflare edge | One Cache Rule per programmatic prefix (`/services/`, `/cost/`, `/commercial/`, `/compare/`, `/alternatives/`): cache eligible, respect origin. Origin sends `Cache-Control: public, max-age=600, s-maxage=86400, stale-while-revalidate=604800` (1 day at the edge, 7 days stale-while-revalidate). Only plain GET, no query string, no session cookie, 200 without Set-Cookie | `l/edge/page-cache.ts` `PROGRAMMATIC`, `PROGRAMMATIC_TTL_S`, `PROGRAMMATIC_CC` |
| Origin page store | Rendered HTML gzipped on disk (`/data/cleanguys/page-cache`), key = path + template epoch, 30 days, LRU-capped at 2 GB (about 100,000 pages at 20 KB); a miss renders once and stores in the background; concurrent misses for one path wait on one render | `l/edge/global-store.ts` (R2 store, `edge-pages/v1/`), mig `0670` |
| Stale on error | Any good public answer is kept 7 days under a stale key; a 5xx or a render slower than 4 s serves the stale copy with `x-edge-stale` | `page-cache.ts` `serveEdge`, `staleKeep`, `busyPage` |
| One DB read per page | Heavy facts precomputed: shared `geo.place_facts` (kit) and the business's own `seo_place_stats` (counts, medians, next dates) refreshed by pg_cron; `seo_links` and hub lists from a `public_read_cache` table up to an hour old | mig `0533_public_read_cache`, `0534` |
| Render cap | A semaphore of 2 concurrent programmatic renders per container; a crawler that finds it full gets 503 with `Retry-After: 120`; people wait their turn and are never refused | new (the Worker had per-request CPU limits instead) |
| Crawler pace | Hub spec 10.4: crawlers paced at 60 pages a minute per app in the Node entry (86,400 a day, about 2.6 million a month at most) | hub spec 10.4 |
| CPU guard | From 70% of the container's `cpus` quota averaged over 15 minutes, or 70% of the month's render budget (Program setting `seo_render_budget_month`, cache-miss renders counted), crawlers on programmatic paths get 503 `Retry-After: 86400` before render; the saved copy still serves people | mig `1860_r35g3_seo_loop` (usage degrade), `ch/11-03-crawl-scope.md` (70% guard) |
| Search scope | Program setting `search_scope` Full or Core, read without a deploy by robots.txt, the sitemaps, IndexNow and the Node entry (Core = the launch slice only; deeper paths disallowed and 403 to crawlers) | `l/edge/crawl-scope.ts`, `l/edge/bot-shield.ts`, `ch/11-03-crawl-scope.md` |

**Sitemaps.** `/sitemap.xml` is the index; the kit's `chunk()` caps a file at 50,000 URLs (CarmaCars place files use 25,000 by primary key range, priority files 10,000; keep those sizes). All files at the root (Google reads an index only for files at or below its directory, CarmaCars mig `0124`). Order in the index: `/sitemap-priority-1.xml` first (the launch slice and every page with Search Console clicks in the last 28 days), then fixed pages, then one file set per family and region: `/sitemap-cg-<family>-<region>-<n>.xml`. A sitemap lists only pages that pass the quality gate (section 3), are self-canonical and answer 200; `lastmod` is the page's own content date or the template epoch (`lastmod.ts`). Above 50,000 files, `/sitemap-index-<n>.xml` (CarmaCars mig `0110`). Sitemaps are cached an hour and precomputed into `sitemap_files` (mig `0107`, `0109`). Search Console gets up to 500 sitemaps (kit `gsc-plan.ts`); robots.txt names the index files.

**IndexNow.** One key file per domain from Program settings; changed pages first (`indexnow_queue`, batch 100), then the sweep of gated sitemap URLs (batch 1,000, daily ceiling a setting, default 10,000 for a new domain), back-off 429 by Retry-After else 1 hour doubling to a day, 5xx 10 minutes doubling to 6 hours (CarmaCars mig `0097`, `0124`, `0220`, `1101`, `1103`, `web/src/server/seo-job.ts`). Only gated, in-scope URLs are ever sent.

**Internal linking.**

- Hubs: `/services` > `/services/<service>` (GTA hub with every municipality) > `/services/<service>/<municipality>` > its neighbourhoods and FSAs (spokes), each spoke linking back up.
- Nearby places: 6 nearest places that pass the gate for the same service (kit `geo.place_neighbours`).
- Related services: the 4 services most often booked together in that area (from real jobs), else the service's fixed siblings.
- Cost pages link to the service page of the same place and back; commercial pages link from the industry hub `/commercial/<industry>`.

Every page also gets breadcrumbs (BreadcrumbList), the kit `relatedLinks` block (at most 6, same hub first), and no page is deeper than 4 clicks from home (kit `clickDepth`, `tooDeep` in the audit). Links point only at pages that pass the gate (a noindexed page is never linked from an indexed page's body; it can be reached through on-site search).

**Canonical and duplicate rules.**

- The property-type and modifier pages are their own canonical only when their data differs from the base page (a property-type page must show the price band for that type; a same-day page must show real next-day crew slots); otherwise they 301 to CG1.
- An FSA page and a neighbourhood page covering the same homes: the neighbourhood is canonical when its polygon covers 80% or more of the FSA's dwellings; the FSA page then 301s.

- Synonyms ("Also searched as"): a synonym term's URL answers 301 to its group's URL in one hop, is in no sitemap, and the group page lists the synonyms in a visible line (CarmaCars `f/places/synonyms.ts` `alsoSearched`, mig `2402` section D). A synonym of a synonym is repointed by trigger.
- "near me", "best", "top", "top rated", "affordable", "local", "professional" never get their own URL: they are synonyms of the base page (Google already localises "near me"; separate pages would be duplicates).
- Query strings (sort, filter, page) never change the canonical; robots.txt disallows them on programmatic prefixes.
- Every page is self-canonical only when it passes the gate; a page below the gate carries `noindex, follow` and no canonical (kit `pageMeta`).

## 3. Quality gate

Google indexes pages that carry distinct, useful content. Mass-produced pages that only swap a place or keyword are what Google's scaled content abuse policy targets, and a manual action or a site-wide quality demotion hurts every page on the domain, including the money pages. So the addressable set (section 1) is a URL grammar, not a publishing plan: **a page enters the sitemap, IndexNow and the internal links only when it passes the gate below, and the indexed set grows only as fast as quality and Search Console evidence allow.**

Note on CarmaCars: it ran with its quality gate off (`place_quality_gate`, mig `0095`) and later made every page indexable (mig `1100`), because every one of its place pages had live cars, prices and distances. It still needed the Core search scope to keep crawl CPU in check (`ch/11-03-crawl-scope.md`). CleanGuys starts on a new domain with little authority, so here the gate is **on** by default and is the only way into the sitemap.

**What makes each page unique (real data, never invented).** Every sentence comes from the database or a value computed for that page; a missing fact drops its sentence, never a filler line (CarmaCars mig `1100` scaled-content rule, `features/seo/depth.ts`).

| Family | Page-specific data that must be on the page |
|---|---|
| CG1 | Distance and drive time from the crew base; next crew date in that area; dwellings by type and period of construction (StatCan Census 2021 by dissemination area, Open Government Licence); typical home footprint from building footprints (ODbL); tree cover share (gutters); snowfall and freeze-thaw days (Environment Canada climate normals); jobs done nearby in 12 months (count only, 3 or more); median accepted quote (5 or more quotes); before/after photos from jobs in that place (consented) |
| CG2 | The CG1 facts filtered to that dwelling type (share of homes, typical storeys); price band for that type from real quotes |
| CG3 | Real next-48-hour crew slots (same-day), snow event history (emergency), contract price per season (contracts) |
| CG4 | Count of that industry's premises in the place (OpenStreetMap amenity/shop tags); commercial quote median; after-hours availability |
| CG5 | Price range from real accepted quotes for that service and size band in the place or its region (5 or more), else the CleanGuys price list for the band with the method shown; what changes the price there (storeys, access, tree cover) |
| CG6 | Our own figures only (price, guarantee, response time); the not-affiliated sentence; no claims about the other brand |

All families also carry: the writing kit text (250 to 600 words, banks written for CleanGuys, chosen per address by hash, CarmaCars `features/kit/engine.ts`), FAQs answered with this page's own numbers (FAQPage JSON-LD only when at least 3 answers carry page data), reviews from customers in this place or region when there are real ones (never invented, never AggregateRating without `seo_rating_min_reviews` own reviews), and photos only when real and licensed for that subject.

**Minimum uniqueness rule (`app.seo_page_score`, computed when the page's facts change, stored with the page row).**

1. Data facts: at least **8** facts specific to this page (a fact shared by every sibling page in the family does not count).
2. Operating fact: the place is inside the service radius (Program setting `service_radius_km`, default 60 km from the crew base) so a crew date can be shown; outside it the page is not indexed and the region is normally switched off.
3. Text: kit text at least 250 words; near-duplicate check (MinHash over five-word shingles, 128 hashes) below 0.5 similarity to every sibling page in the same family and place ring; the CI test (`kit.test.ts` port) samples 10,000 addresses and fails above 1% near-duplicates (CarmaCars measured 0).
4. No dead end: at least 3 indexed links out to related pages and a working lead form or booking action.

| Score | Page answers | Sitemap / IndexNow | Linked from indexed pages |
|---|---|---|---|
| Passes 1 to 4 | 200, `index, follow`, self-canonical | Yes | Yes |
| Fails any of 1 to 4 but the place and term exist | 200 for people, `noindex, follow`, no canonical | No | No |
| Region or term switched off, unknown place | 404 before render | No | No |
| Synonym | 301 to the group page | No | No |

Program settings (Admin > Settings > Search, Admin only, audited): `place_quality_gate` (on), `seo_min_facts` (8), `service_radius_km` (60), `seo_quote_median_min` (5), `search_scope` (Core at launch), one index switch per family, one enable switch per region.

**The /get grid (REQ-071, Dec 22 2026).** A service page in a place is indexed and listed when the place is served and has published local figures (`gridPlaces`). It does not wait for a crew date. The gate above still decides the /services/<service>/<place> pages.

**Rollout (Ontario first, matching CarmaCars' decision in mig `2402`: "Keep it to every neighborhood in Ontario"; other regions stay loaded but switched off).**

| Stage | What is in the sitemap | Go to the next stage when (Search Console, 28-day window) | When it does not hold |
|---|---|---|---|
| 1 | Launch slice: CG1 GTA + CG5 GTA municipalities (about 24,750 URLs) | Indexed share of the slice 60% or more (coverage sample), 'Crawled, currently not indexed' under 30%, impressions growing 4 weeks in a row, no manual action | Hold; rewrite striking-distance pages; deepen data; no new URLs |
| 2 | CG2 and CG3 for GTA municipalities; CG5 size bands | Same three conditions on the new set | Hold or pull the lowest-scoring half back to noindex |
| 3 | CG4 and CG6 for the GTA; then Ontario places inside the crew radius; CG7 and CG8 only for pairs with real jobs | Same conditions per region and family; each new region only where the business really serves or ships | Region stays switched off |

**Growth loop (CarmaCars mig `1860`, `2350`, `2640`, kit `gsc-sync.ts`, `gsc-plan.ts`).** Search Console sync every 3 hours (per page, per page+query); "striking distance" = average position 5 to 30 with 100+ impressions, and "shown a lot, clicked little" = CTR under 1.0% with 100+ impressions. Those pages enter the rewrite queue (up to 5 a day, `seo-queue.mjs` / `seo-import.mjs` flow of `docs/seo-batches.md`): the copy is rewritten from the page's facts and the data block is deepened (more local data, a better FAQ), never padded. Pages not indexed after 30 days are re-sent on a growing schedule (50 URL inspections a day). Coverage is counted by bucket (indexed, crawled not indexed, discovered, unknown) for the priority set and the long tail apart (mig `1103`). A family is expanded only by the stage table above; a family whose indexed share stays under 20% for 8 weeks has its lowest-scoring half set to noindex while its data is improved.

## 4. CarmaCars files to copy (read-only repo; paths use the inventory short forms)

| Piece | CarmaCars files and migrations | What to change for CleanGuys |
|---|---|---|
| Place set (shared) | `web/scripts/places/{build,load}.mjs`, `web/src/features/places/gazetteer.ts`, `/place-data` page, `.github/workflows/places.yml`, mig `0095` (places, place_regions), `0108` | Do not copy per business: use `@almash/kit/places` (SEO_STRATEGY.md section 3). Load the shared release into `geo.*` with `almash-places load`. |
| Terms and synonyms | mig `0095` (`place_terms`), `0098` (term rows), `0115` (coverage, synonyms), `2402` section D (`canonical_slug`, group triggers), `f/places/synonyms.ts` | Rename `place_terms` to `seo_terms`; vertical values become this business's families; seed the term and synonym rows listed in section 1. |
| Page route | `web/src/app/car-rental/[slug]/[place]`, `web/src/app/car-rental/[slug]/page.tsx`, `f/places/{route,HubPage,ServicePage,PlaceLeadForm,data,copy}.tsx?` | One route per family prefix; `HubPage` sections become this business's blocks; lead form posts to this business's `submit_place_lead` kinds. |
| Page read | mig `0095` `public.place_hub`, `2402` (wrapped version with synonyms and market mask) | `public.seo_page(family, term, place)`: one JSON row with facts, score, links; refuses off-region places. |
| Writing kit | `f/kit/{engine,facts,pages,plans,KitText,index}.ts`, `f/kit/lib/*.ts`, `f/kit/kit.test.ts` | Engine as is. Rewrite every bank in `lib/` for this business (no car words); keep the 10,000-address test with the same thresholds. |
| Depth sections | `f/seo/{depth,depth-data,local-data,facts,business,business-data}.ts`, `Depth.tsx`, mig `1100` | Sections become this business's data blocks (section 3 table); `local-data.ts` holds only vetted facts per city. |
| SEO data loads | `web/scripts/{seo-data,seo-import}.mjs`, `wf/seo-data.yml`, mig `0149`, `2001` | Feeds become this business's sources; runs as a server job (hub spec D9: no scheduled GitHub workflows). |
| Copy checks | `f/seo/{copy,copy-lint}.ts`, `scripts/check-seo-copy.mjs`, `web/tests/lint/{seo-audit,linkcheck}.mjs` | Kit `copy-lint.ts` and `audit.ts` first; add this business's banned words and the honesty rules of section 1. |
| Sitemaps | `web/src/app/sitemap*.xml/route.ts`, `app/sitemap-files/{index,priority,places}/[file]/route.ts`, `f/seo/sitemap.ts`, mig `0107`, `0109`, `0110`, `0115`, `0119`, `0124`, `0128` | Use kit `seo/sitemap.ts` (`urlset`, `sitemapIndex`, `chunk`); file families renamed per section 2; gated URLs only. |
| IndexNow | `web/src/server/seo-job.ts`, `f/seo/sweep.test.ts`, mig `0097` (`indexnow_*`), `0124`, `0220`, `1101`, `1103` | As is; daily ceiling default 10,000 for a new domain; sweep reads gated sitemap rows only. |
| Search Console and growth loop | `f/seo/{gsc-sync,gsc-plan,coverage,actions-model}.ts`, `ActionsView.tsx`, `SeoAdmin.tsx`, `GscCard.tsx`, `web/scripts/{gsc,gsc-coverage,seo-queue}.mjs`, mig `0564`, `1103`, `1860`, `2350`, `2640` | Kit already has `gsc-google`, `gsc-sync`, `gsc-plan`, `coverage` (use them); port the SQL of `1860`/`2350`/`2640` and the Admin page. |
| Cache and cost guards | `l/edge/{page-cache,global-store,crawl-scope,bot-shield,scraper-guard}.ts`, `web/custom-worker.ts`, mig `0533`, `0534`, `1860` | Translate to the Node entry middleware + Caddy + one Cloudflare Cache Rule (section 2 table); keep the path regex, TTLs, stale rules and the 70% guard. |
| Reviews on pages | mig `2002_r36s_reviews_everywhere`, `web/src/components/Reviews.tsx`, `f/seo/{reviews-ld.ts,SiteReviews.tsx}` | Kit `reviews-ld.ts`; reviews filtered to this place or region when there are enough. |
| Alternatives and comparisons | mig `0522_seo_alternatives`, `1102_r35m_01_motors_terms`, `2003_r36s_page_families` | Same wording rule: the other company is named only as what was searched, with the not-affiliated sentence, and nothing is said about it; our own figures only. |
| Scope and market switches | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | Region switches (Ontario on, every other region off), per-family index switches, `search_scope`. |


Migrations are renumbered into this repo's `db/migrations/` and never edited after they are applied. Every CarmaCars noun (car, vehicle, rental, renter, fleet, delivery reach) is renamed; the copy check fails on CarmaCars words in CleanGuys source.

## 5. Releases and acceptance

| Release | SEO pages work |
|---|---|
| R1 | CG1 for the GTA (the plan's "service x GTA city landing pages", now every GTA place with the gate), place set loaded, sitemaps, IndexNow, cache layers, Search Console |
| R2 | CG5 cost pages (real quote medians exist once quotes flow), CG2 property types |
| R5 | CG3, CG4, CG6, growth loop rewrites, Ontario expansion by stage rule |
| Later | CG7, CG8 only for pairs with real jobs, by stage rule |

Acceptance for the first family (live site; each is a test or a command):

- [ ] `/services/gutter-cleaning/<a GTA neighbourhood>` answers 200 with kit text of 250 words or more, at least 8 page-specific facts, one h1, BreadcrumbList + Service + FAQPage JSON-LD, the crew-base distance and next crew date.
- [ ] With 4 accepted quotes in a place the median quote sentence is absent; with 5 it appears (DB test).
- [ ] The second request for the same page shows `cf-cache-status: HIT` and the origin log shows no render; a burst of 300 distinct uncached pages a minute with a crawler user agent keeps the container under its `cpus` cap, gets 503 with Retry-After once the render queue is full, and a person's request in the same minute gets 200.
- [ ] A page below the gate answers 200 with `noindex, follow`, is absent from every sitemap file and the IndexNow queue, and no indexed page links to it (DB test plus linkcheck).
- [ ] A synonym URL answers 301 to its group page in one hop; the group page shows "Also searched as: ..."; a place (or chain, coin, country, role) in a switched-off set answers 404 with no database call in the log.
- [ ] Every sitemap file holds at most 50,000 URLs (place files 25,000); `/sitemap-priority-1.xml` is first in the index; 500 sampled sitemap URLs all answer 200, indexable and self-canonical (linkcheck).
- [ ] `kit.test.ts` over 10,000 sampled addresses: no unfilled slot, word counts in range, Flesch 50 or more, near-duplicates (similarity 0.5 or more) under 1%.
- [ ] A changed page is in the IndexNow queue within one tick; a mocked 429 pauses the queue until Retry-After.
- [ ] Search Console connected, sitemap index submitted, the 3-hourly sync fills the striking-distance list (shown empty with a plain reason until data exists).

Expansions are not new code: each later family is a term set, a route prefix and its data block, switched on by Program settings once its stage condition (section 3) holds.
