# CleanGuys: the existing code

What the current `almashdev/cleanguys` repository does (snapshot `fd1c261`), read file by file, so the new project builds on it and loses nothing. Statuses per inventory row are in `BUILD_PLAN.md`; features with no inventory row are in its "Existing site: rows not in the inventory" table.

## Stack and versions

- Next.js 16.1 (App Router), React 19.2, TypeScript 5, Tailwind 4, shadcn/ui (57 components in `components/ui`), built with v0 and hosted on Vercel; pnpm lockfile.
- Supabase (`@supabase/ssr` 0.9, `supabase-js` 2.100): tables prefixed `cleanguys_` in the shared Almash project; Supabase Auth for clients and crews.
- Stripe 21 (Checkout for invoices, Connect Express for crew companies, subscription for a crew paid plan), Resend 4 (one direct send), zod, react-hook-form, recharts, date-fns.
- `next.config.mjs`: `typescript.ignoreBuildErrors: true`, images unoptimized.
- `vercel.json`: one cron, `/api/cron/job-reminders` daily 12:00 UTC.
- No tests, no CI.

## Pages and routes

| Route | What it does |
|---|---|
| `/` | Home: hero, trust bar, service grid, why CleanGuys, commercial section, about, reviews, service areas, quote form, LocalBusiness JSON-LD |
| `/services`, `/services/[service]` | Index and 7 service pages from `lib/services.ts` (window cleaning, gutter cleaning, pressure washing, driveway sealing, landscaping, snow removal, junk removal) with Service + FAQ JSON-LD |
| `/locations/[city]` | 10 GTA city pages from `lib/locations.ts` (Toronto, Mississauga, Brampton, Vaughan, Markham, Richmond Hill, Oakville, Etobicoke, Scarborough, North York) with JSON-LD |
| `/commercial`, `/about` | Commercial services pitch; company story |
| `/quote` | Quote form page |
| `/blog`, `/blog/[slug]` | Posts read from `https://almash.ca/api/blogs?source=cleanguys` (Article JSON-LD) |
| `/account/login` | Client sign-in (password or email code) |
| `/account`, `/account/request`, `/account/history`, `/account/jobs/[id]`, `/account/settings` | Client dashboard, job request form, past jobs, job detail (status, photos, messages, pay invoice), profile |
| `/fleet/login`, `/fleet`, `/fleet/jobs`, `/fleet/jobs/[id]`, `/fleet/earnings`, `/fleet/account` | Crew company portal: today's jobs, job list, job detail (status en route / started / completed, before and after photos, clock in/out with GPS, messages), earnings, company profile with logo, Stripe Connect, paid plan |
| `/admin/login`, `/admin` and `/admin/{jobs, jobs/[id], quotes, invoices, fleets, services, customers, financials}` | Admin: overview, jobs (create, assign crew, status, message), quotes (price and send), invoices (create, mark), crew applications and crews, service catalogue with base prices, clients, month totals (revenue, platform fees, crew payouts) |
| `/auth/callback` | Exchanges the auth code, redirects to `almash.ca/confirm` |
| `robots.ts`, `sitemap.ts` | Sitemap of static pages, 7 services and 10 cities |

API routes (25): `admin/{customers, financials, fleets, invoices, jobs, jobs/[id], jobs/message, login, logout, quotes, services}`, `checkout/job`, `cron/job-reminders`, `customer/{account, jobs, quotes}`, `fleet/{account, jobs/[id], messages, photos, stripe/connect, stripe/callback, subscription}`, `quote`, `webhooks/stripe`.

## Forms and where submissions go

