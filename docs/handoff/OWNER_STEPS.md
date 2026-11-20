# CleanGuys: steps only the owner can do

One line each, the exact button. Nothing here was started: no account, DNS record or browser was touched in the build. Steps marked (browser) need your laptop or browser on.

1. Domain: confirm the site stays on cleanguys.ca. If its DNS is not on Cloudflare yet, at the registrar change the two nameservers to the pair Cloudflare shows (browser, 2 minutes).
2. Stripe (R2 needs it for deposits, invoices and refunds): sign in to the CleanGuys Stripe account, then Developers > API keys > Create restricted key (write: Payment Intents, Refunds, Customers, Setup Intents, Checkout Sessions, Subscriptions, Webhook Endpoints) and paste it once when asked, with the publishable key from the same page (browser). Claude then makes the webhook at `/api/webhooks/stripe` (payment events and customer.subscription.created, updated and deleted) and stores its secret; the env names are `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYMENTS_PROVIDER=stripe`. Until then the pay pages say card payments are off and staff record e-transfers by hand.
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
14. Partner sites (subcontractors' own branded sites): nothing to buy. Every partner gets a free name.cleanguys.ca address, and Claude sets the wildcard DNS record (DNS only, no Cloudflare proxy) and the email identity. Then in Admin > Partner sites set the minimum price for each service a partner may sell (a few minutes); until a service has a minimum it is not sold on partner sites. Confirm the 10 percent platform fee there too, and the own-domain add-on: CA$15 a month with 7 days of grace after a failed payment (Admin > Settings, section partner sites; the default is mine, change it there). The own-domain payment uses the Stripe key of step 2, which also needs Subscriptions write.
15. Apple Developer and Google Play (R2b, once for every Almash business): enrol Almash Corp, then approve the CleanGuys app records when they are ready (browser).
16. Go-live order and every production value: `docs/handoff/GO_LIVE.md`. With step 2 (Stripe), also copy the publishable key once.
17. WhatsApp: paste the team group and the Sales group invite links in Admin > Settings, section staff (new staff cannot finish Work chats without them).
18. Listings: sign in once to the marketplaces you want listings on (Kijiji, Facebook, Nextdoor, Indeed). Staff post from Staff > Listings by hand (browser).
19. Confirm the fee defaults in Admin > Settings, section fees: no-show $75, lockout $50, 2 photos on a damage claim; and section staff: suspension after 5 days without the portal.

Texts: urgent client texts go through the hub's shared line; each is marked as fallen back to its email (and dropped after two hours, never sent late) until the hub text gateway is live, which is an Almash hub step, not a CleanGuys one.

Server steps Claude does once the server and GitHub are connected (no click from you): database `cleanguys` and roles, slim Auth/REST/Storage, env file, Caddy site, tick timer from `infra/`, DNS records, Turnstile widget, SES identity, hub registration and service keys, blog import, data copy at cutover.
