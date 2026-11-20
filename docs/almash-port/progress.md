# CleanGuys progress (helper, 2026-11-16)

Repo /home/claude/almash/work/cleanguys, branch almash-rebuild, remote gh. Full check: `bash scripts/check-all.sh`
(needs `npm ci`; local Postgres cluster /var/lib/postgresql/cleanguys-local on 54403, started by scripts/local-db.sh;
Chrome; port 3103). Run it with load under 6. Stage everything first: step 7 diffs types against the index.

## Pushed 2026-11-16 (each with the full check green and one clean browser run)
- ea0ab49 R3 2a (0042, 0043): R2 rows left: jobs search, second contact, client text choice, ICS invite, payments CSV.
  DB 521, e2e 39/39.
- 674aa37 R3 2b (0044, 0045): company calendars (hours, teams, time off), who is free and next free slot, clash
  refusal plus Book anyway plus urgent alert, offers only to free companies, reschedule/cancel rules, repeat cleans,
  clock in/out with place, notes, hours on pay view. Fix: invoice card payment was broken since 0038 (ambiguous j in
  app.invoice_pay_begin). Staff ActionForm now keeps fields on a refusal. DB 569, e2e 41/41.
- fa9f323 R3 2c (0046, 0047): tips (checkout, completion page, email/text link; cash and e-transfer; 50/50 split,
  direct sale keeps the sales half, one person gets 100 percent, Admin override; own payout line; pay views). DB 601, e2e 43/43.
- 1c1991f R3 2d (0048, 0049): own books ported from Ajar d64a223 (and Zillions' pattern): chart, frozen balanced
  entries, sweep every 5 min, reports, GST/HST return, payouts owed, expenses, manual and reversing entries with the
  audit log, month close, CSV/PDF, monthly Finance email, backfill in the migration. DB 630, e2e 45/45.

## Defaults set (confirm)
- Hours Mon to Fri 08:00 to 18:00, Sat 08:00 to 16:00, Sun off; travel 30 min; job without end 2 h; 4 jobs/team/day.
- Repeat visits made 14 days ahead; client moves a job online max 2 times, not inside 24 h.
- Tips on; 10/15/20 percent of price before tax; max $500; sales share 50 percent.
- Ledger on; card fee 2.9 percent + 30 cents booked per card payment; statement on the 1st.
- Urgent texts on per client by default.

## Still open
- 123 R2 rows queued (BUILD_PLAN R2 "Not yet"); rest of R3 (incidents, damage claims, equipment, Stripe Terminal,
  Google Calendar sync, field cash), R4 to R7.
- Brand queue item not done here: deposits by non-card methods auto-doubled with fees billed to the client.
- Partner own-domain subscription payments are not swept into the books (manual entry from the Stripe statement).

## Pushed 2026-11-20 (full check EXIT 0, then production build smoke on a fresh DB)
- 7f0bdd5 R4 part 1 (0050, 0051): CarmaCars r48 port (fee evidence, damage claims, dispute kit, lead source and merge, listings,
  data checks, staff inactivity and restore, Work chats, academy nudges, text fallbacks, loader and motion), staff notification
  preferences, client rating UI, Turnstile widget on every public form, public values read at run time. DB 720, e2e 54/54.
- c99cb38 docs/handoff/GO_LIVE.md.
- Notes: e2e needs load under 6 (Chrome tabs crash and the role crawl times out above 10). `db/tests/24_scheduling.sql` was
  weekday dependent (fixed). No loading.tsx on a page that redirects by itself (promos). Fit test with screenshots:
  `tests/e2e/r48-port.spec.ts` (test-results/r48-shots).
- Still open: push and apps (R2b), per-notice preferences for clients and companies, Google reviews sync, 123 R2 rows, rest of
  R3 to R7, the phone staff menu (26 entries wrap), the security audit.
