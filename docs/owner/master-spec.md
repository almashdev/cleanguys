# CleanGuys master spec

What CleanGuys is, what it sells, pricing and fees, roles and portals, workflows, integrations and accounts, the owner's rules, what is done, what is open and known bugs. Written Dec 4, 2026 for the move to the Claude Code project (one project for all businesses, one repo each).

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

## 8. What is done

R1 core, R2, R3.1, R3.2 and R4.1 (the CarmaCars release 48 port) are built and checked locally (docs/knowledge-base.md). R1 row count: 106 done, 54 partly, 193 not yet of 353. The Nov 28 hotfixes are ported on main. Not deployed.

Done REQs: none fully done with a test yet.

## 9. What is open, in order

1. Go live on the server with every setup item working (the "Live" REQ above); owner clicks taken to the last step.
2. Port the CarmaCars releases and hotfixes since Nov 28 by copying the code.
3. SEO pages rebuilt against the CarmaCars template, with the exact page count first.
4. The app on the App Store and Google Play.
5. Shared staff tools, growth and investor items.
6. Open questions and their defaults: `docs/handoff/OPEN_QUESTIONS.md`.

## 10. Known bugs and gaps

- Flags for the owner are listed in docs/knowledge-base.md ("Flags for the owner").
- The domain to go live on is still to confirm (OPEN_QUESTIONS 1).
- Nothing is deployed on the Almash server yet, so no live check has been run.
