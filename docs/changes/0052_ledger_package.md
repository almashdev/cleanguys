# 0052 The shared ledger package

Release: R4 part 2. Migration `db/migrations/0052_ledger_package.sql`, DB tests appended to `db/tests/26_ledger.sql`, package tests `packages/ledger`, `scripts/ledger-pkg.test.mjs`.

**What.** The `@almash/ledger` package from the Ajar build is under the books (`packages/ledger`, copied unchanged). Hybrid port: CleanGuys already had `ledger_account`, `ledger_period`, `journal`, `journal_line`, its own sweep and several payable accounts, which the package's single payable code and kit-payments sweep do not fit. So the migration installs only the package core functions (`ledger_post`, `ledger_alloc`, `ledger_currency`, `ledger_base`, `ledger_report`, `d_accounting`, `d_ledger_entry`, `d_ledger_period`, with `replace`), the host shims `app.me()` and `app.need_role()`, and the view `app.ledger_parties` (the people and companies a journal line may name). `journal.kind` accepts any lower-case word. `app.accounting` is overridden: trial balance, profit and loss, balance sheet, ledger and tax from the package; payouts and journal views stay CleanGuys's own. The repo's sweep, `ledger_entry`, `ledger_period_set` and the `journal_period` trigger are kept; kit-payments is not installed; the `d_*` doors are installed and not yet wired.

**Time zone.** Every date the books use is Toronto's (`scripts/ledger-params.mjs`), never the server's UTC. Test hooks use the Toronto date too: `26_ledger.sql`, and `20_subcontractors.sql` and `21_partner_sites.sql` (which failed in the evening, when UTC is already tomorrow). New test: a payment at 23:30 Toronto posts on its Toronto day.

**Code.** `src/features/staff/ledger.ts` wraps the package's tables and CSV; the PDF export uses `@almash/ledger/pdf`. `scripts/check-all.sh` runs the package suite (step 6b).

**Also in this change.** The phone app and its API: `apps/cleanguys-native`, `/api/m/v1` (`src/features/mobile`). `captureForm` takes a server-side `signedIn` option (never read from the request) so the app's signed-in booking skips the bot check; public forms never do. Guard test `src/lib/public-values.test.ts` keeps public keys out of the build.
