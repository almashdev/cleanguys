# CleanGuys SEO pages

What is built, as of Jan 2 2027. Keywords and gaps: `docs/seo/keywords.md`. Shared approach: `docs/handoff/SEO_STRATEGY.md` in the Almash repo. The earlier plan in this file (a quality gate, /cost and /commercial families) is replaced: every page is offered to search (almash REQ-134, REQ-155).

## 1. Multipliers

| Dimension | Size | Source |
|---|---|---|
| Service | 9 | `app.service`, `src/lib/services.ts` |
| Service area | 28 | catalogue areas |
| Place (country, region, city, neighbourhood) | 5,775, of which 986 are served | `@almash/kit/places`, `src/lib/seo/world.ts` |
| Property type | 8 | `src/lib/seo/grid.ts` |
| Use case ("for") | 5 | `src/lib/seo/grid.ts` |
| Modifiers (season, timing, job size, how often, what matters), at most 2 | 248 choices | `src/lib/seo/grid.ts` |
| Service pair | 36 | every two services |
| Buyer question | 10 | `src/lib/answers.ts` |
| City page | 10 | `src/lib/locations.ts` |

## 2. Page families

| Family | URL | Pages | Sections | CarmaCars template block |
|---|---|---|---|---|
| Service | `/services/<service>` | 9 | intro, includes, who it is for, cost with price, comparison of methods where asked, season chart, visit and preparation, places, by property and occasion, against another service, other services, form | car page: description, features, rates, FAQ, similar cars |
| Service in an area | `/services/<service>/<area>` | 252 | text, how it works, cost, season, visit, local facts (distance, next crew, median quote when 5 or more), place data, questions, related links, form | car page in a city, location links |
| City | `/locations/<city>` | 10 | homes chart, services with price, season strip, local rules with sources, neighbourhoods, nearby places, form | location page |
| Grid | `/get/<service>[/<property>][/<modifiers>][/for/<use>][/in/<place>]` | see section 3 | use, modifiers, property, place, season, dwellings, climate, rules, cost, visit, all services, questions, links, form | CarmaCars place and vertical pages |
| Comparison | `/versus/<a>/<b>[/in/<place>]` | 36 and 207,900 | table (covers, price, months), booking both, related, all services | comparison pages |
| Place hub | `/in`, `/in/<place>` | 1 and 5,775 | population, place data, services there, places inside and nearby; outside the area: coming soon and all services | place hub |
| Answers | `/answers`, `/answers/<slug>` | 1 and 10 | answer, parts, links, all services | FAQ |
| Guides and news | `/guide`, `/faq`, `/blog/<slug>`, `/notes/<slug>` | 2 plus posts | text, all services | guides |
| Commercial | `/commercial` | 1 | services, clients, why, form | none |

Price pages: none of their own. The cost section of the service, area and grid pages answers the cost search. A set price shows as "From", with what it covers, as charged (rounded up to the estimate step, before HST); grid pages for a business or a whole building name none. Review pages wait for real reviews. French waits for an owner decision.

## 3. Real counts

| Set | Count |
|---|---|
| Grid pages (`/sitemap-grid.xml`) | 699,190,350 in 13,989 files |
| of which: places | 5,775 |
| of which: pages without a place, comparisons included | 121,041 |
| of which: service in a place | 51,759 |
| of which: with a property type | 415,800 |
| of which: comparisons in a place | 207,900 |
| of which: with a use case | 2,338,875 |
| of which: with modifiers | 116,008,200 |
| of which: with a use case and modifiers | 580,041,000 |
| Main file (`/sitemap.xml`): fixed pages 16, `/in`, answers 10, services 9, cities 10, service in an area 252 | 298, plus blog posts and notes |

Counted from the code and a local database built from the migrations (`gridParts`, `seo_sitemap`). Live counts follow the services and areas an Admin keeps.

## 4. On every page

- Title of 20 to 60 characters: the brand name is left off when it does not fit (`src/lib/meta.ts`). A very long place name can run longer, so that no two places share a title.
- Description of 70 to 160 characters, one h1, canonical on the site's own origin.
- Organization and WebSite JSON-LD; Breadcrumb on inner pages; Service on service pages; FAQPage where the answers carry page data. No rating markup without real reviews.
- All nine services linked in the body (`src/features/site-pages/list-bar.test.ts`) and in the footer.

## 5. Links between families

Home and services list the services. A service page links to its areas, its property and occasion pages, and its comparisons. `/in` links to the cities and places. A place hub links to its services, its places and the places nearby. Grid pages link to the same work nearby, other property types, comparisons there, the service page and the hub. Comparison pages link to both services. Answers link to services and cities.

## 6. Waiting

- Search Console connect (owner): index share, queries and rewrites.
- Real reviews: review pages and rating markup.
- French: owner decision.

State, Jan 2 2027: the pages above are in pull request 204. They are live only after the next release.
