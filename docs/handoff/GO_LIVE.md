# CleanGuys go-live

> **Owner rule 2026-11-24: cards run on Helcim only; nothing runs on Stripe.** Skip every Stripe step below. Instead: in the Helcim account, make an API token (General permissions) and copy the webhook verifier token; put `PAYMENTS_PROVIDER=helcim`, `HELCIM_API_TOKEN`, `HELCIM_VERIFIER_TOKEN` (and `HELCIM_TERMINAL_ID` if there are several) in the server env file and point Helcim's webhook at `/api/webhooks/helcim`. Until then cards are off and every pay page shows the Interac e-Transfer steps. Payouts are sent by e-Transfer from Admin To dos (no payout accounts).


What it takes to put cleanguys.ca live on the Almash server, in order. Only the clicks a person must make are listed as owner steps; everything else Claude does by API once the sign-in exists. Security audit: done 2026-11-20, `docs/security/audit-2026-11.md` (0 high; 6 medium, all fixed). Checked 2026-11-20 against branch `almash-rebuild` (schema 0052). Nothing has been deployed and no DNS record was changed.

State today: the build covers releases 1 to 3 and release 4 part 1 (`docs/releases`). The full check passes locally (text, lint, types, migrations, unit, DB suite, build, smoke, contract, SEO audit, end to end at 375 and 1440, dependency audit). No production key exists yet and the server env file has not been written, so every value below is missing today; the tables say what each one waits for.

## Owner clicks, in order

| # | Area | Exactly what to click | Browser or laptop on | Unblocks |
|---|---|---|---|---|
| 1 | Domain and DNS | Sign in to Cloudflare when Claude asks. If `cleanguys.ca` is not a Cloudflare zone yet: at the registrar, replace the two nameservers with the two Cloudflare shows (2 minutes). Claude then makes every record by API: `@`, `www` and `api` (proxied) to the Almash server, the wildcard `*.cleanguys.ca` for partner sites (DNS only), the email records (SES DKIM, SPF, DMARC, Resend), the Search Console record, SSL Full (strict), and the bot-check widget | Yes | Everything below |
| 2 | Hub and hosting | Open the Almash hub, approve your own CleanGuys Admin membership, set the CleanGuys break-glass password and its authenticator code. In GitHub (repo settings, Environments, `production`) confirm the `DEPLOY_HOST` variable is the Almash server when Claude asks; Claude adds `PUBLIC_HOST` and `DEPLOY_SSH_KEY` | Yes | Staff sign-in, deploys |
| 3 | Payment account | Sign in to the CleanGuys Stripe account. Developers, API keys, **Create restricted key** (write: Payment Intents, Refunds, Customers, Setup Intents, Checkout Sessions, Subscriptions, Webhook Endpoints, Connect accounts, Transfers), paste it once. Copy the publishable key the same way. Turn on Connect (Express) and finish the platform profile. Claude then makes the webhook endpoint and the own-domain plan price by API | Yes | Deposits, invoices, refunds, tips, subcontractor payouts |
| 4 | Email | Sign in to AWS when Claude asks (skip if the admin key was pasted before) and press Submit on the SES production access form (Canada Central). Paste the API key of the CleanGuys Resend account, or create a free one | Yes | Every email |
| 5 | Google | Sign in to Google when Claude asks so it can make the OAuth client (Search Console, Business Profile) and the Maps key; add a card only if Google asks for billing. After go-live: claim or create the CleanGuys Business Profile as a service-area business and verify it | Yes | Search data, reviews link |
| 6 | After the first deploy | In Admin, Settings: approve the privacy policy and the terms once reviewed; fill in the legal name, the mailing address (marketing email waits for it) and the crew base position; confirm the money defaults (HST, deposit, refund limit, fees: no-show $75, lockout $50); paste the two WhatsApp group invite links (section staff) | No (any browser) | Honest copy, marketing email, place pages, Work chats |
| 7 | Old data (cutover) | Say go for the cutover window (about 30 minutes, evening). Claude copies the existing clients, crews, jobs, quotes, invoices, photos and sign-ins to the new database, checks the counts, then switches DNS | No | Existing clients and crews keep their accounts |
| 8 | Listings accounts | Sign in once to the marketplaces you want listings on (Kijiji, Facebook, Nextdoor, Indeed). Staff post each listing by hand from Staff, Listings; no marketplace offers an API for it | Yes | Contractor and client listings |
| 9 | Apps (separate track) | One developer account for every Almash business: Almash Corp's D-U-N-S number (free, about 2 weeks), then Apple Developer ($99 USD a year) and Google Play ($25 once). Then the Expo account (free) for EAS builds. Steps in OWNER_STEPS 15 | Yes | The CleanGuys app in both stores. Phone alerts need a Firebase project and come in a later version |

