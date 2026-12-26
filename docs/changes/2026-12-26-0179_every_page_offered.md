# 0179 Every page is offered to search (REQ-112, almash REQ-134)

Owner, Dec 26: "offering every single page", the same rules on every Almash site.

- The grid (`/get`, `/versus`, `/in`): each page says index, names itself and stands in one sitemap file, the strongest files first: the places, the pages without a place, then each service in each place, the pairs, the use cases, the choices, and both together. About 700 million pages; a file is worked out from its number and nothing is read from the database. Before: 14,000.
- An everyday name (`/get/power-washing/...`) answers one permanent redirect to the page of the service, which says "Also searched as". A town the source lists twice is one place.
- Each page of a place has its own title, at most 60 characters: the choice is said shorter before the name of the place is cut.
- A service in a place (`/services/<service>/<place>`) needs no number of facts any more. The settings "Quality gate for place pages" and "Facts a place page needs" are gone; the switch for the family stays.
- At most two sitemap files are made at once (503 with Retry-After for the next).
- One place with a very long name answered 404: fixed.
- A service in a place shows what matters for that work: its price factors, how often, how to get ready, the season, and the homes, weather and rules of the place. People, tenure, daylight and holidays of the place moved to its own page (`/in/<place>`), which had 41 words before.
- The service photos are WebP, each under 200 KB. The old addresses redirect. The share picture and the logo for emails stay JPEG and PNG.

Guide: none, no step changed. What's new: none, nothing changes for a person who is signed in.

Test: `src/lib/seo/grid.test.ts`, `db/tests/14_seo.sql`, `tests/e2e/pages.spec.ts` (random pages of every kind of sitemap file). Undo: put the previous site version back.
