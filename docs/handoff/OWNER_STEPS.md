# CleanGuys: steps only the owner can do

One line each, the exact button. Nothing here was started: no account, DNS record or browser was touched in the build. Steps marked (browser) need your laptop or browser on.

1. Domain: confirm the site stays on cleanguys.ca. If its DNS is not on Cloudflare yet, at the registrar change the two nameservers to the pair Cloudflare shows (browser, 2 minutes).
2. Stripe: sign in to the CleanGuys Stripe account, then Developers > API keys > Create restricted key (write: Checkout Sessions, Payment Intents, Refunds, Customers, Products and Prices, Tax Rates, Webhook Endpoints) and paste it once when asked (browser).
3. Amazon SES: only if the Almash AWS key was not pasted before: IAM > Create access key, paste once; then SES > Request production access > Submit (browser).
4. Resend: API Keys > Create API key on the CleanGuys account, paste once (browser).
5. Google: sign in when asked so the OAuth client and Maps key can be made; add a card only if Google asks for billing (browser).
6. Search Console: after launch, CleanGuys Admin > Settings is where Connect Google Search Console will appear (R1 holds the tables; the button ships with the sync). One click (browser).
7. Google Business Profile: claim or create the CleanGuys profile as a service-area business and verify it (browser).
8. Hub: open the Almash hub, approve your own CleanGuys Admin membership if asked, set the break-glass password and its second step (browser).
9. Legal: have the privacy and terms drafts reviewed, then CleanGuys Admin > Settings > Terms and privacy > Approve (two clicks).
10. Settings to fill in Admin > Settings: Legal name, Mailing address (marketing email waits for it), Crew base latitude and longitude (place pages need them), IndexNow key (after launch).
11. Confirm or correct the unverified claims listed in `docs/knowledge-base.md` ("Flags for the owner"): properties served, crews available, insurance wording, named commercial clients, and whether real reviews should be synced.
12. Apple Developer and Google Play (R2b, once for every Almash business): enrol Almash Corp, then approve the CleanGuys app records when they are ready (browser).

Server steps Claude does once the server and GitHub are connected (no click from you): database `cleanguys` and roles, slim Auth/REST/Storage, env file, Caddy site, tick timer from `infra/`, DNS records, Turnstile widget, SES identity, hub registration and service keys, blog import, data copy at cutover.
