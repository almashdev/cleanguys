import { VIEWS, isDay, isView, ledgerCsv, ledgerTables as packageTables, type LedgerTable, type LedgerView } from '@almash/kit/ledger';
import { dollars } from '@/lib/money';

// The books' reports: one database read per view, turned into titled tables by the @almash/ledger package. The
// Accounting page, the CSV and the PDF use these same rows, so what the accountant gets is what Finance saw. Two views
// are CleanGuys' own (what is owed on three payable accounts, and expenses with the audit log beside manual entries).
export { VIEWS, isDay, isView, ledgerCsv };
export type { LedgerTable, LedgerView };
type R = Record<string, unknown>;
const list = (v: unknown): R[] => (Array.isArray(v) ? (v as R[]) : []);
const n = (v: unknown) => Number(v ?? 0);
const t = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/** The tables for one view. `plain` writes amounts as 1234.56 (for the CSV), else as money. */
export function ledgerTables(d: R, plain = false): LedgerTable[] {
  const $ = (v: unknown) => (plain ? (n(v) / 100).toFixed(2) : dollars(n(v)));
  if (d.view === 'payouts') {
    return [{ title: 'Payouts owed', head: ['Owed on', 'To', 'Owed'], rows: [...list(d.rows).map((r) => [t(r.what), t(r.name), $(r.cents)]), ['Total', '', $(d.total_cents)]] }];
  }
  if (d.view === 'journal') {
    return [{ title: 'Manual entries and expenses', head: ['Entry', 'Date', 'What', 'Lines', 'By', 'State'], rows: list(d.rows).map((r) => [t(r.id), t(r.posted_on), `${t(r.memo)}${r.ref ? ` (${t(r.ref)})` : ''}`,
        list(r.lines).map((l) => `${t(l.code)} ${n(l.debit_cents) ? `Dr ${$(l.debit_cents)}` : `Cr ${$(l.credit_cents)}`}`).join('; '), t(r.by), r.kind === 'reversal' ? 'Reversal' : r.reversed ? 'Reversed' : 'Posted']) },
      { title: 'Audit log', head: ['When', 'Who', 'Action', 'Entry or month', 'What'], rows: list(d.audit).map((a) => [t(a.at).slice(0, 16).replace('T', ' '), t(a.who), t(a.action).replace('ledger.', ''), t(a.subject), t(a.memo)]) }];
  }
  const tables = packageTables(d, plain, { party: 'Company or person', money: (c) => dollars(c) });
  // an account with nothing on it says 0.00, so no row looks as if its amount got lost
  return d.view === 'tb' ? tables.map((x) => ({ ...x, rows: x.rows.map((r) => (r[2] || r[3] ? r : [r[0]!, r[1]!, $(0), r[3]!])) })) : tables;
}
