# CarmaCars port log

Each time CarmaCars ships, the fixes that belong to the shared platform are ported here and this log says through which CarmaCars commit. Read it first the next time: port only what CarmaCars changed after the commit below.

**Ported through CarmaCars `carmacars/carmacars` origin/r50-int `f363f2ab` and origin/r51-booking `a3aa34c9` (2026-11-24): release 50 (hotfix 3650, 3700 to 3820) and release 51 booking (3900). Not yet: origin/r51-guide (`eb44daf1`, Guide me, 3950).** Before this: `ac859ff3` (hotfix 3420, 3430, release 49), then release 48 (`docs/changes/*r48*`, `docs/almash-port/progress.md`).

## 2026-11-27 port, round 5 (CarmaCars release 50 to f4df37d3 and hotfix 1)

**Round 5 read CarmaCars origin/main `f4df37d3` (4700 to 5063) and origin/r50-hotfix `34e8c6a2` (5064 to 5066), 2026-11-27.** Kit 0.2.0 parts vendored (`packages/kit/VENDORED_FROM`).

| Item | Here |
|---|---|
| Site errors: the server's own errors kept, one crash To do per error signature, closed after 24 quiet hours (4701, 5052) | done: migration `0063_r50_self_heal.sql`, `src/instrumentation.ts`, `/api/client-error` logs real crashes |
| Self-healing: fix library, engine every minute, checks, escalation once, breaker, money never, Admin > Self-healing, heal agent (4800, 4801) | done: same migration, the tick through kit `tickWithHeal`, `/admin/self-healing`; the server side is `almash heal` (almash repo infra) |
| The Admin's inbox goes quiet: at once only when chosen, 3 an hour, the rest in one 07:00 email (5051, 5063) | done: same migration, `admin_digest` email in this brand's layout, Admin > Settings, Emails to you |
| Connector tools site_errors, site_health, search_console_issues, heal_status (4701, 4800) | n/a: no Admin connector in this build |
| SES out of the sandbox, 5,000 a day (5042) | n/a: the SES quota is the account's; the Almash SES account is not out of the sandbox yet (owner step), and the cap is already a setting |
| api certificate (f4df37d3, hotfix 2 infra) | done in the almash repo: DNS-only hosts keep their trusted certificate, Caddy reloads with --force |
| Company documents signed in Admin (5060 to 5062), staff resign themselves (5020 to 5022), field shift calendar feed (5050), townhalls and interviews in the calendar feed (5065, 5066) | hub: staff, meetings, interviews and company documents live in the Almash hub for every business |
| Return gate (4730), earnings calculator year (5013), card matte and studio fallback (5030, 5064), Eglinton address (5041) | n/a: car rental only |
| The prize game for signed-in people too, staff see a preview with no code (5040) | queued for the next pass: this build's game still turns signed-in clients away |
| FK indexes (5012), referral save fix (5014), academy jokes (4720) | done before: FK indexes are enforced by this build's DB test; jokes came in round 4; the referral save is CarmaCars' own table |
| Account menu on every portal bar (hotfix 1) | queued for the next pass with the portal header review |
| Security: the Helcim confirm route keyed its limit on X-Forwarded-For (audit rule 11) | fixed: it now uses the front door's address, salted, on the shared limiter |
| Checks | DB suite 839 assertions, 0 failed; unit tests of the changed areas pass; text check passed |

## 2026-11-25 port, round 4 (academy visuals and jokes, calendar invites, calls, townhall slides)

**Round 4 ported CarmaCars origin/r50-int `adb3c5c2` (4000 to 4002, 4201, 4510 to 4513, 4600, 4620, 5000, 5010, 5011) and the owner's joke rule of 2026-11-24, 2026-11-25.** The kit (vendored from the almash repo, kit 0.1.8, `packages/kit/VENDORED_FROM`) now has the academy visuals (`learn/visuals.tsx`, `learn/icons.ts`, the See it check, pictures of 150 KB or less) and the joke rule in `learn/content.ts` (optional, written for its own question, never shared, under 90 characters).

