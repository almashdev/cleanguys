# 0029 Job notices: every step of a quote, a job and an invoice emails the client

Release: R1.3. Migration `db/migrations/0029_job_notices.sql`, DB test `db/tests/17_job_notices.sql`. Kit 0.1.7 re-vendored.

**What.** The client portal's quote, job, invoice and crew company rows (0008) used to post their events to the old shared site, which no longer sends anyone's email, so clients heard nothing after the request. The database now queues each email itself, in the CleanGuys theme, whichever screen or crew app changed the row: request received (portal quote or Admin-opened job), quote ready (price and good-until date), job booked (crew or date set), the reminder the evening before (at the `job_reminder_hour` setting, 18:00 Toronto by default; a moved date drops the old reminder, a cancelled job drops it too), crew on the way, work started, job done with the review ask, invoice ready, payment received, and the crew company's approval. One message per row and step (dedupe keys). The routes' calls to the old relay and `src/lib/notify.ts` are gone, and `NOTIFY_SECRET` with them.

**Also.** `/guide` publishes the written client guide (kit `learn.publicGuide('customer')`); a job without a date says "Date to be confirmed". Kit 0.1.7: robots.txt names no crawler, the Search Console and Bing verification slot, the translation guard.

**Schema marker** 0029.
