# Owner requirements (CleanGuys): standing rules

Each item: ID (REQ-###), Status, Proof, Test, Asked, Owner (his words, or recorded wording), Rule, Done when. Add every new owner instruction here before work starts; commit messages name the REQ ids. Rules for every Almash business are also in almashdev/almash docs/owner/requirements.md. REQ ids added Dec 4, 2026 (the first 2 items existed without ids).

### REQ-001 Port the CarmaCars Nov 28 hotfixes
- Status: done on the rebuilt app (re-done Nov 28 on this code; open: the design kit guard waits for CarmaCars)
- Proof: see the checklist below, each item with its file and line
- Test: src/lib/portal-hotfixes.test.ts, src/lib/sitemap-guard.test.ts (npm test, 247 pass); database suite 839 assertions pass
- Asked: Nov 28 14:01
- Owner: "Apply every single one of these changes to the Almash builds as well, and make sure you haven't left any changes hanging."
- Source: carmacars/carmacars, commits on origin/r50-hotfix2 since 2026-11-28T00:00 Toronto and branch origin/hotfix-design (REQ-139 to REQ-164 in its docs/owner/requirements.md). The CarmaCars repo is read-only here. Owner, Nov 28 18:52: "For the Almash builds, just copy the relevant code. Don't build from scratch." So copy each item's CarmaCars code (and its tests) and adapt only what must differ here: names, branding, the business's words and data. No CarmaCars name or car wording stays in anything a user sees.
- Checklist (each: CarmaCars commit, what, why):
  - [~] 411ae7e7 settings cache: STRUCK. app.setting() reads the table directly (db/migrations/0007_settings.sql:17); no cached settings row, no program_settings columns.
  - [x] 411ae7e7 mask SQL values in logs. Proof: scripts/mask-sql-errors.sed, scripts/test-db.sh:10 (the only script that prints psql errors in CI). Test: src/lib/portal-hotfixes.test.ts 'sql errors in deploy and CI logs'; the database suite ran through the masked runner (839 assertions passed).
  - [~] ddfd7354 raise_task: STRUCK. No app.raise_task in db/migrations (grep); the open-row indexes (job_offer_one_open, heal_incident_open_uq, cleanguys_time_entries_open) already stop duplicates.
  - [x] ddfd7354 live refresh on an error panel. Proof: src/features/staff/Live.tsx:16 (no refresh while [data-testid="error-panel"] is shown), src/app/error.tsx:20 (the panel carries it). Test: GAP (a client effect; src/lib/client-error covers the reload rule only).
  - [~] ddfd7354 deploy SES line: STRUCK. Deploy is the Almash server's forced command (.github/workflows/ci.yml); its script lives in the platform repo. Goes to the platform repo list.
  - [x] ee7f4cfc sitemap fails with a reason. Proof: src/lib/sitemap-guard.ts, src/app/sitemap.xml/route.ts:4,9 and src/app/wl/sitemap.xml/route.ts:3,7 (503, Retry-After, x-cleanguys-reason, logged). Test: src/lib/sitemap-guard.test.ts. No hub queries to trim.
  - [x] b7ac4b3f phone tiles 3 a row. Proof: src/features/staff/ui.tsx:25 (TILE_GRID, three a row under 640 px), used by src/app/staff/page.tsx and src/app/admin/page.tsx. Test: src/lib/portal-hotfixes.test.ts 'Today tiles'. Account menu part STRUCK: the staff bar shows every page as a link and a visible Sign out (src/features/staff/Shell.tsx:42-56).
  - [~] 14892176 top bar direct buttons: STRUCK. The rebuilt staff bar has no Alerts or Account icons hiding pages; every page is an always-visible link in a wrapping row (src/features/staff/Shell.tsx:42-48). The old site's admin-top is gone with the old site.
  - [ ] 2ed6b22f design kit guard: OPEN, waiting. Only on CarmaCars origin/hotfix-design (git branch -r --contains, Nov 28), not on r50-hotfix2; port when it merges.
  - [x] 7d669f9e and 088cdae2 usage notices and Cloudflare wording: no usage banners or digests here. Wording check: no Worker, Cloudflare Email or Resend-limit text in src, emails, scripts, infra or .github. Test: GAP (YAGNI).
  - [x] 34c6e64d pg_temp last. Proof: db/tests/30_definer_search_path.sql:4 (every definer function in app and public, names failures). Test: that assertion, 2 passed in the full database run (839 assertions, 0 failed).
  - [~] 86471cf3 academy quiz: STRUCK. src/app/staff/academy/[slug]/page.tsx and src/app/admin/academy have no per-question no-AI note and no 'tries left' text (grep).
  - [x] 40f1160f process: hotfixes, no new release number. Proof: CLAUDE.md:21 (rule 11). Test: not testable, a written rule.
- Not applicable here: insurer rentals, referral credits, partner e-sign, car or field-shift items, WhatsApp group names, ads facts, CarmaCars-only branding.
- Done when: every box above is ticked with a Proof (file and line) and a Test, or struck out with a one-line reason, the change is on the default branch, and CarmaCars items that were still pending (kit guard, usage notices) are re-checked against CarmaCars once they ship.

### REQ-002 One infrastructure like CarmaCars; OpenClaw removed (platform REQ-019, REQ-020)
- Status: in progress
- Asked: Nov 28 19:33, 19:39
- Owner: "I won't be using vercel. I'm switching to the same infra as carmacars. Cloudflare and ovh and amazon ses and resend and quo and whatever else I'm forgetting. No supabase or vercel" / "Openclaw is no longer being used." / "Get everything live and get me to the final clicks for everything"
- Rule: this app runs on the Almash OVH server through the platform's deploy-brand workflow (almashdev/almash docs/server/GO-LIVE.md). The Nov 28 port checklist above applies to this code (the rebuilt app), not the old site that was on main.
- Asked (added, recorded Dec 4 from the chat audit): Nov 12 to Nov 14
- Owner (Dec 4 audit): "Don’t use vercel anymore. Switch to the same set up as carmacars." / "Idk vercel, we’re using the same infrastructure as carmacars remember" / "Ur gonna need to do that as well as do all the switches from vercel to cloudflare" / "I was sharing one backend for all of my websites previously ... I own all those businesses with no other business partners, so they can kind of have some commingling."
- Added Rule (Dec 4 audit): Infrastructure: OVH server, Cloudflare DNS, SES, Quo; no Vercel. All brands deploy to the Almash OVH server (one server, a database per business), with DNS on Cloudflare, email on Amazon SES and phones on Quo. No Vercel projects or deploys; every domain's DNS moves from Vercel to Cloudflare, done by Claude in the Almash Chrome.
- Done when: the app answers from the Almash server through Cloudflare, and the port checklist is done on this code.

## Added Dec 4, 2026 (handoff to the Claude Code project)
- Added Done when (Dec 4 audit): no repo has a Vercel deploy hook; every domain's records point at the OVH server in Cloudflare.

### REQ-003 Every CarmaCars upgrade and fix is ported here by copying the code
- Status: in progress
- Proof: docs/almash-port (ledger); the Nov 28 port is the item above
- Test: GAP
- Asked: Nov 20 10:52, Nov 26, Nov 28 18:52
- Owner: "all of this gets done across ALL businesses" / "For the Almash builds, just copy the relevant code. Don't build from scratch."
- Rule: Every CarmaCars upgrade and fix (releases and hotfixes) is ported to CleanGuys by copying the CarmaCars code and its tests, changing only names, branding, words and data. Only the parts that fit CleanGuys (see the brand port map, platform repo almashdev/almash REQ-002). No CarmaCars name, data or car wording reaches a user here. The porting work is done, not only written up.
- Asked (added, recorded Dec 4 from the chat audit): Nov 12 and Nov 13
- Owner (Dec 4 audit): "I want you to use what you built with Karma Cars to make everything better and to implement all the cool features that we've done with Karma Cars that are relevant to each business, and not just copy Karma Cars" / "Signals, leads. Just the building and layout of different pages. Usability. Speed. Security. The structure with the server and stuff. And way more." / "Yes, using the code from carmacars is 100% okay." / "It should include all of the processes from start to finish that we have implemented with karmacars.ca, such as the emails, SEO, Search Console, server, sign-ins, notifications, reviews, portals ... the self-healing stuff, the lead stuff, the games. The phone number stuff for salespeople. The integration with the phone software."
- Added Rule (Dec 4 audit): Port CarmaCars features into every build, adapted, by copying code. Each build gets every relevant CarmaCars feature, copied from the CarmaCars code and adapted to the business (not a car rental clone). "Games" means public prize games for leads, not staff games. Keep a feature catalog per business.
- Done when: the latest CarmaCars release and every hotfix since have a ledger line in docs/almash-port, each built here with its tests or struck with a one-line reason.
- Added Done when (Dec 4 audit): each repo has a catalog with each CarmaCars feature marked ported or not relevant, and the ported ones pass tests.

### REQ-004 SEO pages built from the CarmaCars SEO spec as the template
- Status: not started
- Proof: docs/handoff/SEO_PAGES.md (plan before Nov 30; to be redone against the template)
- Test: GAP
- Asked: Nov 30 (after the usage reset); earlier: "billions" of pages for every Almash site
- Owner: (recorded wording, Nov 30) give every Almash business its own SEO page multipliers and per-page information, as thorough as the CarmaCars spec, using it as the base template; figure out the relevant multipliers and info for each business
- Rule: CleanGuys gets programmatic SEO pages with its own multipliers (service x property type x industry x modifier x place (GTA first), plus cost and comparison pages) and per-page data sections as deep as the CarmaCars vehicle page spec: every service and synonym, every place in the enabled regions, real cited data only, charts and icons, a human-written paragraph on why each section matters, every offering of the business on every page, the design kit look. Bloat pages outside the market are not built. The exact number of pages to submit is reported before submission. SEO, AEO and GEO (FAQ blocks, llms.txt, schema) on every page.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13, Nov 15 and Nov 30
- Owner (Dec 4 audit): "Make sure the SEO is really good across all of the Almash websites, even the almash one itself." / "Make a fuck ton of seo pages for each Almash page, like billions" / "make sure every single seo page and every notification is setup for all of the other pages" / "make sure every single Almash build has a relevant multiplier for the SEO pages for all sorts of different features and information built in for each build. ... Use what I gave you as a base template and add in as many multipliers just the same way that I did but for each other business."
- Added Rule (Dec 4 audit): SEO: very thorough pages and multipliers per business. Each business gets the CarmaCars SEO system (multipliers, page sections as thorough as the CarmaCars vehicle page spec, sitemaps, Search Console) and the full notification set.
- Done when: docs/handoff/SEO_PAGES.md lists the multipliers and sections mapped to the CarmaCars template, the pages are live and indexable with real data, the sitemaps are submitted in Search Console, and the exact page count was reported to the owner.
- Added Done when (Dec 4 audit): each repo lists its multipliers and page sections, pages exist, and a notification registry exists.

### REQ-005 An app launched on the App Store and Google Play, ranking high
- Status: not started
- Proof: apps/ (store shell, if present); docs/apps
- Test: GAP
- Asked: Nov 13, Nov 28 21:33, Dec 4
- Owner: "Don't forget that we want to launch apps for everything." (Nov 28) / "make sure we rank high on the app store when we launch." / "Yeah, you're supposed to launch that ... And you're supposed to be launching it for each Almash business." (Dec 4)
- Rule: CleanGuys ships a real iOS and Android app (copied from the CarmaCars store app, not written from scratch, not a bare web wrapper), published under Almash Corp as seller (owner Nov 29: "for Almash builds it's Almash"), with a full store listing (keywords, screenshots, review plan) built to rank high at launch. Push, deep links, camera and account deletion included.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13
- Owner (Dec 4 audit): "Also all are going to be apps"
- Added Rule (Dec 4 audit): Every build is also an app. Each business ships an app as well as a website.
- Done when: the CleanGuys app is live on the App Store and Google Play with a full listing and opens every portal of the business.
- Added Done when (Dec 4 audit): each repo has an app build.

### REQ-006 Live, with every part of the setup working
- Status: in progress
- Proof: docs/handoff/GO_LIVE.md, docs/handoff/OWNER_STEPS.md
- Test: GAP
- Asked: Nov 24, Nov 28 19:39, Nov 30, Dec 1
- Owner: "Get everything live and get me to the final clicks for everything" (Nov 28) / "Work as fast as possible ... all Almash builds live and functional" (Nov 24)
- Rule: CleanGuys is live with the full Almash setup checklist (queue doc section 8): domain on Cloudflare (WAF, caching, crawler settings); the Almash server with CI, deploy and backups; subdomains; own database from migrations in GitHub; the server's own AI for chat and auto-replies (Gemini only for image generation); Google Workspace mailbox and aliases; Amazon SES with DKIM, SPF and DMARC (Resend for marketing only); the shared Almash Quo line through the hub; the payment provider; Google Search Console and Bing; analytics with bot filtering and the visitor map. Every owner step is taken to his last click in the Almash Chrome profile.
- Asked (added, recorded Dec 4 from the chat audit): Nov 30
- Owner (Dec 4 audit): "There's a lot you have to do for the Almash builds once they go live ... like Google Search Console setup and doing the QUO setup and the Amazon SES. And Cloudflare and the server. And the Google Workspace emails. And the aliases. And if Supabase is needed, then that too. And Gemini, if that's necessary. And putting an AI into the server for Almash. And the subdomain stuff. And the payment processor."
- Added Rule (Dec 4 audit): Setup checklist when each build goes live. Each build has a go-live checklist covering every item named, done by Claude up to the owner's final clicks.
- Asked (added, recorded Dec 4 from the chat audit): Dec 1
- Owner (Dec 4 audit): "bring every single Almash build live. and every component of them too. All integrations, all connections, and full tests."
- Added Rule (Dec 4 audit): Bring every Almash build live, fully tested. After the CarmaCars work (owner, Nov 29: "do carmacars for now and then we'll do almash builds later once theyre live"), every build goes live with all integrations and full tests.
- Done when: the site answers from the Almash server through Cloudflare, every checklist item is checked live, full tests pass, and the laptop list shows only the final clicks.
- Added Done when (Dec 4 audit): each repo's checklist is complete with proof per item.
- Added Done when (Dec 4 audit): each site is live and its full test suite passes.

### REQ-007 Own branding everywhere; the owner's name never public
- Status: in progress
- Proof: email theme in emails/ (if present); public repo hygiene in CLAUDE.md
- Test: GAP
- Asked: Nov 20, Nov 29 04:11
- Owner: "It shouldn't be anywhere public at all. That's unacceptable." (owner name, Nov 29) / every email for a business is written in that business's own branding
- Rule: Every page and every email (transactional, marketing, staff, partner, hiring) is in CleanGuys's own branding, logo shown cleanly on every device (BIMI, Apple Branded Mail). The owner's name appears on no public page, structured data, sitemap, PDF or public repo.
- Done when: a check fails the build when the owner's name reaches a public page, and every email template renders in this brand's theme only.

### REQ-008 Shared staff tools from CarmaCars: central inbox, hottest leads first, PDF signing, tips, call helper
- Status: not started
- Proof: none yet
- Test: GAP
- Asked: Nov 15, Nov 24, Nov 30, Dec 1
- Owner: "Same inbox in every Almash build." (Dec 1) / leads hottest first, "Same for every Almash build." (Nov 30) / PDF filler and signing, "Same tool in every Almash build." (Nov 30) / tips "on CarmaCars and across all Almash builds" (Nov 15)
- Rule: CleanGuys gets, copied from CarmaCars: one central inbox per staff portal for every channel (DMs, comments, email, texts, live chat, calls, voicemail), filtered by role; leads sorted by a heat score with the reason shown; the PDF filler that finds fields and collects e-signatures with a certificate; tips; the call helper pop-up with scripts, notes and signals; lead-capture prize games; townhall and interviews inside the site.
- Done when: each tool works in this build for a test person in every staff role it applies to.

### REQ-009 Growth: Growth operator role, backlinks, ChatGPT profile, social content calendar, holiday promos
- Status: not started
- Proof: none yet
- Test: GAP
- Asked: Nov 18, Nov 20, Nov 29, Nov 30, Dec 2
- Owner: "This will have to get done across all businesses." (backlinks, Nov 30) / Growth operator: "Roll it out to every Almash business" (Nov 30) / "an auto-generated CONTENT CALENDAR per business, approved by staff before anything goes live" (Nov 20)
- Rule: CleanGuys gets a Growth operator portal (marketing, ads, SEO, backlinks, promos, campaigns, reviews), a repeatable backlink and listings tracker, a claimed ChatGPT business profile checked weekly, a monthly social content calendar per channel that staff approve before anything posts, and promos scheduled ahead of every holiday and event.
- Asked (added, recorded Dec 4 from the chat audit): Nov 16, Nov 17 and Nov 19
- Owner (Dec 4 audit): "Are all of the businesses, including Karma Cars, generating social media content automatically?" / "Connect all brands to Instagram and TikTok and WhatsApp and Facebook directly" / "Every page is auto generating social content in video, photo, and carousel formats with captions and auto replies and music and everything right?"
- Added Rule (Dec 4 audit): Social content and direct social connections for every brand. Each brand connects to its Instagram, TikTok, WhatsApp and Facebook and auto-generates video, photo and carousel posts with captions, music and auto replies (follow the CarmaCars REQ-615 strategy rules).
- Asked (added, recorded Dec 4 from the chat audit): Dec 2
- Owner (Dec 4 audit): "Make sure that ChatGPT business profile is checked on a regular basis for each business and set up for each business."
- Added Rule (Dec 4 audit): ChatGPT business profile per business, checked regularly. Each business has a ChatGPT business profile that is set up and checked on a regular basis.
- Done when: the role, the tracker, the profile and the calendar exist and are in use.
- Added Done when (Dec 4 audit): each brand has the four connections live and a scheduled job proving posts in three formats.
- Added Done when (Dec 4 audit): each business has a profile and a weekly check log.

### REQ-010 Investor portal and self-healing site
- Status: not started
- Proof: none yet
- Test: GAP
- Asked: Nov 24, Nov 25
- Owner: every business's investor portal holds its business plan, financial forecast, investor pitch deck, feature decks and a what's new feed (Nov 24) / the site heals itself from a database of fixes, not Claude on a schedule (Nov 25)
- Rule: CleanGuys has an investor portal with its plan, forecast, deck, feature decks and updates feed, and the CarmaCars self-heal (fix database matched to site health, errors and Search Console) is ported.
- Done when: the investor portal shows each document and the self-heal applies a known fix in a test.

### REQ-011 The shared Almash phone line
- Status: in progress
- Proof: the hub owns Quo (almashdev/almash)
- Test: GAP
- Asked: Nov 20, Oct 21
- Owner: all Almash businesses except TokenRocket share one line; the greeting is just the staff member's name; no call recording notice
- Rule: Calls and texts go through the one shared Almash Quo line owned by the hub. Callers are routed by which business's customer database they are in; staff greet with their own name only; no recording notice; this app never holds a Quo key and sends texts through the hub.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13 and Nov 15
- Owner (Dec 4 audit): "all of my other businesses share one phone number though." / "It's a smart idea to route customers by which database they exist in." / "I don't want a separate personal number for each rep. I never wanted that." / "Don't put this call may be recorded on those calls, because those calls will be through quo" / "[the Quo number] is the correct phone number for quo and for all Almash businesses (except TokenRocket)"
- Added Rule (Dec 4 audit): One shared phone number; no per-rep number; no recording notice. All Almash businesses except TokenRocket share the one Quo line; calls and texts are routed by which business's records hold the caller; no personal number per rep; no "call may be recorded" notice.
- Done when: a call and a text from a test customer of this business reach its pop-up and inbox through the hub.
- Added Done when (Dec 4 audit): the shared number is set in each repo except TokenRocket; a known customer's call routes to the right business.

### REQ-012 Card processor: Stripe and Helcim are out
- Status: not started
- Proof: none yet
- Test: GAP
- Asked: Nov 24, Nov 29
- Owner: all payments go through one processor, nothing on Stripe (Nov 24, after Stripe closed the CarmaCars account); Helcim declined (Nov 25)
- Rule: CleanGuys takes cards through the processor chosen for the Almash businesses (still to be chosen; CarmaCars chose Airwallex). Until then the payment adapter stays behind a switch with a test mode; no new Stripe account.
- Asked (added, recorded Dec 4 from the chat audit): Dec 4 10:10
- Owner (Dec 4 audit): "Almash will use its own airwallex account"
- Added Rule (Dec 4 audit): Almash uses its own Airwallex account. The Almash businesses take card payments through their own Airwallex account, separate from the CarmaCars account (TokenRocket stays on crypto wallets).
- Done when: payments run through the chosen provider in production, with webhooks, refunds and tests.
- Added Done when (Dec 4 audit): each Almash build that takes cards is set up with the Almash Airwallex account and no CarmaCars keys.

### REQ-013 The master spec and this file hold everything; nothing lives only in chat
- Status: in progress
- Proof: docs/owner/master-spec.md, this file
- Test: GAP
- Asked: Nov 27, Dec 2
- Owner: "Nothing lives only in chat." / "Every instruction from this chat written into each repo's docs/owner/requirements.md ... committed and pushed." (Dec 2)
- Rule: Every new owner instruction for this business is added here (his words, date, Done when) before work starts, and docs/owner/master-spec.md is kept current.
- Asked (added, recorded Dec 4 from the chat audit): Dec 2
- Owner (Dec 4 audit): "I need an extremely, like, super thorough document, like a master spec doc about each business to be sent to it for reference as to memory."
- Added Rule (Dec 4 audit): A master spec per business. Each business has an extremely thorough master spec document, kept as its reference memory.
- Done when: every owner instruction about this business has a REQ here.
- Added Done when (Dec 4 audit): each business has a master spec in the shared Claude Code project.

### REQ-014 Subcontractors do every job and can get a white-label site
- Status: in progress
- Proof: R3.1 (migrations 0037 to 0041)
- Test: GAP
- Asked: Nov 15
- Owner: CleanGuys does no cleaning in house: subcontractor companies fulfil its jobs, and subcontractors should be able to get a white-labelled version of the CleanGuys site; partner sites get a free <name>.cleanguys.ca subdomain and can pay monthly for their own custom domain
- Rule: Every job goes to a subcontractor company through the subcontractor portal. Subcontractors get supplier logins and a white-label site on a free subdomain, with a paid monthly custom domain.
- Asked (added, recorded Dec 4 from the chat audit): Nov 15
- Owner (Dec 4 audit): "cleanguys uses other companies aka subcontractors to fulfil jobs ... I want subcontractors and print shops to be able to get a white labeled version of those sites." / "Partner sites get example.cleanguys.ca and can pay monthly to have their own custom domain"
- Added Rule (Dec 4 audit): Subcontractor model with white-label sites. CleanGuys does no jobs in house; subcontractors do. Each subcontractor gets a white-label site at name.cleanguys.ca, with a paid monthly custom domain.
- Done when: a test subcontractor runs a job and a white-label site on its subdomain, and a custom domain turns on only while paid.
- Added Done when (Dec 4 audit): a subcontractor site works on a subdomain and the custom domain upgrade bills monthly.

### REQ-015 Guide, academy and investor deck per business
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 14 (recorded Dec 4 from the chat audit)
- Owner: "Make an academy and guide and investor deck for each of those businesses"
- Rule: Every business has its own guide, academy and investor deck, kept accurate per release.
- Done when: each repo has all three and a check that every guide button exists.

### REQ-016 Mobile text fits; What's new and Report a bug on every build
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 14 (recorded Dec 4 from the chat audit)
- Owner: "on mobile, there’s a bunch of things that don’t show up properly, like the what’s new and report a bug thing. The text is just going off on the sides. Make sure to implement all of these for all the Elmash builds."
- Rule: Each build has the What's new and Report a bug features, with no text off the screen on phones.
- Done when: an e2e test at 360 px shows both with no overflow on each build.

### REQ-017 Accounting on the sites, no Xero
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 16 (recorded Dec 4 from the chat audit)
- Owner: "Fuck xero, do the accounting locally on the sites."
- Rule: No Xero or QuickBooks link; each site keeps its own books.
- Done when: no Xero code in any repo; each site has a books page.

### REQ-018 AI agents per VA role, supervised
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 30 (recorded Dec 4 from the chat audit)
- Owner: "they should exist for every business. But for the Almash businesses, they can probably be shared, or they could be supervised by a Almash master agent maybe, or something."
- Rule: After the builds, VA-role agents exist for the Almash businesses, shared or under an Almash master agent, supervised by an Admin or a full-time VA.
- Done when: the setup is chosen with the owner and a test escalation is handled.

### REQ-019 Shared Almash admin and staff portal
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 12 (recorded Dec 4 from the chat audit)
- Owner: "there was a shared admin portal and staff portal for Almash to use across all of my businesses. And it actually worked. So each of the businesses will have its own admin and staff access, but Almash will have one for all of them combined all together."
- Rule: Each business has its own Admin and staff access; Almash has one combined portal over all of them. PiggyBank stays separate; Zillions, CleanGuys, AdRunners, TokenRocket, Ajar and Boook sit together under Almash.
- Done when: an Almash admin sees every grouped business from one portal; PiggyBank is separate.

### REQ-020 Rewards, photo editor and other CarmaCars changes go to every site
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 15 (recorded Dec 4 from the chat audit)
- Owner: "make sure these changes go across all of the websites too and all of those sites are ready to deploy" / "And did you build this photo editing stuff for all of the websites as well?"
- Rule: Rewards (tiers, birthday and holiday discounts) and the photo editor are ported to every site that sells to the public or shows products; every site stays deploy-ready.
- Done when: each repo has them and passes its checks.

### REQ-021 Read each brand's earlier build before rebuilding
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 15 (recorded Dec 4 from the chat audit)
- Owner: "for zillions and clean guys and buyback program and ad runners and book you looked at the previous things that were built before building and Token Rocket. Like you looked at the GitHub stuff, right?"
- Rule: Before rebuilding a brand, read its earlier GitHub build and keep its features.
- Done when: each repo has an inventory of old features, each marked kept or dropped.

### REQ-022 Ads and marketplace listings for contractors and customers
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 17 (recorded Dec 4 from the chat audit)
- Owner: "Cleanguys and zillions need ads and marketplace listings for finding contractors for each of their services as well as for finding customers for each of their services."
- Rule: Each CleanGuys service has ads and marketplace listings for finding contractors and for finding customers.
- Done when: each service has supply and demand listing sets ready to post.
