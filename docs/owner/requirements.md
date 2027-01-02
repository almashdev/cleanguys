# Owner requirements

### Port the CarmaCars Nov 28 hotfixes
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

### One infrastructure like CarmaCars; OpenClaw removed (platform REQ-019, REQ-020)
- Status: in progress
- Asked: Nov 28 19:33, 19:39
- Owner: "I won't be using vercel. I'm switching to the same infra as carmacars. Cloudflare and ovh and amazon ses and resend and quo and whatever else I'm forgetting. No supabase or vercel" / "Openclaw is no longer being used." / "Get everything live and get me to the final clicks for everything"
- Rule: this app runs on the Almash OVH server through the platform's deploy-brand workflow (almashdev/almash docs/server/GO-LIVE.md). The Nov 28 port checklist above applies to this code (the rebuilt app), not the old site that was on main.
- Done when: the app answers from the Almash server through Cloudflare, and the port checklist is done on this code.

### Map every notification and email, then add the missing ones (platform REQ-030, REQ-035)
- Status: in progress
- Proof: docs/notifications/registry.md (every email, who gets it, channel, wired or not, gaps against the CarmaCars standard)
- Test: GAP (a check that fails a build when a catalogued event has no registry entry comes with the build step)
- Asked: Dec 5 09:30 Toronto
- Owner: "Make sure all notifications and emails are mapped out for Almash businesses"
- Rule: every event has a registry entry (recipient, channel, template, wired in code). Each Verified gap is built with CleanGuys branding and sender; Candidate gaps are checked against the code first. Email goes through Amazon SES only.
- Done when: the registry has no Candidate left, every Verified gap is built with a test, and a check fails a build that adds an event with no registry entry.

### An agent for every staff role (platform REQ-050)
- Status: in progress
- Proof: docs/agents (agents.json, rules.md, one brief per role), db/migrations/0099_role_agents.sql, db/migrations/0137_agent_guards.sql (stricter rules for every tool, Dec 24), src/app/api/agent/route.ts, src/features/agents/AgentsPage.tsx (/staff/agents, /admin/agents), apps/cleanguys-native/src/screens/staff-ops/StaffAgents.tsx; the kit's agents module
- Test: db/tests/68_role_agents.sql (the kit's check of every tool, then one item finished end to end for each role), db/tests/69_agent_guards.sql (each limit, and each tool's normal path), tests/e2e/agents.spec.ts, `agents-sql.mjs --check` in CI
- Asked: Dec 24 2026
- Owner: "Make sure you build the agents for every single type of staff, for every single build"
- Rule: one agent for Admin, Sales, Dispatch and Finance (crews are subcontractors with their own portal). An agent is a staff account of its role with a fixed list of tools; it previews each change, never moves money, never changes access or settings, and hands the rest to a person as a To do. Admin's agent only previews. Every agent is off until an Admin switches it on, and works only while it has passed its academy.
- Done when: merged, deployed, the server runs the agents, and an Admin has switched each one on.

### Better home hero, games and animations (platform REQ-069)
- Status: in progress
- Proof: src/components/hero-section.tsx and wash-reveal.tsx (self-washing before/after), src/features/games (wipe-the-window, win sound, confetti, mute), packages/kit/src/fx
- Test: this repo's suite (unit, e2e, Lighthouse where it runs) and the phone and desktop screenshots in the project thread
- Asked: Dec 5 14:27
- Owner: "The hero's on each Almash brand can be more interesting and better laid out and the games can be better built and so can the animations"
- Rule: the home hero has this brand's own look and works on phone and desktop; games are original, smooth, with sound and a mute switch; animations use transform and opacity, never shift the layout and stop with prefers-reduced-motion and the Pause animations control (design kit and style guide). The prize is still drawn by the database.
- Done when: the hero, games and animations are on the default branch, checked on phone and desktop, with the suite green.

### SEO pages for every business to the extent of CarmaCars (almash REQ-068)
- Status: in progress
- Proof: gap matrix in the project files (seo/almash-brand-gap-matrix.md); work on branch claude/seo-pages-dec5
- Test: the brand's SEO audit (almash-seo-audit in CI) and a coverage test over its page list
- Asked: Dec 5 14:24
- Owner: "U haven't built all of the SEO pages for each business to the extent that we built them for CarmaCars, fix that"
- Rule: each brand gets every SEO page type CarmaCars has that fits its business, built from the brand's own real data and branding. No invented facts: a missing fact leaves its sentence out. Page text comes only from the server's own model. No Vercel, no Workers AI, no paid AI API.
- Done when: the gap matrix row shows every applicable page type built or an owner-input reason it is not, the audit and tests pass, and the PR is merged.

