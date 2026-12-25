# 0160 The live map answers in seconds (almash REQ-112)

- Before: the map of who is on the site read everything again every 30 seconds.
- Now: `app.live_map_now()` answers who is on the site at this moment. The website and the app ask for it every few seconds; the whole map is read again when a lead or a job came in, and every 30 seconds as before.
- The people are the same: Admin and Sales, after their second step, checked in the database on every read. The small read has the pin's id, kind, place and page, and no name, email, phone or address. No browser role and not the server role can call it past `public.door`.
- App: a new route `GET /staff/ops/live-map`. A refusal takes the pins away. A lost connection keeps the last ones. The older read stays for installed apps.
- Changed functions: `app.live_map` (one line for the part) and `app.door` (hands the part on).
- Test: `db/tests/99_live_map.sql`, `src/server/live-map.test.ts`, `src/features/mobile/slices/staff-ops.test.ts`. Undo: put the previous site version back; the function may stay.