Then Claude, with no further click: writes `/opt/almash/env/cleanguys.env` from the list below, creates the database `cleanguys` and its roles and runs migrations 0001 to 0053, starts the slim Auth, REST and Storage set at `api.cleanguys.ca` with `GOTRUE_MAILER_AUTOCONFIRM=false` and Google as the only outside sign-in (security audit finding 11), checks the bucket `cleanguys-private` is private, registers `cleanguys` on the hub (role map, service keys, the shared line), installs the Caddy site and the minute timer from `infra/`, runs the CI `deploy` job from `main`, checks `/api/health` (schema 0053), runs the cutover (then sets the old buckets `cleanguys-job-photos` and `cleanguys-fleet-assets` private, audit finding 10), points DNS at the server, submits the sitemap and posts the update.

Texts: urgent client texts leave through the hub's shared line. Until the hub's text gateway is live, or while the line is out of credits, each text is marked as fallen back to its email and nothing is sent late.

## Environment variables of the production build

Server env file `/opt/almash/env/cleanguys.env` (names in `.env.example`). Status: **every value is missing today** because the file has not been written.

### Required (the site or its jobs fail without them)

| Variable | What it is | Waits for |
|---|---|---|
| `NODE_ENV`, `APP_ENV` | `production` | Nothing |
| `SITE_ORIGIN`, `NEXT_PUBLIC_APP_URL` | `https://cleanguys.ca` | Nothing (value known) |
| `DATABASE_URL` | Role `cg_app` on the server's Postgres, database `cleanguys` | Claude: database created on the server |
| `SESSION_SECRET` | 32 or more random characters | Claude: generated on the server |
| `HUB_INTERNAL_URL`, `HUB_PUBLIC_URL`, `HUB_ISSUER` | The hub on the private network and its public address | Hub live on the server |
| `INTERNAL_KEY_ID`, `INTERNAL_KEY_SECRET` | The key the hub signs its calls to CleanGuys with | Step 2, hub registration |
| `HUB_KEY_ID`, `HUB_KEY_SECRET` | The key CleanGuys signs its calls to the hub with (sign-in checks, texts, calls) | Step 2 |
| `TICK_SECRET`, `RATE_SALT` | The minute timer's key; the salt for rate limits | Claude: generated on the server |
| `TURNSTILE_SECRET`, `TURNSTILE_SITE_KEY` | Bot check on the public forms. In production a form is refused without them. The site key is public and read at run time | Step 1 |
| `EMAIL_PROVIDER` (`live`), `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`, `AWS_SES_REGION` (`ca-central-1`), `AWS_SES_CONFIGURATION_SET` | Client, account and staff email | Step 4 |
| `RESEND_API_KEY` | Marketing email, and the fallback sender when it is switched on | Step 4 |
| `PAYMENTS_PROVIDER` (`stripe`), `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PUBLISHABLE_KEY` | Card payments, refunds, payouts. The publishable key is public and read at run time | Step 3 |
| `NEXT_PUBLIC_SUPABASE_URL` (`https://api.cleanguys.ca`), `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Sign-in for clients and for the older crew portal, and the private file store. The address and the anon key are public and read at run time | Claude: the slim Auth, REST and Storage set started on the server |

### Optional (each feature runs on its fake, or hides its button, until set)

| Variable | Feature | Waits for |
|---|---|---|
| `STRIPE_PAID_PLAN_PRICE_ID` | The paid own-domain add-on for partner sites | Step 3 (Claude makes the price) |
| `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | Search engine site verification | Step 5 |
| `CAREERS_FEED_URL` | Careers page roles (default the central feed) | Nothing |
| `INTERNAL_KEY_ID_NEXT`, `INTERNAL_KEY_SECRET_NEXT` | Only during a key rotation | Nothing |
| `APP_VERSION` | Set by the image build | Nothing |

Never set in production: `INSECURE_COOKIES`, `ALLOW_HEADLESS`, `EMAIL_PROVIDER=fake`, `PAYMENTS_PROVIDER=fake`.

### GitHub (repo `almashdev/cleanguys`, environment `production`)

Variables `DEPLOY_HOST`, `PUBLIC_HOST`; secret `DEPLOY_SSH_KEY`. No app secret and no public key is a build input: the image is built once by the check job with none of them, and every value is read when the container starts.

## Nothing is baked into the build