| Item | Here |
|---|---|
| Academy: a See it visual in every section (4201) | done: every section (9) ends with a See it lesson: a simple SVG flow, Do and Do not pairs and an icon list, each with alt text, in this brand's colours through the portal tokens; content migration `0062_learn_content.sql`. No annotated screen yet: those need webp captures of the running build (150 KB or less, checked by `learn check`), added when the build runs. |
| Academy jokes per question (owner rule 2026-11-24) | done: the shared pool is gone; 10 of 50 questions have a wrong, light answer written for that question (about one in three, none on safety, legal, money, ID or damage). |
| Calendar invites by email (5000) | n/a here: the weekly staff meeting runs in the hub for all Almash staff and the hub emails each of this build's staff the invite (.ics, updates, cancels); interview invites come from hub Hiring. |
| In-site calls (5010, 5011) | n/a here: the meeting and interview calls run in the hub, behind the kit's provider seam, off until the shared Almash LiveKit is configured (almash `infra/livekit/`). |
| Townhall deck slides (4600, 4620) | n/a here: this build had no townhall; the hub's weekly meeting deck covers every business (visitors from this build's `visitors*` counts, alerts, disputes, bug fixes). |
| Owner/supplier step pipeline (4510 to 4513) | n/a: no owners or listers. |
| Monthly check-in visits (4000 to 4002) | n/a: no long rentals. |
| Admin connector read tools | n/a: no connector in this build. |
| Checks | `learn check` passed; vendored learn unit tests 9 passed. |

## 2026-11-24 port, round 3 (Report a bug, Guide me)

| Item | Here |
|---|---|
| Report a bug (base feature, above pop-ups, left-edge tab) | done: migration `0059_bug_reports_guide_me.sql` (kit `sql/bug-report.sql.tmpl`; the 0013 one-line form's table is now `app.bug_report_legacy`, still on Admin > Logs), new calls on `public.server` by `patch_fn` as 0058 (`kit_bug_report_create`, `kit_bug_reports_read`, `kit_bug_report_update`), new reports in the hub inbox (`app.internal_approvals` kind `bug_report`; approve = triaged, decline = won't fix). The button sits in the staff header (`features/guide-me/Help.tsx`), is copied above any open pop-up and is a left-edge tab under 48rem; `/api/bug-report` keeps pictures in the private storage bucket (`bug-reports/<id>/`); `/staff/bug-reports` (Admins triage, staff see their own). |
| Guide me (engine, button, preference, runs, step files) | done: kit `sql/guide-me.sql.tmpl` in 0059 (`kit_guide_me_state`, `kit_guide_me_do` on `public.server`), `/api/guide-me` (staff, or `?as=client`), the coach in the staff header and the client account; six step files with their `data-guide` anchors, checked by `src/features/guide-me/flows.test.ts`; `docs/guide-me-coverage.md`. |
| Manual payouts grants (0058) | fixed: the server role kept direct grants on `payouts_manual_todos`, `payout_manual_mark` and `payout_manual_close`, which broke the pinned list in `02_security.sql`; 0059 revokes them (the tick and the To do triggers go through `public.server` and `public.door`), `99_manual_payouts.sql` calls through `public.server`. |
| DB suite | run on a scratch database on the shared test server (shim plus every migration): 798 assertions, 0 failed. |

## 2026-11-25 port, round 3 (investor portal, academy, sweeps)

**Round 3 ported CarmaCars origin/r50-investor-docs `609d10db` (4300, 4301), origin/main `424b8e28` (300 ms), `243ac107` (disabled hints) and `a810549a` (4200: academy jokes), 2026-11-25.** The kit (vendored, `packages/kit/VENDORED_FROM`) now has `investor/` with `sql/investor-portal.sql.tmpl` and its SQL test, the academy joke check in `learn/content.ts`, and `disabledHint` on the `ui/Act.tsx` button.

