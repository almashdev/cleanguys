# Old features: kept, dropped or planned (REQ-053)

Source: `docs/handoff/EXISTING.md`, the earlier build read file by file (snapshot `fd1c261`). Every page, route, form and integration it lists is below. Kept rows name the file that holds the feature today; Dropped rows give the reason from BUILD_PLAN.md or EXISTING.md "Keep or replace"; Planned rows are not ported yet and name the BUILD_PLAN release that ports them. `npm run check:old-features` fails when a Kept path does not exist.

## Public pages and routes

| Old item | Kind | Status | Current path (Kept) or reason |
|---|---|---|---|
| Home `/`: hero, trust bar, service grid, why CleanGuys, commercial, about, service areas, quote form | page | Kept | `src/app/page.tsx`, `src/components/hero-section.tsx`, `src/components/trust-bar.tsx`, `src/components/service-grid.tsx`, `src/components/why-cleanguys.tsx`, `src/components/commercial-section.tsx`, `src/components/about-section.tsx`, `src/components/service-areas.tsx` |
| Home: LocalBusiness JSON-LD | SEO | Kept | `src/app/page.tsx` |
| Home: reviews section | page part | Kept | `src/components/reviews-section.tsx` |
| Four hard-coded named testimonials | content | Dropped | Not linked to a real review; the section now links to Google and HomeStars until reviews are synced (EXISTING.md, Content worth keeping) |
| `/services` and 7 service pages with Service and FAQ JSON-LD | page | Kept | `src/app/services/page.tsx`, `src/app/services/[service]/page.tsx`, `src/lib/services.ts` |
| 10 GTA city pages `/locations/<city>` | page | Kept | `src/app/locations/[city]/page.tsx`, `src/lib/locations.ts` |
| `/commercial` | page | Kept | `src/app/commercial` |
| `/about` | page | Kept | `src/app/about` |
| `/quote` | page | Kept | `src/app/quote/page.tsx` |
| `/blog` and `/blog/<slug>` from the hub feed | page | Kept | `src/app/blog/page.tsx`, `src/app/blog/[slug]/page.tsx` |
| `/auth/callback` (sent people to `almash.ca/confirm`) | route | Kept | `src/app/auth/callback` |
| `robots.ts`, `sitemap.ts` | route | Kept | `src/app/robots.txt`, `src/app/sitemap.xml` |

## Client portal

| Old item | Kind | Status | Current path (Kept) or reason |
|---|---|---|---|
| `/account/login` | page | Kept | `src/app/account/login` |
| `/account` dashboard | page | Kept | `src/app/account/(portal)/page.tsx` |
| `/account/request` job request form | form | Kept | `src/app/account/(portal)/request` |
| `/account/history` | page | Kept | `src/app/account/(portal)/history` |
| `/account/jobs/<id>` (status, photos, messages, pay) | page | Kept | `src/app/account/(portal)/jobs` |
| `/account/settings` | page | Kept | `src/app/account/(portal)/settings` |

## Crew portal

| Old item | Kind | Status | Current path (Kept) or reason |
|---|---|---|---|
| `/fleet/login` | page | Kept | `src/app/fleet/login` |
| `/fleet` today's jobs | page | Kept | `src/app/fleet/(portal)/page.tsx` |
| `/fleet/jobs` and `/fleet/jobs/<id>` (status, photos, clock with GPS, messages) | page | Kept | `src/app/fleet/(portal)/jobs`, `src/app/api/fleet/jobs/[id]/route.ts` |
| `/fleet/earnings` | page | Kept | `src/app/fleet/(portal)/earnings` |
| `/fleet/account` company profile with logo | page | Kept | `src/app/fleet/(portal)/account`, `src/app/api/fleet/account/route.ts` |
| `/fleet/onboarding` link (the page never existed) | link | Dropped | Dead link in the old build; crews apply at `/become-a-subcontractor` |
| Stripe Connect Express onboarding and destination charges | integration | Planned | R4, BUILD_PLAN.md row 22 Payouts ("Connect Express destination charges with the platform fee"); crew payouts run from Staff, Payouts today |
| Crew company paid plan (subscription) | feature | Planned | R4, BUILD_PLAN.md "Existing site: rows not in the inventory", crew company plan |

## Admin

