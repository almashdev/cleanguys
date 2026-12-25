# CleanGuys knowledge base

Read this first in every session. Update it at the end of each release.

## What the business is

CleanGuys does exterior property maintenance for homes and businesses in the Greater Toronto Area: window cleaning, gutter cleaning, pressure washing, driveway sealing, landscaping, snow removal, junk removal, leaf cleanup and spring cleanup. A client asks for a quote, accepts it, and a crew does the job.

## Stack

- Next.js 16 (App Router), React 19, TypeScript, Tailwind 4. `output: 'standalone'`, one container on the Almash server behind Caddy, Cloudflare for DNS and cache. Owner rule 2026-11-13: no Vercel, no Cloudflare Workers. See `docs/hosting/server.md`.
- Postgres, own database `cleanguys`. Numbered migrations in `db/migrations`, schema marker `0051`.
- `@almash/kit` 0.1.3 vendored in `packages/kit` (`VENDORED_FROM` names the platform commit). Never edit it here.
- Checks: `bash scripts/check-all.sh` runs everything CI runs, in the same order.

## How the app reaches the database

Two SQL functions, both for the service role only, both allow-lists:

- `public.server(name, p)`: what the site does by itself (public reads, form sends, the minute tick, the hub API).
- `public.door(staff, aal, call, name, p)`: what a signed-in staff member does. It checks the person, the second factor and the role, and writes the audit log.

`src/lib/db/index.ts` is the only file that imports the driver. `src/lib/db/types.ts` is generated (`npm run db:types`) from the newest migration that defines each function. The service role has no BYPASSRLS; app tables have no policy and no grant, so nothing else can read them.

The existing client portal, crew portal and admin job screens still read `public.cleanguys_*` through the self-hosted REST API (Supabase client). They move onto the door in R2 (client), R3 (crews) and R4 (invoices).

## Roles

| Role | Signs in with | Sees |
|---|---|---|
| Admin | Almash hub, two-step | Everything: staff portal, jobs and money screens, Settings, Logs, Audit |
| Sales | Almash hub, two-step | Overview, To do, Leads, Visitors, Alerts |
| Dispatch | Almash hub, two-step | Overview, To do, Alerts (jobs arrive in R3) |
| Finance | Almash hub, two-step | Overview, To do, Alerts (money arrives in R4) |
| Subcontractor company | One-use email link, session cookie (`app.sub_session`) | `/subcontractor`: onboarding, offers, job day, earnings, its own partner site |
| Crew (old portal, until cutover) | Email code (existing Auth) | `/fleet`: own jobs, photos, clock, earnings |
| Client | Password or email code (existing Auth) | `/account`: own jobs, requests, invoices |

Hub roles map in `src/server/session.ts` (`ROLE_MAP`). An unknown hub role is no access.

## Where things live