| Item | Here |
|---|---|
| Investor portal: Documents library and What's new for investors (4300, 4301) | done: migration `0060_investor_portal.sql` (kit `sql/investor-portal.sql.tmpl`), `/investor` (sign-in by a one-time emailed link, dashboard, **Documents**, **Updates**), Admin > **Investors** (documents and people), emails in CleanGuys branding (sign-in link, invitation, New document / New version once per version to every active investor), portal notices, PDFs (under 20 MB, read from their bytes) through 5-minute signed links, decks as https links, versions kept, hide and show. What's new for investors from `src/content/deck-updates.json` with the deny list (no sister business, vendor, cost or build talk). The ready documents (`investor-docs/CleanGuys/`) are not committed (the repo is public and there is no safe local seed path): an Admin uploads them in the Documents section after deploy. |
| Monthly check-in visits for long rentals (4000 to 4002) | n/a: only Ajar (EJAR) and Boook have long rentals. |
| Academy: one joke option per question (4200) | done: every quiz question has one funny wrong option (`joke`, its index; `learn check` refuses a question without one), content migration `0061_learn_content.sql`. |
| Academy: a visual (See it lesson) in every section (4201) | pending: needs screenshots of the live screens (a running build); the scenes already take an image. |
| Admin connector read tools (3870, 3871) | n/a: no Admin connector in this build. |
| Every disabled button has a hint (site-wide) | done: every disabled button in `src` says why (one moment while it works, or what to do first); the kit `Act` button takes `disabledHint`. Left to the helper doing them: the card pages, Report a bug and Guide me. The prize games keep their own state. |
| Every animation at or under 300 ms (site-wide) | done: every UI transition and animation at or under 300 ms, line draws included; ambient loops (spinners, skeleton shimmer, marquees) and the prize games keep their own timing. |
| EJAR photo pipeline (renders, gate, retries) | unchanged (see round 2). |

## 2026-11-24 port, round 2 (the rest of release 50)

**Round 2 ported through CarmaCars origin/main `376600b3` (`424b8e28`: the production card provider is Helcim) and origin/r50-investor-docs `609d10db` (read, not ported yet), 2026-11-24.**