| Form | Goes to |
|---|---|
| Public quote form (home, `/quote`, service and city pages) | `https://almash.ca/api/contact` (source `cleanguys`) → Almash `contacts` + Resend confirmation |
| `/api/quote` (older route, still deployed) | Resend direct to the business inbox, plain text; nothing saved |
| Client job request (`/account/request`) | `cleanguys_customers` + `cleanguys_quotes` |
| Crew job updates, photos, clock, messages | `cleanguys_jobs`, `cleanguys_job_photos` (storage, public URL), `cleanguys_time_entries`, `cleanguys_messages` |
| Invoice payment | Stripe Checkout (destination charge to the crew's Connect account, fee from `platform_fee_pct`, default 7%) → webhook marks invoice and job paid |
| Status emails | `lib/notify.ts` → `almash.ca/api/notify` (12 CleanGuys types: job request, quoted, quote accepted, assigned, reminder, en route, started, completed, invoiced, paid, crew application, crew approved) |

## Data and backends

Tables (`001` to `003`): `cleanguys_fleets` (crew companies: plan, fee, Stripe ids, services, areas, rating), `cleanguys_customers`, `cleanguys_services` (name, category, base price, unit), `cleanguys_jobs` (number, client, crew, service, address, schedule window, quoted and final amounts, fee, crew payout, status `requested > quoted > quote_accepted > scheduled > assigned > en_route > in_progress > completed > invoiced > paid`), `cleanguys_job_items`, `cleanguys_job_photos`, `cleanguys_time_entries` (GPS start and end), `cleanguys_quotes`, `cleanguys_invoices`, `cleanguys_fleet_applications`, `cleanguys_messages`. RLS on with client, crew and public-read-services policies; indexes in `003`.

Env var names: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PAID_PLAN_PRICE_ID`, `RESEND_API_KEY`, `NOTIFY_SECRET`, `CRON_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NEXT_PUBLIC_APP_URL`.

## Integrations

Stripe (Checkout, Connect Express, subscription, webhook with signature check), Resend (direct, one route), Almash relay (`/api/contact`, `/api/notify`, `/api/blogs`), Supabase Auth and Storage, Vercel cron. No phone, no reviews sync (links out to Google and HomeStars), no analytics beyond Vercel.

## Content worth keeping

- The 7 service pages (descriptions, "what's included", who it is for, meta titles and descriptions, FAQ) and the 10 city pages: the seed for SEO term x place pages.
- Home sections, commercial and about copy, tagline "If you don't take care of your home, we will.", founding year 2018 (city copy says "since 2018").
- Logo set (four variants) and nine service photos in `public/`; brand accent teal `#0EA5A0` (as used by the Almash email theme).
- Job status flow, crew portal flow (en route, start, photos before and after, clock with GPS, complete), crew company model with platform fee and payouts.
- Four testimonials in `components/reviews-section.tsx` carry names and are hard-coded: keep them only if they are real reviews that can be linked (Google or HomeStars); otherwise replace them with synced reviews. Do not publish ratings markup from them.

## Quality notes

Security (fix in R1, before any data moves):

1. Admin sign-in sets cookie `admin_auth=1`; the admin layout and every `/api/admin/*` route only check that value, so anyone can set it by hand and get full admin access. Replace with hub SSO.
2. `/fleet/*` and `/account/*` only check that someone is signed in: any client account can open the crew portal pages, and `/api/fleet/messages` lets any signed-in person post a message on any job id.
3. Crew photos (before and after pictures of client homes) and crew logos are saved to storage and served by public URL.
4. `/api/quote` sends unescaped form text by email with no rate limit or bot check; the public form posts cross-site to almash.ca.
5. No hard-coded secrets found.

Bugs and gaps: there is no public crew application form (the table and admin approval exist, nothing writes to it); `/fleet` links to `/fleet/onboarding`, which does not exist; `/api/fleet/stripe/callback` never saves the account state; `STRIPE_PAID_PLAN_PRICE_ID` unset breaks the crew plan; the service catalogue base prices are not used anywhere public (there is no price calculator on the site: quotes are priced by hand in Admin); two quote paths (relay and `/api/quote`); auth emails land on `almash.ca/confirm`; build ignores type errors; v0 leftovers (`components/ui` unused parts, `README.md` v0 text, `styles/globals.css` duplicate of `app/globals.css`); prices and fee constants in code.

## Keep or replace

| Keep (port, then adapt) | Replace |
|---|---|
| Service and city pages with their copy and JSON-LD, home sections, logos and photos, job status flow, client portal pages, crew portal pages (photos, clock, messages, earnings), admin screens (jobs, quotes, invoices, crews, services, clients, money), crew company model with Connect payouts, job reminder | Admin cookie (hub SSO), Supabase project (own Auth and DB on the server), Almash email relay and direct Resend (kit outbox, CleanGuys theme), public photo URLs (private storage, signed links), Vercel cron (minute tick), `/api/quote` (removed; one quote path into leads), blog via Almash API |