The check, run on this build: `next build` with marker values set for every public variable (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_PUBLISHABLE_KEY`) and for the secrets, then a search of `.next` for the markers. Result in the section below.

What was wrong before this release and is fixed:

- The bot check had no widget on any form, so with `APP_ENV=production` every quote request, contact message and subcontractor application would have been refused. The widget is on every public form now and its site key is read from the page at run time.
- The client and crew sign-in pages read the sign-in service's address and public key from the build (`NEXT_PUBLIC_SUPABASE_*` in browser code). An image built in CI without them could not sign anyone in. They are read at run time now (`src/lib/public-env.ts`, `src/lib/public-client.ts`).
- The pay page read the processor's publishable key through a build-time name. It is read at run time now.

## The books (ledger package) and schema 0052

Migration `0052_ledger_package.sql` puts the shared `@almash/ledger` package (`packages/ledger`, copied unchanged from the Ajar build) under the books. A hybrid port, because CleanGuys already had the tables and the sweep: only the package's core functions are installed (`ledger_post`, `ledger_alloc`, `ledger_currency`, `ledger_base`, `ledger_report` and the three `d_*` doors), with the host shims `app.me()`, `app.need_role()` and the view `app.ledger_parties`. The trial balance, profit and loss, balance sheet, ledger and tax report come from the package; the payouts view (several payable accounts) and the journal view stay CleanGuys's own. The kit-payments sweep is not installed (CleanGuys keeps its own sweep, its own tip handling and its own period close). Every date in the books is Toronto's (`scripts/ledger-params.mjs`: `TZ = America/Toronto`), never the server's UTC, and the DB tests use the Toronto date too (an evening payment at 23:30 posts on its own day). `scripts/ledger-pkg.test.mjs` keeps the migration equal to the package's render. Checks: `npm test` (includes the package tests) and `bash packages/ledger/bin/test-db.sh`.

## The phone app (`apps/cleanguys-native`)

Expo SDK 54, built with EAS from this repo; bundle id `ca.cleanguys.app`; it talks to `/api/m/v1` on cleanguys.ca (`src/features/mobile`, contract test in `npm test`). Clients: sign in, ask for a quote, see their jobs. Crew: sign in from the same one-use email link as the portal, see today's jobs and offers, accept or decline, mark on the way, start, clock in and out, finish. No cookie is used (a bearer token in the Keychain or Keystore only, optional Face ID); the mobile route never skips the bot check for a public form, only for a signed-in client. The CI check job type-checks the app. Not in version 1: phone alerts (they need the Firebase project), photo upload (stays on the web portal), creating an account (a new client signs up on the website), payments (the pay page opens in the browser). The app reads its API base from `app.json` (`extra.apiBase`), not from a build secret.

## Production build and smoke test on a fresh database

Run 2026-11-20 on the build machine, at commit `7f0bdd5`.

**Nothing baked in.** `next build` with a marker value for each of `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_APP_URL`, `STRIPE_SECRET_KEY`, `TURNSTILE_SECRET`, `SESSION_SECRET` and `TICK_SECRET`, then a search of every file under `.next` (cache left out): no marker in any file.

**Production build on a fresh database.** A new empty Postgres database, every migration (0001 to 0051), `next build` with `APP_ENV=production` and no key, the standalone server started with the values in its environment. All passed:

- `/api/health`: schema 0051, database 0051; every response carries `x-almash-schema: 0051` and a nonce content security policy.
- Public pages answer 200: home, `/services`, `/services/gutter-cleaning`, `/quote`, `/contact`, `/become-a-subcontractor`, `/faq`, `/about`, `/commercial`, `/careers`, `/blog`, `/privacy`, `/terms`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/og`; an unknown address answers 404.
- Private pages redirect with 307: `/staff`, `/admin`, `/staff/disputes`, `/staff-restore`, `/account`, `/subcontractor`.
- The home page carries the drawn hero mark, the pause control, the route progress bar, and the public values given to the server when it started (the bot-check site key, the sign-in service address and its public key), not values from the build.
- `POST /api/jobs/tick` answers 404 without the secret and 200 with it; every due job ran with no failure recorded.
- With `APP_ENV=production` a contact form posted without a bot-check answer is refused in plain words (fails closed), so the keys of step 1 must be in place before the DNS switch.

The full release check before the push also passed: DB suite 720 assertions (suite 27: 90 of 90), unit 216, contract 51, SEO audit 30 pages with 0 problems, end to end 54 of 54 at 375 and 1440 with axe, dependency audit clean. Every new or changed screen was also loaded at 320, 375, 768, 1280 and 1440 with a long company name, a long address and a six-figure amount: nothing runs past the edge (70 screenshots under `test-results/r48-shots`).

## Not in this build (so nobody is surprised on day one)

- Push to phones: it waits for the Firebase project (step 9). The app itself is built (see The phone app) but not submitted to any store. Until then staff get alerts in the portal and by email, companies in their portal and by email, clients by email and urgent texts.
- Per-notice preferences for clients and companies: their notices are about money, a job in progress or compliance, which stay on. Staff choose their emails on Alerts.
- Reading Google reviews into the site: a happy rating shows the link to review on Google; the reviews themselves are not synced.
- 123 rows of release 2 and the rest of releases 3 to 7 in `BUILD_PLAN.md` (walk-in jobs, price lists, card reader, calendar sync, equipment, payroll and others). None blocks taking a quote request, booking, scheduling, assigning a crew, taking payment, invoicing, or paying a subcontractor.
- On a phone the staff menu is long (26 entries wrap over many rows). It works and nothing overflows; a collapsed menu is the next design step.

## Round 4 (2026-11-25)

No new owner step for this build. The weekly staff meeting invites reach this build's staff from the hub once the hub sends email; in-site calls need the shared LiveKit (almash `docs/handoff/GO_LIVE.md`, round 4).
