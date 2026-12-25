# 0133: the Live map (REQ-112, REQ-001)

Visitors opens with a live street map for Admin and Sales: who is on the site now, today and in the last 7 days, with the leads and jobs of those days. It updates by itself, frames Ontario first, and a list beside it says the same in words. The phone app shows the same map where the build has MapLibre, else the list.

- `app.visit_live` keeps one row a visit for 8 days: the daily anonymous key, the page without its query, and a place rounded to about 1 km. No name, email, phone or network address. The daily `visitor_purge` job clears it.
- Visits come from the site's own beacon (`/api/t`), which now beats every 45 seconds. Bots, staff browsers and private pages are left out.
- A lead or job stands at the middle of its town. A lead another Sales person owns is on the map without a name, and still opens for its owner and the Admins only.
- The hub reads it at `GET /internal/v1/live-map` (Admin).
- A new privacy policy version says that the approximate area of a visit is kept for 8 days. It waits for an Admin's approval in Settings, like every legal text.
- `npm run build` copies the map's files into `public/live-map` (git-ignored) and into the standalone build. The street tiles are served by the server at `/live-map/tiles/`; without them the map draws its own outlines.
- Changed functions, one added line each: `public.server`, `app.door`, `app.job_visitor_purge`.

The places need Cloudflare's free managed transform "Add visitor location headers". The phone app needs a new store build for the street map.

Migration: db/migrations/0133_live_map.sql
Test: `db/tests/99_live_map.sql`, `src/server/live-map.test.ts`, `src/features/mobile/slices/staff-ops.test.ts`. Rollback: none needed, the older site keeps working on this schema.

## For staff
- Admin and Sales: Visitors has a live map of who is on the site now, with leads and jobs.