| Thing | Where |
|---|---|
| Public pages | `src/app/*`; titles and descriptions in `src/lib/pages.ts`, `src/lib/services.ts`, `src/lib/locations.ts` |
| Quote form | `src/components/quote-form.tsx` to `/api/quote-request` to `app.submit_quote_request` |
| Place pages (CG1) | `src/app/services/[service]/[place]`, read `app.seo_page`; text from `src/features/kit` |
| Staff portal | `src/app/staff/*`, parts in `src/features/staff`, actions in `src/server/actions/staff.ts` |
| Role agents (REQ-050) | What each may do and how: `docs/agents` (`agents.json`, `rules.md`, one file a role; after an edit write a migration with the output of `agents-sql.mjs`); SQL 0099 and 0137 (`app._agent_work`, `_agent_own`, `_agent_own_tool`, `_agent_door`, `_agent_view`, `_agent_seen`, `_agent_words`, `_agent_handback` are ours, the rest is the kit's; limits live in the hooks, never in the briefs alone); runner address `/api/agent`; page `/staff/agents` and `/admin/agents` from `src/features/agents`; switched off until an Admin turns one on |
| Admin | `src/app/admin/*` (existing screens plus `settings`, `logs`, `audit`) |
| Hub sign-in | `src/app/sso/*`, session in `src/server/session.ts` |
| Hub API | `src/app/internal/v1/[...path]/route.ts` |
| Emails | `src/emails/theme.ts`, `src/emails/templates.ts` (with `URGENT_TEXT`); catalogue in migrations 0010, 0024, 0029, 0032, 0033 |
| Quotes and booking (R2) | Staff `src/app/staff/quotes`, client `/q/<link>`, `/sign/<link>`, `/pay/<link>`, `/invoice/<link>`; actions `src/server/actions/client.ts`; SQL 0032 to 0034 |
| Jobs and money (R2) | Staff `src/app/staff/jobs`, `payments`, `approvals`, `promos`; kit payments `src/integrations/payments`, kit esign `src/integrations/esign` (signed copies in the private bucket) |
| Client rewards | `app.reward_status`, `app.client_rewards`, `app.job_birthdays` (mig `0096`), words in `src/features/client/rewards.ts`; no points ledger; the one discount of a quote is chosen in `app.quote_recalc` |
| Subcontractors (R3.1) | Public `/become-a-subcontractor`; portal `src/app/subcontractor`, actions `src/server/actions/sub.ts`, session `src/server/sub.ts`; staff `src/app/staff/subcontractors`, `/staff/payouts`, job card `src/features/subs/JobSubs.tsx`, actions `src/server/actions/subs-staff.ts`; SQL 0037 |
| Scheduling, tips, books (R3.2) | Staff `src/app/staff/schedule`, `/staff/tips`, `/staff/accounting` (+ `export`), views `src/features/staff/ledger.ts`; company `src/app/subcontractor/(portal)/calendar`, `src/features/subs/ClockForm.tsx`; client `/tip/<token>`, `src/features/client/TipChoices.tsx`, `/api/job-ics/<token>`; SQL 0042, 0044, 0046, 0048; ticks `recurring`, `clock_close`, `ledger` |
| Release 48 port (R4.1) | Fees, evidence, claims on the job page (`src/app/staff/jobs/[id]`), `/staff/disputes`, `/staff/listings`, `/staff/data-checks`, `/staff/work-chats`, `/admin/staff-access`, `/staff-restore`; pop-up `src/features/checks`; loader `src/components/loader`, motion `src/portable/motion`, hero mark `src/features/home/HeroMark.tsx`; bot check `src/features/forms/Turnstile.tsx`; run-time public values `src/lib/public-env.ts` (server) and `src/lib/public-client.ts` (browser); SQL 0050; ticks `staff_inactivity`, `academy_nudges`, `listings`, `disputes` |
| Partner sites (R3.1) | Host routing in `src/proxy.ts` (`/wl/*` pages), `src/server/partner.ts`, chrome `src/features/partner`, `/internal/tls-allowed`, `/admin/sites`; free `<name>.cleanguys.ca` for every site and a paid monthly own-domain add-on (0040: `src/integrations/subscriptions`, `src/server/domain*.ts`, `app.wl_domain_*`, tick job `wl_domains`); partner emails skinned in `src/emails/templates.ts` (`partnerSkin`) and grouped by sender in `src/server/tick.ts`; SQL 0038 |
| Client account | `src/app/account/(portal)/*`, signed-in email from `src/server/client.ts`, every read through `public.server` (`client_account`, `client_job`) |
| Minute tick | `src/server/tick.ts`, `POST /api/jobs/tick`, timer in `infra/` |
| Beacon and cookie notice | `src/features/track` |
| Careers | `src/server/careers.ts`, `/careers` (central feed, no applicant data here) |
| Settings | table `app.settings`, page `/admin/settings` |
| Places | `app.place` (the kit's 444 Ontario municipalities); `app.service_area` lists the 25 we serve plus 3 Toronto districts |

## Settings an Admin can change

Client rewards (section `rewards`: tier thresholds and percents, birthday percent and days). Business facts (name, phone, email, hours, mailing address), email sender and caps, lead timing (`quote_followup_minutes` 60, `lead_unassigned_alert_minutes` 10), limits (`visitor_write_per_hour` 10), visitor scoring, "from" prices switch, search gate (`place_quality_gate` on, `seo_min_facts` 8, `service_radius_km` 60, `seo_quote_median_min` 5), crew base position, IndexNow key, cookie notice, review links. Prize games (section games): on, first game after 2 pages or 30 seconds, exit intent, one game a visit, code good 30 days, prize kept 14 days, a day after a claim before games return, plays per day 8, the games on, terms line. Prize chances: `/staff/games`. R2 money (sections quotes, payments): `tax_rate_bp` 1300, `quote_valid_days` 14, `quote_reminder_days` 3, `quote_rush_pct` 25, `quote_min_days_ahead` 2, `deposit_min_total_cents` 50000, `deposit_pct` 25, `refund_finance_limit_cents` 25000, `invoice_due_days` 14, `cancel_free_hours` 48, `cancel_late_hours` 24, `cancel_mid_fee_pct` 25, `cancel_late_fee_pct` 50, `added_hour_cents` 7500, `balance_chase_days` [1, 7, 14], `texts_urgent_on`, `digest_hour` 7. Subcontractors (section subcontractors): `sub_margin_pct` 30, `sub_offer_hours` 24, `sub_payout_hold_days` 3, `sub_payout_finance_limit_cents` 150000, `sub_doc_warn_days` 30, `sub_flags_pause` 3, `sub_low_rating` 2, `sub_login_minutes` 15, `sub_session_days` 30, `sub_checklists`. Partner sites (section partner_sites): `wl_on`, `wl_platform_fee_pct` 10, `wl_root_domain`, `wl_email_from_address`; minimum prices per service in `/admin/sites`. Manual payment limits per role in `app.manual_payment_limit` (Finance $5,000, Admin $50,000). Promo codes `/staff/promos`.

## Tables, buckets, jobs and old-host features (for cutover)

- Tables to copy at cutover B: the eleven `cleanguys_*` tables (fleets, customers, services, jobs, job_items, job_photos, time_entries, quotes, invoices, fleet_applications, messages) from the shared Almash project. New tables start empty.
- Auth users: clients and crews in the shared project's Auth. They move to this business's own Auth at cutover B (same emails; email-code sign-in needs no password copy).
- Buckets: `cleanguys-job-photos` and `cleanguys-fleet-assets` (public today). New uploads go to the private bucket `cleanguys-private`; old files are copied there at cutover and `storage_key` filled, then the public buckets are emptied: `node scripts/move-public-photos.mjs` (then again with `--empty-public`), which reads each file's type from its bytes, stores it under a new key and clears the public link.
- Tick jobs: outbox, waiting requests, urgent texts, signed copies (1 min); site check, IndexNow (5 min); morning digest (30 min, once a day from the digest hour); quote reminders and expiry, stats (hourly); balance chase (10:05); purges (daily).
- Old-host features dropped: analytics and speed insights packages (replaced by the first-party beacon), the cron file, the image optimizer (images are served as they are).
- Blog: `node scripts/import-blog.mjs` once at cutover A.

## Flags for the owner (not invented, not removed silently)

- Removed: four hard-coded testimonials and the 5.0 from 50 reviews rating markup. Neither could be traced to a source. The site links to the Google and HomeStars pages instead.
- Removed (REQ-068), no source found: "2,500+ Properties Served", "20+ Crews Available", "8+ Years", the named retail clients on the commercial page, "24/7 emergency response", "monthly billing" and similar lines. "Fully Insured" is now "Insured Crews": migration 0037 stops offers to a company without approved insurance and WSIB proof. A line comes back only with proof from the owner.
- Privacy and terms texts are first drafts and show as drafts in Admin until approved.
- Prize game values are defaults to confirm: 5% (40), 10% (28), $25 (15), 15% (8), another go (5), $50 rare (4), off the first clean, 30 days. Change them in `/staff/games`.
- R4.1 defaults to confirm: no-show fee $75, lockout fee $50, extra time at the added-hour price, 2 photos on a damage claim, suspension after 5 days without the portal (warning on day 3), listings renewed after 7 days, 2 active crews wanted per service. The two WhatsApp group links are empty until pasted in Settings. The home hero shows the house mark drawn in where the wordmark was.
- R3.1 defaults to confirm: the 30 percent margin, the 10 percent partner fee, the own-domain add-on at $15 a month with 7 days of grace (settings `wl_domain_price_cents`, `wl_domain_grace_days`; the subscription code lives in the app, not the vendored kit, until it is moved to the platform kit), payouts 3 days after approval, the $1,500 Finance payout limit, the checklists. Partner card payments run on the CleanGuys processor account (the card statement shows its name).
- R2 business rules set by default, to confirm: the deposit (25 percent from $500), the cancellation tiers, the Finance refund limit, the added hour price, deletion refused while a job is booked or an invoice open (paid records kept with the email only).
- Primary teal was darkened (buttons and links) to meet text contrast; the logo and emails keep the brand teal.

## Release log

| Release | State | Commit | Notes |
|---|---|---|---|
| R1 | In progress: core shipped, see the row table | see `docs/releases/r1.md` | 106 rows done, 54 partly, 193 not yet of 353; prize games (R2 rows, owner rule) and the old public photo move added |
| R4.1 | Built, checked locally, not deployed | see `docs/releases/r4-1.md` | The reference platform's release 48 ported (fee evidence, damage claims, dispute kit, lead source and repeats, listings, data checks, staff inactivity, Work chats, texts that cannot go, loader and motion), the bot check on every form, no public key in the build; migrations 0050 and 0051; go-live list in `docs/handoff/GO_LIVE.md` |
| R3.2 | Built, checked locally, not deployed | see `docs/releases/r3-2.md` | R2 rows left (search, second contact, text choice, ICS, payments CSV), scheduling and the crew day, tips, CleanGuys' own books; migrations 0042 to 0049 |
| R3.1 | Built, checked locally, not deployed | see `docs/releases/r3-1.md` | Subcontractors (apply, onboard, offers, job day, payouts, ratings, flags) and partner sites (white label); migrations 0037 to 0041 (0040 own domains) |
| R2 | Built, checked locally, not deployed | see `docs/releases/r2.md` | Quotes to booked jobs, kit payments and e-signature, refunds with approvals, changes, cancellations, balance chase, urgent texts, digest, the client account on the server; migrations 0030 to 0036 |

## R1 row status

| # | § | Inventory row | R1 status | Note |
|---|---|---|---|---|
| 1 | 1 | One Next.js app for site + every portal | Done |  |
| 2 | 1 | Self-hosted Supabase on a VPS | Partly | local stack and migrations; the server stack is an owner and server step |
| 3 | 1 | VPS provisioning, copy and cutover | Not yet |  |
| 4 | 1 | VPS operations workflow | Not yet |  |
| 5 | 1 | Website as Node server in Docker behind Caddy | Done |  |
| 6 | 1 | Deploy pipeline (VPS) | Partly | CI workflow and Dockerfile written, never run (GitHub is not connected) |
| 7 | 1 | Owner-steps annotation | Not yet |  |
| 8 | 1 | Worker/Node smoke and bundle budget | Not yet |  |
| 9 | 1 | Cloudflare free tier in front | Partly | Turnstile check on the server; widget and Cloudflare rules wait for the keys |
| 10 | 1 | Integration adapters with fakes | Partly | email has a fake; other adapters arrive with their features |
| 11 | 1 | Edge page cache + last-good copy | Not yet |  |
| 12 | 1 | Public read cache in the database | Not yet |  |
| 13 | 1 | Fleet signature + public rebuild | Not yet |  |
| 14 | 1 | Usage-based degrade to saved copy | Not yet |  |
| 15 | 1 | Minute/5-minute cron plan + jobs-due gate | Done |  |
| 16 | 1 | Token-gated job endpoints | Done |  |
| 17 | 1 | Edge Functions for outside calls | Not yet |  |
| 18 | 1 | Encrypted secrets in the repo | Not yet |  |
| 19 | 1 | Setup and env documentation | Done |  |
| 20 | 1 | GeoIP and visitor place | Not yet |  |
| 21 | 2 | CI pipeline | Partly | workflow written from the kit; checks run locally with scripts/check-all.sh |
| 22 | 2 | CI minutes budget | Not yet |  |
| 23 | 2 | Migration guard | Done |  |
| 24 | 2 | Generated DB types | Done |  |
| 25 | 2 | Schema marker | Done |  |
| 26 | 2 | Release notes from change records | Partly | release notes written by hand; no generator yet |
| 27 | 2 | Post-deploy live verification | Partly | smoke script and the verify step in CI; not run live |
| 28 | 2 | Engineering rules with checks | Done |  |
| 29 | 2 | Text/copy checks | Done |  |
| 30 | 2 | SEO copy check | Not yet |  |
| 31 | 2 | Audits as records | Not yet |  |
| 32 | 2 | Blueprint + traceability | Not yet |  |
| 33 | 2 | Release checks migrations | Not yet |  |
| 34 | 2 | Engineering prototypes | Not yet |  |
| 35 | 3 | Encrypted nightly backup + restore test | Not yet |  |
| 36 | 3 | WAL archiving + point-in-time restore test | Not yet |  |
| 37 | 3 | Storage (files) backup | Not yet |  |
| 38 | 3 | VPS health probe | Not yet |  |
| 39 | 3 | In-database site health + uptime | Partly | site check with alert and recovered emails; no outside uptime probe |
| 40 | 3 | Scheduled jobs framework | Done |  |
| 41 | 3 | Outbox stale guard | Not yet |  |
| 42 | 3 | Client error capture | Done |  |
| 43 | 3 | Outage runbook | Not yet |  |
| 44 | 3 | Phone line check | Not yet |  |
| 45 | 4 | Database holds the rules | Done |  |
| 46 | 4 | Foundation schema | Done |  |
| 47 | 4 | Program settings (no constants) | Done |  |
| 48 | 4 | Reference data seed | Done |  |
| 49 | 4 | Status flows table + history | Done |  |
| 50 | 4 | Audit every change | Partly | every staff action and setting change is audited; no row-level audit triggers yet |
| 51 | 4 | Events core (`emit_event`) | Not yet |  |
| 52 | 4 | The door (single DB access seam) | Done |  |
| 53 | 4 | Friendly refusals | Done |  |
| 54 | 4 | Safe updates | Partly | no update or delete without WHERE in our SQL; pg_safeupdate is a server setting |
| 55 | 4 | FK indexes everywhere | Done |  |
| 56 | 4 | DB test suite | Done |  |
| 57 | 4 | Local stack | Done |  |
| 58 | 4 | Seed and fixtures | Partly | tests make their own fixtures; no seed script |
| 59 | 4 | Test accounts fenced | Not yet |  |
| 60 | 4 | Person roles | Not yet |  |
| 61 | 4 | Newest-first ordering | Not yet |  |
| 62 | 4 | Live version number | Done |  |
| 63 | 5 | RLS on every table | Done |  |
| 64 | 5 | Function grants fixed in a test | Done |  |
| 65 | 5 | Limited views | Not yet |  |
| 66 | 5 | Approval and money-limit guards | Not yet |  |
| 67 | 5 | Suspension kills access at once | Done |  |
| 68 | 5 | Admin access by allow-listed address | Not yet |  |
| 69 | 5 | Cross-site write guard | Done |  |
| 70 | 5 | Nonce CSP + security headers | Done |  |
| 71 | 5 | Webhook signature checks | Partly | Stripe signature kept, event ids table added; route not yet moved to the kit helper |
| 72 | 5 | Upload hardening | Partly | crew photos and logos: bytes checked, server-made key, private bucket; quote photos not wired |
| 73 | 5 | Signed file links | Partly | signed links for job photos and logos; no /files route yet |
| 74 | 5 | Rate limits | Done |  |
| 75 | 5 | Bot shield + scraper guard + crawl scope | Partly | bot shield and blocked scrapers; no crawl-scope guard for long-tail pages yet |
| 76 | 5 | Turnstile on forms | Done | widget on every public form (0050 release); the site key is read at run time |
| 77 | 5 | Secrets server-side + vault | Partly | secrets server only, env names documented; no vault use besides Search Console |
| 78 | 5 | No personal data in logs/URLs | Done |  |
| 79 | 5 | Cookie notice and consent record | Done |  |
| 80 | 5 | Consents ("saved as you type") | Partly | consent recorded per form; no save-as-you-type capture |
| 81 | 5 | Legal texts managed in DB | Done |  |
| 82 | 5 | CASL implied consent + one-click unsubscribe | Done |  |
| 83 | 5 | Visit summaries retention | Done |  |
| 84 | 6 | Email + password sign-in and sign-up | Partly | existing Supabase Auth screens kept (password or email code) |
| 85 | 6 | Password links | Partly | email template ready; flow stays with the existing Auth until R2 |
| 86 | 6 | Magic links | Partly | existing email-code sign-in kept, callback now on own domain; template ready |
| 87 | 6 | One confirmation email per sign-up | Not yet |  |
| 88 | 6 | Google OAuth sign-in | Not yet |  |
| 89 | 6 | Phone sign-in by SMS code | Not yet |  |
| 90 | 6 | Two-step sign-in (TOTP) | Not yet |  |
| 91 | 6 | Sessions and edge refresh | Partly | staff session (signed cookie, revoke, hub check); client sessions stay with the existing Auth |
| 92 | 6 | Self profile everywhere | Not yet |  |
| 93 | 6 | After-sign-in routing | Partly | staff land on /staff, crews on /fleet, clients on /account |
| 94 | 6 | Sign-in settings | Not yet |  |
| 95 | 7 | Role matrix | Done |  |
| 96 | 7 | Admin portal | Partly | existing admin screens kept behind hub sign-in, plus Settings, Logs, Audit |
| 97 | 7 | One staff portal, role-based pages | Done |  |
| 98 | 7 | Portal switcher | Not yet |  |
| 99 | 7 | No-access and read-only pages | Done |  |
| 100 | 7 | Portal design revamps | Not yet |  |
| 101 | 8 | Shared UI kit + tokens | Partly | one Tailwind token file for site and portals; the kit UI CSS is not adopted yet |
| 102 | 8 | Portal UI parts | Partly | Card, Tile, Pill, Empty, ActionForm |
| 103 | 8 | App shell and nav | Done |  |
| 104 | 8 | Form guard | Partly | forms list what is missing and keep input; no shared FormGuard component |
| 105 | 8 | Address autofill | Not yet |  |
| 106 | 8 | Date/range pickers, quick ranges, clock | Not yet |  |
| 107 | 8 | Info tips | Not yet |  |
| 108 | 8 | Motion and toasts | Not yet |  |
| 109 | 8 | Accessibility | Done |  |
| 110 | 8 | Phone-first rule + overflow tool | Done |  |
| 111 | 8 | Admin keeps scroll | Not yet |  |
| 112 | 8 | Site search (header) | Not yet |  |
| 113 | 8 | Brand kit | Partly | logo set, teal, fonts self-hosted; primary teal darkened for text contrast |
| 114 | 9 | Outbox pattern | Done |  |
| 115 | 9 | Notification catalogue | Done |  |
| 116 | 9 | Hand-built email templates | Done |  |
| 117 | 9 | Email providers + sender chain | Done |  |
| 118 | 9 | Daily email cap + capacity | Partly | daily caps per provider from settings; no capacity page |
| 119 | 9 | Bounces and complaints | Partly | suppression function and table; the SES webhook route is not wired |
| 120 | 9 | Email status tracking | Partly | outbox status per row in Admin Logs |
| 121 | 9 | Dedupe: one message per moment | Done |  |
| 122 | 9 | Quiet hours (customer texts) | Not yet |  |
| 123 | 9 | Plain staff emails | Done |  |
| 124 | 9 | In-app alerts bell | Done |  |
| 125 | 10 | Quo webhook intake | Not yet |  |
| 126 | 10 | Caller matching | Done |  |
| 127 | 10 | Caller pop-up (incoming call) | Not yet |  |
| 128 | 10 | Pop-up behaviour | Not yet |  |
| 129 | 10 | Notes box (renter notes) | Not yet |  |
| 130 | 10 | Call helper (scripts) | Not yet |  |
| 131 | 10 | After-call summary | Not yet |  |
| 132 | 10 | Missed-call handling | Not yet |  |
| 133 | 10 | Texts inbox (Texts and calls) | Not yet |  |
| 134 | 10 | Transactional texts | Not yet |  |
| 135 | 10 | Quo contacts sync | Not yet |  |
| 136 | 10 | Call and Text buttons via Quo | Not yet |  |
| 137 | 10 | Site Call button (Twilio bridge) | Not yet |  |
| 138 | 10 | Number masking for Sales | Not yet |  |
| 139 | 10 | Quiet hours on phone | Not yet |  |
| 140 | 10 | Email the customer from the portal | Not yet |  |
| 141 | 12 | First-party beacon | Done |  |
| 142 | 12 | Live visitors | Done |  |
| 143 | 12 | Visitor signals (29 rules) | Done |  |
| 144 | 12 | Booking likelihood score | Done |  |
| 145 | 12 | Signal alerts on their own | Done |  |
| 146 | 12 | Visitor history | Done |  |
| 147 | 12 | Live map | Not yet |  |
| 148 | 12 | Lead capture from every form | Done |  |
| 149 | 12 | Auto leads | Not yet |  |
| 150 | 12 | One Sales lead list | Done |  |
| 151 | 12 | Open pool (no auto-assign) | Done |  |
| 152 | 12 | Unassigned lead alerts | Done |  |
| 153 | 12 | Whole person on the lead | Partly | lead page shows requests, notes, To-dos, history and the visit trail |
| 154 | 12 | Person signals timeline | Done |  |
| 155 | 12 | Lead intent score | Done |  |
| 156 | 12 | Lead alerts | Partly | new-request and waiting-request alerts; no burst rule |
| 157 | 13 | SEO foundation | Done |  |
| 158 | 13 | Per-item search copy | Not yet |  |
| 159 | 13 | Search terms x places (programmatic) | Done |  |
| 160 | 13 | Places gazetteer pipeline | Not yet |  |
| 161 | 13 | Region and scope switches | Done |  |
| 162 | 13 | Sitemaps at scale | Partly | one sitemap, splits into 25,000-URL files; no priority file yet |
| 163 | 13 | IndexNow + crawl speed | Partly | queue, claim, back-off and the 5-minute job; key file route not served yet |
| 164 | 13 | Search Console API | Not yet |  |
| 165 | 13 | Index coverage tracking | Not yet |  |
| 166 | 13 | SEO admin page | Not yet |  |
| 167 | 13 | OG images | Done |  |
| 168 | 13 | llms.txt for AI search | Done |  |
| 169 | 13 | Redirects | Done |  |
| 170 | 13 | SEO audits | Done |  |
| 171 | 13 | Writing kit | Done |  |
| 172 | 13 | SEO batches doc | Not yet |  |
| 173 | 14 | Public pages set | Done |  |
| 174 | 14 | Site facts | Done |  |
| 175 | 14 | Catalogue listing + filters | Partly | services in the database and on the site; no filters |
| 176 | 14 | Item page | Partly | the 7 hand-written service pages kept |
| 177 | 14 | My request page | Done |  |
| 178 | 14 | PWA manifest + install | Not yet |  |
| 179 | 14 | Guides on the public site | Not yet |  |
| 180 | 16 | Request to book | Done |  |
| 181 | 26 | To do (tasks) | Done |  |
| 182 | 26 | Unanswered | Not yet |  |
| 183 | 26 | Activity log | Done |  |
| 184 | 26 | Admin logs | Done |  |
| 185 | 26 | Bug reports | Partly | table and door action; no report button in the portal yet |
| 186 | 26 | Admin overview | Done |  |
| 187 | 28 | E2E (Playwright) | Done |  |
| 188 | 28 | Crawl as every role | Done |  |
| 189 | 28 | Unit tests (Vitest) | Done |  |
| 190 | 28 | Lighthouse | Not yet |  |
| 191 | 28 | Link check, SEO audit, copy lint, email DB check | Partly | kit SEO audit and copy checks; no link checker or Lighthouse run |
| 192 | 28 | Screenshot + overflow tools | Not yet |  |
| 193 | 28 | Flaky = failure, no focused tests | Done |  |
| 194 | 28 | Test data rules | Done |  |
| 195 | 29 | Tasks close themselves | Done |  |
| 196 | 29 | Email provider fallback | Done |  |
| 197 | 29 | SES suppression | Partly | suppression list honoured by the outbox |
| 198 | 1 | Build without database timeouts, schema marker | Done |  |
| 199 | 1 | Edge copy of public pages (rules) | Not yet |  |
| 200 | 1 | Listing row cache and post-deploy warming | Not yet |  |
| 201 | 1 | Stale-on-error serving and fail-fast reads | Partly | public facts keep a last good copy; no page-level stale cache |
| 202 | 2 | Site self-check report | Not yet |  |
| 203 | 2 | CI on a public repository | Partly | workflow keeps secrets out of the check job |
| 204 | 2 | Guide-per-change CI rule | Not yet |  |
| 205 | 2 | Friendly database errors | Done |  |
| 206 | 2 | Deploy resolves owner steps and secrets | Not yet |  |
| 207 | 3 | Uptime check settings | Not yet |  |
| 208 | 3 | Housekeeping jobs (0024) | Not yet |  |
| 209 | 3 | Site check mechanics and alert rules | Done |  |
| 210 | 3 | Worker failures report and report pruning | Not yet |  |
| 211 | 3 | Site-check hardening, Workers AI guard, import caps | Not yet |  |
| 212 | 3 | Nightly backup retention | Not yet |  |
| 213 | 3 | Emails card and Cloudflare binding check | Not yet |  |
| 214 | 3 | Guide upkeep trigger | Not yet |  |
| 215 | 4 | Test bookings marked and deleted with the car | Not yet |  |
| 216 | 4 | Data health checks (17) | Not yet |  |
| 217 | 5 | Encrypted pay identity (SIN, void cheque) | Not yet |  |
| 218 | 5 | Public sign-in code limits | Not yet |  |
| 219 | 5 | Never-send-twice guard on staff and customer messages | Not yet |  |
| 220 | 5 | Company address on documents | Not yet |  |
| 221 | 5 | Microphone allowed for the site's own pages | Not yet |  |
| 222 | 5 | Scraper guard on long-tail pages | Partly | blocked scraper list; no pacing |
| 223 | 5 | Database capacity for staff: public slots and cached-only mode | Not yet |  |
| 224 | 5 | Drive API key kept hidden | Not yet |  |
| 225 | 5 | Image optimizer path closed | Done |  |
| 226 | 6 | Sign-in method settings | Not yet |  |
| 227 | 6 | One door for portals and second-factor rule | Done |  |
| 228 | 6 | Function switcher and portals a person has | Not yet |  |
| 229 | 6 | Renter account registration | Not yet |  |
| 230 | 6 | Session refresh, landing and link handling | Not yet |  |
| 231 | 6 | Phone sign-in: hook, intent and linking rules | Not yet |  |
| 232 | 6 | Show/Hide password and region cookie notice | Not yet |  |
| 233 | 6 | Sign without confirming the account; fix a wrong phone while signing | Not yet |  |
| 234 | 6 | Everyone's profile: display name and legal-name change | Not yet |  |
| 235 | 7 | Admin portal menu and To do | Not yet |  |
| 236 | 7 | Portal cleanup: shared frame | Not yet |  |
| 237 | 7 | Portal design system rules | Not yet |  |
| 238 | 7 | Assistant portal To do (Next up and lanes) | Not yet |  |
| 239 | 7 | Which staff agreement a person signs | Not yet |  |
| 240 | 7 | Booking page "Next step" and More actions menu | Not yet |  |
| 241 | 7 | Page groups, sections and the revamped look | Not yet |  |
| 242 | 7 | Bookings area structure (Now / All bookings) | Not yet |  |
| 243 | 7 | Customer portal menus: at most five links, merged tabs | Not yet |  |
| 244 | 7 | View as matches the person's own portal | Not yet |  |
| 245 | 7 | Staff parity and Visitors tabs | Partly | Sales have Leads and Visitors like Admin; Dispatch and Finance have Overview, To do, Alerts |
| 246 | 7 | Choose a portal and no renter portal for Admins | Not yet |  |
| 247 | 7 | One shared page per object, one filter rule | Not yet |  |
| 248 | 8 | Small pop-ups on a schedule: 'What's new' | Not yet |  |
| 249 | 8 | Sort control on every list | Not yet |  |
| 250 | 8 | Self-hosted fonts, no third-party requests | Done |  |
| 251 | 8 | Motion layer | Not yet |  |
| 252 | 8 | Photos shrunk in the browser before upload | Not yet |  |
| 253 | 8 | Class pickers read the real class list | Not yet |  |
| 254 | 8 | Staff screen polling pace | Done |  |
| 255 | 8 | Error page says whose problem it is | Done |  |
| 256 | 8 | No jump to the top on same-page clicks | Not yet |  |
| 257 | 8 | One primary action, the rest under More | Not yet |  |
| 258 | 8 | Moments of motion | Not yet |  |
| 259 | 8 | Booking and checklist progress motion | Not yet |  |
| 260 | 9 | Notification timing settings | Not yet |  |
| 261 | 9 | Email capacity wording | Not yet |  |
| 262 | 9 | Event to outbox engine | Done |  |
| 263 | 9 | Notification exception thresholds | Not yet |  |
| 264 | 9 | Email duplicate-avoidance wiring rules | Done |  |
| 265 | 9 | Marketing waits for the mailing address | Done |  |
| 266 | 9 | Staff reply and renter reply on a booking | Not yet |  |
| 267 | 9 | Text alert opt-out confirmations and quiet hours | Not yet |  |
| 268 | 9 | Unstaffed-function emails go to Admins in their digest | Done |  |
| 269 | 9 | Cloudflare-first email budget release | Not yet |  |
| 270 | 9 | Notification speed: settings read once | Not yet |  |
| 271 | 10 | Call recording via the Twilio bridge | Not yet |  |
| 272 | 10 | Text template and missed-call settings | Not yet |  |
| 273 | 10 | Quo webhook mechanics, STOP words, AI limits | Not yet |  |
| 274 | 10 | Quo webhook duration rounding | Not yet |  |
| 275 | 10 | Text button sends once | Not yet |  |
| 276 | 10 | Call from the site needs the caller's mobile | Not yet |  |
| 277 | 12 | Visitor signal thresholds as settings | Done |  |
| 278 | 12 | Lead alert burst and money alert rules | Not yet |  |
| 279 | 12 | Returning customer goes to their last salesperson | Not yet |  |
| 280 | 12 | Next lead order and old leads | Not yet |  |
| 281 | 12 | Lead intent score settings | Not yet |  |
| 282 | 12 | What is recorded, privacy of visitor signals | Done |  |
| 283 | 12 | Beacon path and rate limits | Done |  |
| 284 | 12 | Visitor follow-up tasks | Not yet |  |
| 285 | 12 | Contact capture rules (what, when, limits) | Not yet |  |
| 286 | 12 | Account opened by a captured form | Not yet |  |
| 287 | 12 | Unverified session (cc-pending) threat model | Not yet |  |
| 288 | 12 | "Continue your request" email and retention | Not yet |  |
| 289 | 12 | Extra tracking events for signals (analytics consent only) | Done |  |
| 290 | 12 | Live heartbeat and "on the site now" | Done |  |
| 291 | 12 | Name a live visitor | Not yet |  |
| 292 | 12 | Live chat counts, alerts and auto-close | Not yet |  |
| 293 | 12 | Visitors page (Live now, History, map) and Show contact | Partly | Live now and History; no map, no Show contact step |
| 294 | 12 | Sales bring in car owners and earn a requested commission | Not yet |  |
| 295 | 12 | Sales see only their own owner leads | Not yet |  |
| 296 | 12 | Owner leads from the application as it is filled in | Not yet |  |
| 297 | 12 | People are tagged by what they are, not as renters | Not yet |  |
| 298 | 12 | Missed calls and Hot visitors become leads | Not yet |  |
| 299 | 12 | Leads open to every salesperson: pacing and cap | Not yet |  |
| 300 | 13 | Service synonyms: 'Also searched as' | Done |  |
| 301 | 13 | Search growth loop settings | Not yet |  |
| 302 | 13 | IndexNow and sitemap limits | Partly | IndexNow batch of 100 and daily setting; sitemap file size 25,000 |
| 303 | 13 | Listing publish gate and redirects | Not yet |  |
| 304 | 13 | Listing intake queue | Not yet |  |
| 305 | 13 | Editable site settings and content blocks | Partly | settings table with an Admin page; no content blocks |
| 306 | 13 | Car copy written by itself: facts, structure, checks | Not yet |  |
| 307 | 13 | Landing pages (places and uses) | Partly | 7 service pages and 10 city pages kept with their copy |
| 308 | 13 | Guides (articles) and technical SEO details | Not yet |  |
| 309 | 13 | Vehicle page tree, tiers and switches | Not yet |  |
| 310 | 13 | Vehicle page sitemaps, IndexNow sweep, cost guardrails | Not yet |  |
| 311 | 13 | IndexNow back-off and hub sitemap | Done |  |
| 312 | 13 | Partner car titles, gearbox/colour case, trim address | Not yet |  |
| 313 | 13 | Intent landing pages and matching rules | Not yet |  |
| 314 | 13 | Place pages mechanics | Partly | place pages for the 25 served municipalities (shared Ontario place set) and 3 Toronto districts; no neighbourhoods yet |
| 315 | 13 | Place request leads | Partly | the place page form saves a quote request with service and city |
| 316 | 13 | Extra rental search terms | Not yet |  |
| 317 | 13 | AI crawler robots, llms.txt facts, answer blocks | Done |  |
| 318 | 13 | Root-level sitemaps and Search Console submission plan | Not yet |  |
| 319 | 13 | Arranged mechanical work on per-car pages | Not yet |  |
| 320 | 13 | Stable public fleet order | Not yet |  |
| 321 | 13 | Search scope Full/Core and the crawler CPU guard | Not yet |  |
| 322 | 13 | Every page in search and sitemap lastmod | Not yet |  |
| 323 | 13 | Index coverage buckets and IndexNow sizes | Not yet |  |
| 324 | 13 | 01 Motors comparison pages | Not yet |  |
| 325 | 13 | Turo-search landing pages | Not yet |  |
| 326 | 13 | Positive SEO copy rule and car data | Not yet |  |
| 327 | 14 | Booking request form limits | Partly | note length and rate limits; other limits arrive with quotes in R2 |
| 328 | 14 | Site facts from settings | Done |  |
| 329 | 14 | Sample photos for cars without photos | Not yet |  |
| 330 | 14 | Real cars look like sample cars (page format) | Not yet |  |
| 331 | 14 | Studio stand-in images for real cars | Not yet |  |
| 332 | 14 | Address lookup gives the parts | Not yet |  |
| 333 | 14 | Car card photo hover and swipe | Not yet |  |
| 334 | 14 | Renter quick links and licence link in emails | Not yet |  |
| 335 | 14 | Logo watermark on public car photos | Not yet |  |
| 336 | 14 | Customer reviews added from outside, with ratings on pages | Partly | hard-coded testimonials and the rating markup removed; links to Google and HomeStars kept |
| 337 | 19 | Licence read checks | Not yet |  |
| 338 | 19 | Renter profile changes after verification | Not yet |  |
| 339 | 19 | Insurance claim and adjuster card at any status | Not yet |  |
| 340 | 19 | Identity review count = what is approved | Not yet |  |
| 341 | 19 | What we still need from you (renter checklist) | Not yet |  |
| 342 | 26 | Unanswered queue | Partly | counted on the overview; no queue page |
| 343 | 26 | Bug report | Not yet |  |
| 344 | 26 | Release 'What's new' feed for staff | Not yet |  |
| 345 | 26 | Scheduled operations jobs | Partly | waiting-request, site check, stats and purge jobs |
| 346 | 26 | Staff scorecard | Not yet |  |
| 347 | 26 | Find a renter, staff quotes, Turo trip import | Not yet |  |
| 348 | 26 | Nobody real on staff yet and tasks close by rule | Done |  |
| 349 | 26 | To do grouping and stale duplicate flags | Not yet |  |
| 350 | 26 | Staff To do without stale or duplicate tasks | Not yet |  |
| 351 | 28 | Address autofill and official-form coverage tests | Not yet |  |
| 352 | 28 | Time-of-day-proof database tests | Not yet |  |
| 353 | 28 | No sideways scroll crawl | Done |  |
