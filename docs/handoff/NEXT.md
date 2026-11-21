# CleanGuys: what is next

Written 2026-11-20 on branch `almash-rebuild` (schema 0052). Read `GO_LIVE.md` first.

## Must happen before go-live

1. **Opus security audit.** CleanGuys has NOT had the Opus security audit that BuyBack had (BuyBack: `docs/changes/2026-11-20-r5-security-audit.md`). Do it before any DNS switch: the new `/api/m/v1` mobile API (bearer tokens, crew link sign-in, the `signedIn` bot-check option in `captureForm`), the ledger override of `app.accounting`, row security on every `app.*` view, the money paths (deposits, refunds, payouts), upload and photo handling, and the door's role map.
2. **The rest of R2 to R7** in `BUILD_PLAN.md`: 123 rows of release 2 and releases 3 to 7 are not built (walk-in jobs, price lists, card reader, calendar sync, equipment, payroll and others). None blocks taking a quote, booking, scheduling, paying; they are the depth after launch.
3. **Owner steps** in `OWNER_STEPS.md` (Stripe, email, Google, hub, legal, developer accounts).

## Open items from the ledger and app work

- `d_accounting`, `d_ledger_entry` and `d_ledger_period` are installed but the doors still call the repo's own functions; wire them when the package's account list is wanted.
- The ledger sweep is CleanGuys's own, not kit-payments. If Almash wants one sweep for every brand, port kit-payments and map the cash and subcontractor accounts first.
- App v1 has no push, no photo upload and no sign-up; the first two need the Firebase project and a native camera screen.
- Heavy checks run through `/home/claude/bin/heavy`; the full DB suite and the production build run in CI.
