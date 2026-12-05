# 0069: Search Console sync and the SEO page (almash REQ-068)

CleanGuys had the Search Console tables and the token vault (0006) and sent IndexNow, but nothing read Search Console. Migration 0069 adds the daily read, as CarmaCars and AdRunners have it.

- Database: `app.gsc_sync_begin` (one sync a day, one attempt an hour, the pages to inspect are this site's own sitemap paths), `app.gsc_sync_finish` (page and query figures, URL inspection, pages worth writing again, a reconnect alert to the Admins when Google refuses), `app.gsc_connect` (Admin only, token to the vault), `app.staff_seo`. The door gets `staff_read:seo` and `admin_do:gsc_disconnect`; `public.server` gets `gsc_sync_begin`, `gsc_sync_finish`, `gsc_connect`. Two settings: `gsc_sync_on`, `gsc_inspect_max`.
- Site: `src/integrations/search`, the `gsc` tick job (every 30 minutes; the database allows one sync a day), `/staff/seo` (every role reads, an Admin connects or disconnects) with `connect` and `callback` routes, a menu link.
- Owner step: add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to the server, then an Admin presses Connect on `/staff/seo`. The vault exists on the Almash server only.
- Tests: `db/tests/15_gsc_sync.sql`. The vault part is not testable on the local stack: the test checks the link stays unchanged without a vault.
