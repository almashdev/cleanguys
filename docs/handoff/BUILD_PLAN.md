# CleanGuys build plan

Ordered releases for CleanGuys on the Almash platform. Each release is one combined CI run and one deploy. Every inventory row marked Y or A for this business in `docs/spec/carmacars-inventory.md` (the column `cleanguys`) is placed in exactly one release below (878 rows; section 29 watchdogs included). Rows marked N are listed at the end so nobody ports them by mistake.

## How to use each row

1. Open the cited files in the attached CarmaCars repo (read only). Path short forms: `mig` = `supabase/migrations/`, `f/` = `web/src/features/`, `s/` = `web/src/server/`, `sa/` = `web/src/server/actions/`, `i/` = `web/src/integrations/`, `l/` = `web/src/lib/`, `api/` = `web/src/app/api/`, `wf/` = `.github/workflows/`, `ch/` = `docs/changes/`. A bare `/path` is a page under `web/src/app/`.
2. For a migration, port the final state of each function, not the history: find the newest CarmaCars migration that defines it (`grep -l "function app.<name>" supabase/migrations/* | tail -1`).
3. Use the @almash/kit module first where one exists (sso, auth, email, comms, payments, seo, storage, forms, ui, sql templates); port CarmaCars code only for what the kit does not cover.
4. Read the Status column first (from `EXISTING.md`): "Exists: keep" means port the existing code as is into the new layout and only adapt it; "Exists: upgrade (what)" means start from the existing code and make the named change, porting the CarmaCars rows around it; "Copy from CarmaCars" means nothing exists yet, copy it; "New" means neither the existing code nor CarmaCars has it. Never delete working existing code before its replacement passes the same checks.
5. Apply the "Change for" note, rename nouns (see CLAUDE.md), write the DB test, the change record and the guide chapter in the same release.

Emails: sources are `emails/src/emails/<code>.mjs` in CarmaCars, built by `emails/build.mjs`; trigger, timing and variables are in `emails/catalogue.json`. Rename when porting: renter_* becomes client_*, owner_* becomes subcontractor_* (crews use staff_field_*), booking becomes job, rental started/complete becomes crew on the way/job done. Global variables (support phone and the like) come from settings, never from CarmaCars values.

## Releases at a glance

| Release | Title | Inventory rows | Emails | Size |
|---|---|---|---|---|
| R1 | Quote-request MVP on the new platform | 353 | 11 | L: about 22 migrations, 3 sessions |
| R2 | Quotes to booked jobs, payments and client portal | 214 | 57 | L: about 20 migrations, 3 sessions |
| R2b | iOS and Android apps (owner rule) | 2 | 0 | M: 1 migration, 1 to 2 sessions plus store review |
| R3 | Crews, scheduling and field work | 91 | 30 | L: about 18 migrations, 3 sessions |
| R4 | Invoices, statements, pay and partners | 45 | 20 | M: about 12 migrations, 2 sessions |
| R5 | Growth: AI, marketing and sales depth | 81 | 20 | L: about 14 migrations, 3 sessions |
| R6 | Team: crew hiring, training, pay | 60 | 18 | M: about 10 migrations, 2 sessions |
| R7 | Ops hardening and security audit | 32 | 1 | M: about 8 migrations, 2 sessions |

Dependency: R1 texts and calls need the hub phone gateway (Almash R1). Until it is live, the outbox keeps texts queued (the kit `sms` fake in tests) and calls ring the shared line as today.

## Existing site: rows not in the inventory

Features the existing repo has (see `EXISTING.md`) that no inventory row covers. Each is built in the release named, from the existing code.

| Feature | Existing files | Status | Release | What to do |
|---|---|---|---|---|
| Service pages content (7) with FAQ and Service JSON-LD | `lib/services.ts`, `/services/[service]` | Exists: keep | R1 | Seed the SEO terms from it. |
| City pages content (10 GTA cities) | `lib/locations.ts`, `/locations/[city]` | Exists: keep | R1 | 301 to the term x place URLs if paths change. |
| Home, commercial and about copy; logo set; service photos | `components/*`, `public/` | Exists: keep | R1 | Re-skin with the UI kit. |
| Client job request from the portal | `/account/request`, `/api/customer/quotes` | Exists: keep | R2 | Becomes the signed-in quote request. |
| Job messages between Admin, crew and client | `cleanguys_messages`, `/api/admin/jobs/message`, `/api/fleet/messages` | Exists: upgrade | R3 | Check the sender's link to the job (today any signed-in person can post on any job). |
| Crew company plan (subscription) and platform fee | `/api/fleet/subscription`, `platform_fee_pct` | Exists: upgrade | R4 | Plan price and fee as settings. |
| Crew earnings page | `/fleet/earnings` | Exists: keep | R3 | Feeds the supplier statements rows. |
| Job reminder the day before | `/api/cron/job-reminders` | Exists: upgrade | R2 | On the tick, through the outbox. |
| Public crew application form | missing (table only) | New | R3 | Add the form the table was made for. |
| Older quote route (Resend direct, nothing saved) | `/api/quote` | Exists: upgrade | R1 | Remove; one quote path into leads. |
| Blog posts | `/blog` reads almash.ca | Exists: upgrade | R1 | Import posts once; serve from this app. |

## Release 44 port (reference platform releases 43 and 44, 2026-11-13)

| Piece | From | CleanGuys change | Status |
|---|---|---|---|
| Calls in the browser on the shared line | `2790_r44_browser_calls` | The hub places every call (kit 0.1.4); Call on a lead asks the hub; no `tel:` link | Done (R1.1, 0025) |
| Sales reads only their own leads | `2790` | Own leads plus the open pool; take only for themselves; hub list the same | Done (R1.1, 0025) |
| Payment capture asks the processor first | `s/portal/payment.ts` | Kit `captureChecked` for deposits and card holds | R2 (payments) |
| Which cars are free | `2792` | Which crews and time slots are free for a date, with the reason and the next free slot | R3 (scheduling) |
| Missing check-in and check-out list | `2815` | Jobs finished without their before and after photos, for dispatch | R3 (field work) |
| Booking totals follow every line change; a hand-set total | `2810` | Quote and job lines | R2 (quotes to jobs) |
| Owner statements: cancellations only for what was kept, first period, partial-month notice | `2781`, `2783` | Partner and crew statements | R4 |
| AI auto-reply waits when staff reply | `2814`, r43 | With AI answers | R5 |
| Phone menu stays closable | `GroupNav.tsx` | The staff nav does not cover the page | Not needed |
| Hiring defaults, welcome, staff terms by country | `2791`, `2820` | Central in the hub (crew hiring R6 follows the hub) | Not here (hub) |

## Release 48 port (reference platform release 48, 2026-11-20)

| Piece | From | CleanGuys change | Status |
|---|---|---|---|
| Loader, route progress, skeletons, parallel reads | r48 speed (`BrandLoader`, `RouteProgress`, `skeletons`) | CleanGuys mark and teal; `loading.tsx` only on leaf pages that do not redirect or 404 by themselves | Done (R4.1) |
| Motion tokens, micro-interactions, pause control, logo draw-in | r48 motion (`motion kit`, `LineDraw`) | The house mark on the home hero | Done (R4.1) |
| Email when a text fails, stale texts dropped | `3110_r48cm_comms` | Every urgent text has its email: the text is marked fallen back; paused on no credits | Done (R4.1, 0050) |
| Push re-subscribe and the alerts-stopped banner | `3110_r48cm_comms` | Needs phone alerts first | With the apps (R2b) |
| Suspension after 5 inactive days | `3110_r48cm_comms` | Staff accounts; Admins never; restore page and Admin Staff access | Done (R4.1, 0050) |
| Academy nudges, WhatsApp member tag step | `3191_r48fe_hiring_onboarding` | Days 1, 2, 4; team and Sales groups | Done (R4.1, 0050) |
| Pre-filled referral between roles | `3191` | A lead who is a contractor gets the subcontractor application filled in (staff hiring stays in the hub) | Done (R4.1, 0050) |
| Tips | `3053_r48_tips` | Already built | Done (R3.2, 0046) |
| Evidence for every fee | `3190_r48fe_return_charges_evidence` | No-show, lockout, extra time, damage; blocked until evidence; Admin override with a reason | Done (R4.1, 0050) |
| Damage claims | `3190`, inventory row 20 "Damage and claims" | Claims on a job, photos, liability | Done (R4.1, 0050) |
| Dispute kit | `3192_r48fe_dispute_kit` | Card, e-transfer or cash, payout, small claims; printable pack | Done (R4.1, 0050) |
| Lead source, search terms, landing page; duplicate leads | r48 lead source | From the form or the visitor's first visit; one-step merge | Done (R4.1, 0050) |
| Contractor recruiting and marketplace listings | New (owner request 2026-11-20) | Per service, for contractors and for clients, tracked links, renew To do | Done (R4.1, 0050) |
| Data-check pop-up registry | `3197_r48fe_data_checks` | Companies and clients: region, insurance, WSIB, payouts account, phone | Done (R4.1, 0050) |
| Guides and academy kept accurate | `3194_r48fe_guides_academy` | The label check (`npm run learn:check`) plus new chapters and two academy sections | Done (R4.1, 0051) |
| Side-view covers, drive-off hover, make and model filters, trackers, agreement charges, deposits | r48 car parts | Car-only | Not ported |

## R1. Quote-request MVP on the new platform

- **Branded email theme** (CLAUDE.md, "Email branding"): every email in this business's own brand from the first send.

**Goal.** A GTA property owner finds the right service page, asks for a quote by form, call or text, and staff act on it the same hour.

**Size.** L: about 22 migrations, 3 sessions.

**First steps (in order, before any CarmaCars row).**

1. Import the existing code: bring the current CleanGuys repo (Next 16 v0 app: public site with service and city pages, client portal, crew portal, admin) into the new layout with its history (`git subtree add` or a merge of the old default branch), keep every page, route, component, data file, image and copy listed in `EXISTING.md`, and get it building and passing a smoke test unchanged.
2. Fix the security items in `EXISTING.md` "Quality notes" first (they ship in R1 whatever else slips).
3. Then layer the hub and kit on top: kit SQL templates, door, SSO, outbox, tracking, SEO; move each existing feature onto them row by row, using the Status column below. Nothing the existing site does is dropped: the "Existing site: rows not in the inventory" table lists what the inventory does not cover.

**Build.**

- Platform base: Next.js standalone on the Almash server, kit SQL templates (platform, door, signals, alerts, telephony), RLS and grants, schema marker, `/api/health`, minute tick, CI from the kit.
- Staff sign-in through the hub SSO; clients sign in with the business's own Auth (email and password, magic link, Google, SMS code).
- Public site: home, services, service pages, service x GTA city landing pages, about, contact, FAQ, legal; quote-request form with address autofill and service-area check.
- Leads: capture from every form, unassigned-lead alerts, beacon, live visitors, signals, intent score; auto To-dos (follow up quote) that close themselves.
- Email outbox through SES with the fallback, consent for CleanGuys only, one-click unsubscribe; calls and texts through the shared line.
- SEO via the kit (LocalBusiness and Service JSON-LD, sitemap, robots, OG, llms.txt), Search Console, IndexNow.
- Internal API v1 for the hub (leads, quotes open, jobs today, To-dos, health) passing `almash-contract-test`.

**What changes for CleanGuys.**

- The request to book becomes a quote request (service, property type, address, photos optional, preferred dates); no vehicle, no dates engine.
- Status flows: quote `requested > quoted > accepted | expired | declined`; job `scheduled > in_progress > done > invoiced > paid` (plus `cancelled`).
- Copy check fails on CarmaCars words ("vehicle", "rental", "renter") in CleanGuys source.

**Acceptance (each is a test or a command).**

