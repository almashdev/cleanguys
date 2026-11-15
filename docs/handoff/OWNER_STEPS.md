# CleanGuys: steps only the owner can do

One line each, the exact button. Nothing here was started: no account, DNS record or browser was touched in the build. Steps marked (browser) need your laptop or browser on.

1. Domain: confirm the site stays on cleanguys.ca. If its DNS is not on Cloudflare yet, at the registrar change the two nameservers to the pair Cloudflare shows (browser, 2 minutes).
2. Stripe (R2 needs it for deposits, invoices and refunds): sign in to the CleanGuys Stripe account, then Developers > API keys > Create restricted key (write: Payment Intents, Refunds, Customers, Setup Intents, Checkout Sessions, Webhook Endpoints) and paste it once when asked, with the publishable key from the same page (browser). Claude then makes the webhook at `/api/webhooks/stripe` and stores its secret; the env names are `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYMENTS_PROVIDER=stripe`. Until then the pay pages say card payments are off and staff record e-transfers by hand.
3. Amazon SES: only if the Almash AWS key was not pasted before: IAM > Create access key, paste once; then SES > Request production access > Submit (browser).
4. Resend: API Keys > Create API key on the CleanGuys account, paste once (browser).
5. Google: sign in when asked so the OAuth client and Maps key can be made; add a card only if Google asks for billing (browser).
6. Search Console: after launch, CleanGuys Admin > Settings is where Connect Google Search Console will appear (R1 holds the tables; the button ships with the sync). One click (browser).
7. Google Business Profile: claim or create the CleanGuys profile as a service-area business and verify it (browser).
8. Hub: open the Almash hub, approve your own CleanGuys Admin membership if asked, set the break-glass password and its second step (browser).
9. Legal: have the privacy and terms drafts reviewed, then CleanGuys Admin > Settings > Terms and privacy > Approve (two clicks).
10. Settings to fill in Admin > Settings: Legal name, Mailing address (marketing email waits for it), Crew base latitude and longitude (place pages need them), IndexNow key (after launch).
11. Confirm or correct the unverified claims listed in `docs/knowledge-base.md` ("Flags for the owner"): properties served, crews available, insurance wording, named commercial clients, and whether real reviews should be synced.
12. Confirm the R2 money defaults (Admin > Settings, sections Quotes and Payments): HST 13 percent, quotes open 14 days with a reminder 3 days before, rush 25 percent, a 25 percent deposit on jobs from $500, Finance refund limit $250, invoices due in 14 days, cancellation free to 48 hours, 25 percent between 48 and 24 hours, 50 percent under 24 hours (taken from the deposit only), $75 an added hour, manual payments up to $5,000 for Finance. Change any value there; the terms (version 2) state the same tiers, so a change to the tiers needs a new terms version too.
13. Confirm the subcontractor defaults (Admin > Settings, section subcontractors): CleanGuys keeps 30 percent on its own jobs, payouts go 3 days after approval, Finance approve payouts up to $1,500. Change any value there.
14. Partner sites (subcontractors' own branded sites): buy one neutral domain with no CleanGuys name for free partner addresses and partner email (browser, 5 minutes); Claude then sets its DNS, the SES sender and the settings. Then in Admin > Partner sites set the minimum price for each service a partner may sell (a few minutes); until a service has a minimum it is not sold on partner sites. Confirm the 10 percent platform fee there too.
15. Apple Developer and Google Play (R2b, once for every Almash business): enrol Almash Corp, then approve the CleanGuys app records when they are ready (browser).

Texts: urgent client texts go through the hub's shared line; they wait (and drop after a day) until the hub text gateway is live, which is an Almash hub step, not a CleanGuys one.

Server steps Claude does once the server and GitHub are connected (no click from you): database `cleanguys` and roles, slim Auth/REST/Storage, env file, Caddy site, tick timer from `infra/`, DNS records, Turnstile widget, SES identity, hub registration and service keys, blog import, data copy at cutover.
