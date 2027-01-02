# CleanGuys keyword report and offer check (almash REQ-012)

Date: Dec 25 2026. Code read at origin/main (ed8e670).

Volumes: none are stated here. They come once Search Console is connected.
Rankings: "seen ranking" means the page came up in a web search run on Dec 25 2026. The search tool is US based, so this is not a Canadian Google rank or order.
Live site: not checked. This session could not reach cleanguys.ca. Facts below are from the code, so confirm them on the live pages. Blog post topics live in the database and were not read.

## 1. Keywords by intent

States: has page, weak (a page exists but does not answer the search well), missing.

### Hire a service (head and city terms)

| Keyword | Intent | Our page | State | Seen ranking |
|---|---|---|---|---|
| window cleaning Toronto, window cleaning GTA | hire | /services/window-cleaning | has page | [Silverlight](https://silverlightwindowsandeaves.ca/window-cleaning-toronto/), [Shack Shine](https://www.shackshine.com/locations/toronto/window-cleaning/) |
| gutter cleaning near me, eavestrough cleaning [city] | hire, local | /services/gutter-cleaning/<place> | has page | [Shack Shine](https://www.shackshine.com/locations/mississauga/gutter-cleaning/), [threebestrated](https://threebestrated.ca/gutter-cleaners-in-mississauga-on), [HomeStars](https://www.homestars.com/roofing/gutter-clearance-pros/toronto?page=66) |
| pressure washing [city], power washing near me | hire, local | /services/pressure-washing/<place> | has page | [RenoHouse](https://renohouse.ca/toronto/pressure-washing), [Shack Shine](https://www.shackshine.com/?p=11996) |
| driveway sealing [city] | hire | /services/driveway-sealing/<place> | has page | [Mantle](https://mantle-abs.pages.dev/driveway-sealing) |
| snow removal Toronto, seasonal snow contract | hire, season | /services/snow-removal | weak: no contract or price detail | [Silverlight](https://silverlightwindowsandeaves.ca/how-much-does-snow-removal-cost-in-toronto/), [HomeStars](https://www.homestars.com/gardening-outdoors/snow-removal-pros/toronto-toronto?page=3) |
| junk removal Toronto | hire | /services/junk-removal | has page | [blogTO list](https://www.blogto.com/city/2017/04/junk-removal-toronto/), [HomeStars](https://www.homestars.com/demolition-disposal/junk-removal-specialist-pros/toronto?page=21) |
| leaf cleanup, fall cleanup [city] | hire, season | /services/leaf-cleanup | weak: not linked from place pages | not searched |
| spring yard cleanup [city] | hire, season | /services/spring-cleanup | weak: not linked from place pages | not searched |
| landscaping, lawn care [city] | hire | /services/landscaping | has page | not searched |
| exterior cleaning services Toronto | hire, bundle | / and /locations/<city> | has page | [Shack Shine](https://www.shackshine.com/?p=1363) |

### Price questions

| Keyword | Our page | State | Seen ranking |
|---|---|---|---|
| window cleaning cost Toronto | none | missing | [HomeStars guide](https://www.homestars.com/cleaning/price-guides/window-cleaning-cost), [Silverlight guide](https://silverlightwindowsandeaves.ca/?p=1879), [Jiffy](https://jiffyondemand.com/learn-more/window-cleaning-cost-in-toronto-ontario), [Bark](https://bark.com/en/ca/window-cleaners/window-cleaning-cost) |
| gutter or eavestrough cleaning cost GTA | none | missing | [HomeStars guide](https://www.homestars.com/roofing/price-guides/eavestrough-cleaning-cost), [RenoHouse](https://renohouse.ca/blog/eavestrough-cleaning-toronto-cost) |
| pressure washing cost driveway, deck | none | missing | [HomeStars guide](https://www.homestars.com/gardening-outdoors/price-guides/pressure-washing-cost), [Bark](https://www.bark.com/en/ca/pressure-washing/pressure-washing-cost-guide) |
| driveway sealing cost Toronto | none | missing | [HomeStars guide](https://www.homestars.com/gardening-outdoors/price-guides/driveway-sealing-cost) |
| snow removal cost Toronto | none | missing | [Silverlight guide](https://silverlightwindowsandeaves.ca/?p=3950) |
| junk removal cost Toronto | none | missing | [Jiffy Junk](https://jiffyjunk.com/?p=16158) |

The place and grid pages show a price line only when accepted quotes exist for that service and area (src/features/site-pages/seo.ts:21-33).

### Compare

| Keyword | Our page | State | Seen ranking |
|---|---|---|---|
| soft wash vs pressure washing | /versus/ compares two services only, not two methods | missing | [Angi](https://angi.com/articles/soft-wash-better-regular-pressure-washing.htm), [Window Genie](https://www.windowgenie.com/blog/soft-washing-vs-pressure-washing) |
| junk removal vs bin rental | none | missing | [1-800-GOT-JUNK](https://www.1800gotjunk.com/en-ca/blog/posts/cost-of-renting-dumpster-vs-hiring-junk-removal-service), [Scarborough Disposal](https://www.scarboroughdisposal.com/blog/bin-rental-vs-junk-removal-which-one-makes-more-sense-for-you) |
| [service] vs [service] | /versus/<a>/<b> | has page | few searches seen for this shape |

### Commercial

| Keyword | Our page | State | Seen ranking |
|---|---|---|---|
| commercial window cleaning Toronto | /commercial, /get/window-cleaning/commercial/in/<place> | weak: one commercial page for all services | [Silverlight](https://silverlightwindowsandeaves.ca/commercial-window-cleaning-toronto/) |
| storefront window cleaning, office, plaza | /get/window-cleaning/retail-store/in/<place> | weak: short property note | not seen |

### Related services that competitors sell and we do not list

| Keyword | Note | Seen ranking |
|---|---|---|
| Christmas light installation | not offered; owner decision, no page without the service | [Shack Shine](https://www.shackshine.com/?p=12635) |
| roof washing, soffit and fascia washing | soffit and fascia are not named in our gutter list | [Shack Shine](https://www.shackshine.com/locations/mississauga/gutter-cleaning/) |

### Supply side

| Keyword | Our page | State | Seen ranking |
|---|---|---|---|
| window cleaner jobs Toronto | /careers | has page | [Indeed](https://ca.indeed.com/Window-Cleaner-jobs-in-Toronto,-ON), [Job Bank](https://www.jobbank.gc.ca/jobsearch/jobposting/49373670) |
| cleaning subcontractor work GTA, snow subcontractor | /become-a-subcontractor | has page | none seen for the subcontract term |

## 2. Questions people ask

| Question (source) | Where we answer it |
|---|---|
| What does cleaning the windows of a 2 storey house cost? (Silverlight) | nowhere |
| Are screens and tracks included? (Silverlight) | partly: screens, frames and sills in the window includes list; tracks not named |
| Does rain ruin clean windows? (Silverlight) | nowhere |
| How often should eavestroughs be cleaned? (HomeStars, Shack Shine) | /services/gutter-cleaning text: at least twice a year. Not in /faq |
| What signs show eavestroughs need cleaning? (HomeStars) | nowhere |
| How often should a driveway be sealed? (Angi) | /services/driveway-sealing text: every 2 to 3 years. Not in /faq |
| What areas do you serve, are you insured, how do quotes work? | /faq and the home page |
| Is there a deposit, can I cancel? | /faq, /cancellation-policy |

## 3. Offers and where they show

The site sells 9 services (src/lib/services.ts, db/migrations/0009_catalogue.sql): window cleaning, gutter cleaning, pressure washing, driveway sealing, landscaping, snow removal, junk removal, leaf cleanup, spring cleanup. For homes and businesses.

The footer lists all 9 on every page (src/components/footer.tsx). Checked Jan 2 2027: every page family also lists them in the page body.

| Page family | All 9 in the page body | Where |
|---|---|---|
| /, /services | yes | src/components/service-grid.tsx |
| /services/<service> | yes, this one plus 8 others | src/app/services/[service]/page.tsx |
| /services/<service>/<place> | yes | src/features/site-pages/seo.ts placeContent |
| /locations/<city> | yes | src/app/locations/[city]/page.tsx |
| /get/... | yes | src/features/site-pages/seo.ts gridContent |
| /versus/... | yes | src/features/site-pages/seo.ts versusContent |
| /in, /in/<place> (in and outside the area) | yes | src/app/in/page.tsx, seo.ts hubContent |
| /answers, /answers/<slug>, /faq, /blog, /blog/<slug>, /notes, /notes/<slug>, /guide | yes | src/features/seo/AllServices.tsx |
| /commercial | yes | src/components/commercial-section.tsx |

The app's pages carry the same lists (src/features/site-pages/pages.ts, seo-doc.ts). Test: src/features/site-pages/list-bar.test.ts.

## 4. Facts to check (read in code)

1. The FAQ answer "What exterior property services does CleanGuys offer?" leaves out leaf cleanup and spring cleanup (src/lib/faq.ts:8-9).
2. "24/7 emergency response available" for snow (src/lib/services.ts:174), while the structured data gives Monday to Saturday, 08:00 to 18:00 (src/app/page.tsx, hours). Confirm with the owner.
3. leaf-cleanup and spring-cleanup have a service page but has_page is false in the catalogue seed (db/migrations/0009_catalogue.sql:42-43). Place pages then skip their links and breadcrumb. Staff settings can change this, so check the live value.
4. "Fully insured" and "hundreds of properties" (src/features/site-pages/copy.ts:37, 76) have no source in the repo. Confirm with the owner.

## 5. Gaps, ranked

1. No price content for any of the six cost searches. Add a cost section to src/app/services/[service]/page.tsx (after the includes list) from real from_price_cents and accepted quote medians only. With no real price, say what changes the price.
2. Leaf and spring cleanup are cut off from place pages. Set has_page in a new migration (seed at db/migrations/0009_catalogue.sql:42-43).
3. Place, grid and versus pages do not list all offers in the body. Add one shared "All services" link section at src/features/site-pages/seo.ts:37 and :91, and drop the limit of 4 (db/migrations/0014_seo_pages.sql:152, by a new migration).
4. Method and alternative comparisons are missing: soft wash vs pressure washing, junk removal vs bin rental. Guides under /blog, or a method section beside src/features/seo/VersusPage.tsx. Claim only methods the crews really use.
5. How often, signs and rain questions are not in the FAQ. Add to src/lib/faq.ts:26 (MORE_FAQ), from the service text already approved.
6. /commercial is one page and lists 6 services. List all that apply at src/features/site-pages/copy.ts:66 and link each to its /get/<service>/commercial page.
7. Seven-service lists in descriptions and FAQ: src/lib/pages.ts:5-6, src/lib/faq.ts:8-9, and the hero lead at src/features/site-pages/copy.ts:9.

## 6. Closed by release 4.3 (migration 0135)

Gaps 1 to 7 of section 5 and facts 1, 3 and 4 of section 4 are done: cost sections without invented figures, leaf and spring cleanup linked, all nine services on place, grid and comparison pages, the two comparisons on their service pages, care questions in the FAQ, and nine services on the commercial page. The 24/7 line (fact 2) was removed.

## 7. Found and built Jan 2 2027

| Gap | State | File |
|---|---|---|
| No service list on /in, places outside the area, answers, FAQ, blog, notes and the client guide | built | src/features/seo/AllServices.tsx, src/features/site-pages/seo.ts |
| No page linked to /versus, or to the /get pages by property or occasion | built: on each service page; comparisons in a place on each /get page of that place | src/features/site-pages/seo.ts serviceFamilySections, compareLinks |
| The set prices did not show on service, place, grid, comparison or city pages | built: "From" price with what it covers | src/server/facts.ts withSetPrice, src/app/locations/[city]/page.tsx |
| /in was in no sitemap | built | src/server/sitemap.ts |
| Some titles ran past 60 characters with the brand name, some descriptions past 160 | built | src/lib/meta.ts, seo.ts hubDescription, services/[service]/[place]/page.tsx |

Waiting: review pages (real reviews), French (owner decision), search volumes and rankings (Search Console). The answer pages name no price, by their own rule (src/lib/answers.ts).