- [ ] `/api/health` shows `schema == db_schema`; every response carries `x-almash-schema`.
- [ ] E2E at 375 and 1440: submit a quote request from a city page, see it in `/staff` within 2 seconds, the client gets the "request received" email row in the outbox.
- [ ] An address outside the service area is told so in plain words and still saved as a lead.
- [ ] `almash-seo-audit` passes; each service x city page has a unique title and description; sitemap holds only indexable 200 pages.
- [ ] `npx almash-contract-test` passes; `/internal/v1/*` is 404 from the internet.
- [ ] A call from a number already in CleanGuys' clients opens the hub pop-up on the CleanGuys record and scripts tab.
- [ ] DB tests: RLS on every table; the callable function list is pinned.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `account_password_reset`, `account_sign_in_link`, `account_security_notice`, `renter_account_created`, `renter_continue_request`, `staff_site_alert`, `staff_site_recovered`, `staff_job_failed`, `renter_request_received`, `staff_booking_request_new`, `staff_request_waiting`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys | Status |
|---|---|---|---|---|
| 1 | One Next.js app for site + every portal | `web/src/app`, `web/README.md`, `docs/architecture.md` | Take as is; rename CarmaCars nouns. | Exists: upgrade (Next 16 v0 app on Vercel; move to the standalone layout, keep every page) |
| 1 | Self-hosted Supabase on a VPS | `infra/vps/` (`bootstrap.sh`, `cloud-init.yaml`, `supabase/docker-compose.yml`, `bin/`), mig `0194_self_hosted_usage_safeupdate` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | VPS provisioning, copy and cutover | `wf/vps-provision.yml`, `vps-copy.yml`, `vps-cutover.yml`, `infra/vps/CUTOVER.md`, `infra/vps/scripts/{copy,cutover,sequences.sql,filter-data.py}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | VPS operations workflow | `wf/vps-ops.yml`, `infra/vps/scripts/{backend.sh,make-env.sh,jwt-keys.mjs,auth-env.mjs}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Website as Node server in Docker behind Caddy | `infra/vps/web/{Dockerfile,site.caddy,docker-compose.yml}`, `web/scripts/vps-server.mjs`, `l/platform/{runtime,node-edge,cron-plan}.ts`, `docs/hosting/off-cloudflare.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Deploy pipeline (VPS) | `wf/deploy-vps.yml`, `scripts/deploy/{vps.sh,web-vps.sh,web-vps-remote.sh,supabase.sh,sb.sh,email-templates-sql.mjs,auth-templates.mjs,vapid.sh,quo.mjs,fee-audit.sh,owner-steps.sh,lib.sh}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Owner-steps annotation | mig `0321_owner_steps`, `scripts/deploy/owner-steps.sh` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Worker/Node smoke and bundle budget | `web/scripts/{worker-smoke,node-smoke,worker-size}.mjs`, `ch/10-22-worker-size.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Cloudflare free tier in front | `infra/cloudflare/email-forwarder/`, `i/turnstile`, `f/forms/Turnstile.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Integration adapters with fakes | `i/README.md` and 17 adapters | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Edge page cache + last-good copy | `l/edge/{page-cache,global-store,warm,tag-cache-gen}.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Public read cache in the database | mig `0533_public_read_cache`, `0534_public_read_cache_safeupdate` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Fleet signature + public rebuild | `l/edge/fleet-sig.ts`, `api/jobs/public-rebuild` | Adapt: services. | Copy from CarmaCars |
| 1 | Usage-based degrade to saved copy | mig `1860_r35g3_seo_loop`, `l/edge/page-cache.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Minute/5-minute cron plan + jobs-due gate | `l/platform/cron-plan.ts`, `l/edge/cron-gate.ts`, mig `0076_cpu_and_storage` | Take as is; rename CarmaCars nouns. | Exists: upgrade (one Vercel cron for job reminders; move to the minute tick) |
| 1 | Token-gated job endpoints | `api/jobs/*`, `s/job-auth.ts` | Take as is; rename CarmaCars nouns. | Exists: upgrade (`/api/cron` checks a bearer secret) |
| 1 | Edge Functions for outside calls | `supabase/functions/*` | Take as is (send-outbox); rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Encrypted secrets in the repo | `scripts/secrets/sops-init.sh`, `docs/runbooks/sops-secrets.md`, `infra/vps/bin/secret` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Setup and env documentation | `docs/setup.md`, `docs/decisions/`, `infra/vps/web/web.env.example` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | GeoIP and visitor place | `l/platform/node-edge.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | CI pipeline | `wf/ci.yml`, `.github/ci-run.sh`, `scripts/test-merge.sh`, `docs/ci-minutes.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | CI minutes budget | `docs/ci-minutes.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Migration guard | `scripts/check-migrations.mjs`, `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Generated DB types | `web/scripts/gen-types.mjs`, `l/db/types.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Schema marker | `l/schema-marker.ts`, `api/health` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Release notes from change records | `scripts/{gen-release-notes,check-release-notes,check-change-guides}.mjs`, `docs/runbooks/release.md`, `docs/releases/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Post-deploy live verification | `web/scripts/verify-live.mjs`, `wf/verify.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Engineering rules with checks | `docs/engineering-rules.md`, `web/eslint.config.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Text/copy checks | `scripts/check-text.sh`, `web/tests/lint/copylint.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | SEO copy check | `scripts/check-seo-copy.mjs`, `web/tests/lint/seo-audit.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Audits as records | `docs/audit/`, mig `0034_audit_fixes`, `0035_launch_audit`, `0079_audit_fixes`, `0104_audit3_fixes` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Blueprint + traceability | `docs/blueprint/00..15, 99-traceability.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Release checks migrations | mig `0128_release_4_checks`, `2140_wave1_integration_fixes`, `2160_wave2_integration_fixes`, `2360_r38_release_fixes`, `2426_r40_policies_audit_grants` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Engineering prototypes | `prototype/`, `seo/` (DESIGN.md, PHOTOS.md, batches) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Encrypted nightly backup + restore test | `wf/backup.yml`, `scripts/backup/{backup,restore-test,prune-reports,keep}.sh`, `docs/backups.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | WAL archiving + point-in-time restore test | `wf/vps-backup.yml`, `infra/vps/bin/{walg,walg-base,wal-push,wal-archive,walg-restore-test,backup-configure}`, `infra/vps/systemd/*`, `ch/10-30-backup-wal-size.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Storage (files) backup | `infra/vps/bin/storage-backup`, `systemd/carmacars-storage-backup.*`, `infra/vps/scripts/backup-retention.sh` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | VPS health probe | `wf/vps-health.yml`, `infra/vps/health/`, `infra/vps/bin/health-local` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | In-database site health + uptime | mig `0062_calendar_sync_recovery_uptime`, `0075_site_health_quiet`, `0104_audit3_fixes`; emails `staff_site_alert`, `staff_site_recovered`, `staff_job_failed` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Scheduled jobs framework | mig `0001_foundation`, `0015_scheduled_jobs`, `0024_gap_fixes` | Take as is; rename CarmaCars nouns. | Exists: upgrade (Vercel cron only; add job runs) |
| 3 | Outbox stale guard | mig `0601_outbox_stale`, `scripts/deploy/outbox-stale.sh` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Client error capture | `l/client-error/`, `l/chunk-guard.ts`, `api/client-error`, mig `0433_client_errors` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Outage runbook | `docs/runbook-outage.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Phone line check | `wf/quo-check.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Database holds the rules | `docs/architecture.md`, `docs/data-model.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Foundation schema | mig `0001_foundation` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Program settings (no constants) | mig `0001_foundation`, `0014_reference_data`, `/admin/settings/[section]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Reference data seed | mig `0014_reference_data`, `supabase/seed/` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 4 | Status flows table + history | mig `0011_status_flows` | Take as is (jobs); rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Audit every change | mig `0013_audit`, `/admin/audit` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Events core (`emit_event`) | mig `0017_events_core` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | The door (single DB access seam) | `l/db/repo.ts`, `s/door.ts`, mig `0825_r34p_door`, `1309_r35a_door` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Friendly refusals | `l/db/{friendly,refusal}.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Safe updates | mig `0194_self_hosted_usage_safeupdate`, `2254_safeupdate_where` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | FK indexes everywhere | mig `2252_r36b_fk_indexes`, `2160_wave2_integration_fixes`, `supabase/tests/99_r35sec_security.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | DB test suite | `scripts/test.sh`, `supabase/tests/`, `supabase/tests/shim` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Local stack | `web/scripts/local-db.sh`, `l/db/local.ts`, `l/auth/local.ts`, `api/rpc/[fn]`, `i/storage/local.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Seed and fixtures | `web/scripts/seed.mjs`, `web/tests/fixtures/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Test accounts fenced | mig `0343_test_accounts_never_credited`, `0440_test_accounts_fenced`, `1831_r35g_test_bookings` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Person roles | mig `0470_person_roles` | Adapt: crew, client. | Copy from CarmaCars |
| 4 | Newest-first ordering | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Live version number | mig `2522_r41_live_updates`, `f/live`, `l/poll/poll.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | RLS on every table | mig `0012_security`, `1600_r35sec_hardening`, `supabase/tests/04_rls.sql`, `99_r35sec_security.sql`, `docs/permissions.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Function grants fixed in a test | `99_r35sec_security.sql`, mig `2426_r40_policies_audit_grants` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Limited views | mig `0012_security`, `docs/permissions.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Approval and money-limit guards | mig `0012_security`, `0011_status_flows`, `0970_r35z_roles_alerts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Suspension kills access at once | `docs/permissions.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Admin access by allow-listed address | mig `0054_admin_access_samples_applications`, `0882_r35t_admin_only` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Cross-site write guard | `l/security/request-guard.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Nonce CSP + security headers | `l/security/csp.ts`, `web/custom-worker.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Webhook signature checks | `s/stripe-events.ts`, `i/payments/signature.ts`, `l/ses-sns.ts`, `api/webhooks/*` | Take as is; rename CarmaCars nouns. | Exists: upgrade (Stripe signature checked; add stored event ids) |
| 5 | Upload hardening | `l/file-sniff.ts`, `f/uploads` | Take as is; rename CarmaCars nouns. | Exists: upgrade (crew photos and logos in a public bucket; private storage, signed links, byte checks) |
| 5 | Signed file links | `i/storage/sign.ts`, `app/d/[token]`, `app/files/[kind]/[key]`, `api/storage/[...key]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Rate limits | mig `0012_security`, `2670_r42_request_failures` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Bot shield + scraper guard + crawl scope | `l/edge/{bot-shield,scraper-guard,crawl-scope}.ts`, mig `0324_crawler_guard_greeting`, `ch/10-30-bot-traffic.md`, `ch/11-03-crawl-scope.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Turnstile on forms | `f/forms/Turnstile.tsx`, `i/turnstile` | Take as is; rename CarmaCars nouns. | Done (R4.1: widget on every public form, key read at run time) |
| 5 | Secrets server-side + vault | `l/env.ts`, `l/public-env.ts`, `s/crypto.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | No personal data in logs/URLs | `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Cookie notice and consent record | `web/src/components/CookieBanner.tsx`, test `52_cookie_notice_site_health.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Consents ("saved as you type") | mig `0004_renters`, `0094_release_3` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Legal texts managed in DB | mig `0051_legal_texts_fixes`, `0053_legal_review`, `2560_r41_privacy_marketing`, `f/legal`, `docs/source/website_terms_policies.md`, `/terms`, `/privacy` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 5 | CASL implied consent + one-click unsubscribe | mig `2520_r41_marketing_everyone`, `2560_r41_privacy_marketing`, `api/unsubscribe`, `/unsubscribe`, `sa/unsubscribe.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Visit summaries retention | mig `0118_visitor_history`, `0121_retention_auto_services` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Email + password sign-in and sign-up | `/sign-in`, `/create-account`, `/choose-portal`, `l/auth/`, `sa/auth.ts`, mig `0036_sign_in` | Take as is; rename CarmaCars nouns. | Exists: upgrade (Supabase Auth for clients and crews; own Auth, keep the screens) |
| 6 | Password links | `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts`, email `account_password_reset` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Magic links | email `account_sign_in_link`, `app/continue`, mig `0090_contact_capture` | Take as is; rename CarmaCars nouns. | Exists: upgrade (email code sign-in; callback goes to almash.ca, keep it on own domain) |
| 6 | One confirmation email per sign-up | mig `0045_one_confirmation_email`, `scripts/deploy/auth-templates.mjs`, `/verify` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Google OAuth sign-in | `s/oauth-sign-in.ts`, `l/auth/oauth.ts`, `app/auth/{oauth,callback}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Phone sign-in by SMS code | mig `0091_phone_sign_in`, `s/auth-sms.ts`, `api/webhooks/auth-sms`, `sa/phone-auth.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Two-step sign-in (TOTP) | `/two-step`, `/two-step/setup`, `l/auth/totp.ts`, `ch/10-21-passwords-cookies-health.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Sessions and edge refresh | `l/auth/{session-cookie,edge-refresh,jwt-verify}.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Self profile everywhere | mig `0812_r34o_self_profile`, `s/self-profile.ts`, `/account/profile`, `/owner/profile`, `/staff/profile`, `/investor/profile`, `/admin/settings/profile` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | After-sign-in routing | `s/after-sign-in.ts`, `s/portals.ts`, `app/app` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Sign-in settings | `s/sign-in-settings.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Role matrix | `docs/permissions.md`, mig `0012_security`, `0197_staff_portal`, `0970_r35z_roles_alerts` | Adapt: Sales, Dispatch, Finance, Crew, Client. | Copy from CarmaCars |
| 7 | Admin portal | `web/src/app/admin/*` (~140 pages), `f/admin`, mig `0030_admin_portal`, `0157_admin_portal_design`, `0500_consolidation`, `ch/11-05-fewer-pages.md` | Adapt: same engine, CleanGuys nouns and rules. | Exists: upgrade (`/admin` screens kept; forgeable cookie replaced by hub SSO) |
| 7 | One staff portal, role-based pages | `web/src/app/staff/*` (~110 pages), `f/staff`, `f/shared-pages`, mig `0197_staff_portal`, `0500_consolidation`, `0620_staff_listing_link` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Portal switcher | `app/staff/switch`, `/choose-portal`, `f/access` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | No-access and read-only pages | `/admin/no-access`, `/staff/no-access`, `/investor/no-access`, `/owner/not-an-owner`, `/read-only` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Portal design revamps | `ch/11-06-portals-revamp.md`, `ch/11-07-simple-portals.md`, mig `0600_r31_simple_guides` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Shared UI kit + tokens | `web/src/styles/{ui-kit,tokens}.css`, `web/src/components/ui/`, `docs/style-guide.md`, `/admin/style-guide` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Portal UI parts | `web/src/components/portal-ui/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | App shell and nav | `f/app-shell`, `f/portal-nav`, `s/app-shell.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Form guard | `web/src/components/FormGuard.tsx`, `l/forms/`, `ch/11-12-r40-forms.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Address autofill | `f/addresses`, `api/address`, `api/address/place`, `wf/addresses.yml`, `web/scripts/addresses/load.mjs`, mig `2120_r36x_ca_addresses` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Date/range pickers, quick ranges, clock | `web/src/components/{DateInput,DateRangePicker,QuickRange}.tsx`, `l/{date-input,dates,clock}.ts`, mig `0189_interview_slots_dst`, `0282_text_quiet_end_clock` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Info tips | `web/src/components/InfoTip.tsx`, `f/info`, `ch/11-01-info-tips.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Motion and toasts | `l/motion.ts`, `f/motion`, `l/toast.ts`, `web/src/components/Skeleton.tsx`, `l/wait-words.ts`, mig `1055_r35s2_alert_pulse` | Take as is; rename CarmaCars nouns. | Partly (R4.1: motion kit, skeletons and the loader; toasts not yet) |
| 8 | Accessibility | `docs/style-guide.md`, `web/tests/e2e` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Phone-first rule + overflow tool | `web/tests/tools/overflow.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Admin keeps scroll | `ch/10-31-admin-keeps-scroll.md`, `l/nav/same-page.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Site search (header) | `f/search`, `api/search/{index,mine}`, mig `0561_site_search`, `/admin/search` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Brand kit | `f/brand`, `app/brand/email/[surface]`, `web/scripts/{gen-app-icons,og-image,og-pages}.mjs` | Take as is; rename CarmaCars nouns. | Exists: keep (logo set, teal accent, service photos) |
| 9 | Outbox pattern | `supabase/functions/send-outbox`, mig `0018_notifications`, `0023_notification_wiring`, `0670_instant_notifications`, `0827_r34p_notify_speed`, `l/edge/notify-kick.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Notification catalogue | `emails/catalogue.json`, mig `0018_notifications`, `0026_reply_to_alignment` | Adapt: same engine, CleanGuys nouns and rules. | Exists: upgrade (12 CleanGuys types live in the Almash relay; move here) |
| 9 | Hand-built email templates | `emails/{build,check,shots}.mjs`, `emails/src/*`, `web/tests/lint/emails-db.mjs` | Adapt: same engine, CleanGuys nouns and rules. | Exists: upgrade (CleanGuys templates in the Almash repo; re-skin into the kit theme) |
| 9 | Email providers + sender chain | `l/{email-ses,email-mail,email-combine}.ts`, `s/email-send.ts`, `i/email`, `docs/email-providers.md`, mig `0222_cloudflare_email`, `0531_email_provider_budgets`, `1750_r35_email_cloudflare_first`, `2570_r41_ses`, `2600_r41_email_route` | Take as is; rename CarmaCars nouns. Order since `2600`: Amazon SES first, then Resend's free plan; Cloudflare sending is off by default; marketing uses Resend only. | Exists: upgrade (Resend direct and the almash.ca relay; SES with Resend fallback here) |
| 9 | Daily email cap + capacity | mig `0043_email_cap`, `0530_hotfix_load_email_alerts`, `0900_r35v_fewer_repeats`, `1501_r35c_email_capacity` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Bounces and complaints | `api/ses/events`, `l/ses-sns.ts`, mig `2630_r42_ses_events` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Email status tracking | `api/email-status`, `api/email/send` | Take as is; rename CarmaCars nouns. | Exists: upgrade (email log at the Almash relay) |
| 9 | Dedupe: one message per moment | mig `0270_no_double_texts`, `0535_r27b_texts_emails`, `0900_r35v_fewer_repeats` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Quiet hours (customer texts) | mig `0282_text_quiet_end_clock`, `1871_r35gaps4_renter_text_quiet` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Plain staff emails | `ch/11-06-plain-staff-emails.md`, mig `0584_owner_debit_amounts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | In-app alerts bell | `f/alerts`, `s/alerts.ts`, `api/alerts/{latest,snooze}`, mig `0460_lead_alerts`, `0462_staff_alert_rules`, `0464_r27_alert_wiring`, `0465_staff_alerts_wired`, `docs/alerts/matrix.md`, `/admin/alerts`, `/staff/alerts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Quo webhook intake | `api/webhooks/quo`, `f/phone/webhook.ts`, mig `0085_quo_phone`, `0270`, `0535` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Caller matching | mig `0085_quo_phone` (`app.phone_match`), `0190_quo_contacts_visitor_names` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Caller pop-up (incoming call) | `f/caller/{CallerPopup.tsx,model.ts,caller.css}`, `api/staff/phone`, mig `0800_r34n_caller_popup`, `0970_r35z_roles_alerts`, `ch/11-08-r34-caller-popup.md`, e2e `caller-popup.spec.ts` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Pop-up behaviour | `f/caller/CallerPopup.tsx`, `ch/11-12-r43-call-helper.md` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Notes box (renter notes) | `f/caller/RenterNotes.tsx`, mig `0800_r34n_caller_popup`, `2320_r37_cs_lead_hold`, `0850_r35r_activity_log` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Call helper (scripts) | `f/caller/CallHelper.tsx`, `/admin/settings/call-helper`, mig `2720_r43_call_helper`, `2721_r43_call_helper_guides` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | After-call summary | mig `0085_quo_phone`, `1880_r35_call_recordings`, `s/twilio-call.ts`, `i/transcribe`, `api/staff/phone/recording` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Missed-call handling | mig `0085_quo_phone`, `0950_r35y_sales_leads`, `2321_r37_calls_first`, `1061_r35k_clock_partners_unanswered`, `f/unanswered` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Texts inbox (Texts and calls) | `f/phone/{PhoneInbox,InboxTabs,PhoneTimeline}.tsx`, `/admin/messages`, `/staff/messages`, mig `0085`, `0500_consolidation` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Transactional texts | mig `0085_quo_phone`, `0213_deposit_link_text`, `f/phone/templates.ts`, `scripts/deploy/quo.mjs` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Quo contacts sync | `f/phone/quo-contacts.ts`, `api/jobs/phone`, mig `0190_quo_contacts_visitor_names` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Call and Text buttons via Quo | `f/phone/{QuoButtons.tsx,quo-links.ts}`, mig `0500_consolidation` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Site Call button (Twilio bridge) | `s/twilio-call.ts`, `f/phone/twilio.ts`, `api/webhooks/twilio/[leg]`, mig `0970_r35z_roles_alerts`, `1880_r35_call_recordings` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Number masking for Sales | mig `0970_r35z_roles_alerts` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Quiet hours on phone | mig `1871`, `1872`, `0466`, `0282` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Email the customer from the portal | `f/messages`, mig `0187_portal_emails_deposits`, emails `renter_staff_message`, `insurance_staff_message` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 12 | First-party beacon | `l/track/{emit,shared}.ts`, `api/t`, mig `0060`, `0086`, `0103_live_visitors_heartbeat` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Live visitors | `f/visitors`, `/admin/visitors`, `/staff/visitors`, `/admin/live`, mig `0060`, `0103`, `0190` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Visitor signals (29 rules) | mig `0086_live_visitor_signals`, `/admin/live/signals` | Adapt: service rules. | Copy from CarmaCars |
| 12 | Booking likelihood score | mig `0086`, `0460` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 12 | Signal alerts on their own | mig `0814_r34o_signal_alerts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Visitor history | `/admin/live/history`, mig `0118`, `0121` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Live map | `f/live-map`, `/admin/live-map`, `api/staff/live-map`, `web/scripts/live-map/`, mig `0242`, `0311`, `1064`, `1080` | Adapt: crews on map. Admin only, always dark, two-step sign-in (`0242`, `0243`, `0311`); the early GTA-only description is superseded. | Copy from CarmaCars |
| 12 | Lead capture from every form | `f/capture`, `s/capture.ts`, `api/capture`, mig `0090`, `0344` | Take as is; rename CarmaCars nouns. | Exists: upgrade (quote form posts to the Almash relay; route into own leads) |
| 12 | Auto leads | mig `0741`, `0950`, `2670` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 12 | One Sales lead list | `f/sales-leads`, `/admin/sales-leads`, `/staff/sales-leads`, mig `0950` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Open pool (no auto-assign) | mig `1152`, `2428` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Unassigned lead alerts | mig `1153` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Whole person on the lead | mig `2411_r40_leads`, `0850_r35r_activity_log`, `f/activity` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Person signals timeline | mig `2411_r40_leads` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Lead intent score | mig `1506`, `1703`, `f/intent` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 12 | Lead alerts | mig `0460`, `0461` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | SEO foundation | `f/seo`, `web/src/components/{JsonLd,Faq,AnswerBlock,Crumbs}.tsx`, mig `0061_seo`, `docs/blueprint/14-seo.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Per-item search copy | mig `0061`, `0073`, `0074`, `0082` | Adapt: services. | Copy from CarmaCars |
| 13 | Search terms x places (programmatic) | `f/places`, `/car-rental/[slug]/[place]`, mig `0095`, `0098`, `0115`, `0522`, `1102`, `2402` | Adapt: <service> <city>. | Copy from CarmaCars |
| 13 | Places gazetteer pipeline | `web/scripts/places/{build,load}.mjs`, `wf/places.yml`, `/place-data`, mig `0095`, `0108` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Region and scope switches | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Sitemaps at scale | `app/sitemap*.xml`, `app/sitemap-*/*`, `app/sitemap-files/*`, mig `0107`, `0109`, `0110`, `0119`, `0124` | Take as is; rename CarmaCars nouns. | Exists: upgrade (static, services and cities) |
| 13 | IndexNow + crawl speed | mig `0124`, `0220`, `1101` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Search Console API | `s/gsc/google.ts`, `api/google/search-console/*`, `api/jobs/gsc`, `web/scripts/gsc*.mjs`, `wf/gsc.yml`, `f/seo/{gsc-sync,actions-model,ActionsView}.ts*`, mig `1860`, `1103`, `2640`, email `staff_seo_digest` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Index coverage tracking | mig `0564`, `1103` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | SEO admin page | `/admin/marketing/seo`, `/staff/marketing/seo`, `sa/seo.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | OG images | `web/scripts/{og-image,og-pages}.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | llms.txt for AI search | `app/llms.txt`, `app/llms-full.txt`, `ch/10-23-ai-search.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Redirects | `/rent/[hub]`, `l/redirects.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | SEO audits | `web/tests/lint/{seo-audit,linkcheck}.mjs`, `scripts/check-seo-copy.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Writing kit | `f/kit`, `ch/10-24-writing-kit.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | SEO batches doc | `docs/seo-batches.md`, `seo/batches` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Public pages set | `web/src/app/{about,how-it-works,faq,contact,requirements,cancellation-policy,...}`, `f/home`, mig `0027_web_app`, `0563_hero_fleet` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 14 | Site facts | mig `0027` (`public.site_facts`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Catalogue listing + filters | `/cars`, `f/fleet`, mig `0102`, `0126`, `0352`, `0520`, `0035`, `0065` | Adapt: services. | Exists: upgrade (7 services in `lib/services.ts` and `cleanguys_services`) |
| 14 | Item page | `/cars/[slug]`, `f/car`, `f/vehicle-page`, `f/listing-page` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 14 | My request page | `/my-request`, `/book/sent/[number]` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 14 | PWA manifest + install | `app/manifest.webmanifest`, `app/app` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Guides on the public site | `/guides`, `/guides/[slug]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Request to book | `/book`, `/book/[slug]`, `f/booking`, `s/request.ts`, mig `0016`, `0019`, `0130` | Adapt: quote request. | Copy from CarmaCars |
| 26 | To do (tasks) | `/admin/tasks`, `/staff/tasks/[id]`, mig `0020`, `0235`, `0320`, `0325` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Unanswered | `f/unanswered`, `/admin/unanswered`, mig `1061`, `2321` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Activity log | `f/activity`, `api/staff/activity`, mig `0850` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Admin logs | `/admin/logs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Bug reports | `f/bug-report`, `api/bug-report`, `/admin/bug-reports`, `/staff/bug-reports`, mig `2340` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Admin overview | `/admin/overview` | Adapt: same engine, CleanGuys nouns and rules. | Exists: upgrade (`/admin` home counts) |
| 28 | E2E (Playwright) | `web/tests/e2e/`, `web/playwright.config.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Crawl as every role | `web/tests/lint/{crawl,crawl-roles}.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Unit tests (Vitest) | `**/*.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Lighthouse | `web/tests/lint/lighthouse.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Link check, SEO audit, copy lint, email DB check | `web/tests/lint/*` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Screenshot + overflow tools | `web/tests/tools/{shots,overflow}.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Flaky = failure, no focused tests | `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Test data rules | `web/tests/fixtures/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Tasks close themselves | mig `0235` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Email provider fallback | mig `2570`, `2600` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | SES suppression | mig `2630` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Build without database timeouts, schema marker | mig `0063`, `web/src/lib/db/postgrest.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Edge copy of public pages (rules) | mig `0076` (`public.server_jobs_due()`), `web/src/lib/edge/*`, `wrangler.jsonc` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Listing row cache and post-deploy warming | mig `0102` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Stale-on-error serving and fail-fast reads | mig `0106`, `web/src/lib/import-pace.ts`, `web/src/lib/db/postgrest.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Site self-check report | mig `2400_r39_showroom_photos`, `web/scripts/verify-live.mjs`, `web/scripts/selfqa-checks.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | CI on a public repository | `.github/workflows/ci.yml`, `docs/ci-minutes.md`, `web/scripts/verify-live.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Guide-per-change CI rule | `scripts/check-change-guides.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Friendly database errors | `web/src/server/door.ts`, `friendly.ts`, `friendly.test.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Deploy resolves owner steps and secrets | mig `0321`, `0322`, `scripts/deploy/{supabase.sh,vapid.sh,email-binding.sh,owner-steps.sh}`, `l/deploy-scripts.test.ts`, suite `99_owner_todo_usage_noise.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Uptime check settings | mig `0062_calendar_sync_recovery_uptime` and `0063` (settings `uptime_enabled`, `uptime_interval_minutes`, `uptime_fail_threshold`, `uptime_page_alert_minutes`, `uptime_email_alert_minutes`, `uptime_stripe_alert_minutes`, `uptime_max_alert_emails`, `uptime_alert_cooldown_minutes`, `uptime_quiet_from_hour`, `uptime_quiet_until_hour`, `uptime_quiet_outage_minutes`, `uptime_backup_max_hours`, `uptime_keep_days`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Housekeeping jobs (0024) | mig `0024_gap_fixes` (`app.job_slot`, `app.job_rate_limit_purge`, `app.job_form_drafts_purge`, `app.job_lapse_extensions`, `app.job_listing_sweep`, `app.job_publish_listings`, `app.schedule_listing_publish`), cron `carmacars-*` (20 jobs where pg_cron exists) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Site check mechanics and alert rules | mig `0062`, `api/health` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Worker failures report and report pruning | `web/scripts/cf-errors.mjs`, `scripts/backup/prune-reports.sh`, mig `0076` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Site-check hardening, Workers AI guard, import caps | mig `0104`, `0097` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Nightly backup retention | `wf/vps-backup.yml`, `infra/vps/scripts/backup-retention.sh apply`, `scripts/backup/keep.sh`, `scripts/deploy/email-templates-sql.mjs`, `app.seo_snapshot_refresh`, `ch/2026-11-06-owner-todo-usage-noise.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Emails card and Cloudflare binding check | `app.cf_email_setup`, `scripts/deploy/email-binding.sh`, `f/usage`, mig `0322` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Guide upkeep trigger | `.github/workflows/guides.yml`, `f/guides/upkeep.ts` (`rewriteTargets`), `web/scripts/guide-upkeep.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Test bookings marked and deleted with the car | mig `1831_r35g_test_bookings`, `0046_supply_manual_rentals`, table `deleted_booking_requests` | Adapt: jobs; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Data health checks (17) | mig `0441_data_health` (`app.data_health`, `data_health_fix`), `ch/11-07-data-health.md`, Admin Today card | Adapt: own checks; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Encrypted pay identity (SIN, void cheque) | mig `0931_r35x_field_shifts_pay` (`staff_pay_identity`), `0730`, `0022` (same pattern as payout accounts), `l/security/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Public sign-in code limits | mig `0091_phone_sign_in` (`signin_phone_*`, `signin_confirm_*`), `0154` (`esign_code_minutes`), `s/auth-sms.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Never-send-twice guard on staff and customer messages | mig `0900_r35v_fewer_repeats` (`notify_repeat_window_minutes` 30, `notify_merge_window_minutes` 2, `notify_reminder_confirm_gap_hours` 12), `l/email-combine.ts`, `ch/11-08-r35-fewer-repeat-messages.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Company address on documents | mig `0079` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Microphone allowed for the site's own pages | `l/security/csp.ts`, `web/scripts/serve.mjs`, security blueprint | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Scraper guard on long-tail pages | `web/custom-worker.ts`, `l/edge/{scraper-guard,bot-shield,crawlers}.ts`, `wf/cf-logs.yml`, `ch/2026-11-06-r27b-load-guard.md`, `ch/2026-11-06-r27b-load-texts-emails.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Database capacity for staff: public slots and cached-only mode | mig `0535`, `web/custom-worker.ts`, `l/edge/scraper-guard.ts`, `wf/vps-health.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Drive API key kept hidden | mig `0781` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Image optimizer path closed | mig `1600`, `l/file-sniff.ts`, `99_r35sec_security.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Sign-in method settings | mig `0091`, `0019` (`require_staff_two_step`), `s/sign-in-settings.ts`, `/admin/settings` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | One door for portals and second-factor rule | mig `0030_admin_portal`, `0031_staff_investor_portals` (`app.door`, `app.admin_begin`, `app.admin_do`, `app.admin_save`, `app.admin_list`, `app.admin_read`, `request_response_target_minutes` 120) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Function switcher and portals a person has | mig `0033_gap_close`, `0036_sign_in` (`app.view_as_start`, `app.person_portals`, `app.admin_invite_account`, `app.admin_account_link`, `app.verify_accounts`, `app.admin_rail_counts`), `ch/2026-10-14-sign-in.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Renter account registration | mig `0027_web_app`, `0028_renter_portal`, `0034` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Session refresh, landing and link handling | `web/src/lib/auth/edge-refresh.ts`, mig `0036_sign_in`, `ch/2026-10-14-sign-in.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Phone sign-in: hook, intent and linking rules | mig `0091_phone_sign_in`, `web/src/features/auth/sms-hook.ts`, `web/src/server/actions/phone-auth.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Show/Hide password and region cookie notice | mig `0075_site_health_quiet`, `CookieBanner.tsx`, `custom-worker.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Sign without confirming the account; fix a wrong phone while signing | mig `0183`, `f/signing/EsignFlow.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Everyone's profile: display name and legal-name change | mig `0812`, `f/portal/SelfProfile.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Admin portal menu and To do | mig `0053`/`0054`, `ch/2026-10-16-legal-review-admin-redesign.md` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Portal cleanup: shared frame | `web/src/features/portal/Chrome.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Portal design system rules | `web/src/components/portal-ui/`, `portal-ui.css`, `pt--lux`, `pt--renter`, mig `0150`, `0152` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Assistant portal To do (Next up and lanes) | mig `0158_va_portal_design` (guides only), `f/va/{QueueHome,FleetDay,lanes,carboard}.ts(x)`, `components/portal-ui/WaitTimer.tsx`, `styles/va.css` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Which staff agreement a person signs | mig `0197`, `f/person-agreements/model.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Booking page "Next step" and More actions menu | `f/admin/{next-step.ts,NextStep.tsx}`, `next-step.test.ts`, e2e `offers-and-rentals.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Page groups, sections and the revamped look | `f/admin/{hubs,revamp,settings-index/groups,ui}.ts(x)`, `f/staff/nav.ts`, mig `0450_row_car_photos`, `0451_fewer_pages_guides`, e2e `fewer-pages.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Bookings area structure (Now / All bookings) | `ch/2026-11-06-bookings-now` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Customer portal menus: at most five links, merged tabs | `f/portal-nav/tabs.ts` (`movedTo`), `f/portal/menu.ts`, `f/owner/menu.ts`, `f/investor/menu.ts`, `tests/e2e/portals-revamp.spec.ts`, `ch/2026-11-06-portals-revamp.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | View as matches the person's own portal | mig `0325`, `tests/e2e/signin.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Staff parity and Visitors tabs | mig `0500`, `0501`, `99_consolidation.sql`, `f/admin/hubs.test.ts`, `f/staff/nav.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Choose a portal and no renter portal for Admins | `f/access/PortalChooser.tsx`, `cc_last_portal` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | One shared page per object, one filter rule | `f/booking-page`, `f/vehicle-page`, `f/listing-page`, `f/requests-page`, `f/list-filters`, mig `0600`, `0620`, `tests/e2e/shared-pages.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Small pop-ups on a schedule: 'What's new' | mig `2730_r43_whats_new`, `f/whats-new`, `s/whats-new.ts`, `l/whats-new.ts`, `sa/whats-new.ts`, `docs/releases/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Sort control on every list | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Self-hosted fonts, no third-party requests | `web/src/app/fonts.ts`, `web/src/fonts/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Motion layer | mig `0070`, `web/tests/e2e/motion.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Photos shrunk in the browser before upload | `l/image-shrink.ts` (unit tests) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Class pickers read the real class list | mig `0233_vehicle_classes_everywhere` | Adapt: service types; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Staff screen polling pace | `l/poll/poll.ts`, `ch/2026-11-06-owner-todo-usage-noise.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Error page says whose problem it is | `app/error.tsx`, `app/global-error.tsx`, `l/client-error/ErrorPanel.tsx`, `recover.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | No jump to the top on same-page clicks | `components/{Link,GetForm,QuickRange,DateInput,DateRangePicker}.tsx`, `l/nav/same-page.ts`, `l/nav/nav.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | One primary action, the rest under More | `f/admin/{MoreMenu.tsx,jumpPages.ts}`, `components/BrandMark.tsx`, classes `hd-act`/`hd-lbl` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Moments of motion | mig `1055`, `src/features/motion` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Booking and checklist progress motion | mig `2130`, `features/motion/Progress.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Notification timing settings | mig `0018_notifications` (`notify_*`), `0430_booking_moments` (`notify_pickup_soon_hours` 2, `notify_return_soon_hours` 3, `notify_late_first_minutes` 15, `notify_pickup_unrecorded_minutes` 30, `notify_not_back_minutes` 15), `/admin/settings` Text alerts + Program > Email and notifications | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Email capacity wording | mig `1501_r35c_email_capacity`, `0043_email_cap` (`notify_count_auth_emails`), `0531`, `1750_r35_email_cloudflare_first` (`notify_cf_daily_budget`, `cf_email_enabled`), `2570_r41_ses` (`email_ses_daily_max`, `email_ses_marketing`), `2600`, `f/usage` (`emailCapLabel`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Event to outbox engine | mig `0018_notifications`, `0023_notification_wiring`, `0017` (`app.emit_event`), tables `notification_outbox`, `notification_catalogue`, `staff_digest_items`, `notifications`, `notification_preferences` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Notification exception thresholds | mig `0018`, `0023_notification_wiring` (`app.notify_followups`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Email duplicate-avoidance wiring rules | mig `0023`, `0018`, `ch/0018_notifications.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Marketing waits for the mailing address | mig `0034_audit_fixes`, `0035_launch_audit` (`app.outbox_claim`, `public.server_unsubscribe`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Staff reply and renter reply on a booking | mig `0033_gap_close` (`app.staff_send_message`, `public.renter_send_message`, `public.my_booking_messages`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Text alert opt-out confirmations and quiet hours | mig `0096` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Unstaffed-function emails go to Admins in their digest | mig `0322`/`0583`, `app.staff_fallback_urgent`, `ch/2026-11-06-owner-todo-usage-noise.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Cloudflare-first email budget release | mig `0535`, `send-outbox` Edge Function | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Notification speed: settings read once | mig `0827` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Call recording via the Twilio bridge | mig `1880_r35_call_recordings` (`phone_twilio_record`, `phone_twilio_delete_recording`), `s/twilio-call.ts`, `api/webhooks/twilio` | Adapt: shared line; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Text template and missed-call settings | mig `0085_quo_phone` (`phone_sms_*`, `phone_missed_call_*`, `phone_ai_*`, `phone_link_visitors`), `0096` (`sms_*`, STOP/START confirm texts), `0190` (`phone_quo_contacts`), `0500` (`phone_quo_buttons`) | Adapt: shared line; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Quo webhook mechanics, STOP words, AI limits | mig `0085_quo_phone`, `web/src/features/phone/`, `scripts/deploy/quo.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Quo webhook duration rounding | `api/webhooks/quo`, `ch/2026-10-27-quo-whole-seconds` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Text button sends once | mig `0535` (`app.phone_compose`), `QuoButtons.tsx`, `/api/staff/phone`, `s/phone.ts`, `l/postgrest.ts`, `friendly.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Call from the site needs the caller's mobile | mig `2460`, `2461`, `QuoButtons.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Visitor signal thresholds as settings | mig `0060_live_visitors_chat` (`visitor_live_minutes`, `visitor_spree_cars`, `visitor_spree_minutes`, `visitor_returning_visits`, `visitor_offer_no_answer_hours`, `visitor_proposal_opens`, `visitor_pay_left_minutes`, `visitor_request_stopped_minutes`, `visitor_followup_tasks`), `0103` (`visitor_heartbeat_seconds`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Lead alert burst and money alert rules | mig `0460_lead_alerts` (`notify_lead_new`, `notify_lead_burst_count`, `notify_lead_burst_minutes`), `0462` (`alert_money_threshold_cents`, `alert_escalate_minutes`, `alert_brief_enabled`), `0465` (`alert_complaint_words`), `0466` (`alert_burst_count`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Returning customer goes to their last salesperson | mig `1152_r35g_leads_open_list`, `2750_r43_sales_chat_ownership` (`bookings.sales_staff_id`), `0177` (`request_claim_minutes` 20, `request_sales_after_minutes` 15) | Adapt: quotes; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Next lead order and old leads | mig `1152`, `2428_r40_old_leads_in_pool`, `0950` (`app.sl_open_pool`), `2411_r40_leads` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Lead intent score settings | mig `1506_r35c_lead_intent` (`app.intent_extract`, `intent_scores`, `app.job_intent`, `intent_hot_score`, `intent_warm_score`), `1703_r35fix_intent_channels`, `s/intent-ai.ts`, `f/intent` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | What is recorded, privacy of visitor signals | mig `0060_live_visitors_chat`, `web/src/lib/track/shared.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Beacon path and rate limits | mig `0060` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Visitor follow-up tasks | mig `0060` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Contact capture rules (what, when, limits) | mig `0090_contact_capture`, `useCapture`, `api/capture` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Account opened by a captured form | mig `0090` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Unverified session (cc-pending) threat model | mig `0090` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | "Continue your request" email and retention | mig `0090` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Extra tracking events for signals (analytics consent only) | mig `0086`, `web/src/lib/track/shared.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Live heartbeat and "on the site now" | mig `0103_live_visitors_heartbeat` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Name a live visitor | mig `0190_quo_contacts_visitor_names` (`app.visitor_who`, `app.visitor_chat_name`, `app.assert_live_staff`, `live_name`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Live chat counts, alerts and auto-close | mig `0370`, `0371`, `app.job_chat_auto_close`, `chat_counts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Visitors page (Live now, History, map) and Show contact | mig `0311`, `/admin/visitors`, `f/live/contact.ts`, `f/live-map/model.ts`, suites `live-map.spec.ts`, `visitor-history.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales bring in car owners and earn a requested commission | mig `0340`, `0341`, `f/sales/SalesOwners.tsx`, `s/actions/sales-owners.ts`, `va_read sales_owners`, `va_do sales_owner_invite`/`sales_owner_commission_request`, `admin_do owner_recruit_decide`, job `carmacars-owner-recruit` (hourly) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales see only their own owner leads | mig `0342` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Owner leads from the application as it is filled in | mig `0344`, `f/owner/apply-schema.ts`, `/list-your-car/apply`, `99_owner_unfinished_applications.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | People are tagged by what they are, not as renters | mig `0470`, `99_person_roles.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Missed calls and Hot visitors become leads | mig `0950`, `0969`, `app.job_capture` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Leads open to every salesperson: pacing and cap | mig `1152`, `app.sl_cap` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Service synonyms: 'Also searched as' | mig `2402_r40_seo_scope`, `2403`, `l/edge/`, `custom-worker.ts`, `ch/11-12-r40*` | Adapt: services; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Search growth loop settings | mig `1860_r35g3_seo_loop` (`seo_click_goal`, `seo_low_ctr_pct`, `seo_low_ctr_min_impressions`, `seo_digest_on`), `2350` (`seo_striking_min_pos`, `_max_pos`), `2640` (`gsc_sync_on`, `gsc_rewrite_on`, `gsc_rewrite_daily_max`, `gsc_inspect_daily_max`), `1103`, `web/scripts/gsc-coverage.mjs`, `gsc-search.mjs`, email `staff_seo_digest` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | IndexNow and sitemap limits | mig `0097` (`indexnow_*`), `1101_r35m_indexnow_backoff`, `0095` (`place_sitemap_file_urls`, `place_hubs_index`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Listing publish gate and redirects | mig `0022` (`app.publish_listing`, `app.unlist_listing`, `listing_redirects`, `app.car_page`, `app.sitemap_rows`, `vehicle_listings` new columns) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Listing intake queue | mig `0022` (`listing_intakes`, `listing_jobs`, `provider_calls`, `app.claim_listing_jobs`, `app.review_listing`, `app.listing_cost_report`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Editable site settings and content blocks | mig `0022` (`site_settings`, `site_content_blocks`, `app.public_site_settings`, `app.public_site_content`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Car copy written by itself: facts, structure, checks | mig `0061_seo`, `web/src/features/seo/copy.ts`, `CarCopyPanel` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Landing pages (places and uses) | mig `0061`, `0068_seo_speed`, `web/scripts/content/seo-content.json` | Take as is; rename CarmaCars nouns. | Exists: upgrade (7 service pages, 10 city pages, commercial; keep copy) |
| 13 | Guides (articles) and technical SEO details | mig `0061`, `0068`, `web/tests/lint/seo-audit.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Vehicle page tree, tiers and switches | mig `0097`, `web/src/features/vehicles/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Vehicle page sitemaps, IndexNow sweep, cost guardrails | mig `0097`, `web/src/lib/edge/page-cache.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | IndexNow back-off and hub sitemap | mig `0104_audit3_fixes`, `0102`, `web/src/server/seo-job.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Partner car titles, gearbox/colour case, trim address | mig `0104` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Intent landing pages and matching rules | mig `0095`, `web/src/features/seo/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Place pages mechanics | mig `0095`, `web/src/features/places/` | Take as is; rename CarmaCars nouns. | Exists: upgrade (`/locations/[city]` from `lib/locations.ts`) |
| 13 | Place request leads | mig `0095` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Extra rental search terms | mig `0098` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | AI crawler robots, llms.txt facts, answer blocks | `web/src/features/seo/crawlers.ts`, `facts.ts`, `llms.ts`, `web/src/components/AnswerBlock.tsx` | Take as is; rename CarmaCars nouns. | Exists: upgrade (`robots.ts` only) |
| 13 | Root-level sitemaps and Search Console submission plan | mig `0124`, `.github/workflows/gsc.yml`, `web/scripts/gsc.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Arranged mechanical work on per-car pages | mig `0123` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Stable public fleet order | mig `0126_fleet_order` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Search scope Full/Core and the crawler CPU guard | mig none for the scope (`program_settings.search_scope`), `l/edge/crawl-scope.ts`, `l/edge/bot-shield.ts`, `/admin/settings` Vehicle pages | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Every page in search and sitemap lastmod | mig `1100`, `docs/runbooks/release.md`, `features/seo/lastmod.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Index coverage buckets and IndexNow sizes | mig `1101`, `1103`, `features/seo/coverage.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | 01 Motors comparison pages | mig `1102`, `app.vpage_terms` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Turo-search landing pages | mig `2003` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Positive SEO copy rule and car data | mig `2000`, `2001` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Booking request form limits | mig `0019_booking_app` (`booking_min_notice_minutes`, `booking_open_request_limit`, `max_additional_drivers`, `max_baby_seats`, `request_note_max_chars`, `info_request_reply_hours`), `2670_r42_request_failures` | Adapt: quotes; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Site facts from settings | mig `0027_web_app` (`public.site_facts`, `public.handover_places`, `public.delivery_origin`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Sample photos for cars without photos | mig `0054`, `0065` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Real cars look like sample cars (page format) | mig `0073_real_car_listing_format`, `0074_car_seo_unique`, `web/src/app/cars/[slug]/page.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Studio stand-in images for real cars | mig `0073`, `web/src/features/listing/worker.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Address lookup gives the parts | mig `0130`, `maps/google.test.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Car card photo hover and swipe | `l/card-photos.ts`, `Effects`, `.car-card__deck`, `tests/e2e/card-photos.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Renter quick links and licence link in emails | mig `0681`, `f/portal/quick-links.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Logo watermark on public car photos | `pages.css`, `f/brand/draw-logo.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Customer reviews added from outside, with ratings on pages | mig `2002` | Take as is; rename CarmaCars nouns. | Exists: upgrade (4 hard-coded testimonials; keep only if real and linked) |
| 19 | Licence read checks | mig `0602_licence_reader`, `0130`, `f/licence`, `s/licence-read.ts`, `sa/driver-licence.ts`, `ch/11-07-licence-reader.md` | Adapt: customer ID; rename CarmaCars nouns. | Copy from CarmaCars |
| 19 | Renter profile changes after verification | mig `1110_r35x_renter_dob`, `1302_r35a_secondary_contact`, `s/self-profile.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 19 | Insurance claim and adjuster card at any status | mig `0183` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 19 | Identity review count = what is approved | mig `0780`, `99_r33l_admin_fixes.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 19 | What we still need from you (renter checklist) | mig `1203`, `features/portal/StillNeeded.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Unanswered queue | mig `1061_r35k_clock_partners_unanswered` (`unanswered_sla_minutes`), `2321_r37_calls_first`, `/admin/unanswered`, `/staff/unanswered`, `f/unanswered` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Bug report | mig `2340_r37_bug_reports`, `sa/bug-reports.ts`, `f/bug-report`, `api/bug-report` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Release 'What's new' feed for staff | mig `2730_r43_whats_new`, `docs/releases/*.md`, `scripts/gen-release-notes.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Scheduled operations jobs | mig `0020` (`app.job_ops_watch`, `app.job_deposits_due`, `app.job_expiry_watch`, `app.job_reconcile`), `0015` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Staff scorecard | mig `0033` (`app.staff_scorecard`), `/va/scorecard`, `/admin/staff/[id]/scorecard` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Find a renter, staff quotes, Turo trip import | mig `0033` (`app.staff_quote_request`, `app.save_turo_trip`), `/va/renters`, `/va/quotes/new`, `/va/turo` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Nobody real on staff yet and tasks close by rule | mig `0078` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | To do grouping and stale duplicate flags | mig `0104` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Staff To do without stale or duplicate tasks | mig `0325`, `app.task_merge_new`, `l/portal-ui/time.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Address autofill and official-form coverage tests | `f/forms/address-coverage.test.ts`, `f/official-forms/not-mapped.ts`, `f/blindspot/boxes.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Time-of-day-proof database tests | `supabase/tests/99_now_board.sql`, `99_lead_time_partner_pricing.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | No sideways scroll crawl | `web/src/styles/core.css`, `web/tests/lint/crawl-roles.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |

## R2. Quotes to booked jobs, payments and client portal

**Goal.** A quote becomes a booked, paid job without a phone call if the client wants it that way.

**Size.** L: about 20 migrations, 3 sessions.

**Build.**

- One quote per request with lines, add-ons, tax (HST), rush pricing; expiry, reminders, reopen; accept and schedule; staff "book it now" override.
- Stripe payments, pay links, one card charge, deposits on large jobs, saved card for recurring clients, refunds with limits, manual payments, extra charges after the job, balance chase.
- Service agreement e-sign on accept; document store; signed links.
- Client portal: jobs, quotes, invoices, photos, documents, profile, delete my account; change requests and cancellations with tiers; add hours (extensions).
- Discount games and promo codes (seasonal), exit intent, phone box; staff digests, reminders, booking-moment texts (crew on the way, job done).

**What changes for CleanGuys.**

- "Offer" is a quote; "Edit dates, same rate" is rescheduling at the quoted price; extensions are added hours.

**Acceptance (each is a test or a command).**

- [ ] E2E: client accepts a quote, signs, pays the deposit, the job appears on the Dispatch list unscheduled with an auto To-do.
- [ ] A refund above the Finance limit needs Admin; nobody approves their own.
- [ ] A quote left unanswered past its expiry returns to Sales as a lead and the client gets one reminder before that.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `renter_payment_receipt`, `renter_payment_failed`, `renter_booking_confirmed`, `staff_offer_approved_paid`, `staff_payment_failed`, `renter_offer_ready`, `renter_offer_reminder`, `renter_offer_expired`, `renter_offer_withdrawn`, `renter_request_declined`, `renter_request_needs_info`, `renter_booking_cancelled`, `renter_booking_cancelled_by_us`, `renter_booking_reminder`, `renter_change_request_received`, `renter_change_request_approved`, `renter_change_request_declined`, `renter_change_proposed`, `renter_change_proposal_reminder`, `renter_change_proposal_expired`, `renter_change_applied`, `renter_agreement_ready`, `renter_agreement_signed`, `renter_agreement_version`, `renter_signing_code`, `document_signing_code`, `renter_refund_issued`, `renter_balance_overdue`, `renter_game_code`, `renter_game_code_reminder`, `renter_game_code_reminder_3d`, `renter_promo_expiry_1d`, `renter_promo_expiry_3d`, `renter_accounts_merged`, `renter_staff_message`, `staff_change_request_received`, `staff_change_proposal_answered`, `staff_renter_replied`, `staff_cancellation_received`, `staff_dispute_opened`, `staff_approval_needed`, `staff_digest_hourly`, `staff_digest_morning_admin`, `staff_digest_eod_admin`, `staff_digest_morning_va_cs`, `staff_digest_eod_va_cs`, `staff_digest_morning_va_sales`, `staff_digest_eod_va_sales`, `staff_digest_morning_va_finance`, `staff_digest_eod_va_finance`, `renter_extension_requested`, `renter_extension_approved`, `renter_extension_declined`, `renter_extension_confirmed`, `staff_extension_requested`, `renter_extra_charge`, `renter_final_statement`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys | Status |
|---|---|---|---|---|
| 2 | Self-QA checks | `web/scripts/selfqa-checks.mjs`, `l/selfqa-checks.test.ts` | Adapt: same engine, CleanGuys nouns and rules. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 3 | Google Maps daily caps | mig `0113_maps_daily_cap`, `i/maps/{budget,address-book}.ts` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 4 | Account merge | mig `0955_r35y_account_merge`, email `renter_accounts_merged` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 5 | In-window access | `docs/permissions.md` s2 | Adapt: open job. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 5 | View-as (read-only) | `l/security/view-as-guard.ts`, `s/view-as.ts`, `api/view-as/{start,exit}`, mig `0036_sign_in`, `2425_r40_view_as_unonboarded_field`, `/read-only` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 5 | Forced acceptance of updated terms | mig `0721_updated_terms_acceptance`, `f/terms`, `s/terms.ts`, `/admin/settings/terms` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 5 | Account deletion | `sa/account-deletion.ts`, mig `0390_native_apps`, `0391_native_apps_guides` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 6 | Security notice emails | emails `account_security_notice`, `owner_bank_details_changed` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 6 | Change own sign-in email | mig `0742_r33h_change_own_email` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 6 | Phone without SMS (abroad) | mig `0843_hotfix_contact_phone` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 7 | Customer (renter) portal | `web/src/app/account/*`, `f/portal`, mig `0028_renter_portal`, `0152_renter_portal_design`, `0452_portals_guides`, `1203_r35h_still_needed`, `2422_r40_guides` | Adapt: jobs, quotes, invoices. | Done (R2) |
| 8 | Bookings search | mig `0200_bookings_search` | Adapt: job no.. | Done (R3.2, 0042: jobs search) |
| 8 | XLSX/CSV/ZIP export | `l/xlsx.ts`, `l/zip.ts`, `app/admin/reports/export`, `api/payments/export` | Take as is; rename CarmaCars nouns. | Done (R3.2, 0042: payments CSV; ledger CSV and PDF in 0046) |
| 8 | PDF generation | `s/pdf-jobs.ts`, `api/jobs/pdf`, mig `0032_pipeline_documents` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Email volume pacing | mig `0583_email_volume`, `ch/11-06-email-volume.md` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Limit-reached falls back to text | mig `0212_email_limit_texts` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Inbound email | `infra/cloudflare/email-forwarder/worker.js`, `l/platform/inbound-email.ts`, `api/inbound/{ask,turo}` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Email aliases and reply-to desks | `docs/email-aliases.md`, mig `0026_reply_to_alignment` | Adapt: same engine, CleanGuys nouns and rules. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Text alerts (customer choice) | mig `0096_text_alerts`, `sa/notify-channel.ts`, `/account/notifications`, `/owner/notifications` | Take as is; rename CarmaCars nouns. | Done (R3.2, 0042) |
| 9 | Staff quiet hours + focus mode | mig `0466_staff_alerts_features`, `1872_r35gaps4_staff_quiet_texts_emails` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Staff digests | emails `staff_digest_*`, `staff_weekly_summary`, `emails/src/emails/_digest.mjs`, `f/notifications`, mig `0583_email_volume` | Adapt: same engine, CleanGuys nouns and rules. | Done (R2) |
| 9 | Web push + native push | `f/push`, `l/push/{webpush,fcm}.ts`, `s/push.ts`, `api/jobs/push`, mig `0300_push_notifications`, `0463_customer_push_topics`, `0523_alert_prompts_app_links`, `scripts/deploy/vapid.sh` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | One alert per booking moment | mig `0970_r35z_roles_alerts` | Adapt: crew late. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Customer push topics | mig `0463_customer_push_topics` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Reminders engine | mig `0181_no_evening_reminder`, `0199_interview_reminder_text_only`, `2590_r41_reminders` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Calendar invites (ICS) | `api/booking-ics/[token]`, `api/townhall-ics`, `api/ical/[token]` | Take as is; rename CarmaCars nouns. | Done (R3.2, 0042) |
| 9 | Booking moments messages | mig `0430_booking_moments`, emails `renter_trip_started`, `renter_trip_checkin` | Adapt: crew on way/done. | Done (R2) |
| 9 | Guide/guides links in emails | mig `0681_licence_link_emails` | Adapt: same engine, CleanGuys nouns and rules. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 10 | Caller's own mobile | `f/phone/my-number.ts`, mig `2460_r40_caller_mobile`, `2461_r40_calls_guides` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Not yet (R2 queue; was: Copy from CarmaCars) |
| 10 | Call lanes (Fleet vs CS) | mig `0970_r35z_roles_alerts`, `/staff/fleet/calls` | Adapt: dispatch vs sales. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Not yet (R2 queue; was: Copy from CarmaCars) |
| 10 | Calls first rule | mig `2321_r37_calls_first` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Not yet (R2 queue; was: Copy from CarmaCars) |
| 12 | Request-failure follow-up | mig `2670`, `2671` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 14 | Discount games (customer) | `f/games`, `api/games`, mig `0069`, `0081`, `0100`, `0101`, `0170`, `0171`, `0172`, `0176`, `0353`, emails `renter_game_code*`, `/staff/game-leads` | Adapt: same engine, CleanGuys nouns and rules. Defaults per `0081`: first game after 1 car page or 15 seconds; the 14-day dismissed wait is gone (`game_dismiss_days` keeps the drawn prize 14 days). | Done (R2) |
| 14 | Phone number box (gate) | `f/phone-gate`, `api/phone-gate`, mig `0280`, `0490` | Adapt: same engine, CleanGuys nouns and rules. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 14 | Exit intent | mig `0101` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 14 | Greeting by name | mig `0324`, `ch/11-06-greeting-name.md` | Admin To do greeting name only (Settings > My profile stores `users.greeting_name`, mig `0324`); it is not a returning-visitor greeting (that is `0100`/`0060`, see Live chat). | Not yet (R2 queue; was: Copy from CarmaCars) |
| 15 | Promo codes + expiry | mig `0161`, emails `renter_promo_expiry_*` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 15 | My discounts | mig `2423`, `/account/rewards` | Take as is; rename CarmaCars nouns. | Exists: tiers, birthday code and holiday promo codes, no points (mig `0096`, REQ-056) |
| 16 | One offer per request | `f/offers`, `/admin/offers/new`, `/staff/offers/new`, `/staff/quotes/new`, mig `0129`, `0177`, `1300` | Adapt: same engine, CleanGuys nouns and rules. | Done (R2) |
| 16 | Choices drive charges | mig `0250`, `ch/11-04-send-an-offer-one-flow.md` | Adapt: same engine, CleanGuys nouns and rules. | Done (R2) |
| 16 | Offer expiry, reminders, reopen | mig `0502`, `0569`, `0741`, emails `renter_offer_*` | Adapt: same engine, CleanGuys nouns and rules. | Done (R2) |
| 16 | Instant book / Book now choice | mig `1304`, `2430`, `s/book-now.ts` | Adapt: same engine, CleanGuys nouns and rules. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Book it now (staff override) | mig `0770`, `0810`, `/admin/bookings/new` | Adapt: same engine, CleanGuys nouns and rules. | Done (R2) |
| 16 | Booked when accepted | mig `0540`, `0184` | Adapt: same engine, CleanGuys nouns and rules. | Done (R2) |
| 16 | Drafts (finish later) | mig `0148` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Manual rentals + rentals in progress | mig `0046`, `0072`, `0195`, `/staff/field/rentals/new` | Adapt: walk-in jobs. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Booking page (six sections) | `/admin/bookings/[number]`, `f/booking-page`, `f/booking-sections` | Adapt: same engine, CleanGuys nouns and rules. | Done (R2) |
| 16 | Renter walkthrough + Do this next | `/account/bookings/[number]/walkthrough`, `f/walkthrough`, mig `0291`, `1203`, `2422` | Adapt: job prep. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Change requests and proposals | `/account/bookings/[number]/change`, `s/portal/change.ts`, mig `0040`, `0502`, emails `renter_change_*` | Adapt: same engine, CleanGuys nouns and rules. | Done (R2) |
| 16 | Edit dates, same rate | mig `1066`, `1200`, `2370` | Adapt: same engine, CleanGuys nouns and rules. | Done (R2) |
| 16 | Extensions | `/account/bookings/[number]/extend`, mig `0480`, `0482`, `1201`, emails `renter_extension_*` | Adapt: add hours. | Done (R2) |
| 16 | Cancellation tiers + non-refundable | `/account/bookings/[number]/cancel`, mig `0003`, `0241` | Adapt: same engine, CleanGuys nouns and rules. | Done (R2) |
| 16 | Change the item | mig `0910`, `1500` | Adapt: reassign crew. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Pricing: rate cards + overrides | mig `0003`, `0271`, `/admin/vehicles/bulk-rates`, `f/rates` | Adapt: service price list. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Lead-time pricing | mig `0360` | Adapt: rush. | Done (R2) |
| 16 | Add-ons | `f/addons`, `/staff/addons`, `/account/bookings/[number]/addons/pay`, mig `0066`, `1109` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 16 | Tax rules | mig `0112`, `0175`, `0873`, `1105` | Adapt: same engine, CleanGuys nouns and rules. | Done (R2) |
| 16 | Delivery priced by distance | `f/delivery`, `l/delivery.ts`, mig `1403`, `1701` | Adapt: travel fee. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Secondary contact | mig `1302` | Take as is; rename CarmaCars nouns. | Done (R3.2, 0042) |
| 16 | Insurer-billed rentals | mig `0163`, `0183`, `0191`, `0234`, `2310`, `2510`, `/admin/insurers` | Adapt: insurance claim work. Car-only row: reuse the pattern only. | Not needed (car only) |
| 16 | Wallet + calendar link | `f/wallet`, `s/wallet.ts`, `app/account/bookings/[number]/wallet`, mig `0215` | Take as is; rename CarmaCars nouns. | Done (R3.2, 0042: calendar link; no wallet pass) |
| 17 | Stripe payments | `i/payments/stripe.ts`, `s/pay-card.ts`, `/account/bookings/[number]/pay`, `s/stripe-events.ts`, `api/webhooks/stripe` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 17 | Pay links | `/pay/[token]`, `s/{paylink,pay-token}.ts`, mig `0260` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 17 | One card charge | mig `0680` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Sign and pay on one page | mig `0185`, `0750` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 17 | Card payments outside + Stripe link | mig `0201`, `1081` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Manual payments (cash, e-Transfer) | mig `0044`, `0970`, `sa/manual-records.ts` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 17 | Payments view (Finance) | `/admin/payments`, `/staff/payments`, `f/money`, `api/payments/export`, mig `0151` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 17 | Deposit holds | `s/deposit-auto.ts`, `api/jobs/deposits`, mig `0261`, `0262`, `0541`, `0582`, `2650`, `0213` | Adapt: large job deposit. | Done (R2) |
| 17 | Refunds and disputes | mig `0005`, `0032`, `s/agreements/dispute-pack.ts`, email `renter_refund_issued`, `staff_dispute_opened` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 17 | Extra charges after the rental | mig `0542`, `0750`, `1402`, emails `renter_extra_charge`, `renter_final_statement` | Adapt: same engine, CleanGuys nouns and rules. | Done (R2) |
| 17 | Balance overdue chase | email `renter_balance_overdue` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 17 | Dev fake payments | `api/dev/fake-payments`, `i/payments/fake.ts` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 18 | In-house e-signature everywhere | `f/signing`, `s/signing/{certified,content,prepare}.ts`, `api/sign/prepare`, mig `0154`, `0186`, `0193`, `0720`, `0790` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 18 | Sign links and sign-now | `/sign/agreement/[token]`, `/sign/driver/[token]`, `/sign/owner/[token]`, `/admin/bookings/[number]/sign-now`, `s/sign-requests.ts` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 18 | Agreement generation, versions, wording per booking | `s/agreements/{bundle,versions}.ts`, `s/agreement-auto.ts`, `api/jobs/agreements`, `api/agreement-version/[token]/[which]`, mig `0154`, `0178`, `0198`, `0542` | Adapt: service terms. | Done (R2) |
| 18 | Paper signature fallback (refused) | mig `0044`, `0790`, mig `0720` | No paper signature for anyone since `0720` (`app.no_paper_guard` refuses it); every agreement goes through e-signature; old paper records stay readable and voidable. | Done (R2) |
| 18 | Document store | `f/documents`, `s/files.ts`, `app/*/documents/[id]`, mig `0001`, `0032`, emails `owner_document_due`, `staff_expiry_watch` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 18 | Forms drafts | mig `0022`, `0094` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 18 | Legal texts for lawyer | mig `0051`, `0053` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 26 | Approvals | email `staff_approval_needed`, mig `0012` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 26 | View-as and portals list | `/admin/portals` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 26 | New-request pulse | mig `1055` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 29 | Account merge | mig `0955` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 3 | Google Maps SKU caps as settings | mig `0113_maps_daily_cap`, `2120_r36x_ca_addresses`, `l/forms/` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 3 | Email day limit wording from settings | mig `0869`, `0900`, `f/usage` (`cfEmailSentence`) | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 5 | Staff inactivity lock | mig `1060_r35k_staff_onboarding` (`staff_inactive_lock_days` 10, `staff_inactive_warn_days` 7, `app.job_staff_inactivity`, `staff_profiles.last_seen_at`, `lock_reason`), `1062`, email `staff_inactivity_warning`, alert `staff_inactive_locked` | Take as is; rename CarmaCars nouns. | Done (R4.1, 0050: 5 days, warned on day 3, owner rule 2026-11-20) |
| 6 | Assistant portal limits | mig `0031` (`app.va_list`, `app.va_read`, `app.va_do`, `app.va_guard_booking_edit`, `app.investor_do`, `staff_blocked_terms`, `task_rules approve_refund`/`investor_request`) | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 6 | Finance works the Partners section | mig `1061` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Email footer contact values | mig `2427_r40_outbox_contact_values`, `1851_r35g2_phone_number`, `emails/build.mjs` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Outbox decisions, consent and suppression | mig `0018` (`app.has_marketing_consent`, `app.email_suppressed`, `app.unsubscribe`, `app.outbox_record_bounce`) | Take as is; rename CarmaCars nouns. | Done (R2) |
| 9 | Send priority classes and daily cap rules | mig `0018` (`notify_daily_cap`, `notify_monthly_cap`, `notify_class_limits`, `notify_marketing_*`, `notify_backoff_minutes`, `notify_sending_lock_minutes`, `notify_max_attempts`), `0043_email_cap`; function `app.outbox_claim` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Notification jobs and run keys | mig `0023_notification_wiring` (`app.job_notify_reminders`, `app.job_notify_scheduled`) | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Emails carry no numbered-company name | `emails/src/brand.mjs`, `emails/src/layout.mjs`, `emails/check.mjs`, mig `0023` (`notify_photo_base_url`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Reply-to resolution order | mig `0025`, `0026_reply_to_alignment` (`email_aliases`, `email_reply_to`, `app.email_reply_to_for`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Hand-added charge line emails | mig `0024_gap_fixes` (`app.manual_charge_after`, `app.ntf_payload_base`) | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Email cap protects sign-in emails | mig `0043_email_cap` (`app.auth_emails_today`, `app.outbox_defer`, `app.email_usage`, `notify_class_limits`, `notify_cap_warn_bps`), `supabase/functions/send-outbox` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Statement and invoice emails with PDFs | mig `0032_pipeline_documents`, `0033_gap_close` (`app.statement_mail_due`, `app.statement_mail_release`, `app.outbox_file_refs`, `app.send_insurer_invoice_email`), `web/src/server/statement-mail.ts`, `/api/jobs/statements` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 9 | No typed days or amounts in emails | mig `0051` (`app.ntf_setting_words`), `supabase/seed/0051_gen_catalogue.mjs` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Text alert routing rules | mig `0096_text_alerts`, `web/src/features/phone/` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Text quiet hours end on the Toronto clock | mig `0282_text_quiet_end_clock` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Alerts asked at the right moment | mig `0523` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 9 | Quiet-hours summary | mig `0970` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 14 | Discount game settings | mig `0069_discount_games` (`game_*`), `0081`, `0094`, `0172`, `0176`, `0353`, `f/games` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 14 | Phone-number box limits | mig `0280_phone_gate`, `0490_phone_gate_four_photos` (`phone_gate_*`), `sa/phone-gate.ts`, `api/phone-gate` | Adapt: quote form; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 14 | Contact-capture follow-up | mig `0090_contact_capture` (`capture_*`), `0320` (`capture_followup_days`), email `renter_continue_request` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 14 | Live chat settings | mig `0060` (`chat_*`), `0100` (`chat_greeting_topic_text`), `0370` (`chat_auto_close_minutes`), `2751_r43_auto_reply_after_staff` (`auto_reply_after_staff_minutes`) | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 14 | Game prizes, draw and code rules | mig `0069_discount_games` (`game_prizes`, `game_claims`, `game_plays`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R2) |
| 14 | When the game shows and what it never does | mig `0069`, `web/src/features/games/rules.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R2) |
| 14 | Game claim lead, task, emails, retention | mig `0069`, `/admin/leads`, `/va/game-leads`, `/admin/settings/discount-games` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R2) |
| 14 | Game timing, re-show and booking-form offer rules | mig `0081_games_timing_booking` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 14 | Card pack game, rare prizes and the prize table | mig `0081` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 14 | Address lookup fills the parts in admin forms and abroad | `address-parts.ts`, `api/address`, `api/address/place`, `address-autofill.spec.ts` (17 fields) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 14 | Saved game prize pops up once a visit | mig `0176_games_repop_play_again`, `f/games/{rules,GameGate,GamePopup}`, `games.css` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 14 | Play again keeps the better prize | mig `0176` (`app.game_start_core`, `app.game_prize_value`, `app.game_keep_better`, `app.server_game_claim` refuses a closed play `kept_other`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 14 | Discount game visit rules and Preview | mig `0353`/`0100` settings, `f/games/rules.ts`, e2e `games-0100.spec.ts`, `games-preview.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 14 | Canadian address database | mig `2120`, `integrations/maps/address-book.ts` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 15 | Promo code end dates and reminders | mig `0161_promo_code_expiry` (`promo_reminders`, `app.promo_reminders_run`, `app.promo_code_problem`, `public.server_my_promo_codes`), suite `99_promo_expiry.sql` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 16 | Offer lifetime and reminders | mig `0016_request_to_book` (`offer_expiry_hours`), `0018` (`notify_offer_reminder_hours`, `notify_offer_halfway_below_hours`), `0064` (`stale_request_expire`, `stale_request_email_renter`), `0569`, `0741` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 16 | Recovery emails (abandoned steps) | mig `0062` (`recovery_emails_enabled`, `recovery_request_hours`, `recovery_offer_hours`, `recovery_pay_minutes`, `recovery_change_hours`, `recovery_second_hours`, `recovery_max_emails`, `recovery_send_from_hour`, `recovery_send_until_hour`), emails `renter_recovery_request`, `_offer`, `_pay`, `_change` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Request that fails is kept | mig `2670_r42_request_failures` (`app.request_refusal`, `booking_request_failures`, `server_booking_request_failed`, `server_request_failures`), `2672`, `ch/11-12-r42-request-failures.md` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Licence and selfie requirements | mig `0130` (`booking_licence_required`, `booking_licence_selfie_required`), `0602` (`licence_auto_approve`, `licence_primary_ontario`), `0019` (`other_licence_for_review`), `f/licence` | Adapt: customer ID; rename CarmaCars nouns. | Not needed (car only) |
| 16 | Booking change windows | mig `0040_operations_gaps` (`booking_change_accept_hours`, `booking_change_reminder_hours`, `booking_change_lead_hours`, `booking_driver_link_hours`), `0066` (`addon_portal_cutoff_hours`), `0046` (`manual_rental_past_max_days`), `0139` (`staff_max_rental_days`) | Adapt: job changes; rename CarmaCars nouns. | Done (R2) |
| 16 | Price and policy defaults | mig `0271_weekend_above_daily` (`weekend_premium_bps`), `0079` (`cancel_refund_*`), `0241` (`non_refundable_min_days`), `0058` (`custom_price_max_discount_bps`), `0064` (`default_km_allowance_per_day`), `0161` (`promo_default_valid_days`), `0230` (`card_types_accepted`), `1304` (`instant_book_repeat_enabled`, `instant_book_min_rentals`), `2430` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R2) |
| 16 | Lead-time pricing tiers | mig `0360_lead_time_pricing` (`lead_time_enabled`, `lead_time_tiers`, `lead_time_insurer`), `0361` (`partner_discount_bps`), `2370_r38_short_notice_waiver` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R2) |
| 16 | Booking status machine and database guards | mig `0016_request_to_book` (`app.booking_before_write`, `app.request_booking`, `app.adjust_booking`, `app.reprice_booking`, `app.send_offer`, `app.approve_offer`, `app.request_offer_change`, `app.decline_booking_request`, `app.withdraw_offer`), `ch/0016_request_to_book.md` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Offer versions and booking history | mig `0016` (`booking_offers`, `booking_events`, `app.log_booking_event`, `app.issue_offer`, `app.close_offer`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Expired offer closes the request, staff can reopen | mig `0016_request_to_book` (`offer_expiry_hours` 24, `app.job_offers_expire`), `0025_owner_answers` (`app.expire_offers`, `app.reopen_expired_request`) | Take as is; rename CarmaCars nouns. | Done (R2) |
| 16 | Promo codes (rules) | mig `0016` (`promo_codes`, `promo_redemptions`, `app.promo_code_problem`, `app.apply_promo_code`, `app.remove_promo_code`, `app.promo_discount_cents`, charge types `promo_discount`, `staff_discount`) | Take as is; rename CarmaCars nouns. | Done (R2) |
| 16 | Insurer share and provisional dates | mig `0016` (`bookings.bill_to`, `insurer_*`, `dates_provisional`, `renter_due_at_booking_cents`, `app.booking_insurer_share`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 16 | Insurer invoice numbering and receipts | mig `0016` (`insurer_invoices`, `app.draft_insurer_invoice`, `app.record_insurer_payment`, `insurer_invoice_number_seq`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 16 | Reviews (submission rules) | mig `0016` (`reviews`, `app.submit_review`, `app.public_reviews`, `app.guard_review`) | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Booking numbers and permission rules for the flow | mig `0016` (`booking_number_seq`, RLS on the seven new tables, `renter_bookings`/`owner_bookings` views) | Take as is; rename CarmaCars nouns. | Done (R2) |
| 16 | Public request submission (one transaction) | mig `0019_booking_app` (`app.submit_booking_request`, `bookings.request_key`, `request_details`), `ch/0019_booking_app.md` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R2) |
| 16 | Request rate limits | mig `0019` (`app.rate_limit`, `app.request_ip`, `app.public_rate_check`) | Take as is; rename CarmaCars nouns. | Done (R2) |
| 16 | Quote and availability search | mig `0019` (`app.price_quote`, `app.quote_booking`, `app.search_available`, `app.age_band`), `public` wrappers `quote_booking`, `search_available` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Exists: upgrade (quote form and client job request; priced by hand in Admin)) |
| 16 | Browser vs server action split | mig `0019` section 1, `supabase/tests/04_rls.sql` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Agreement opening and signature records | mig `0019` (`app.open_rental_agreement`, `app.record_signature`, `app.complete_signature_request`, `app.attach_signed_agreement`, `rental_agreement_number_seq`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R2) |
| 16 | Confirmation under a vehicle lock | mig `0019` (`app.record_booking_payment`, `app.confirm_unpaid_booking`, `app.booking_payment_capture_failed`, `webhook_events`) | Take as is; rename CarmaCars nouns. | Not needed (car only) |
| 16 | Identity and coverage uploads and retention | mig `0019` (`verification_uploads`, `app.review_verification_upload`), `0020` (`verify_renter`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 16 | Questions from staff on a request | mig `0019` (`booking_info_requests`, `app.ask_booking_info`, `app.reply_booking_info`, `app.close_booking_info`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Renter cancel, extend and change rules (as built) | mig `0019` (`app.cancel_booking`, `app.request_extension`, `app.apply_booking_change`, `booking_change_requests`), `0020` task triggers | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R2) |
| 16 | One task per event (merged design) | `ch/0019_0020_integration.md`, mig `0019`, `0020` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Vehicle classes, deposit tiers, km choices | mig `0025` (`vehicle_classes`, `vehicle_class_links`, `deposit_tiers`, `km_allowance_choices`, `app.set_vehicle_classes`, `app.rate_card_choices`, `app.set_vehicle_deposit`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 16 | Age rule and percentage-of-rate fees | mig `0025` (`fee_defaults`, `app.fee_per_day`, `fee_types.change_vehicle`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 16 | Delivery fee rules and airports | mig `0025` (`app.delivery_fee`, `app.apply_booking_places`, `app.set_booking_places`, `airports`, `bookings.pickup_location_kind`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 16 | Review request hold on problem bookings | mig `0025` (`review_request_decisions`, `app.booking_review_problems`, `app.decide_review_request`, trigger `marketing_sends_review_guard`) | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Staff-proposed booking change and amendment | mig `0040_operations_gaps` (`app.propose_booking_change`, `app.job_booking_changes`, `app.open_booking_amendment`, `app.sign_booking_amendment`, `app.attach_signed_amendment`), `web/src/features/agreement/amendment.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Earlier requests attach on verified email | mig `0040` (`app.account_email_verified`, `account_links`) | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Add a rental by hand (rules) | mig `0046`, `0049` (`/admin/bookings/new`, `/va/.../new`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Add-ons catalogue (rules) | mig `0066_add_ons` (`addons`, `app.addons_resolve`, `booking_addons`, `booking_line_items.booking_addon_id`) | Take as is; rename CarmaCars nouns. | Done (R2) |
| 16 | Add-ons on a booking and money | mig `0066` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 16 | Pickup fee default | mig `0079` | Take as is; rename CarmaCars nouns. | Not needed (car only) |
| 16 | Listing gates relaxed (no roadblocks) | mig `0070_listing_no_roadblocks` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Draft autosave and Unfinished rentals | mig `0148_long_rentals_2` (`rental_drafts`), door `ops_read drafts/draft_get`, `ops_do draft_save/draft_close` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Hold the car while I finish | mig `0148` | Adapt: crew; rename CarmaCars nouns. | Not needed (car only) |
| 16 | Merge duplicate renters | mig `0148`, door `ops_read renter_duplicates`, `ops_do renter_merge` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Offer sign-in link for unconfirmed renters | mig `0148` (`app.offer_continue_link`, 0090 link) | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Staff-made offer housekeeping | mig `0148` (`app.booking_price_spec`), `deliveryDistance` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Request claim ("I'm answering this") | mig `0177_one_offer_per_request` (`request_claims`, `app.request_answer_guard`), `f/offers/claim.ts`, suite `99_offer_claims.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | One answer enforced in the database | mig `0177` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Sales wait before answering | mig `0177`, Program settings > Booking requests and offers | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Why the answer buttons are off | `ch/2026-10-28-sales-request-answer`, `f/offers/claim.test.ts`, e2e `sales-request-offer.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Sales opens a booking waiting for payment | mig `0184_sales_sees_pending_payment` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Amounts typed before or after tax | mig `0175_tax_included_prices` (`app.price_lines.rate_sheet_rental_cents`, `app.price_quote` staff options, `price_tax` included/plus from 0112), `f/sales/taxIncluded.ts`, `TaxModeToggle.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Discounts apply to the rental charge only | mig `0186_esign_no_code_discount_scope` (`app.price_lines`, `app.promo_discount_cents`, `app.preview_extension`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Staff assistant tax-included arguments | `f/assistant`, `ch/2026-10-27-tax-included-prices` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Renters complete the agreement's missing details | mig `0195`, `f/portal/CompleteDetails.tsx`, `renter-details.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Cars filters make, model, colour | `ch/2026-10-31-hiring-calls-and-fleet-filters` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 16 | Review screen mode conversion fix | `f/sales/taxIncluded.ts` (`convertBoxes`), `f/admin/BookingReview.tsx`, e2e `release-21b.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Send an offer as seven steps | mig `0250_choices_drive_charges` (SCHEMA_MARKER 0250), `f/offers/{OfferComposer,model}.ts(x)`, `f/admin/BookingReview.tsx`, `f/supply/ManualRentalForm.tsx`, `missingFields` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Requests and offers queue and All bookings rows | mig `0332`, `0333`, `f/bookings-now/{parts,RequestsQueue,BookingRows}.tsx`, `app.booking_cards` (`ops_read booking_cards`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Short-notice and ahead-of-time price interplay with the weekend rule | mig `0360`, `0271` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 16 | Duplicate expired requests are archived | mig `0780` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Filter chips and Requests numbers | `ListFilters`, `chipHref`, mig `0741` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Replaced by / Replaces notes | mig `0810` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 16 | Change the car before pickup | mig `0910`, `app.car_change`, `99_r35w_booking_ops.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 16 | Sales gets a renter ready | mig `1106`, `features/booking-page/readiness.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Deposit timing settings | mig `0261_deposit_pickup_day` (`deposit_timing`, `deposit_auto_hour`), `0155` (`deposit_hold_capture_hours`, `deposit_auto_capture`, `deposit_toll_window_days`, `deposit_auto_max_age_days`), `0187` (`deposit_release_reminder_days`), `0262` (`debit_deposit_multiplier`), `0750`, `0541`, `2650` (`deposit_extended_holds`), `s/deposit-auto.ts` | Adapt: job deposit; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Delivery price by distance | mig `1403_r35b_delivery_distance` (`delivery_base_cents`, `delivery_included_km`, `delivery_per_km_cents`, `delivery_road_factor`), `1701_r35fix_delivery_origin` (`delivery_origin_address`, `company_latitude`, `company_longitude`), `l/delivery.ts`, `f/delivery` | Adapt: travel fee; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Add-ons not returned | mig `1108_r35x_invoices_unreturned` (`unreturned_*`, `app.agreement_extra`), `f/deposit-review` | Adapt: equipment; rename CarmaCars nouns. | Not needed (car only) |
| 17 | Pay again and Apple Pay note | `s/pay-token.ts`, `s/pay-card.ts`, `ch/10-31-pay-again-after-refusal.md`, `ch/10-31-apply-pay-note.md`, `ch/11-04-pay-link-confirms.md` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Link outside payment to a booking | mig `1081_r35l_stripe_link`, `s/stripe-events.ts`, `ch/11-08-r35-live-map-speed-stripe-link.md` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Card payment guard settings | mig `0129` (`stripe_moto_enabled`), `0230`, `0262_debit_deposit`, `0750`, `2650`, `s/pay-card.ts` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Issue an approved refund | mig `0032` (`app.refund_issue_begin`, `app.refund_issue_finish`, `app.deposit_preview`) | Take as is; rename CarmaCars nouns. | Done (R2) |
| 17 | Generated documents and who may download | mig `0032` (`generated_documents`, `app.pdf_facts`, `app.file_access`, `app.file_record`), routes `/files/<kind>/<record>`, `/d/<token>` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Paid before signing (rules) | mig `0185_paid_before_signing` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 17 | Deposit release reminders without a release date | mig `0187_portal_emails_deposits` (`app.job_deposits_due`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 17 | Card payment hotfix (extended authorization refusal) | `ch/2026-10-30-card-hold-no-extended-authorization`, `s/pay-card.ts`, `i/payments/stripe` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Record a card payment taken outside the site | mig `0201_card_payment_outside` (`app.record_card_payment`), `f/money/CardTools.tsx`, `ops_do record_card_payment` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Deposit hold link by text before pickup | mig `0213_deposit_link_text`, `s/deposit-guard.ts` (`sendDepositLinks`), `s/paylink.ts`, suite `99_deposit_link_text.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 17 | Staff pay links take the booking's cards | mig `0213`, `s/pay-card.ts` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Text first by default | mig `0213`, `0212`, `f/offers/model.ts`, `OfferComposer.tsx` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Deposit hold on the pickup morning | mig `0261_deposit_pickup_day` (`deposit_timing`, `deposit_auto_hour`), `s/deposit-auto.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 17 | Higher deposit on a debit or prepaid card | mig `0262_debit_deposit` (`debit_deposit_multiplier`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 17 | Pay link paid in full confirms the booking | mig `0260` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 17 | Booking Money tab: Rental charges and Security deposit | mig `0582`, `f/money/{BookingMoney.tsx,money-panels.ts}`, e2e `booking-money-panels.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 17 | Deposits stay holds, with re-authorize | mig `0541`, `f/payments/stripe.ts` | Take as is; rename CarmaCars nouns. | Not needed (car only) |
| 17 | Charge the renter and deposit reasons | mig `0750`, `f/booking-page/BookingPage.tsx`, `f/money/charge-reasons` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 17 | Expired deposit holds | mig `0750` | Take as is; rename CarmaCars nouns. | Not needed (car only) |
| 17 | Debit deposit processing fee | mig `0750` | Take as is; rename CarmaCars nouns. | Not needed (car only) |
| 17 | Finance countdowns | mig `1010`, `app.drr_countdowns` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 18 | Booking-level agreement versions | mig `0542`, `0900` (`app.agreement_changes`), `0154` (`agreement_claim_check`, `esign_strict`, `esign_typed_fallback`, `esign_code_required`, `esign_code_minutes`), `s/signature-lines.ts` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 18 | Signatures on paper | mig `0044` (`paper_signatures`, `app.record_paper_signature`) | Take as is; rename CarmaCars nouns. | Not needed (car only) |
| 18 | Signing without crashing: prepare per document, copies as jobs | mig `0077`, `/api/sign/prepare`, `/api/jobs/pdf` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 18 | Official PDF filled without re-writing it | `pdf-update.ts`, mig `0122_form_fillers` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not needed (car only) |
| 18 | Agreement rendering fixes | agreement PDF render, mig `0122` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 18 | E-sign steps for every signature | mig `0193_esign_everywhere`, `f/signing/{terms,EsignFlow,PackageSignForm,certificate}.ts(x)`, `s/actions/esign.ts`, `s/signing/certified.ts`, email `document_signing_code`, suite `99_esign_everywhere.sql` | Take as is; rename CarmaCars nouns. | Done (R2) |
| 18 | E-sign one-time code optional | mig `0186`, `0154`, `f/signing/EsignFlow.tsx`, `certificate.ts` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 18 | Edit the agreement (every printed field) | mig `0183_staff_docs_insurer_agreement` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 18 | Agreement wording per booking (Edit the wording) | mig `0198_agreement_wording`, `booking_clause_overrides`, `agreement_clauses`, `f/agreement/wording.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 18 | Legal name alone on invoices, receipts and statements | mig `0321`, `0322`, `f/documents/pdf.ts`, `pdf-company.test.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 19 | Staff upload a renter's documents | mig `0183` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |
| 26 | Staff assistant: model, tools and confirm flow | mig `0080`, `web/src/features/assistant/tools.ts`, `api/staff/assistant` | Take as is; rename CarmaCars nouns. | Not yet (R2 queue; was: Copy from CarmaCars) |

## R2b. iOS and Android apps (owner rule 2026-11-13)

**Goal.** CleanGuys is in the App Store and Google Play as its own app: clients and crews use the same app; crew screens arrive in the app when R3 ships, with no new store build.

**Size.** M: 1 migration (push device kinds), 1 to 2 sessions, plus store review time.

**Build.**

- Copy CarmaCars' store app: `apps/carmacars/` (Capacitor shell, `capacitor.config.ts`, `scripts/{gen-assets,native-setup,check-app}.mjs`, `ios-project.rb`, `store/ios`, `store/android`, `www` offline screen) to `apps/cleanguys/`; `wf/apps.yml` to `.github/workflows/apps.yml` (manual builds only); `docs/apps/{publish,store-listing}.md` to `docs/apps/`; `web/src/lib/native/{bridge,shell,camera}.ts`, `web/src/features/app-shell/*`, `web/src/server/app-shell.ts`, `web/src/app/app/route.ts`, `web/src/lib/push/fcm.ts`, `api/app-links/{apple,android}`; mig `0390_native_apps`, `0391_native_apps_guides`.
- CleanGuys branding: app name, bundle and package id `<reverse domain>.app` (setting), icon, splash, status bar and alert colours from the brand tokens, user-agent tag `CleanGuysApp/1`, alert channel "CleanGuys alerts".
- What the app does: Client: request a quote, accept, pay, see before and after photos; crew: today's jobs, status, camera for job photos, clock in and out; push for quotes, schedule changes and new jobs; deep links to jobs and invoices.
- Deep links: universal links and app links for the business domain (`apple-app-site-association`, `assetlinks.json` from repo variables, 404 until set); tapped alerts open site pages only.
- Push: Firebase Cloud Messaging (APNs on iPhone) through the existing push rows (`fcm` device kind), quiet hours and topics from the push settings.
- Store listing copy written in this brand's voice: name, subtitle, description, keywords, privacy labels, data safety, age rating, screenshots at 375 and tablet, review notes, demo reviewer account (`example.test`).
- Account deletion in the app (inventory "Account deletion", already shipped) and App lock with Face ID / fingerprint.
- App Store and Google Play accounts: Almash Corp's (one developer team for every Almash business, each app its own record); PiggyBank uses its own accounts. SETUP.md lists the owner clicks.

**Acceptance (each is a test or a command).**

- [ ] `node apps/cleanguys/scripts/check-app.mjs` passes in CI (config, offline screen, plugins, icon sizes, listing limits, no keys in the folder).
- [ ] `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` answer once the repo variables are set; a deep link to a portal page opens it in the app.
- [ ] A test push to an `fcm` device arrives on Android and iPhone builds; an unregistered token removes the device.
- [ ] The apps workflow builds a signed Android bundle to Internal testing and an iPhone archive to TestFlight (skipped with a notice while a secret is missing).
- [ ] No CarmaCars name, icon or colour in `apps/cleanguys/` (copy check).
- [ ] One combined CI run is green; release notes and change records written; knowledge base updated.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys | Status |
|---|---|---|---|---|
| 6 | Native app links | `api/app-links/{apple,android}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars (apps release) |
| 27 | Store app (Capacitor) | `apps/carmacars/`, `wf/apps.yml`, `docs/apps/`, `l/native/`, mig `0390` | Adapt: crew app. | Copy from CarmaCars (apps release) |

## R3. Crews, scheduling and field work

**Goal.** Dispatch schedules crews, crews run the day from their phones, every job has proof.

**Size.** L: about 18 migrations, 3 sessions.

**Build.**

- Crew portal (large-tap job app): today's jobs, map, checklists per service type, before and after photos, notes, hours, pay.
- Calendar for Dispatch with conflicts, Google Calendar sync, "Now" board (jobs today); shifts, clock in/out with location, daily checks.
- Recurring work (maintenance contracts, seasonal visits) built on the reminders and scheduled jobs engine.
- Subcontractor crews: application, onboarding, agreements, supplier portal for crew companies; card reader on site; field cash.
- Incidents and damage claims; equipment maintenance tracker.

**What changes for CleanGuys.**

- Field portal is taken as is (crews); handover becomes before and after photos; condition reports stay.
- Recurring jobs are new: modelled on CarmaCars reminders (`f/notifications`) and scheduled jobs (mig `0015`).

**Acceptance (each is a test or a command).**

- [ ] A crew member on a 375-wide phone opens today, starts a job, cannot finish it without the required photos, and the client gets the "job done" message.
- [ ] A double-booked crew raises a calendar conflict alert at once.
- [ ] A recurring contract creates the next job on schedule and never twice (DB test).
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `owner_application_received`, `owner_application_approved`, `owner_application_declined`, `owner_application_info_requested`, `owner_account_created`, `owner_onboarding_steps`, `owner_agreement_ready`, `owner_agreement_to_sign`, `owner_agreement_signed`, `owner_new_booking`, `owner_booking_changed`, `owner_booking_confirmed`, `owner_document_due`, `owner_form_approved`, `owner_form_rejected`, `staff_owner_application_received`, `staff_owner_form_uploaded`, `staff_expiry_watch`, `staff_field_job_assigned`, `staff_field_job_changed`, `staff_field_jobs_today`, `staff_field_jobs_tomorrow`, `staff_agreement_reminder`, `staff_incident_reported`, `staff_calendar_conflict`, `staff_digest_morning_va_fleet`, `staff_digest_eod_va_fleet`, `renter_rental_started`, `renter_return_complete`, `renter_damage_found`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys | Status |
|---|---|---|---|---|
| 5 | SSRF guard on partner feeds/photos | `ch/11-11-r35-security-audit.md`, `s/drive-import.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Supplier (owner) portal | `web/src/app/owner/*`, `f/owner`, mig `0029_owner_portal`, `0150_owner_investor_portal_design` | Adapt: subcontractor crews. | Done (R3.1, 0037) |
| 7 | Field (crew) portal | `web/src/app/staff/field/*`, `f/field`, `f/field-portal`, mig `0159_field_portal_design`, `0930_r35x_field_work` | Take as is (crews); rename CarmaCars nouns. | Done (R3.1 0037; R3.2 0044 calendar, clock, notes) |
| 12 | Sales brings in suppliers | mig `0340`, `0342`, `/staff/owner-leads` | Adapt: subcontractors. | Copy from CarmaCars |
| 15 | Supplier pipeline (recruitment) | `f/owner-pipeline`, `/admin/marketing/owner-pipeline`, mig `0217`, `0344` | Adapt: subcontractors. | Done (R3.1, 0037) |
| 16 | Placeholders and conflicting dates | mig `0283`, `0284` | Adapt: crew calendar. | Done (R3.2, 0044: time off) |
| 16 | Calendar (Admin/staff) | `/admin/calendar`, `/staff/calendar`, `f/calendar` | Take as is; rename CarmaCars nouns. | Done (R3.2, 0044: Schedule) |
| 16 | Calendar sync (iCal) | `supabase/functions/calendar-sync`, `/admin/calendar-sync`, `api/ical/[token]`, mig `0062`, email `staff_calendar_feed_failing`, `staff_calendar_conflict` | Adapt: Google Calendar. | Copy from CarmaCars |
| 16 | Bookings > Now | `f/bookings-now`, `s/bookings-now.ts`, `api/staff/bookings-now`, mig `0330`, `0332` | Adapt: jobs today. | Copy from CarmaCars |
| 16 | Long rentals + monthly | mig `0139`, `0148`, `0331` | Adapt: maintenance contracts. | Done (R3.2, 0044: repeat visits) |
| 17 | Card reader (Stripe Terminal) | `f/terminal`, `i/payments/terminal.ts`, mig `0202` | Take as is (on site); rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Field cash deposit | mig `0153` | Adapt: same engine, CleanGuys nouns and rules. Car-only row: reuse the pattern only. | Copy from CarmaCars |
| 18 | Supplier agreement set | `f/owner-agreement(s)`, `docs/source/v2_*.md`, `web/scripts/gen-owner-agreements.mjs`, mig `0205`, `0640`, emails `owner_agreement_*`, `owner_cosigner_sign` | Adapt: subcontractor. | Done (R3.1, 0037) |
| 20 | Field jobs | `f/field`, `/admin/field-jobs`, `/staff/field/jobs/[id]`, mig `0006`, `0020`, `0880`, `1051`, emails `staff_field_job_*` | Take as is (crew jobs); rename CarmaCars nouns. | Done (R3.1, 0037) |
| 20 | Handover (check-in/check-out) | `f/handover`, `/admin/bookings/[number]/handover/[job]`, `api/handover-photo`, `api/handover/dash-read`, mig `0130`, `0263`, `0545`, `0549`, `0740`, `0770`, `0910` | Adapt: before/after job photos. Naming since `0740`: the pickup is the check-in and the return is the check-out. | Done (R3.1, 0037: before and after photos) |
| 20 | Condition reports | `/admin/bookings/[number]/report`, emails `staff_return_findings`, `renter_damage_found` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Daily checks | `/staff/checks`, mig `0006` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Field shifts and picker | `f/staff-schedule`, `/staff/field/shifts`, mig `0931`, `1770`, `2250` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Clock in/out with location | `f/staff-clock`, mig `0881`, `1061` | Take as is; rename CarmaCars nouns. Location is asked only of field staff; customer service, Fleet and Finance clock in without it (`1061`). | Done (R3.2, 0044) |
| 20 | Field pay and spending | `f/field-pay`, `s/field-finance.ts`, `/admin/money/field-pay`, `/staff/field-spending`, mig `0151`, `0165` | Take as is; rename CarmaCars nouns. | Done (R3.1 0037 pay view; R3.2 hours and tips) |
| 20 | Field help and referrals | `/staff/field/{help,referrals,sales}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Incidents and accidents | `/account/incident`, `/account/bookings/[number]/accident-card`, `f/accident-card`, `api/accident-media`, `/admin/incidents`, mig `0008`, `0912`, emails `renter_accident_instructions`, `renter_breakdown_help`, `owner_incident_*`, `staff_incident_reported` | Adapt: job incidents. | Copy from CarmaCars |
| 20 | Damage and claims | `/admin/damages`, mig `0008`, `1873` | Adapt: damage claims. | Done (R4.1, 0050) |
| 20 | Maintenance tracker | `f/maintenance`, `/admin/maintenance`, mig `0089`, `2740` | Adapt: equipment. | Copy from CarmaCars |
| 21 | Supplier application | `/list-your-car/apply`, `app/list-your-car/apply/resume`, `/admin/applications`, `sa/apply.ts`, mig `0022`, `0344`, emails `owner_application_*` | Adapt: subcontractor apply. | Done (R3.1, 0037) |
| 21 | Onboarding checklist | `f/onboarding`, `s/onboarding.ts`, mig `0022`, `0821`, `0823`, email `owner_onboarding_steps` | Adapt: same engine, CleanGuys nouns and rules. | Done (R3.1, 0037) |
| 21 | Supplier terms per item | `f/terms`, mig `0067`, `0135`, `0820` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 21 | Listing pipeline | `f/listing`, `s/listing-worker.ts`, `api/jobs/listing`, `/admin/listings`, mig `0032`, `0040`, `0070`, `0236`, `0432`, `0521`, `2690`, emails `staff_listing_*`, `owner_vehicle_listed` | Adapt: service listing. | Copy from CarmaCars |
| 21 | Listing photo studio | `f/listing/{worker,showroom,flyer,Cover,plate-auto-view,photo-sort}.ts*`, `s/{listing-photos,car-photos}.ts`, `api/listing/{cutout,plate,upload}`, mig `0566`, `0567`, `0568`, `0660`, `0700`, `0990`, `1050`, `1054`, `1056`, `2200`, `2372`, `2400`, `2440`, `2450`, `2530` | Adapt: before/after. | Copy from CarmaCars |
| 21 | Drive photo import | `s/drive-import.ts`, `api/jobs/drive-import`, `/admin/vehicles/import-photos`, mig `0760` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Sample items + sample photos | `/admin/vehicles/samples`, `web/scripts/gen-sample-*.mjs`, `app/sample-photos/studio/*`, mig `0035`, `0065` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 27 | Field staff manifest | `app/staff/field/manifest.webmanifest`, `web/scripts/gen-field-icons.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Portal homes: next thing first | `f/portal/now.ts` (`NowPanel`), `f/portal-nav/tabs.test.ts`, `ch/2026-11-06-portals-revamp.md` | Take as is; rename CarmaCars nouns. | Done (R3.1, 0037) |
| 15 | Owner recruitment pipeline follow-ups | mig `0217_owner_pipeline`, `f/owner-pipeline`, `/admin/marketing/owner-pipeline`, `/staff/owner-pipeline`, suite `99_owner_pipeline.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Turnaround and cleaning blocks | mig `0040_operations_gaps` (`turnaround_block_enabled`, `turnaround_block_minutes`), `0062` (`calendar_export_turnaround`) | Adapt: crew turnaround; rename CarmaCars nouns. | Done (R3.2, 0044: travel time) |
| 16 | Long rental settings | mig `0139_long_rentals` (`long_rental_*`, `staff_may_edit_*`), `1066_r35k_same_rate_fixed_plan`, `0331`, `0148` | Adapt: contracts; rename CarmaCars nouns. | Done (R3.2, 0044: repeat settings) |
| 16 | Confirming one booking pushes competitors back | mig `0016` (`app.booking_request_after`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Calendar blocking switch | mig `0016` (`bookings.blocks_calendar*`, `app.set_blocks_calendar`, `vehicle_calendar_blocks.removed_*`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Availability, public calendar and master calendar | mig `0016` (`calendar_entries` view, `app.master_calendar`, `app.public_vehicle_calendar`), test `supabase/tests/04_rls.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R3.2, 0044: company calendar and board) |
| 16 | Handover readiness roll-up and deposit waiver | mig `0019`, `0020`, `0019_0020_integration` (`app.waive_deposit`, `bookings.deposit_waived_*`, `app.complete_handover`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Timing answers as defaults | mig `0025` (`booking_min_notice_minutes`, `turnaround_buffer_minutes`, `take_deposit_lead_minutes`, `app.add_opening_minutes`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | One turnaround between trips | mig `0042` (`app.vehicle_is_available`, `app.public_vehicle_calendar`, `app.sync_turnaround_block`, `app.turnaround_minutes`, `program_settings_one_turnaround`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R3.2, 0044: travel time) |
| 16 | iCal import rules (platform trips block the car) | mig `0062` (`app.calendar_feed_apply`), `ical.ts`, `sync-run.ts`, `/admin/calendar-sync`, `/va/calendar-sync` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Double-booking clash check and feed failure | mig `0062` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R3.2, 0044: clash refusal and alert) |
| 16 | iCal export per platform | mig `0062`, `api/ical/[token]` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Recovery email rules (consent, stops, quiet) | mig `0062` (`recovery_emails`, `app.job_booking_recovery`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Bookings list: waiting for payment first | `ch/2026-10-30-bookings-waiting-for-payment` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Bookings search details | `app.bookings_search`, door `ops_read bookings_search`, `/staff/bookings`, suite `99_bookings_search.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Payment plans (pay every) | mig `0330` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Standing weekly shifts | mig `1770_r35sp_shift_picker` (`field_standing_shifts`, `field_standing_ahead_days`, `field_shift_book`), `/staff/field/shifts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Field availability grid | mig `1770_r35sp_shift_picker` (`staff_profiles.availability_grandfathered`), `f/staff-schedule` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Minimum shifts and unclaimed-slot alerts | mig `1770_r35sp_shift_picker` (`field_min_shifts_week`, `field_claim_ahead_days`, `field_unclaimed_alert_hours`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Give up and swap a shift | mig `0931_r35x_field_shifts_pay` (`field_offer_alert_hours` 12, `field_late_cancel_hours` 24), `1051` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Jobs belong to shifts, not people | mig `1051_r35s2_shift_jobs` (`field_jobs_auto`, `field_jobs_auto_assign` = `least_busy`), `0880_r35t_field_assign_gate`, `2250_field_on_today` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Prepare checklist per pickup and delivery | mig `1107_r35x_prepare_progress`, `1109_r35x_addon_commission`, `1106_r35x_sales_get_ready`, `f/booking-page` | Adapt: job tools; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Close ended trips and past trips | mig `1063_r35k_ended_trips_money`, `0330` (`booking_close_ended`), `0770`, `f/past-trips` | Adapt: jobs; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Two-person deposit review | mig `1010_r35rr_deposit_review` (`deposit_review_required`, `deposit_review_sweep_days`, `deposit_review_toll_url`, `deposit_review_ticket_places`, `deposit_review_ticket_checks`), `f/deposit-review` | Adapt: job closeout; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Operations timers | mig `0020_operations` (`incident_report_hours`, `handover_schedule_hours`, `take_deposit_lead_minutes`, `job_acknowledge_lead_minutes`, `late_admin_minutes`, `early_return_minutes`, `provisional_watch_days`, `turo_expiry_notice_days`, `plate_renewal_notice_days`, `opening_hours`), `0046` (`partner_insurance_warn_days`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Verification timers | mig `0019_booking_app` (`verification_due_hours_before_pickup`, `verification_review_hours`), `0071_coverage_proof` (`coverage_proof_max_pages`), `2300_r37_unverified_requests` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Condition report engine and photo list | mig `0020_operations` (`required_shots`, `app.save_condition_report`, `app.required_shots_for`, `app.condition_report_problems`, `app.condition_report_actor`, `app.complete_condition_report`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Handover completion rules | mig `0020` (`app.complete_handover`, `app.block_handover`, `app.record_deposit_taken`, `app.record_deposit_declined`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Return completion, late damage and findings | mig `0020` (`app.complete_return`, `app.submit_return_findings`, `app.record_late_damage`, `app.report_damage_to_renter`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Vehicle moves log | mig `0020` (`vehicle_moves`, `app.start_vehicle_move`, `app.end_vehicle_move`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Incident first-response steps | mig `0020` (`incident_steps`, `app.open_incident`, `app.complete_incident_step`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Calendar functions (preview and apply change) | mig `0020` (`app.calendar_preview_change`, `app.calendar_apply_change`, `app.vehicle_calendar`, `app.master_calendar` re-created) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R3.2, 0044: who is free, next free slot) |
| 20 | Field checklists by job kind | mig `0033_gap_close` (`app.field_checklist`, `field_jobs.checklist`, `app.field_job_checklist`, `app.field_complete_job`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R3.1, 0037) |
| 20 | Field job window and report | mig `0031`, `0033` (`app.field_read`, `app.field_do`, `app.field_report`, `field_job_details`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Exists: upgrade (before and after photos on the job) |
| 20 | Cleaning block after each trip | mig `0040_operations_gaps` (`app.sync_turnaround_block`, `app.remove_turnaround_block`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Public car code | mig `0079`, `0087` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Standard settings on every car added | mig `0087`, `0079` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Listing row made when a car is added | mig `0079` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Maintenance items, intervals and tires | mig `0089_maintenance_tracker` (`app.addon_applies`, `app.addons_for_car`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Maintenance reminders and blocks | mig `0089`, `web/src/features/maintenance/` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Record the pickup or return now, photos later | mig `0195_record_now_renter_details_vlf` (`app.handover_record_now`, `app.handover_details_complete`), door `ops_do handover_record_now`, `f/handover/{HandoverPanel,panel}.ts(x)`, `f/field/Checklist.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Handover essentials as hard gates and reminders | mig `0263_handover_essentials` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Returned in one tap | `f/handover/{ReturnedButton.tsx,returned.ts}`, mig `0195`, `99_r32_booking_flows.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Field portal: one Today list | mig `0930`, `0931`, `0932`, `f/field-portal/model.ts`, `99_r35x_field_portal.sql` | Take as is; rename CarmaCars nouns. | Done (R3.1, 0037) |
| 21 | Listing publish settings | mig `0022_owners_forms_listings` (`listing_*`), `0070` (`listing_publish_new_cars_automatically`), `0040` (`listing_similarity_*`), `0042` (`listing_plate_check_required`), `0087_car_defaults` (`fleet_number_prefix`, `fleet_number_first`) | Adapt: services; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Retire and delete a car | mig `0046` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Simple signing packages | mig `0049_simple_signing_guide_upkeep` (`signing_packages`, `signing_package_documents`), `web/src/features/person-agreements/model.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Staff home address (required) | mig `0059` (`app.staff_home_address_save`, `home_address_save`), `/va/profile` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Why a car is not on the site yet | mig `0065` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | VIN-first entry and decode fallback | mig `0082_vin_first_entry`, `web/src/features/vin/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Class inference rules | mig `0082`, `0165` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | After a car is added (hook) and colour reading | mig `0082` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Trim lists, gearbox and seats confirmation | mig `0094` release 3, `web/src/features/vin/vin.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Published listings always have a slug | mig `0310_listing_slug_verify_link`, suite `99_listing_slug_verify_link.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | VIN by barcode or photo | mig `0560`, `f/vin/{VinScan.tsx,vin-read.ts}`, `/api/vin/read`, `public/vendor/zxing-wasm-3.1.6` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Photos made in the Worker, not the image service | mig `1050`, `f/listing/worker.ts`, `i/photos/local.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Make the missing angle | mig `2200` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Listing's first photo: plain, model or flyer | mig `2100` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |

## R4. Invoices, statements, pay and partners

**Goal.** Money out and money in reconcile; partners who send work get paid.

**Size.** M: about 12 migrations, 2 sessions.

**Build.**

- Client invoices and commercial monthly statements, reconciliation, expenses, fee audit at deploy, finance model sheets.
- Subcontractor statements and payouts; crew pay per job.
- Referral partners (realtors, property managers) with commission rates, partner portal by keyed link, partner widget and feed, partner invoices.

**What changes for CleanGuys.**

- Owner statements become subcontractor statements; kickbacks become partner commissions.

**Acceptance (each is a test or a command).**

- [ ] A commercial client's monthly statement equals the sum of its jobs and payments to the cent.
- [ ] A partner-referred job credits the partner once and appears on the partner's keyed page.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `owner_statement_ready`, `owner_payout_sent`, `owner_fee_invoice`, `owner_invoice_issued`, `owner_invoice_voided`, `owner_payment_received`, `owner_payment_recorded`, `owner_payment_failed`, `owner_payment_reversed`, `owner_bank_details_changed`, `owner_in_arrears`, `owner_weekly_summary`, `staff_monthly_statements_ready`, `staff_monthly_statements_pdfs`, `staff_statements_ready_for_approval`, `staff_payouts_due`, `staff_owner_invoice_failed`, `partner_invoice`, `staff_commission_approved`, `staff_commission_paid`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys | Status |
|---|---|---|---|---|
| 7 | Partner portal (no sign-in key link) | `/partners/portal/[id]/[key]`, `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/referral/portal.ts` | Adapt: realtors/property managers. | Copy from CarmaCars |
| 14 | Referral/partner links | `app/r/[code]`, `app/p/[code]/[slug]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Supplier fee invoices | `f/owner-billing`, `/owner/invoices`, `/admin/invoices`, mig `0007`, `0067`, `0077`, `0874`, emails `owner_invoice_*`, `owner_fee_invoice`, `owner_in_arrears` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 22 | Supplier statements | `s/statement-mail.ts`, `/owner/statements`, `/admin/statements`, `api/jobs/statements`, mig `0007`, `0039`, `0281`, `1155`, `1702`, emails `owner_statement_ready`, `staff_statements_ready_for_approval` | Adapt: subcontractor. | Copy from CarmaCars |
| 22 | Payouts | `/admin/payouts`, `/owner/payouts`, mig `0196`, `0238`, emails `owner_payout_sent`, `staff_payouts_due` | Adapt: same engine, CleanGuys nouns and rules. | Exists: upgrade (Connect Express destination charges with the platform fee) |
| 22 | Company monthly statement | `/admin/reports`, `/admin/money`, mig `0037`, `docs/source/owner_billing_spec.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Reconciliation | `s/money-steps.ts`, `/admin/reconciliation`, `/staff/reconciliation` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Expenses | `/admin/expenses` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Kickbacks and repair costs in profit | `/admin/money/kickbacks`, `api/staff/profit-extras`, mig `0581` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 22 | Customer invoices | `/admin/invoices/new`, mig `1108` | Take as is; rename CarmaCars nouns. | Exists: upgrade (`cleanguys_invoices`, Admin create, client pays by Checkout) |
| 22 | Insurer billing | `f/insurers`, `/admin/insurers`, `/admin/insurer-invoices`, mig `0163`, `0191`, `0234`, emails `insurer_invoice`, `staff_insurer_invoice_due` | Adapt: insurance claim billing. Car-only row: reuse the pattern only. | Copy from CarmaCars |
| 22 | Partner invoices | `f/partner-invoices`, `api/partner-invoice/[token]`, `api/staff/partner-invoice`, mig `0547`, email `partner_invoice` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 22 | Finance model sheets | `f/finance-model`, `s/finance-model.ts`, `/admin/money/model`, `app/admin/money/model/excel`, mig `0420` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 22 | Fee audit at deploy | `scripts/deploy/fee-audit.sh` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 24 | Referral partners | `f/referral`, `f/referral-agreement`, `/admin/referral-partners`, `app/admin/referral-partners/[id]/flyer`, `/partners/body-shops`, `/partners/tow-trucks`, mig `0164`, `2361`, `2424` | Adapt: realtors, property managers. | Copy from CarmaCars |
| 24 | Partner widget and feed | `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/partner-feed.ts` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 22 | Payment detail block on invoices | mig `1108_r35x_invoices_unreturned` (`cc_pay_*`, `bs_pay_*`, `bs_billing_*`), `0547` (`partner_invoice_*`), `f/insurers`, `f/partner-invoices` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Payroll run | mig `1503_r35c_payroll` (`va_salary_defaults`, `va_salary_currency`, `payroll_submit`, `payroll_adjust`, `payroll_pay_all`, `my_pay_stubs`), `0165`, `f/payroll`, `/admin/money/field-pay`, `/staff/payroll`, email `staff_pay_statement` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Field pay rules | mig `0165_field_pay_class_rules_mode` (`field_default_hourly_cents`, `field_overtime_*`, `field_vacation_pay_bps`, `field_shift_max_hours`), `0881_r35t_clock_location` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Post-rental charge assessment | mig `0020` (`app.return_findings`, `app.set_assessed_line`, `fee_types`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Done (R4.1, 0050: fees with evidence; job fees replace the check-out assessment) |
| 22 | Check-out statement, deposit settlement and closing | mig `0020` (`app.issue_booking_statement`, `app.settle_deposit`, `app.post_rental_payment_result`, `renter_statement_number_seq`, `deposit_holdback_days`, `statement_interest_days`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Rates and fees admin functions | mig `0020` (`app.set_rate_card`, `app.set_vehicle_fee_override`, `app.booking_fee_term`, `app.snapshot_booking_fee_terms`, `app.preview_bulk_rate_change`, `app.apply_bulk_rate_change`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Company statement draft job, expenses, chart of accounts, exports | mig `0021` (`company_expenses`, `company_expense_categories`, `gl_accounts`, `gl_account_map`, `app.company_statement_csv`, `app.owner_statement_csv`, `app.company_ledger_csv`, `app.job_company_statement_draft`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Test owners and test-notice routing | mig `0037`, `0038` (`owners.is_test`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Company statement sections and PDFs | mig `0037` (`company_statements.sections`, `app.outbox_attachments`), `/admin/reports` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Record a manual payment and void | mig `0044` (`app.record_manual_payment`, `app.void_manual_payment`, `manual_payments`), emails `owner_payment_recorded`, `owner_payment_reversed` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Commission base: what comes off on refunds | mig `0079` audit fixes | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Cancellation refund tiers as settings | mig `0079` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Card forms opened log | mig `0079` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Pay for add-ons online (no card on file) | mig `0079` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Insurer rate sheet (append-only history) | mig `0163_insurer_rate_sheet` (`insurer_rates`, `app.insurer_rate_set`, `app.insurer_rate_at`, `app.insurer_rate_for`), `f/insurers/rates.ts`, `/admin/insurers`, door `admin_do insurer_rate_set`, `admin_read insurer_rate_sheet`, suite `99_insurer_rates.sql` | Adapt: insurance claim work; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Insurer rate on a booking (sheet vs typed) | mig `0163` (`bookings_insurer_rate` trigger, `app.insurer_rate_reason`, `app.insurer_rates_for_car`), `f/insurers` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Insurer share, caps and invoice rate line | mig `0163` (`app.booking_insurer_share`, `app.draft_insurer_invoice`, `app.pdf_facts`), `f/documents/pdf.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Insurer billing history and CSV | `/admin/insurers/<id>`, `/admin/insurers/<id>/export`, door `admin_read insurer_billing`, `booking_insurer` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Charges to the insurer (VLF, LDW, T&LDW, PAP/PEC, Waiver Saver) | mig `0191_insurer_extra_fees`, `fee_types`, `booking_insurer_fees`, `f/blindspot/fill.ts`, `f/insurers/fees.ts`, suite `99_insurer_extra_fees.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Default VLF on insurer-billed bookings | mig `0195` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Company model forecast engine and actuals job | mig `0420`, `0421`, `f/finance-model/engine.ts`, `l/xlsx.ts`, `l/zip.ts`, `/admin/money/model`, suite `99_investor_model.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Insurer adjusters and what was billed | mig `0234_insurer_adjusters`, suite `99_release_23.sql` section 8 | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Company statement cash tie for an owner invoice on a not-yet-enrolled car | mig `0281`, Admin company statements | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Owner debit preview, hold and setup link | mig `0584`, ops_read `owner_debit_preview`, action `owner_debit_setup_link`, `tests/e2e/debit.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Owner-brought-in commission accrual | mig `0340`, `app.booking_staff_commission_cents`, `f/sales/Commissions.tsx`, `/admin/money/commissions` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Already paid outside the platform | mig `0780`, `record_manual_payment` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | No HST on the owner Insurance Fee or Registration Fee | mig `0873`, `0874`, `1105` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 24 | Referral partner sign-up, link and attribution | mig `0164_referral_partners` (`referral_partners`, `app.resolve_referrer`, `public.server_referral_partner_signup`), `/admin/referral-partners/<id>/flyer` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 24 | Referral partner kickback ledger | mig `0164`, `referral_partner_payouts`, Admin tabs Partners / Kickbacks / Payments made | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |

## R5. Growth: AI, marketing and sales depth

**Goal.** More quote requests per visit and faster replies.

**Size.** L: about 14 migrations, 3 sessions.

**Build.**

- AI: chat answers, auto replies on every channel (quote questions, scheduling), lead intent reading (service, property size), property photo reading, before and after image edits.
- Marketing: seasonal campaigns (snow, leaves, spring cleanup), social scheduler, short video, directories, local listings, rewards, review requests after each job, Google review sync, reviews on every page.
- Sales: claims with timers, bulk assign, outcomes, leaderboard, work modes, risk flags (bad payers).
- SEO at scale: seasonal page families, service facts, longer pages, languages.
- Claude connector (OAuth + MCP) and API keys.

**What changes for CleanGuys.**

- Weather-driven rescheduling is new (not in CarmaCars): a daily job reads a free forecast and proposes moves; staff confirm.

**Acceptance (each is a test or a command).**

- [ ] A review request goes once per job, after "job done", never in quiet hours.
- [ ] A snow-day forecast creates one proposed reschedule list for Dispatch, not texts to clients.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `marketing_weekly`, `marketing_new_vehicle`, `renter_comeback_1w`, `renter_comeback_1m`, `renter_review_request`, `renter_review_ask`, `renter_review_preask`, `renter_review_reminder`, `renter_review_final`, `renter_google_review_request`, `renter_chat_transcript`, `staff_chat_waiting`, `staff_review_received`, `staff_seo_digest`, `renter_rewards_expiring`, `owner_recruit_outreach`, `renter_recovery_request`, `renter_recovery_offer`, `renter_recovery_pay`, `renter_recovery_change`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys | Status |
|---|---|---|---|---|
| 6 | OAuth server + MCP connector | `api/oauth/*`, `/oauth/authorize`, `api/mcp`, `f/api-access`, mig `0562_api_access`, `0732_connector_admin_actions`, `0810_r34o_book_now_connector`, `1156_r35g_connector_admin_ops`, `1873_r35gaps4_connector_claim_files` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | API keys (bearer) | mig `0562_api_access`, `sa/api-access.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Comeback emails | emails `renter_comeback_1w`, `renter_comeback_1m` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Lead hold on a call | mig `2320_r37_cs_lead_hold` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Live chat | `f/chat`, `s/chat.ts`, `api/chat`, mig `0060_live_visitors_chat`, `0100_games3_chat_greeting`, `0370_live_chat_ai_autoclose`, email `renter_chat_transcript`, `staff_chat_waiting` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | Meta messaging (Messenger, Instagram, WhatsApp) | `i/meta-messaging.ts`, `api/webhooks/meta`, mig `2110_r36x_auto_replies` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 10 | AI auto-replies on all channels | `f/auto-reply/{faq.ts,AutoReplies.tsx}`, `s/auto-reply.ts`, `api/inbound/ask`, mig `2110_r36x_auto_replies`, `2515_r40_go_live_settings` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). | Copy from CarmaCars |
| 11 | LLM adapter (Workers AI) + fake | `i/llm/{workers-ai,fake,index}.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI budget by feature | mig `0133_ai_budget_and_assistant_tools`, `i/ai/{guard,paused}.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Staff assistant (floating) | `f/assistant`, `s/assistant.ts`, `api/staff/assistant`, mig `0080`, `0133`, `0810` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 11 | Claude connector (MCP) | `api/mcp`, mig `0562`, `0732`, `0810`, `1156`, `1873` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI chat answers | `s/chat.ts`, mig `0370` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI auto-replies | `s/auto-reply.ts` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 11 | AI lead intent reading | `s/intent-ai.ts`, mig `1506_r35c_lead_intent`, `1703_r35fix_intent_channels` | Adapt: service, property size. | Copy from CarmaCars |
| 11 | Call transcription + summaries | `i/transcribe/workers-ai.ts`, mig `1880` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI interview scoring | `s/interviews.ts`, `api/careers/interview/[token]`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Vision: document/permit/licence reading | `i/vision/{gemini,workers-ai}.ts`, `s/licence-read.ts`, `api/permit/read`, `api/vin/read`, `api/staff/vision`, mig `0290`, `0602`, `0042` | Adapt: property photos. | Copy from CarmaCars |
| 11 | AI image editing | `i/photos/{gemini,cloudflare,local}.ts`, mig `0990`, `2100`, `2200`, `2400`, `2690` | Adapt: before/after. | Copy from CarmaCars |
| 11 | AI social video | `f/social/video.ts`, `api/social/video`, mig `2210` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI SEO writing queue | `web/scripts/seo-queue.mjs`, `wf/seo-queue.yml`, `s/seo-job.ts`, mig `1860_r35g3_seo_loop` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI guide rewrite | `api/jobs/guide-rewrite` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | One-click visitor actions | mig `0086` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 12 | Per-item interest | mig `0086` | Adapt: services. | Copy from CarmaCars |
| 12 | Claims with timers | mig `0950`, `0177` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Bulk assignment | mig `2411_r40_leads` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Outcomes + attribution | mig `0950`, `0057` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Risk-style flags (existing) | `f/licence/LicenceChecks.tsx`, mig `2300`, `0230`, `0155`, `0040`, `0441` | Adapt: bad payers. | Copy from CarmaCars |
| 12 | Sales dashboard + leaderboard | `f/sales-leads/SalesDashboard.tsx`, `f/townhall/Townhall.tsx`, mig `0950`, `0970` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales work modes | mig `0174`, `1106`, `1107`, `/staff/sales-start` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 12 | Sales tracking + first reply target | mig `0057`, `0177`, `0184`, `api/staff/request-claim` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | No credit for support | mig `2330` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales leaderboard and KPI scorecards (what exists) | see section 20 | Sales leaderboard from the sales dashboard only; no staff points, badges or challenges (not wanted). | Copy from CarmaCars |
| 12 | Partner CRM sync | `f/partner-crm`, `i/crm`, `api/jobs/partner-crm`, mig `0147` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 13 | SEO data loads | `web/scripts/{seo-data,seo-import}.mjs`, `web/scripts/seo-photos/`, `wf/seo-data.yml`, `seo-import.yml`, `seo-photos.yml`, mig `0149`, `2001` | Adapt: service facts. | Copy from CarmaCars |
| 13 | Page families | `f/{events,airports,rent-vs-own}`, `/events`, `/airport-car-rental`, `/body-shop`, `/detailing`, mig `2003`, `0121`, `0123` | Adapt: seasonal services. | Copy from CarmaCars |
| 13 | Longer pages from real data | mig `1100_r35m_seo_depth`, `2000_r36s_positive_copy_demand_steer` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Languages (18) | `/[lang]/*`, `f/i18n`, `web/scripts/seo-i18n.mjs`, `wf/seo-i18n.yml`, mig `2004`, `2302` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Reviews on SEO pages | mig `2002_r36s_reviews_everywhere`, `web/src/components/Reviews.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Email campaigns | `f/marketing-emails`, `/admin/marketing/emails`, `/staff/marketing/emails`, mig `2520`, `2521`, emails `marketing_weekly`, `marketing_new_vehicle` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Social scheduler | `f/social/SocialQueue.tsx`, `/admin/marketing/social`, `/admin/settings/meta-publishing`, `i/meta.ts`, mig `2220` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Short social video | `f/social/ShortVideo.tsx`, mig `2210` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Marketing photo scenes | `f/marketing-photos`, `s/marketing-photos.ts`, `api/marketing-photos/[vehicle]`, mig `1053`, `2100` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 15 | Advertising automation | `f/ads`, `s/ads.ts`, `api/jobs/ads`, `/admin/marketing/ads`, `/admin/marketing/recruit`, mig `0167`, email `owner_recruit_outreach` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 15 | Facebook Marketplace kits | `f/marketplace`, `s/marketplace-zip.ts`, `/admin/marketing/marketplace`, `/staff/marketplace`, mig `0410`, `0510`, `docs/runbooks/marketplace.md` | Adapt: local services. | Copy from CarmaCars |
| 15 | "How did you hear about us?" | mig `0410`, `/admin/marketing/report` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Listing channels | `/admin/marketing/channels`, `api/feeds/[token]`, mig `0216` | Adapt: directories. | Copy from CarmaCars |
| 15 | Marketplace/directory sign-ups | `/admin/marketing/listings` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 15 | Rewards (loyalty) | `f/rewards`, `sa/rewards.ts`, `/admin/settings/rewards`, `app/account/rewards/follow/[platform]`, mig `0214`, `1305`, `2421`, email `renter_rewards_expiring` | Adapt: same engine, CleanGuys nouns and rules. | Exists: tiers, birthday code and holiday promo codes, no points (mig `0096`, REQ-056) |
| 15 | Reviews: requests | `f/reviews`, `api/jobs/reviews`, `/review/[token]`, mig `0146`, `1870`, emails `renter_review_*` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Reviews: Google sync + outside reviews | `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts`, `api/review-photo`, mig `2002`, `/admin/reviews`, `/staff/reviews` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Review helper for staff | `sa/review-helper.ts`, `/staff/review-requests`, `/staff/review/[number]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Event pages for marketing | `/admin/marketing/events` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 6 | API access limits | mig `0562_api_access` (`api_access_enabled`, `api_calls_per_minute`), `0216` (`channel_feed_hourly_max`), `s/job-auth.ts`, `sa/api-access.ts`, `f/api-access` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Claude connector: previews then confirms | mig `0732`, `f/api-access/tools.ts`, `tests/e2e/mcp-connector.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | AI auto-reply settings | mig `2110_r36x_auto_replies` (`auto_reply_*`), `2515_r40_go_live_settings`, `2751_r43_auto_reply_after_staff`, `s/auto-reply.ts`, `f/auto-reply`, `api/webhooks/meta` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Live chat staff handling and settings | mig `0060` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI feature switches and daily limits | mig `0133_ai_budget_and_assistant_tools` (`ai_assistant_reserve_bps`, `ai_background_bps`, `ai_release_hour`), `0370` (`ai_live_bps`), `0060`, `0061`, `0032`, `0042`, `0085`, `0290`, `0560`, `s/intent-ai.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI model choice as a setting | mig `0042` (`ai_vision_model`, `ai_vision_fallback_model`), `0060` (`chat_ai_model`), `0380` (`hiring_ai_transcribe_model`), `0990` (`listing_showroom_ai_model`), `2110` (`auto_reply_model`), `0080` (`assistant_claude_model`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Vision model for notices and plates | mig `0042` (`app.ai_vision_gate`, `app.ai_call_record`, `ai_vision_*`), `web/src/integrations/vision/`, `POST /api/staff/vision` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Live chat assistant: model, tools, guardrails, budget | mig `0060`, `web/src/features/chat/guardrails.ts`, `/api/chat` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Live chat assistant budget and cheaper replies | mig `0370`, `0371`, `s/chat.ts`, `f/chat/{reply-path,guardrails}.ts`, suites `99_live_chat_autoclose.sql`, `85_ai_budget_assistant_tools.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Short social video details and post scheduler | mig `2210`, `2220` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Who a booking is credited to (sales credit) | mig `0057_sales_tracking`, `0058_staff_commissions` (`app.sales_reassign`, `app.ops58`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | My sales figures and first-reply target | mig `0057` (`app.sales_figures`, `app.sales_revenue_cents`, `request_response_target_minutes`), `/va/my-sales`, `/admin/staff/[id]/sales` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Staff commission rules (mechanics) | mig `0058_staff_commissions` (`staff_commissions`, `app.commission_retier`, `staff_profiles.commission_bps`), `/admin/money/commissions` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Typed prices and price flags | mig `0058` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Live visitor staff view and one-click actions | mig `0086` (`app.ops86`, `/api/staff/live`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales remote duties, touches and availability | mig `0174_sales_work_modes` (`sales_touches`, `sales_availability`, `app.swm_*`), `f/sales/{RemoteDuties,AvailabilityForm,SalesModesAdmin}.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales work mode rules and locked months | mig `0174` (`app.swm_rate`, `app.swm_snapshot`, `app.commission_retier`, `app.sales_month_progress`, `app.job_commission_month`), `/va/my-sales` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Comparison and 'renting vs owning' pages | `app/rent-vs-own`, `f/rent-vs-own`, `f/seo`, mig `2003_r36s_page_families`, `1204`, `ch/11-11-r36-seo-growth.md` | Adapt: compare vs competitors; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Vehicle pages data sources and trims | mig `0097` (first written as 0092) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | SEO page families: events, airports, tracker, rent vs own, parking | mig `2003`, `2004`, `2001` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Languages: how they are built | mig `2004` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Marketing email schedule and volume | mig `2520_r41_marketing_everyone` (`marketing_weekly_dow`, `_hour`, `_cars`, `marketing_new_vehicle_enabled`, `marketing_auto_volume`, `marketing_transactional_reserve`), `2560`, `2570`, emails `marketing_weekly`, `marketing_new_vehicle`, `api/unsubscribe`, `/admin/marketing/emails` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Social video and post settings | mig `2210_r36b_social_video` (`social_video_*`), `2220`, `0167` (`ads_rate_change_bps`, `ads_social_drafts_enabled`), `f/social` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Review programme settings | mig `0146_review_requests` (`review_*`), `0061` (`google_review_delay_days`), `1870_r35gaps4_review_preask`, emails `renter_review_ask`, `renter_review_reminder`, `renter_review_final`, `renter_review_preask`, `renter_trip_checkin`, `renter_google_review_request` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Photo scenes for marketing copies | mig `1053_r35s2_marketing_scenes` (`marketing_scenes`, `vehicle_marketing_photos`, `listing_jobs` kind `marketing_photo`), `api/marketing-photos/[vehicle]`, `s/marketing-photos.ts` | Adapt: job sites; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Google review request email | mig `0061`, email `renter_google_review_request` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Renter rewards (CarmaCars Rewards) | mig `0214_rewards`, email `renter_rewards_expiring`, `/account/rewards`, `f/rewards`, `s/actions/rewards.ts`, suite `99_rewards.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Exists: tiers, birthday code and holiday promo codes, no points (mig `0096`, REQ-056) |
| 15 | Calendar link in the confirmation email and Apple Wallet pass | mig `0215_booking_calendar_wallet`, `f/wallet/pkpass.ts`, `f/portal/booking-ics.ts`, `api/booking-ics/[token]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 19 | Upload choices: camera or photo library | `StaffDocUpload`, `r32-b` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |

## R6. Team: crew hiring, training, pay

**Goal.** Crews are hired, trained and paid in the platform.

**Size.** M: about 10 migrations, 2 sessions.

**Build.**

- Crew hiring with careers site, scoring, interviews (AI interviews optional), one-step hire, onboarding gate, staff agreements.
- Academy (crew training), guides, townhall, schedules, KPIs per crew, payroll, commissions for Sales, team messages; store app and field manifest.

**What changes for CleanGuys.**

- Per-crew KPIs: jobs done, photos complete, call-backs, reviews.

**Acceptance (each is a test or a command).**

- [ ] An applicant goes from apply to hired; the crew portal opens for them only after onboarding is complete.
- [ ] Payroll for a test period matches clocked hours and per-job pay to the cent.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `applicant_received`, `applicant_confirm`, `applicant_unconfirmed`, `applicant_invited`, `applicant_booked`, `applicant_reminder`, `applicant_new_times`, `applicant_no_show`, `applicant_cancelled`, `applicant_declined`, `applicant_hired`, `applicant_referred`, `applicant_ai_interview`, `applicant_ai_interview_sorry`, `staff_pay_statement`, `staff_team_group`, `staff_inactivity_warning`, `staff_weekly_summary`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys | Status |
|---|---|---|---|---|
| 18 | Staff agreements auto | `f/person-agreements`, `s/staff-agreement-auto.ts`, `web/scripts/gen-person-agreements.mjs`, mig `1060`, `2470`, `docs/source/va_agreement.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Careers site + applications | `/careers`, `/careers/[slug]/apply`, `f/careers`, `s/careers.ts`, mig `0173`, `0179`, `0180`, `0219`, `1067`, `docs/source/va_hiring_package.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Scoring and stages | `/admin/hiring`, `sa/hiring.ts`, mig `0173`, `0226`, emails `applicant_*` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Interview booking | `/careers/book/[token]`, `/careers/book/[token]/confirm`, mig `0179`, `0189`, `0199`, `0211`, `0229`, `1068`, `2590` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Google Meet interviews | `f/meet`, `s/meet/google.ts`, `api/google/calendar/*`, `api/jobs/meet`, mig `2303` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | AI interviews | `/careers/interview/[token]`, `s/interviews.ts`, `api/jobs/interviews`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695`, `ch/11-06-interview-microphone.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | One-step Hire | `s/hire.ts`, `s/invite.ts`, mig `0730`, `0970` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff onboarding gate | `f/staff-onboarding`, `/staff/welcome`, `sa/welcome.ts`, mig `1060`, `1151`, `1154`, `2251`, `2373`, `2470`, email `staff_agreement_reminder` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Academy | `f/academy`, `s/academy.ts`, `/admin/academy`, `/staff/academy`, `api/academy/video`, mig `0207`, `0208`, `0731`, `0802`, `0840`, `0842`, `2301`, `2151` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Townhall | `f/townhall`, `/admin/townhall`, `/staff/townhall`, `api/townhall-ics`, `api/townhall-join`, mig `1062`, `1068`, `1505`, `2590` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Schedules | `f/staff-schedule`, `/admin/schedules`, `/staff/schedule`, mig `1502`, `2250` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Clock, breaks, inactivity | `f/staff-clock`, `/admin/timesheet`, `/staff/timesheet`, `/staff/hours`, mig `1061`, `1800`, email `staff_inactivity_warning` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Role KPIs + scorecards | `f/kpis`, `/admin/kpis`, `/staff/scorecard`, `/admin/staff/[id]/scorecard`, mig `1504` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 25 | Payroll | `f/payroll`, `/staff/payroll`, `sa/staff-pay.ts`, mig `0931`, `1503`, email `staff_pay_statement` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Commissions | `/admin/money/commissions`, `/staff/my-sales`, mig `0058`, `0059`, `0340`, `1109`, `2330`, emails `staff_commission_*` | Adapt: same engine, CleanGuys nouns and rules. | Copy from CarmaCars |
| 25 | Sales leaderboard and KPI scorecards | `f/sales-leads/SalesDashboard.tsx`, `f/kpis` | Sales leaderboard from the sales dashboard only; no staff points, badges or challenges (not wanted). | Copy from CarmaCars |
| 25 | Team group messages | email `staff_team_group` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff list and per-person pages | `/admin/staff`, `/admin/staff/[id]/sales` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Who has not signed | `f/manual` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Guided actions | `sa/guided.ts`, mig `0078`, `ch/10-21-guided-actions.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | "Stuck?" help | `f/help`, `api/help`, mig `0510` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | User guides that update themselves | `f/guides`, `s/guides.ts`, `docs/guides/{content,src,pdf,portal-facts.md}`, `web/scripts/{guide-*,guides-pdf,seed-guides,portal-facts}.mjs`, `wf/guides.yml`, `guides-pdf.yml`, `api/jobs/guide-*`, `app/guide-pdf/[portal]`, `/admin/settings/guides`, mig `0044`, `0049`, `0050`, `0055`, `0059`, `0168` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff schedules and duty board | mig `1502_r35c_staff_schedules` (`staff_schedules`, `app.staff_day_status`, `staff_late_grace_minutes`), `1061` (`va_clock_starts`, `va_clock_days`), `/admin/schedules`, `/staff/schedule`, alert `staff_clock_reminder` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Breaks and idle rules | mig `1800_r35d_breaks_idle` (`va_breaks_paid`, `va_break_reminder_minutes`, `va_idle_alert_minutes`, `va_idle_followup_minutes`, `va_idle_nudge_minutes`, `va_idle_call_grace_minutes`, `va_idle_townhall_grace_minutes`, `kpi_idle_minutes_week`), `f/staff-clock/ActivityBeat.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Role KPI targets | mig `1504_r35c_role_kpis` (`kpi_*`, `app.role_kpis`, `kpi_board`, `staff_scorecard`), `0057`, `f/kpis`, `f/va/Scorecard.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Townhall details | mig `1062_r35k_townhall` (`townhall_weekday`, `townhall_time`, `townhall_minutes`, `townhall_call_url`, `townhall_finance_to_staff`), `1068`, `1505_r35c_townhall_deck` (`townhall_stories`, `townhall_social`, `townhall_attendance`, `app.townhall_lockouts`), `2590`, `api/townhall-join`, `api/townhall-ics` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Academy quiz rules | mig `1154_r35g_approval_academy_rebooking` (`academy_read_wpm`, `academy_fail_cooldown_minutes`, `academy_attempts_per_day`, `academy_rapid_seconds`), `0207_academy` (`academy_gate`, `academy_pass_bps`), `2251_no_academy_grace`, `f/academy` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff onboarding approvals | mig `1060_r35k_staff_onboarding`, `1151_r35g_staff_onboarding_gate`, `1154`, `2680`, `f/staff-onboarding/{Approvals,Pipeline}.tsx`, settings `whatsapp_sales_group_url`, `whatsapp_team_group_url`, `staff_onboarding_gate` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Hiring rules and AI interview settings | mig `0380_ai_interviews` (`hiring_ai_*`), `0585` (`hiring_ai_answer_seconds`, `hiring_ai_retakes`, `hiring_ai_video_days`), `1060` (`hiring_refer_va_to_sales`, `hiring_auto_hire_sales`, `hiring_ai_all_roles`), `1067` (`in_person_area_km`), `2590` (`hiring_ai_auto_decide`, `hiring_ai_harder`), `2680`, `2695`, `0173` (`hiring_sms_reminders`, `hiring_apply_hourly_limit`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Sales remote tiers and first-reply targets | mig `0058_staff_commissions` (`staff_commission_bps`, `sales_tier_*`), `0174` (`sales_remote_*`), `0177`, `f/sales` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Hiring roles, screening and booking | mig `0173_careers_hiring` (`app.hiring_score`, `app.hiring_screen`, `public.server_hiring_apply`, `public.hiring_role_public`), `f/careers`, suite `99_careers_hiring.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Interview days and slots | mig `0173`, `0181_no_evening_reminder` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Interview rubric and ranking | mig `0173`, `/admin/hiring`, `sa/hiring.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Applicant privacy | mig `0173` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Remote assistant screening and firm rate | mig `0179_va_screening`, `0180_va_firm_rate`, `hiring_roles` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Interview reminder as a text only | mig `0199_interview_reminder_text_only` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Interview slots follow the Toronto clock | mig `0189_interview_slots_dst` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Application pay-mismatch note | `f/careers` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Hiring calls table and Previous/Next call | `/admin/hiring` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | No interview invitation without an open call time | mig `0211_hiring_waiting_for_day`, email `applicant_new_times`, suite `99_hiring_waiting_for_day.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Interview mode follows the role; remote calls confirmed | mig `0229_hiring_call_confirm`, `f/careers/ConfirmCall.tsx`, `/careers/book/[token]/confirm`, `s/actions/careers.ts` (`confirmCall`), emails `applicant_confirm`, `applicant_unconfirmed` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Hiring decisions and "Emails to send" | mig `0226_hiring_decisions`, `f/careers/decisions.ts`, suite `99_release_23.sql` section 4 | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Remote applicants go to the AI interview | mig `0535`, `99_r27b_remote_to_ai.sql`, email `applicant_ai_interview_sorry` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | AI interview for remote roles: flow, questions, follow-ups, privacy | mig `0380`, `0381`, `s/interviews.ts`, `f/careers/{Interview.tsx,ai-interview.ts,admin/AiInterview.tsx}`, `api/jobs/interviews`, email `applicant_ai_interview` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff pay details | mig `0730`, `f/staff/pay-details` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Academy gate: Welcome page, waivers, guide-driven review | mig `0802`, `0840`, `0842`, `f/academy/{gate.ts,GateCard.tsx}`, `supabase/seed/academy/r34.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff agreement gate and team groups | mig `1060`, `staff-agreement-auto.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff onboarding gate: academy, agreement, WhatsApp, in order | mig `1151`, `app.staff_fully_onboarded` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Applicant location checks | mig `1067` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Field applicant live calls | mig `1068` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Welcome says what the agreement waits for | mig `2470` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Hiring pipeline and onboarding approval in sight | `r43-ux`, `features/staff-onboarding/Pipeline.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | 'Stuck?' help thresholds | mig `0510_marketing_team_and_stuck_help` (`stuck_help_on`, `stuck_idle_minutes`, `stuck_errors`), `f/help` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Task rules and queues | mig `0020` (`task_rules`, `quick_replies`, `app.raise_task`, `app.complete_task`, `app.snooze_task`, `app.wake_tasks`, `app.escalate_task`, views `work_queue`, `va_*_queue`, `admin_queue`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | In-portal guides (data, access, PDF) | mig `0044_guides_manual_records` (`guides`, `guide_sections`, `guide_reads`, `guide_pdfs`, `app.guide_publish`), `web/src/features/guides/markdown.ts`, `web/scripts/guides-pdf.mjs`, `/<portal>/guide`, `/guide-pdf/<portal>` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | CI minutes policy | `.github/workflows/ci.yml`, `verify.yml`, `docs/ci-minutes.md`, mig `0044` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Guide screenshot upkeep (0049) | mig `0048`, `0049`, `0050`, `web/scripts/guide-upkeep.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Guide upkeep retry ladder and queue clearing | mig `0059_guides_auto_sales_commission_only` (`app.guide_auto_update`), `web/scripts/guide-upkeep.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Guided To do prompts | mig `0078` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Renter document review without a task | mig `0078` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |

## R7. Ops hardening and security audit

**Goal.** The site heals itself, warns before costs and passes a full audit.

**Size.** M: about 8 migrations, 2 sessions.

**Build.**

- Self-heal with CleanGuys signatures, usage guard, data health, load guards, trimming, retention purge (job photos), GPS tracker dashboard only if crew vehicles get trackers.
- Every applicable watchdog from inventory section 29; security audit release with a written record.

**What changes for CleanGuys.**

- Retention: job photos kept for the set months, then purged unless a claim is open.

**Acceptance (each is a test or a command).**

- [ ] Self-heal restarts a stopped container once and opens one issue.
- [ ] The audit record lists zero open high findings.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `staff_usage_alert`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys | Status |
|---|---|---|---|---|
| 1 | Cloudflare Worker target (OpenNext) | `web/custom-worker.ts`, `web/wrangler.jsonc`, `web/open-next.config.ts`, `scripts/deploy/{cloudflare.sh,wrangler-config.mjs,keep-assets.mjs,open-next/}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Dual hosting switch | `l/platform/runtime.ts`, `docs/hosting/off-cloudflare.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Worker rollback, tail and logs | `wf/worker-rollback.yml`, `worker-tail.yml`, `cf-logs.yml`, `web/scripts/{cf-errors,cf-traffic,cf-analytics}.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Self-heal that learns | `wf/self-heal.yml`, `.github/self-heal/{heal.mjs,runbook.json}`, `l/self-heal/decide.ts`, `docs/runbook-outage.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Usage guard | mig `0080_usage_guard_assistant`, `0221_usage_alert_texts`, `0320_owner_todo_usage_noise`, `0323_usage_alerts_in_app`, `f/usage`, `wf/usage.yml`, `web/scripts/cf-usage.mjs`, `api/jobs/usage`, `/admin/settings/usage` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Data health nightly | mig `0441_data_health`, `0442_data_health_guides`, `ch/11-07-data-health.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Load guards (busy DB) | mig `0106_gentle_imports`, `0111_anon_timeout_5s`, `0099_wrappers_evaluate_once`, `l/import-pace.ts`, `ch/10-22-stay-up-when-busy.md`, `ch/11-06-r27b-load-guard.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | CPU and storage trimming | mig `0076_cpu_and_storage`, `docs/sql/2026-10-21-audit-compaction.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Data retention purge | `api/jobs/purge`, mig `0071_coverage_proof`, `0121_retention_auto_services` | Adapt: job photos. | Copy from CarmaCars |
| 5 | Security audit release | mig `1600_r35sec_hardening`, `ch/11-11-r35-security-audit.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | GPS tracker dashboard | `f/tracking`, `f/tracker-product`, `s/tracker.ts`, `api/tracker/ingest`, `/admin/vehicles/tracking`, `web/scripts/tracker-sim.mjs`, mig `0400`, `0239` | Adapt: crew vehicles. Car-only row: reuse the pattern only. | Copy from CarmaCars |
| 29 | Self-heal runbook signatures | `.github/self-heal/{runbook.json,heal.mjs}`, `l/self-heal/decide.ts`, `wf/self-heal.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | VPS health (5 min) | `wf/vps-health.yml`, `infra/vps/health/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | In-DB site check + job failure email | mig `0062`, `0075`, `0104` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Data health nightly | mig `0441` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Outbox stale + backlog release | mig `0601`, `0530`, `0583` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Usage guard + degrade | mig `0080`, `1860` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Client errors | mig `0433`, `l/chunk-guard.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Request failure retry | mig `2670` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Photos stuck in processing | mig `2372`, `2450` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Missed debit recovery | mig `0871` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Expired holds fallback | mig `2650` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Calendar feed recovery | mig `0062` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Deploy self-check | `web/scripts/verify-live.mjs`, `wf/worker-rollback.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Backups restore-tested | `wf/backup.yml`, `wf/vps-backup.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Worker size guard | `web/scripts/worker-size.mjs`, `.github/workflows/ci.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Kept assets across deploys | `scripts/deploy/keep-assets.mjs`, `l/chunk-guard.ts`, `tests/e2e/calendar-widths.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Retention windows as settings | mig `0024_gap_fixes` (`housekeeping_hour`, `rate_limit_keep_hours`), `0060` (`visitor_events_keep_days`, `chat_keep_days`), `0118` (`visitor_sessions_keep_days`, `visitor_daily_keep_days`), `0085` (`phone_keep_months`), `0173` (`hiring_retention_months`), `0063` (`turo_email_keep_days`), `0585` (`hiring_ai_video_days`), `0022` (`form_submitted_keep_days`, `form_draft_days`), `api/jobs/purge` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Database size and usage thresholds | mig `0104_audit3_fixes`, `0095_local_seo_places`, `0097`, `0320`, `0324`, `0080` (`usage_alert_max_emails`), `0043` (`notify_cap_warn_bps`), `1860` (`usage_cached_pct`), `f/usage` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Usage guard ledger and per-service rules (0080 defaults) | mig `0080_usage_guard_assistant`, `.github/workflows/usage.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Usage figures for a self-hosted server | mig `0194_self_hosted_usage_safeupdate` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Usage banners in money | mig `0320`, `0322`, `0323` (`app.usage_money`, `app.usage_quiet`), `f/usage/cloudflare.ts` (workersInvocationsAdaptive `cpuTimeUs`), `supabase/tests/99_owner_todo_usage_noise.sql`, `60_usage_guard_assistant.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |

## Not ported (inventory says N)

| § | Inventory row | Why not |
|---|---|---|
| 1 | Hardware telemetry relay | car-only |
| 5 | Owner fee privacy | not needed for CleanGuys |
| 6 | Channel API for distribution partners | not needed for CleanGuys |
| 7 | Investor portal | not needed for CleanGuys |
| 9 | Owner trip-complete email | not needed for CleanGuys |
| 11 | AI car value estimate | car-only |
| 11 | AI Turo email matching | car-only |
| 13 | Vehicle catalogue pages | car-only |
| 13 | Investor search traction | not needed for CleanGuys |
| 14 | Earnings calculator | not needed for CleanGuys |
| 14 | Affiliate coverage link | not needed for CleanGuys |
| 15 | Investor video | not needed for CleanGuys |
| 16 | Unverified requests | not needed for CleanGuys |
| 16 | Price limits for dynamic pricing | not needed for CleanGuys |
| 16 | Chauffeur service | car-only |
| 16 | Owner's own trip | not needed for CleanGuys |
| 16 | Rideshare docs | car-only |
| 17 | Credit card required + overrides | not needed for CleanGuys |
| 17 | Deposit guard + review | not needed for CleanGuys |
| 17 | Coverage choice + card coverage | car-only |
| 17 | RentalCover quotes | car-only |
| 18 | Second (partner) agreement | car-only |
| 18 | Government forms filler | not needed for CleanGuys |
| 18 | Incident card (printable + digital) | car-only |
| 19 | ID/licence upload + read | not needed for CleanGuys |
| 19 | Identity review queue | not needed for CleanGuys |
| 19 | Additional drivers | car-only |
| 19 | Renter details completion | not needed for CleanGuys |
| 20 | Self check-in / checkout | not needed for CleanGuys |
| 20 | Returns and overdue | not needed for CleanGuys |
| 20 | Tolls, tickets, fines | car-only |
| 20 | Supplier handoffs | not needed for CleanGuys |
| 20 | Vehicle disable | car-only |
| 20 | Fuel shortfall | car-only |
| 21 | Supplier added alone, draft items | not needed for CleanGuys |
| 21 | Add items (VIN first, VIN list, permit photo, Drive import) | car-only |
| 21 | Fleet supplier route | not needed for CleanGuys |
| 21 | Partner rental companies | not needed for CleanGuys |
| 21 | Move item to another owner | not needed for CleanGuys |
| 21 | Owner exit, buyout, mode change | not needed for CleanGuys |
| 21 | Supplier visibility rules | car-only |
| 21 | Profit extras for supplier | not needed for CleanGuys |
| 21 | Owner referral links | not needed for CleanGuys |
| 21 | Registry visits / gov forms for supplier | car-only |
| 21 | Turo/marketplace import | car-only |
| 22 | Automatic monthly debit (PAD) | not needed for CleanGuys |
| 22 | Booking split | not needed for CleanGuys |
| 22 | Franchisor monthly | car-only |
| 23 | Investor register + contracts | not needed for CleanGuys |
| 23 | Investor deck | not needed for CleanGuys |
| 23 | Live model sheets | not needed for CleanGuys |
| 23 | Investor statements + docs + signing | not needed for CleanGuys |
| 23 | Investor updates | not needed for CleanGuys |
| 24 | Channel partners (distribution) | not needed for CleanGuys |
| 26 | Similar items check | not needed for CleanGuys |
| 27 | Camera + barcode in browser | not needed for CleanGuys |
| 7 | Tables become cards on a phone | not needed for CleanGuys |
| 7 | Owner portal menu: six tabs | car-only |
| 7 | Admin portal menu: six groups | car-only |
| 7 | Staff portal menu | car-only |
| 7 | Field portal menu | car-only |
| 7 | Investor portal frame | car-only |
| 7 | Renter trips page tidied | car-only |
| 7 | Renter trip hero | car-only |
| 7 | Renter booking page layout | car-only |
| 7 | Owner portal home redesign | car-only |
| 7 | Investor portal home redesign | car-only |
| 9 | Booking moments settings | not needed for CleanGuys |
| 12 | Live signals: events kept until the beacon starts | not needed for CleanGuys |
| 13 | Vehicle page settings | not needed for CleanGuys |
| 13 | Region and demand steering | not needed for CleanGuys |
| 13 | Seat counts never guessed | car-only |
| 13 | Listing worker, budgets and fallbacks | not needed for CleanGuys |
| 13 | Licence plate cover on listing photos | not needed for CleanGuys |
| 13 | Mechanical work pages (services we arrange, not do) | car-only |
| 13 | Auto service request task | car-only |
| 13 | Sitemap shape follows Admin switches at once | Moved: family index switches take effect on the sitemaps at once, see "SEO pages (programmatic)" at the end |
| 13 | Each address in one sitemap file | Moved: each URL in exactly one sitemap file (priority file excludes the family files), see "SEO pages (programmatic)" at the end |
| 13 | Make pages of the fleet are linked and mapped | not needed for CleanGuys |
| 13 | Writing kit: how text is built | Moved: the engine is needed for the programmatic SEO pages (banks rewritten for this business), see "SEO pages (programmatic)" at the end |
| 13 | Writing kit: rules and word ranges | Moved: word ranges and honesty rules apply to the programmatic SEO pages, see "SEO pages (programmatic)" at the end |
| 13 | Writing kit quality gates | Moved: needed for the programmatic SEO pages, placed in the "SEO pages (programmatic)" section at the end |
| 13 | Programmatic page counts and sitemap limits | Moved: needed for the programmatic SEO pages, placed in the "SEO pages (programmatic)" section at the end |
| 13 | Alternative searches | Moved: the wording rule is used by the comparison and alternatives families, see "SEO pages (programmatic)" at the end |
| 14 | Sample cars kept out of search | not needed for CleanGuys |
| 14 | Sample cars show/hide and enquiry | not needed for CleanGuys |
| 14 | Hide sample cars confirmation | not needed for CleanGuys |
| 14 | Why an address lookup failed is logged | not needed for CleanGuys |
| 15 | Marketplace posting settings | not needed for CleanGuys |
| 15 | Review page for the renter | car-only |
| 15 | Review sequence rules | car-only |
| 15 | Review hold and stop | car-only |
| 15 | Google review sync and matching | car-only |
| 16 | Buffer between trips and extension discounts | not needed for CleanGuys |
| 16 | Late return is a staff choice | not needed for CleanGuys |
| 16 | Calendar sync settings | not needed for CleanGuys |
| 16 | Who bears a discount (owner split) | car-only |
| 16 | Swap revenue follows the car (segments) | car-only |
| 16 | Move a confirmed booking to another owner's car | car-only |
| 16 | Coverage sold through the company: pricing order | car-only |
| 16 | Additional driver signing links (versions) | car-only |
| 16 | Hand-added rentals await signature | not needed for CleanGuys |
| 16 | Toll matching around placeholders | car-only |
| 16 | Proof of coverage by option | not needed for CleanGuys |
| 16 | Rental already underway: case rules and tasks | not needed for CleanGuys |
| 16 | Sample car request finds a real match | not needed for CleanGuys |
| 16 | Send an offer without a request | car-only |
| 16 | Offer edited in place | car-only |
| 16 | One Protection Plan price | car-only |
| 16 | Add a rental, fast | car-only |
| 16 | Offer paid another way is confirmed by staff | car-only |
| 16 | Quick start at pickup | car-only |
| 17 | Card coverage list and check | car-only |
| 17 | OPCF 27 pages | car-only |
| 17 | Fuel shortfall at return | car-only |
| 17 | RentalCover-style quote and value cap | car-only |
| 17 | Payments by part and method | car-only |
| 17 | Deposit taken in cash or e-Transfer | car-only |
| 17 | Collect a card through the site (Stripe, from the booking) | car-only |
| 17 | Charge the saved card, capture or release a hold | car-only |
| 17 | Payments by day (reconcile) | car-only |
| 17 | Refunds waiting, decided in the row | car-only |
| 17 | Return settlement written at check-in | car-only |
| 17 | Credit card coverage: the same card pays | car-only |
| 17 | Card picked from a searchable list, with a coverage check | not needed for CleanGuys |
| 17 | Change protection (staff and renter) and the coverage order | car-only |
| 17 | Pay with the card that covers the rental | car-only |
| 18 | Government form pre-fill data model | not needed for CleanGuys |
| 18 | Official fillable PDFs: upload, map, use | not needed for CleanGuys |
| 18 | Forms A and B on screen; investor and staff agreements to sign | car-only |
| 18 | Legal review changes (0053) | car-only |
| 18 | Original publisher PDFs stored and preferred | not needed for CleanGuys |
| 18 | Official forms are signed in ink, not on screen | car-only |
| 18 | Form field mapping rules | not needed for CleanGuys |
| 18 | Corporation naming on agreements | car-only |
| 18 | Second rental agreement on every booking | car-only |
| 18 | Second agreement: what is changed on the form | car-only |
| 18 | Second agreement: box values | car-only |
| 18 | Second agreement: issue, sign, countersign | car-only |
| 18 | Second agreement setup tasks | car-only |
| 18 | Sign on the spot (in person) | car-only |
| 18 | Coverage details before a proof exists | not needed for CleanGuys |
| 18 | Insurer picked from a list | car-only |
| 18 | Blind Spot agreement: every box filled | car-only |
| 18 | Blind Spot form arithmetic, signature and fuel | car-only |
| 18 | Cleaning fee and amendments | car-only |
| 18 | Form D on screen and second signing officer | car-only |
| 19 | Identity review on one screen | car-only |
| 19 | Licence with the request and before accepting an offer | car-only |
| 20 | Fuel shortfall (summary) | car-only |
| 20 | Maintenance settings | car-only |
| 20 | Late-return chase | not needed for CleanGuys |
| 20 | Tracker settings | car-only |
| 20 | Mid-rental vehicle swap | car-only |
| 20 | Tracker disable request and approval | car-only |
| 20 | Toll intake, validation and duplicates | car-only |
| 20 | Toll and damage matching confidence | car-only |
| 20 | Toll charge, bill-to-owner and settle | car-only |
| 20 | Damage intake, match and bill | car-only |
| 20 | Late-return panel, re-shoot and daily checks | not needed for CleanGuys |
| 20 | Owner witnessed Forms C and D | car-only |
| 20 | Toll notice reading and review | car-only |
| 20 | Toll reading profiles | car-only |
| 20 | Tracker integration interface | car-only |
| 20 | One rate card form and what each rate means | not needed for CleanGuys |
| 20 | Deleting sample cars with requests, stale requests | not needed for CleanGuys |
| 20 | Rentals before the listing is finished | not needed for CleanGuys |
| 20 | Insurer confirmed (handover blocker) | car-only |
| 20 | Odometer readings and km a day | not needed for CleanGuys |
| 20 | Recording a service and billing it | not needed for CleanGuys |
| 20 | Deposit at check-out on the field phone | car-only |
| 20 | Sales may check cars out and in near the time | car-only |
| 20 | Photo report location allowed | not needed for CleanGuys |
| 20 | Ready check fixed on the spot (field) | car-only |
| 20 | Field deposit at the counter | car-only |
| 20 | Release without the tracker | car-only |
| 20 | Field jobs made from bookings | car-only |
| 20 | Check-out and check-in by any staff | car-only |
| 20 | Photo report for the renter | car-only |
| 20 | Car registration card and plate/safety renewals | car-only |
| 20 | Insurer gate on handovers is a setting | not needed for CleanGuys |
| 20 | One-screen handover and renter photos | not needed for CleanGuys |
| 20 | Admin override of a pickup or return | not needed for CleanGuys |
| 20 | Accident card per booking and Report an accident | car-only |
| 20 | Fleet collects payments | not needed for CleanGuys |
| 21 | Plate check on every listing photo | car-only |
| 21 | Retry and process photos without the resize service | car-only |
| 21 | Real photographed showroom rooms | car-only |
| 21 | First photo is the exterior front | not needed for CleanGuys |
| 21 | Car value and fuel card | car-only |
| 21 | Fleet supplier route details | not needed for CleanGuys |
| 21 | Agreements checklist for owners | not needed for CleanGuys |
| 21 | Owner statement rules | not needed for CleanGuys |
| 21 | Owner dashboard live data | not needed for CleanGuys |
| 21 | Marketplace-trip email import settings | car-only |
| 21 | Owner application and situations | car-only |
| 21 | Terms grid and upfront invoice | car-only |
| 21 | Owner portal data rules | not needed for CleanGuys |
| 21 | Owner on-screen agreement signing | car-only |
| 21 | Tracker fees only once trackers exist | car-only |
| 21 | Owner invoice payment and offline payments | car-only |
| 21 | Applications inbox | car-only |
| 21 | Vehicle supply types | car-only |
| 21 | Sales role is commission only | car-only |
| 21 | Owner terms precedence and re-sign | car-only |
| 21 | Approve: "Terms and first invoice" step | car-only |
| 21 | Add a car for an owner (staff entry) | car-only |
| 21 | Turo email reader rules | car-only |
| 21 | Turo trips, block on Turo, review list | car-only |
| 21 | Owner account without a car | car-only |
| 21 | First and last month invoice only by Admin choice | car-only |
| 21 | Turo smart car matching and learning | car-only |
| 21 | Turo guest contact records (never marketing) | car-only |
| 21 | Owner billing email payee name | car-only |
| 21 | Owner month to date | car-only |
| 21 | Per-car owner terms editor | car-only |
| 21 | Car terms change rules | car-only |
| 21 | Fee change notice email and PDF | car-only |
| 21 | Owner sees terms car by car | car-only |
| 21 | Owner agreements preview before approval | not needed for CleanGuys |
| 21 | Government form address, name and method fixes | car-only |
| 21 | Flat monthly payment per car | not needed for CleanGuys |
| 21 | Flat-rate owner agreement set | car-only |
| 21 | Owner fees taken from the revenue statement | not needed for CleanGuys |
| 21 | Owner invoice "How it's paid" (deduct from payouts) | not needed for CleanGuys |
| 21 | Tracker Fee only from installation | car-only |
| 21 | Cars on sample photos: use the handover photos | not needed for CleanGuys |
| 21 | Ownership permit read from a photo | car-only |
| 21 | Raise a car's fees before signing needs a reason | not needed for CleanGuys |
| 21 | One model per car family | car-only |
| 21 | Listing steps, photo removal, interior windows | car-only |
| 21 | Import listing photos from a Google Drive link | not needed for CleanGuys |
| 21 | Reframed photos return to the site | car-only |
| 21 | Framing and plate-box fixes, reframe button | car-only |
| 21 | Government forms made by themselves | car-only |
| 21 | Car terms follow the current owner | not needed for CleanGuys |
| 21 | Owners sign each government form on screen | car-only |
| 21 | Government forms editable by staff | car-only |
| 21 | Showroom photo scene, providers and limits | not needed for CleanGuys |
| 21 | CARMA plate in place of the plate cover | car-only |
| 22 | Owner debit schedule | not needed for CleanGuys |
| 22 | Insurer invoice due chase | not needed for CleanGuys |
| 22 | Toll and ticket handling windows | not needed for CleanGuys |
| 22 | Later owner revenue and statement reissue | car-only |
| 22 | Owner debit mechanics | not needed for CleanGuys |
| 22 | Late fee and debit-return rules in settings | not needed for CleanGuys |
| 22 | PAD confirmation email | not needed for CleanGuys |
| 22 | Staff commissions in the owner statement | car-only |
| 22 | Owner invoice lifecycle (draft, issue, void, credit note) | car-only |
| 22 | Shareholder's own car | car-only |
| 22 | Protection Plan default prices | not needed for CleanGuys |
| 22 | Owner invoice billed per day at each rate | car-only |
| 23 | Investor deck search traction and defaults | not needed for CleanGuys |
| 23 | Investor deck: access, settings and figures | car-only |
| 23 | Investor deck slides, return calculator, print | car-only |
| 23 | Deck: how we make money slide | car-only |
| 23 | Investor video storage and build | car-only |
| 23 | Investor Live sheets | not needed for CleanGuys |
| 23 | Add an investor | not needed for CleanGuys |
| 24 | Referral partner commission rules | not needed for CleanGuys |
| 24 | Partner-rate basis: pricing, tiers and payout split | car-only |
| 24 | Partner fleet import and no-year cars | car-only |
| 24 | Insurance included and no credit card cars | not needed for CleanGuys |
| 24 | Partner CRM link: what is shared (rule) | car-only |
| 24 | Partner CRM link: connect and credentials | car-only |
| 24 | Partner CRM link: what the partner sees and settings | car-only |
| 24 | Partner CRM link: sync job | not needed for CleanGuys |
| 24 | Partner booking links and referrals | car-only |
| 24 | Partner CRM: their cars coming in | car-only |
| 24 | Partner CRM: leads both ways | car-only |
| 24 | RentalCoverage affiliate link | not needed for CleanGuys |
| 24 | Partner fleet on our own pricing (listed rates, discount, kickback) | not needed for CleanGuys |
| 24 | Referral links between owners | not needed for CleanGuys |

## SEO pages (programmatic)

Owner request (2026-11-13): a very large number of search pages, built the way CarmaCars builds its place and vehicle pages. Full design in `SEO_PAGES.md` (this folder) and `docs/handoff/SEO_STRATEGY.md` in the Almash repo. Addressable URLs: 646,800,000 (646.8 million); launch sitemap: 24,750 URLs; the indexed set grows only through the quality gate. This section places the work in releases; it adds to the release sections above and wins where they disagree (for example a row above marked "not needed": the writing kit quality gates and the programmatic page counts are needed).

| Release | SEO pages work (families by ID from SEO_PAGES.md) |
|---|---|
| R1 | CG1 for the GTA (the plan's "service x GTA city landing pages", now every GTA place with the gate), place set loaded, sitemaps, IndexNow, cache layers, Search Console |
| R2 | CG5 cost pages (real quote medians exist once quotes flow), CG2 property types |
| R5 | CG3, CG4, CG6, growth loop rewrites, Ontario expansion by stage rule |
| Later | CG7, CG8 only for pairs with real jobs, by stage rule |

Rows this brings into the first family's release (inventory section 13, if not already placed there): Search terms x places (programmatic), Places gazetteer pipeline (from `@almash/kit/places`), Region and scope switches, Place pages mechanics, Writing kit and Writing kit quality gates, Longer pages from real data, Sitemaps at scale, IndexNow + crawl speed, IndexNow and sitemap limits, Search Console API, Search growth loop settings, Index coverage tracking, Service synonyms: 'Also searched as', Programmatic page counts and sitemap limits, Search scope Full/Core and the crawler CPU guard, Edge page cache + last-good copy (as the Node + Cloudflare translation in SEO_PAGES.md section 2).

Acceptance added to that release: every item of SEO_PAGES.md section 5, starting with: `/services/gutter-cleaning/<a GTA neighbourhood>` answers 200 with kit text of 250 words or more, at least 8 page-specific facts, one h1, BreadcrumbList + Service + FAQPage JSON-LD, the crew-base distance and next crew date.
