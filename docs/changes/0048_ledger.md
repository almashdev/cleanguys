# 0048 CleanGuys keeps its own books

Release: R3 part 2. Migration `db/migrations/0048_ledger.sql`, DB test `db/tests/26_ledger.sql`, e2e `tests/e2e/accounting.spec.ts`. Ported from Ajar 0058_ledger (owner rule 2026-11-15: no Xero or QuickBooks).

**What.**
- Chart of accounts with Canadian defaults (`app.ledger_account`): Stripe balance, bank, cash, funds in disputes, ITCs (line 106); subcontractor payouts payable, GST/HST payable (line 103), tips owed to crews and to staff, unallocated; equity; cleaning services and partner-site platform fees (line 101), tips kept, refunds and credits; card fees, chargebacks, subcontractor costs, and expense accounts.
- `app.journal` and `app.journal_line`: every entry balances (deferred constraint triggers) and is never changed or removed; a closed month takes no manual entry and an automatic one lands on the next open day.
- The sweep `app.ledger_sweep` (tick `ledger` every 5 minutes) posts each money event once by its source key: card and hand payments split into revenue or partner share and HST (tips to their shares), card fees, refunds (revenue given back to 4900), the subcontractor cost when a payout is approved, payouts sent and reversed (jobs and tips), staff tip shares paid, chargebacks, expenses. A failure is a To-do for Finance.
- Accounting page `/staff/accounting` (Finance, Admin): trial balance, P&L, balance sheet, general ledger, the GST/HST return with the CRA lines, payouts owed, manual entries and expenses with the audit log; record an expense with its GST/HST; write and reverse manual entries; close a month (Admin reopens); CSV and PDF of any view (`/staff/accounting/export`).
- The monthly statement to Finance on the 1st (`staff_ledger_statement`).
- Backfill: the migration posts every existing money event; months before it are marked as stated, so no old statement goes out.

**Settings** (section accounting): `ledger_on` true, `ledger_card_fee_bps` 290, `ledger_card_fee_cents` 30, `ledger_statement_on` true.

**Known limits.** Partner own-domain subscriptions are billed by Stripe subscriptions, not through these payments; post them as a manual entry from the Stripe statement until they are swept too. **Schema marker** 0048.
