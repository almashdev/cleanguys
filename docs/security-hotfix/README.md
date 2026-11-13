## cleanguys

Patches: `cleanguys/0001-Security-signed-admin-session-crew-only-crew-portal-.patch`, `cleanguys/0002-Hosting-build-as-a-standalone-Node-server-for-the-co.patch`

- **0001**
  - Admin cookie `admin_auth=1` replaced by the signed session (key `ADMIN_PASSWORD`); login fails closed when `ADMIN_EMAIL` or `ADMIN_PASSWORD` is unset (an empty login used to pass in that case); cookie path `/`.
  - Crew role = signed in and owner of a crew company whose status is `active`. Required by the crew pages (middleware and layout) and every `/api/fleet/*` write. Messages and photos only on a job assigned to the caller's crew; the crew id comes from the session.
  - Clients: `/api/customer/account` writes only the caller's own profile fields (the body could overwrite another client's record). Reads were already limited by row-level security.
  - Job photos: served through `/api/job-photos/<id>` (Admin, the job's client or the assigned crew get a one-minute signed link; others 404). Uploads: JPEG, PNG, WebP, HEIC, 15 MB; logos JPEG, PNG, WebP, 2 MB.
  - `/api/cron/job-reminders` fails closed without `CRON_SECRET` (`Bearer undefined` used to pass). Dead `/api/quote` deleted.
  - Sign-in pages: the guarded pages moved into route groups (URLs unchanged) and middleware no longer redirects `/fleet/login` and `/account/login` to themselves. In the snapshot all three sign-in pages (`/admin/login`, `/fleet/login`, `/account/login`) redirect to themselves for a signed-out visitor, as far as the code shows; not confirmed against the live site.
- **0002** standalone build, Dockerfile, health routes (middleware skips them), `@vercel/*` and `vercel.json` removed.
- Type errors: 3 / 5 (old: layout metadata, two job-detail lines). Build: pass. Probes: forged `admin_auth=1` redirected on `/admin` and 401 on the admin API; empty login 401; correct login returns a signed cookie that opens `/admin` and the admin API; `/admin/login`, `/fleet/login`, `/account/login` 200 with no loop; crew message, photo and job routes 403 signed out; job photo 404; cron 401 with `Bearer undefined`.
- Not tested (needs a database with users): a signed-in client being refused on crew pages, crew posting on its own job, the photo link for each role.
- Env (all existing): `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CRON_SECRET`, `NOTIFY_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PAID_PLAN_PRICE_ID`, `NEXT_PUBLIC_APP_URL`. `RESEND_API_KEY` is no longer read.
- Server needs: **cron** daily 12:00 UTC, `GET /api/cron/job-reminders` with `Authorization: Bearer <CRON_SECRET>`. **Storage**: Supabase Storage buckets `cleanguys-job-photos` (private after migration 004) and `cleanguys-fleet-assets` (public logos).

