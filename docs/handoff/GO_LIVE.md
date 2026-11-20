# CleanGuys go-live

What it takes to put cleanguys.ca live on the Almash server, in order. Only the clicks a person must make are listed as owner steps; everything else Claude does by API once the sign-in exists. Checked 2026-11-20 against branch `almash-rebuild` (schema 0051). Nothing has been deployed and no DNS record was changed.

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
| 9 | Apps (separate track) | D-U-N-S, Apple Developer and Google Play for the developer account, the Firebase project | Yes | Store apps and phone alerts |

Then Claude, with no further click: writes `/opt/almash/env/cleanguys.env` from the list below, creates the database `cleanguys` and its roles and runs migrations 0001 to 0051, starts the slim Auth, REST and Storage set at `api.cleanguys.ca`, registers `cleanguys` on the hub (role map, service keys, the shared line), installs the Caddy site and the minute timer from `infra/`, runs the CI `deploy` job from `main`, checks `/api/health` (schema 0051), runs the cutover, points DNS at the server, submits the sitemap and posts the update.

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

## Production build and smoke test on a fresh database

RESULTS_PLACEHOLDER