The kit (vendored, `packages/kit/VENDORED_FROM`) now has: Helcim as the only card processor (`cardProvider` never returns Stripe; production unset means helcim, off until its keys exist; no Stripe origin in the CSP or the payment permission), `queueManualPayouts` with `sql/manual-payout.sql.tmpl` (a payout due becomes an Admin To do; marking it done records it sent by hand), `bug-report/` with `sql/bug-report.sql.tmpl` (button, form, page capture, redacted logs, server checks, the Admin inbox, the hub inbox kind `bug_report`, the copy above every pop-up and the left-edge tab under 48rem), `guide-me/` with `sql/guide-me.sql.tmpl` (engine, coach, link, step file check, preference and run tracking for staff and every portal's people), and `photos/` with `sql/photo-render.sql.tmpl` (render chain, gate, three tries, timeouts counted, spend cap, flags; the real photo stays until a render passes).

| Item | Here |
|---|---|
| Helcim everywhere, nothing on Stripe | done: `features/pay/HelcimCard.tsx` replaces the Stripe card, no Stripe keys, no Stripe in the CSP; the legacy fleet routes `/api/fleet/stripe/*` and `/api/fleet/subscription` and the `stripe` package are gone; the own-domain add-on is invoiced by the team (no Stripe subscription client). |
| Connect payouts become manual e-Transfer Admin To dos | done: subcontractor payouts are e-Transfer Admin To dos (`0058_manual_payouts.sql`, the payouts job); payout set-up says nothing is needed. |
| Report a bug (base feature, above pop-ups, left-edge tab) | pending: kit vendored; mounting is the next pass. |
| Guide me (engine, button, preference, runs, step files) | pending: step files and anchors. |
| Photo processing pipeline (renders, gate, retries, flags) | n/a this round. |
| EJAR lister agreement | n/a |
| Monthly check-in visits (r50 4000) | pending: next pass, adapted where this build has the feature. |
| Academy: one joke answer per question, a visual in every section (4201) | pending: next pass, adapted where this build has the feature. |
| Admin connector read tools (comms, recordings, ID checks, invoices with HST, signed photo links, payer matching) | pending: next pass, adapted where this build has the feature. |
| Investor portal: Documents library and What's new for investors (r50-investor-docs 4300, 4301) | pending: the branch was pushed during this round; it needs its own pass (an investor portal where none exists). |
| Gallery counts renders toward the phone gate | pending: next pass, adapted where this build has the feature. |
| Every disabled button has a hint; animations at or under 300 ms (site-wide sweep) | pending: the site-wide sweep (every page) is the next pass; the screens changed here have their hints. |

## 2026-11-24 port (release 50, release 51 booking)

The kit (platform repo `almash-rebuild`, vendored here, patch note in `packages/kit/VENDORED_FROM`) carries the shared parts: `payments/provider.ts` (`cardProvider`, `cardSetupFromEnv`, `offPayments`, `CardsOffError`), `payments/helcim*.ts` (the Helcim adapter, API client, fake, confirm and webhook handlers, HelcimPay.js browser helper; unit tests in `helcim.test.ts`), `payments/etransfer.ts` (the e-Transfer steps), `sql/helcim.sql.tmpl` (the Helcim store, SQL test `08_helcim.sql`), Helcim in `security/csp.ts`, `runPayouts` leaving payouts queued when the processor has no Connect, `ui/BugOverPopup.tsx` with `ui/bug-overlay.ts`, and the approval kinds `reimbursement` (money, decided in the portal) and `booking_request` in `internal/bridge.ts`. The hub's Admin inbox and its morning and end-of-day digests take any approval kind a business sends (`hub.approval.kind`, digests group by kind), and the inbox labels the two new ones.

| Item | Here |
|---|---|
| Card processor seam (Helcim, Stripe, off, fake; e-Transfer when off) | done: `integrations/payments` on `cardSetupFromEnv` with Helcim wired (migration `0057_card_processor.sql`: the Helcim store and its `kit_helcim_*` calls on `public.server`, `etransfer_email` setting), `/api/payments/helcim/confirm`, `/api/webhooks/helcim`, the card window in `features/pay/StripeCard.tsx`, the e-Transfer steps on `/pay/[token]` (`features/pay/ETransferPay.tsx`), Stripe webhook refuses events when Stripe is not the processor, CSP. Subcontractor payouts stay on Stripe Connect (queued when the processor has none). |
| Field and staff expenses: whose money paid | n/a: expenses are ledger entries Finance records (`expense_add`, finance role); cleaners do not upload expenses. |
| Photos: one studio look, processed renders on hero and home, no heavy decoding in a request | n/a: photos are job before and after evidence, kept exactly as taken. |
| Sign before transfer, owner documents prefilled | n/a: no owners or listers. |
| Book instantly or Request to book | n/a: every job is quoted first (the price depends on the home); there is no instant booking to choose. |
| Report a bug clickable above every pop-up | skipped: this build has no Report a bug button yet (the reference bug report, release 37, was not ported here); the kit component is ready to mount beside it when it is. |
| Guide me (r51-guide) | skipped: r51-guide was not ported in this pass. It needs its own release: the coach engine and component go into the kit first, then each business writes step files for its own key workflows and puts the step anchors on its live screens. |

## 2026-11-24 port (hotfix 3420, 3430, R49)

- CSP and Stripe domains: Stripe.js frames on `*.js.stripe.com`, Link on `link.com`, and the Permissions-Policy payment grant, in the vendored kit `security/csp.ts` (the `/pay`, `/account` and `/fleet` pages use it with `stripe: true`). A kit patch note is in `packages/kit/VENDORED_FROM`; the same change goes upstream in the platform repo.
- Squish and wrap: Admin Today and Financials tiles stack under 360px (`src/app/admin/page.tsx`, `src/app/admin/financials/page.tsx`).
- Portal gates before streaming (a `loading.tsx` must not turn a redirect or a 404 into a 200): checked, already in place from the November HTTP status rule (portal layouts gate sign-in above the boundary; no `loading.tsx` above a public page that can 404 or redirect). The investor gate (R49) has no counterpart here.
- Security definer `search_path` ending in `pg_temp`: migration `db/migrations/0055_definer_search_path.sql` and its DB test (`docs/changes/0055_definer_search_path.md`).
- Types: `src/lib/db/types.ts` regenerated from the migrated schema after the new migration (the schema marker is in it); regenerate it with every migration.
- The calendar is the Radix popover, which already portals to the body; no dialog holds a date field. DB tests 20 and 23 no longer depend on the weekday they run on (a job booked on a Sunday, when crews do not work).
- Skipped, CarmaCars-only: offers and their hold and pay rules, deposits on cars, fleet and tolls, field jobs, gift cards (3600), the renter e-Transfer wording, RBC specifics, the Cloudflare Worker upload path (BR-3), the connector tools (`stripe_find_payments`, `etransfer_check`) and the CarmaCars notification map (`scripts/notification-map.json`).
- Not ported yet, needs its own release (per-business design: the roles that report and decide, the payable it settles, the screens, emails and notices, the guides): the **Renter sent an e-Transfer / Check e-Transfer** report flow (3610) and the **Finance dashboard with bank import and matching** (3480). The kit's `app.manual_payment_record` (finance and admin limits) and `payment_unlinked_resolve` (linking a processor payment that no reference knows) already exist in every build that has the kit payments template.