| Old item | Kind | Status | Current path (Kept) or reason |
|---|---|---|---|
| `/admin` overview | page | Kept | `src/app/admin/page.tsx` |
| `/admin/jobs` and `/admin/jobs/<id>` (create, assign crew, status, message) | page | Kept | `src/app/admin/jobs/page.tsx`, `src/app/admin/jobs/[id]` |
| `/admin/quotes` | page | Kept | `src/app/admin/quotes` |
| `/admin/invoices` | page | Kept | `src/app/admin/invoices` |
| `/admin/fleets` (applications and crews) | page | Kept | `src/app/admin/fleets` |
| `/admin/services` (catalogue with base prices) | page | Kept | `src/app/admin/services` |
| `/admin/customers` | page | Kept | `src/app/admin/customers` |
| `/admin/financials` (month totals) | page | Kept | `src/app/admin/financials` |
| `/admin/login` with the `admin_auth=1` cookie | auth | Dropped | Anyone could set the cookie (EXISTING.md security note 1); replaced by hub SSO with two-step sign-in |

## API routes

| Old item | Kind | Status | Current path (Kept) or reason |
|---|---|---|---|
| `admin/{customers, financials, fleets, invoices, jobs, services}` | route | Kept | `src/app/api/admin/customers`, `src/app/api/admin/financials`, `src/app/api/admin/fleets`, `src/app/api/admin/invoices`, `src/app/api/admin/jobs`, `src/app/api/admin/services` |
| `admin/{login, logout}`, `admin/quotes` route, `admin/jobs/message` | route | Dropped | Sign-in moved to hub SSO; quotes and messages go through the door from Staff (EXISTING.md "Keep or replace") |
| `checkout/job` | route | Kept | `src/app/api/checkout/job` |
| `cron/job-reminders` (Vercel cron) | route | Kept | `src/server/tick.ts`, `db/migrations/0029_job_notices.sql` |
| `customer/{account, jobs, quotes}` | route | Kept | `src/app/api/customer/account`, `src/app/api/customer/jobs`, `src/app/api/customer/quotes` |
| `fleet/{account, jobs/<id>, messages, photos}` | route | Kept | `src/app/api/fleet/account`, `src/app/api/fleet/jobs`, `src/app/api/fleet/messages`, `src/app/api/fleet/photos` |
| `fleet/stripe/connect`, `fleet/stripe/callback`, `fleet/subscription` | route | Planned | R4 (see Stripe Connect and crew paid plan above) |
| `quote` (older direct Resend route) | route | Dropped | Unescaped mail, no bot check; one quote path into leads (EXISTING.md "Keep or replace") |
| `webhooks/stripe` | route | Kept | `src/app/api/webhooks/stripe/route.ts` |

## Forms, data and integrations

| Old item | Kind | Status | Current path (Kept) or reason |
|---|---|---|---|
| Public quote form (home, `/quote`, service and city pages) | form | Kept | `src/components/quote-form.tsx`, `src/app/api/quote-request` |
| Quote form posting cross-site to `almash.ca/api/contact` | form target | Dropped | One quote path into this app's own leads, with the bot check (EXISTING.md "Keep or replace") |
| Legacy tables `cleanguys_*` (crews, clients, services, jobs, photos, time entries, quotes, invoices, applications, messages) and the job status flow | data | Kept | `db/migrations/0008_legacy_portal_tables.sql` |
| Service catalogue | data | Kept | `db/migrations/0009_catalogue.sql` |
| Status emails (12 types through the hub relay) | integration | Kept | `src/emails/templates.ts`, `db/migrations/0010_notifications.sql` |
| Hub email relay `almash.ca/api/notify` and direct Resend | integration | Dropped | Replaced by the kit outbox with the CleanGuys theme (EXISTING.md "Keep or replace") |
| Public photo URLs for crew photos and logos | integration | Dropped | Private storage with signed links (EXISTING.md security note 3) |
| Supabase Auth for clients and crews | integration | Kept | `src/lib/supabase` |
| Logo set (four variants) | brand | Kept | `public/cleanguys black transparent.png`, `public/cleanguys black white.png`, `public/cleanguys white black.png`, `public/cleanguys white transparent.png` |
| Nine service photos | brand | Kept | `public/images/window-cleaning.jpg`, `public/images/gutter-cleaning.jpg`, `public/images/pressure-washing.jpg`, `public/images/driveway-sealing.jpg`, `public/images/landscaping.jpg`, `public/images/snow-removal.jpg`, `public/images/commercial-building.jpg`, `public/images/hero-bg.jpg`, `public/images/team-work.jpg` |
| Vercel hosting and cron | integration | Dropped | Hosting rule: the Almash server and the minute tick |
| `ignoreBuildErrors`, v0 leftovers, duplicate `styles/globals.css` | config | Dropped | Build hygiene (EXISTING.md, Bugs and gaps) |