### Billions of SEO pages: the full grid for every neighbourhood (platform REQ-071)
- Status: built, waiting for deploy
- Proof: src/lib/seo/{grid,world}.ts, src/features/seo/{GridPage,VersusPage}.tsx, src/app/{get,versus,in}, /sitemap-grid.xml and /sitemaps/[file]; docs/owner/seo-plan.md section 11
- Test: src/lib/seo/grid.test.ts and the grid checks in tests/e2e/pages.spec.ts
- Asked: Dec 5 20:49 Toronto
- Owner: "How is it that few when I've told you that I want it for every single neighborhood? It doesn't make sense that it's that little. It should be like in the billions, if not trillions of pages." and "follow that same structure for a jar and for the other businesses as well."
- Rule: every service (and its everyday names), for each property type and use case, in every place of the shared world place set. Pages are built when asked, from the service catalogue, the service area table and the place set. Only a service, with or without a property type, in a place of the service area (a GTA municipality, or a neighbourhood whose nearest city is one) with a position and a population, plus service use-case pages and service pairs, is indexable and in the sitemaps (files of 50,000). Other places say coming soon and are noindex. No paid AI. Dec 22 2026: the sitemap listed these pages while each one said noindex (the page also waited for a crew date). Both now read one list, gridPlaces in src/lib/seo/grid.ts, and each page shows local figures (src/lib/seo/local.ts).
- Done when: the grid is live, the sitemap index is submitted in Search Console, and the real counts show in Staff, SEO.
- Not built, and why: season and surface as page dimensions (the catalogue holds no surface or season data, only a seasonal flag); the plan's other services (roof moss, deck staining, fence, siding, patio) because CleanGuys does not offer them; DIY against professional pages (no facts of ours to state).

### No business has more than 5 billion SEO pages (platform REQ-084)
- Status: done in code, deploy follows
- Proof: src/lib/seo/world.ts (the place selection), src/lib/seo/grid.test.ts (cap test)
- Test: grid.test.ts: the real place set with 50 terms and 10 services stays under 5B
- Asked: Dec 6 07:48 Toronto (50 billion), 07:54 (1 billion), 07:55 (strategically), 08:14 (5 billion, supersedes 1 billion)
- Owner: "We need to reduce the SEO pages significantly. I think anything over the 50 billion range is too much. So let's cut it back." Then: "there's no point in having more than 1 billion pages per business". Then: "when you're doing these cuts, do it strategically." Then (08:14): "I think 1 billion pages is too little. Let's keep it at 5 billion pages. And make sure that you're not just wasting all the data that we have collected by having all of these pages. Just merge data, and all of this should actually just result in more thorough SEO pages rather than deleting all of that data and having a ton of thin pages. Compiling all this stuff should result in mega thorough, mega long pages."
- Rule (5B): places are every country and every state or province (coming soon outside Canada), every Ontario city and every Ontario neighbourhood (about 5,800 places, about 3.9B with 50 terms and 10 services). Earlier rule: every service, everyday name, property type, modifier pair and use case stays (they are the searches: "fastest gutter cleaning in Oakville in spring"). Places become the ones a cleaner in Ontario can serve: Canada, its provinces, every Ontario city (370) and the Ontario neighbourhoods within 100 km of downtown Toronto (about 890), 1,273 in all. About 40 terms x 13,446 variants x 1,274 places = 0.69B (was 6.5B on the Canada-only set, 143B before). The core sitemap is unchanged (served places only), so no live address is lost.
- Done when: the real count in Admin, Search is under 5B, and it is deployed.

