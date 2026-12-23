# CleanGuys master spec

What CleanGuys is, what it sells, pricing and fees, roles and portals, workflows, integrations and accounts, the owner's rules, what is done, what is open and known bugs. Written Dec 4, 2026 (sections 8 to 10 updated Dec 23) for the move to the Claude Code project (one project for all businesses, one repo each).

How to use it: this file summarises. The rules with the owner's words, dates and Done when lines are in `docs/owner/requirements.md` (REQ ids below). Build detail: `CLAUDE.md`, `docs/handoff/` (BUILD_PLAN, OPEN_QUESTIONS, SEO_PAGES, GO_LIVE, OWNER_STEPS), the knowledge base and `docs/releases/`. Rules for every Almash business: almashdev/almash `docs/owner/requirements.md` and its master spec. Never write account, card or ID numbers, keys or personal details here.

## 1. What it is

Exterior property maintenance for homes and businesses in the Greater Toronto Area: window and gutter cleaning, pressure washing, driveway sealing, landscaping, snow removal, junk removal, leaf and spring cleanup. CleanGuys does no work in house: subcontractor companies fulfil every job. Established on Google Business Profile and HomeStars with commercial clients. Domain: cleanguys.ca.

## 2. Offerings

- Exterior maintenance services, residential and commercial, seasonal contracts
- Subcontractor portal for the companies that do the jobs
- White-label partner sites for subcontractors: free <name>.cleanguys.ca subdomain, paid monthly custom domain

## 3. Pricing and fees

Every price and fee is a setting an Admin can change, never a constant in code. Values marked OPEN_QUESTIONS are working defaults the owner has not confirmed.

- Quote only, with a "from" price per service when the setting is filled (OPEN_QUESTIONS 3)
- No deposit for residential jobs below a threshold, 25% deposit above it, saved card for recurring clients (OPEN_QUESTIONS 5)
- Subcontractor payouts with ratings and flags; CleanGuys keeps its own books (no outside accounting software)

## 4. Roles and portals

| Role | Does |
|---|---|
| Admin | Everything |
| Sales | Quote requests, quotes, leads |
| Dispatch | Scheduling, crew day |
| Finance | Payments, payouts, books |
| Crew / subcontractor | Offers, job day, before and after photos, payouts |
| Client | Quotes, jobs, payments |

Staff sign in through the Almash hub (single sign-on). Every Admin upgrade also goes to each relevant staff portal. Hiring pages feed the central Almash careers page.

## 5. Workflows

- Quote request > quote > accepted > scheduled > subcontractor job with before and after photos > paid > review
- Subcontractor: apply > onboard > receive job offers > job day > payout

## 6. Integrations and accounts

| Service | Use |
|---|---|
| Almash OVH server | App container behind Caddy, Postgres from migrations, storage, scheduler |
| Cloudflare | DNS, proxy, WAF, Turnstile |
| GitHub | Source of truth for code and database; CI |
| Amazon SES | All transactional and staff email; Resend for marketing only |
| Phone | the shared Almash Quo line through the hub |
| Payments | Processor still to be chosen; Stripe and Helcim are out |
| Google | Workspace mailbox and aliases, Search Console |
| Server AI | Live chat and auto-replies; Gemini only for image generation |
| App stores | Almash Corp Apple and Google developer accounts |
| Almash hub | Single sign-on, shared phone line, lead inbox, internal API `/internal/v1` |

## 7. The owner's rules (summary; full wording in the REQs)

- REQ-001 Port the CarmaCars Nov 28 hotfixes (done on the rebuilt app; design kit guard open)
- REQ-002 One infrastructure like CarmaCars; OpenClaw removed (in progress)
- REQ-003 Every CarmaCars upgrade and fix is ported here by copying the code (in progress)
- REQ-004 SEO pages built from the CarmaCars SEO spec as the template (not started)
- REQ-005 An app launched on the App Store and Google Play, ranking high (not started)
- REQ-006 Live, with every part of the setup working (in progress)
- REQ-007 Own branding everywhere; the owner's name never public (in progress)
- REQ-008 Shared staff tools from CarmaCars: central inbox, hottest leads first, PDF signing, tips, call helper (not started)
- REQ-009 Growth: Growth operator role, backlinks, ChatGPT profile, social content calendar, holiday promos (not started)
- REQ-010 Investor portal and self-healing site (not started)
- REQ-011 The shared Almash phone line (in progress)
- REQ-012 Card processor: Stripe and Helcim are out (not started)
- REQ-013 The master spec and this file hold everything; nothing lives only in chat (in progress)
- REQ-014 Subcontractors do every job and can get a white-label site (in progress)

Also from the shared working rules (CLAUDE.md): output is final; answer, next steps, validation, edge cases; one combined CI run per release; fixes to a live site ship as hotfixes; push finished work without asking; plain short English, no em dashes; never guess a value.

## 8. What is done (Dec 23, 2026)

Live on cleanguys.ca on the Almash server (first deploy December 2026), every deploy checked live and rolled back on failure.

- Website, portals and phone app on one code base; database migrations up to 0095.
- Search pages on the shared visual board with real local data, sitemaps and share images.
- Lead dashboard, live chat in plain code, grouped alerts, spend guard on AI calls, growth tools (offers, first-call wins, email look).
- Leaf cleanup and spring cleanup have their own service pages.
- Phone app for iPhone and Android in apps/cleanguys-native; the store accounts and submission are owner steps.

Status of each instruction, with proof: `docs/owner/requirements.md`.

## 9. What is open

1. The privacy text waits for the owner's approval.
2. Payment processor still to be chosen (OPEN_QUESTIONS).
3. The app on the App Store and Google Play (owner accounts).
4. Open questions and their defaults: `docs/handoff/OPEN_QUESTIONS.md`.

## 10. Known bugs and gaps

- None known beyond section 9. New ones go to `docs/owner/requirements.md` the same day.