### Every removed page redirects once to its closest live page (platform REQ-101, CarmaCars REQ-858)
- Status: in progress
- Proof: src/lib/seo/retired.ts; redirect before notFound in src/features/seo/GridPage.tsx (/get), src/features/seo/VersusPage.tsx (/versus), src/app/in/[...slug]/page.tsx (/in); kit 0.32.1 removed-pages
- Test: src/lib/seo/retired.test.ts (a town outside Ontario goes to its province, a foreign town to its state or province, served and unknown slugs untouched, no chains)
- Asked: Dec 11 2026 (owner via the coordinator: "Make sure that's done every single time from now on")
- Owner: "Make sure that's done every single time from now on"
- Rule: a place the 5B cap cut (every place outside Ontario's cities and neighbourhoods, REQ-084) answers a permanent redirect (Next.js sends 308) to the same page on its nearest served place; a place with no served parent goes to Canada; redirected addresses are never in a sitemap (sitemaps list served places only); no chains. Any later cut ships with its redirect.
- Done when: merged, deployed, and a cut place URL on live answers a permanent redirect.

### Fresh pages for Google's January 2027 core update (platform REQ-110, CarmaCars REQ-1229)
- Status: in progress
- Proof: db/migrations/0091_content_freshness.sql (blog_post date trigger, stale reason, content_dates in gsc_sync_begin); src/app/staff/seo/page.tsx (rewriteReasonText); kit 0.44.2
- Test: db/tests/99_content_freshness.sql
- Asked: Dec 21 2026 (owner, via the coordinator: "Follow this everywhere", on a post about Google's January 2027 freshness update)
- Owner: "Follow this everywhere". A date is the day the facts changed, never a stamp; find old pages that still win clicks, fix what changed, answer the next question, then the date moves.
- Rule: a blog post's updated_at moves only when its title, excerpt or body changes. A post with 3 or more clicks in 28 days and no content change for 180 days is queued for a rewrite with reason stale.
- Done when: merged, deployed, and /staff/seo lists a stale post with the reason "Still clicked, content not changed for 180 days".

### A cookie jar guessing game (platform REQ-111, CarmaCars REQ-1250)
- Status: done
- Proof: db/migrations/0092_cookie_jar_game.sql (game_kinds_on, game_kinds setting), src/features/games/rules.ts and GamePopup.tsx; kit 0.45.1 games/Jar. Live since Dec 21 2026: production deploy and live overflow check passed
- Test: db/tests/15_games.sql, tests/e2e/games.spec.ts
- Asked: Dec 16 2026 (owner, relayed Dec 21)
- Owner: "Add in a game about guessing how many cookies are in the cookie jar, and add it to all Almash businesses as well."
- Rule: the jar is one of the discount games; the database still draws the prize; every play wins.
- Done when: deployed and the jar can show on the live site.


### A greeting on every holiday, with a small code and points (platform REQ-132)
- Status: in progress
- Proof: db/migrations/0170_holiday_greetings.sql, db/migrations/0178_text_stop.sql (a text STOP also stops marketing email), src/server/tick.ts (sendGreetings), src/emails/templates.ts (holiday_greeting), src/features/admin/Greetings.tsx; kit 0.85.0
- Test: db/tests/70_text_stop.sql, db/tests/34_client_rewards.sql (the code's cap, once a client, never two discounts, half of the day's sending limit kept for other mail, nothing without the address or with offer emails off), src/emails/templates.test.ts
- Asked: Dec 25 2026
- Owner: "Send an email blast on every holiday that says Merry Christmas or Happy New Year, stuff like that, and offers them a small discount, as well as points on their profile." Then: "Implement that across all businesses and for all holidays."
- Rule: on the day of each holiday a client who agreed to offers gets one greeting with a code: 5 percent off, at most $50, for 14 days, once a client, never added to another discount. A day of remembrance has the words only. Client rewards here are a tier read from paid jobs with no points on file, so no points are given or named. Off until an Admin fills the mailing address and turns on Send offer emails and the greetings.
- Done when: merged and deployed, an Admin sees the 25 holidays under Promo codes, Holiday greetings, and with all three switches on a client who agreed gets one greeting on the next holiday.

### What we send you: clients and crew companies choose (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0240_notice_choices.sql, src/features
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_notice_choices.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: money, agreements, bookings and sign-in always come.
- Done when: live, a client sets reminders to one email a day and the outbox obeys it.

### Evening and weekly digest for staff (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0241_staff_digests.sql, src/emails/templates.ts
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_staff_digests.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: staff only; each person can mute each one.
- Done when: live, a digest goes to each role that evening.

### A lead who left only a phone number is followed up by text (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0242_lead_texts.sql, src/server/tick.ts
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_lead_texts.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: off until an Admin turns it on; four texts at most, by day; stops on an answer or STOP.
- Done when: live, an Admin turns it on after one real number was tried.

### An Admin sees an account as its owner does (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0245_view_as.sql, src/server/view-as.ts
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_view_as.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: every write is refused by the database; it ends by itself; it is in the audit log.
- Done when: live, an Admin opens a client's account and the banner says whose it is.

### Phone numbers covered by role (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0246_contact_masking.sql, src/features/staff/Phone.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_contact_masking.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: the database covers them; a press that shows one is in the audit log.
- Done when: live, Finance sees a covered number until they press.

### Two accounts of one person become one (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0247_account_merge.sql, src/app/admin/merge/page.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_account_merge.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: an Admin reads a preview first; both addresses are told; it can be taken back.
- Done when: live, an Admin merges two accounts and either address signs in.

### Leads in waves, a claim that runs out, one person answers (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0250_lead_waves.sql, src/app/staff/leads/[id]/page.tsx
- Test: db/tests/99_sales_waves.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: off at first, only the answering hold is on.
- Done when: live, a second person is told who is answering.

### Call before the first email or quote (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0251_call_first.sql, src/app/staff/leads/[id]/page.tsx
- Test: db/tests/99_sales_call_first.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: off at first; a lead without a phone number is exempt; a reason to skip is kept.
- Done when: live, an Admin turns it on.

### Crew company finders (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0252_crew_finders.sql, src/app/staff/crew-leads/page.tsx
- Test: db/tests/99_sales_crew_finders.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: the fee is prepared by Finance and approved by an Admin.
- Done when: live, an Admin sets a fee and a finder hands over a company.

### Address suggestions (platform REQ-150)
- Status: done (Jan 2 2027: 1,906,583 addresses loaded; the live quote form suggests, seen on a phone and a computer width)
- Proof: db/migrations/0255_address_suggest.sql, src/features/forms/AddressInput.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_addresses.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: our own copy of open data; nothing typed goes to another service.
- Done when: live, the file is loaded and the quote form suggests.

### Calendar invites (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0256_calendar_invites.sql, src/lib/invites.ts
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_calendar_invites.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: one event for the life of a job.
- Done when: live, a booked job's email carries the invite.

### Calls by appointment (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0257_meetings.sql, src/app/call/[token]/page.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_meetings.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: off until call hours are set; the database refuses a double booking.
- Done when: live, an Admin sets hours and a lead books.

### Own pay for a crew company and a commission (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0260_supplier_terms.sql, src/app/staff/subcontractors/[id]/page.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_supplier_terms.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: a job already taken keeps its pay; no money moves by itself.
- Done when: live, a company with its own share gets an offer with that amount.

### Agreement texts changed on the site, and signed again (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0261_agreement_texts.sql, db/migrations/0262_agreement_again.sql, src/app/admin/agreements/page.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzza_agreement_texts.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: signed copies never change; no legal term is invented.
- Done when: live, an Admin publishes a version and a company signs it.

### Invitations to crew companies (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0263_supplier_outreach.sql, src/app/staff/supplier-prices/page.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzc_supplier_outreach.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: off; a person approves each message; the reason we may write is kept.
- Done when: live, an Admin turns it on and sends the first one.

### Invoices to anyone, billing for repeat clients (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0265_invoice_anyone.sql, db/migrations/0266_billing_schedule.sql, src/app/staff/invoices/page.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_invoice_anyone.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: a saved card is charged only with the client's yes and an Admin's switch.
- Done when: live, Finance writes an invoice and it is paid by its link.

### Monthly statements for crew companies (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0267_sub_statement.sql, src/app/staff/statements/page.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_sub_statement.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: Finance approves before a company sees it.
- Done when: live, the first month is approved.

### Receipts on expenses and money owed back (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0268_expense_receipt.sql, src/app/staff/expenses/page.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_expense_receipt.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: the sender never books their own; nothing is paid from here.
- Done when: live, a receipt is sent in the app and booked by Finance.

### Booking over a clash with a reason, steps put right (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0271_booked_anyway.sql, db/migrations/0272_step_fix.sql, src/app/staff/jobs/[id]/page.tsx
- Test: db/tests/99_ops_step_fix.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: the reason is kept; an undo never touches money that moved.
- Done when: live, Dispatch puts a step right.

### How long files are kept (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0273_files_kept.sql, src/app/admin/files/page.tsx
- Test: db/tests/99_ops_files_kept.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: deleting is off until an Admin turns it on for the count shown; files on hold stay.
- Done when: live, an Admin reads the list and decides.

### One inbox for staff, emails set aside, slow pages (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0236_one_inbox.sql, src/server/inbox.ts, src/app/staff/inbox/page.tsx, src/app/staff/leads/page.tsx, src/instrumentation.ts, apps/cleanguys-native/src/screens/staff-ops/StaffInbox.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_inbox.sql
- Asked: Jan 2 2027 (through the coordinator)
- Rule: a typed address never opens a client's record. Linking sends nothing. Finance reads and does not answer. Sign-in codes and bank mail are for an Admin only.
- Done when: live, a chat, a form and an email of one person are one conversation, and the answer goes out from there.

### Six gaps closed: paid twice, a problem during the job, new device, contact details, waiting people, chat name (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0230_gaps_jan1.sql (job_paid_over, job_running, sign_in_seen, contact_out_error, unanswered_list, chat_open, chat_mine, paid_over_keep_add, paid_over_keep_end, paid_over_sort), src/server/sign-in-device.ts, src/server/chat.ts, src/features/client/after/JobMore.tsx, src/app/staff/unanswered/page.tsx, apps/cleanguys-native/src/screens/client/JobMore.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzz_gaps_jan1.sql, src/server/chat-client.test.ts, src/emails/templates.test.ts
- Asked: Jan 1 2027 (through the coordinator)
- Rule: money that came in twice only makes a To do for Finance; nothing is sent by itself. The crew never gets the client's own words. A sign-in is never stopped by the check of the device. An empty setting refuses no words.
- Done when: live, a job paid twice shows one To do for Finance that closes when the money went back, and a client can report a problem from a job in progress.

### e-Transfers find the job they pay (platform REQ-150)
- Status: live Jan 2 2027 (schema 0274), waits for its first real use
- Proof: db/migrations/0224_etransfer_match.sql (bank_receipt, payment_fix, etransfer_declined), src/app/staff/payments/page.tsx, src/features/staff/BankBox.tsx, src/app/pay/[token]/page.tsx, apps/cleanguys-native/src/screens/staff/StaffPayments.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzz_etransfer_match.sql, src/emails/templates.test.ts, src/features/mobile/slices/staff.test.ts
- Asked: Jan 1 2027 (through the coordinator)
- Rule: a bank email is recorded by itself only when the amount, the person and the open balance are beyond doubt and an owner switched it on. Everything else waits for Finance. Nothing is deleted and no money is sent. A crew company's pay never changes because of a client's corrected payment; Finance sees it first.
- Done when: live, a bank email shows on Payments with the job it pays, and a payment taken back makes the job owe again.

### Book by service: pick a service, see the price, we show up (platform REQ-148, CarmaCars REQ-1515)
- Status: in progress
- Proof: db/migrations/0217_set_prices.sql (the first prices and what each covers), db/migrations/0212_by_category.sql (a rate with no spread is a set price; the request answers with a quote to approve; app.kinds; job_kind_watch), src/components/service-card.tsx, src/features/quote/QuoteFormClient.tsx, apps/cleanguys-native/src/screens/quote/QuoteSteps.tsx
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzz_by_category.sql, src/features/quote/quote.test.ts, tests/e2e/quote-details.spec.ts
- Asked: Dec 31 2026 (owner, 12:10 pm Toronto)
- Owner: "And also, we need a feature across all Almash builds and even Karma Cars to have a book or purchase by category." "For Clean Guys, it would just be like just window cleaning, and then we'll just show up." "These are all things that need to be built out like ASAP." Jan 1 2027, to the prices offered to the owner (outside windows from $149, gutters from $149, snow from $60 a visit; other services stay quoted): "Yes, use these prices".
- Rule: the set prices of 0217 are those, and the price always says what it covers. A service with a starting price and a spread of 0 has a set price. The client picks the service, answers its size questions, sees the price before giving any contact details, and goes straight to the page where they pick the day, sign and pay. The set price is the quote: staff do not touch it. A commercial site, a size without a percent, an address outside the area extra work written in the details, or a request without an email stays a normal request, and the site says the price is confirmed first. A service with no price at all opens one To do for an Admin.
- Done when: live, a service with a set price can be booked from the site and the app without a staff member, and one without says that we confirm the price first.

### The staff portal's first screen and lists (platform REQ-159)
- Status: in progress
- Proof: src/app/staff/page.tsx (Today head from the kit), src/app/globals.css (its colours), the staff lists as whole-row links
- Test: src/lib/portal-hotfixes.test.ts, tests/e2e/pages.spec.ts
- Asked: Jan 2 2027 (through the coordinator)
- Rule: shared parts come from the kit; this brand keeps its own name, colours and voice.
- Done when: live, each staff role opens on the Today screen on a phone and a computer.
