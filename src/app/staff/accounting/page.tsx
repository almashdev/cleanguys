import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle } from '@/features/staff/ui';
import { VIEWS, isDay, isView, ledgerTables } from '@/features/staff/ledger';
import { door, Refusal } from '@/lib/db';
import { addExpense, closeMonth, postEntry } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';

// Accounting: CleanGuys' own books. Every money event is posted as a balanced entry within five minutes, once. Finance
// and Admin read the trial balance, P&L, balance sheet, general ledger, GST/HST return and payouts owed; record
// expenses; write and reverse manual entries; close months; and download any view as CSV or PDF.
type R = Record<string, unknown>;
const LINES = [1, 2, 3, 4];
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';
export default async function Accounting({ searchParams }: { searchParams: Promise<{ view?: string; from?: string; to?: string; account?: string }> }) {
  const me = await requireStaff('/staff/accounting');
  const sp = await searchParams;
  const view = isView(sp.view ?? '') ? sp.view! : 'tb';
  const q = { view, ...(isDay(sp.from ?? '') ? { from: sp.from } : {}), ...(isDay(sp.to ?? '') ? { to: sp.to } : {}), ...(sp.account && /^\d{4}$/.test(sp.account) ? { account: sp.account } : {}) };
  let d: R;
  try { d = await door<R>(me, 'staff_read', 'accounting', q); } catch (e) { if (e instanceof Refusal) return <Empty>{e.message}</Empty>; throw e; }
  const qs = (k: string, more: Record<string, string> = {}) => new URLSearchParams({ view: k, from: String(d.from ?? ''), to: String(d.to ?? ''), ...more }).toString();
  const accounts = Array.isArray(d.accounts) ? (d.accounts as Array<{ code: string; name: string; expense: boolean }>) : [];
  const periods = Array.isArray(d.periods) ? (d.periods as Array<{ month: string; closed_at: string; by: string | null }>) : [];
  const asOf = view === 'tb' || view === 'bs';
  const acct: Record<string, string> = sp.account && /^\d{4}$/.test(sp.account) ? { account: sp.account } : {};
  return (
    <>
      <PageTitle title="Accounting" sub="CleanGuys keeps its own books. Every payment, refund, payout, tip, card fee, chargeback and expense is posted as a balanced entry within five minutes, once. Amounts in CAD." />
      <nav aria-label="Accounting views" className="mb-4 flex flex-wrap gap-2">{Object.entries(VIEWS).map(([k, label]) => (
        <Link key={k} href={`/staff/accounting?${qs(k)}`} aria-current={k === view ? 'page' : undefined} className={`inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${k === view ? 'bg-slate-900 text-white' : 'border border-slate-300 bg-white text-slate-800'}`}>{label}</Link>))}</nav>
      <form method="get" action="/staff/accounting" className="mb-6 flex flex-wrap items-end gap-3">
        <input type="hidden" name="view" value={view} />
        {asOf ? null : <label className="text-sm font-semibold">From<input type="date" name="from" defaultValue={String(d.from ?? '')} className={input} /></label>}
        <label className="text-sm font-semibold">{asOf ? 'As of' : 'To'}<input type="date" name="to" defaultValue={String(d.to ?? '')} className={input} /></label>
        {view === 'gl' ? <label className="text-sm font-semibold">Account (blank: all)<input name="account" inputMode="numeric" maxLength={4} defaultValue={sp.account ?? ''} className={`${input} w-28`} /></label> : null}
        <button className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 text-sm font-semibold text-white">Show</button>
        <a className="inline-flex min-h-11 items-center text-sm font-semibold underline" href={`/staff/accounting/export?${qs(view, { format: 'csv', ...acct })}`} data-testid="ledger-csv">Download CSV</a>
        <a className="inline-flex min-h-11 items-center text-sm font-semibold underline" href={`/staff/accounting/export?${qs(view, { format: 'pdf', ...acct })}`}>Download PDF</a>
      </form>
      {Number(d.problems) > 0 ? <p role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-900">{Number(d.problems)} money events could not be posted. They are on the To do list for Finance.</p> : null}
      <div className="space-y-6">
        {ledgerTables(d).map((t) => (
          <Card key={t.title} title={t.title}>
            {t.rows.length === 0 ? <Empty>Nothing in this period.</Empty> : (
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t.title}><table className="w-full text-left text-sm" data-testid={`ledger-${view}`}><caption className="sr-only">{t.title}</caption>
                <thead><tr>{t.head.map((h) => <th key={h} scope="col" className="border-b border-slate-200 py-2 pr-3 font-semibold">{h}</th>)}</tr></thead>
                <tbody>{t.rows.map((r, i) => <tr key={i} className="border-b border-slate-100">{r.map((c, k) => <td key={k} className="py-1.5 pr-3 align-top">{c}</td>)}</tr>)}</tbody></table></div>)}
          </Card>))}
        {view === 'journal' ? (
          <>
            <Card title="Record an expense">
              <ActionForm action={addExpense} label="Record the expense">
                <label className="text-sm font-semibold">Paid on<input type="date" name="spent_on" required className={input} /></label>
                <label className="text-sm font-semibold">For<select name="account" className={input}>{accounts.filter((a) => a.expense).map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select></label>
                <label className="text-sm font-semibold">Paid to<input name="vendor" required maxLength={120} className={input} /></label>
                <label className="text-sm font-semibold">Total with tax ($)<input name="amount" inputMode="decimal" required className={`${input} w-28`} /></label>
                <label className="text-sm font-semibold">GST/HST on the bill ($)<input name="tax" inputMode="decimal" className={`${input} w-28`} /></label>
                <label className="text-sm font-semibold">Paid from<select name="paid_from" className={input}><option value="1010">Bank account</option><option value="1020">Cash</option><option value="1000">Card processor balance (Airwallex)</option></select></label>
                <label className="text-sm font-semibold">Note<input name="memo" maxLength={300} className={input} /></label>
              </ActionForm>
              <p className="mt-2 text-xs text-slate-700">The GST/HST is an input tax credit on line 106 of the return. Keep the receipt.</p>
            </Card>
            <Card title="Write a manual entry">
              <p className="mb-3 text-sm text-slate-700">For what the books do not post themselves: a remittance to the CRA, an opening balance, a correction. Debits must equal credits. Entries are never changed; reverse one instead.</p>
              <ActionForm action={postEntry} label="Post the entry">
                <label className="text-sm font-semibold">Date<input type="date" name="posted_on" className={input} /></label>
                <label className="text-sm font-semibold">What it is for<input name="memo" required minLength={2} maxLength={300} className={`${input} w-64 max-w-full`} /></label>
                <label className="text-sm font-semibold">Reference (optional)<input name="ref" maxLength={80} className={input} /></label>
                {LINES.map((i) => (
                  <div key={i} className="flex w-full flex-wrap items-end gap-3">
                    <label className="text-sm font-semibold">Account {i}<select name={`account_${i}`} defaultValue="" className={`${input} max-w-full`}><option value="">None</option>{accounts.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select></label>
                    <label className="text-sm font-semibold">Debit {i}<input name={`debit_${i}`} inputMode="decimal" className={`${input} w-28`} /></label>
                    <label className="text-sm font-semibold">Credit {i}<input name={`credit_${i}`} inputMode="decimal" className={`${input} w-28`} /></label>
                  </div>))}
              </ActionForm>
            </Card>
            <Card title="Reverse an entry">
              <ActionForm action={postEntry} label="Reverse it" tone="quiet" hidden={{ action: 'reverse' }}><label className="text-sm font-semibold">Entry number<input name="id" inputMode="numeric" required className={`${input} w-28`} /></label></ActionForm>
            </Card>
            <Card title="Close a month">
              <p className="mb-3 text-sm text-slate-700">A closed month takes no manual entry or expense; anything posted for it by itself lands on the first open day after. Close a month once the bank and Airwallex statements match.</p>
              <ActionForm action={closeMonth} label="Close the month"><label className="text-sm font-semibold">Month (any day in it)<input type="date" name="month" required className={input} /></label></ActionForm>
              {periods.length ? <ul className="mt-4 space-y-1 text-sm">{periods.map((p) => <li key={p.month}>{String(p.month).slice(0, 7)} closed {String(p.closed_at).slice(0, 10)}{p.by ? ` by ${p.by}` : ''}</li>)}</ul> : <p className="mt-3 text-sm text-slate-700">No month is closed yet.</p>}
              {me.role === 'admin' && periods.length ? <div className="mt-4"><ActionForm action={closeMonth} label="Reopen" tone="quiet" hidden={{ action: 'reopen' }}>
                <label className="text-sm font-semibold">Month<select name="month" className={input}>{periods.map((p) => <option key={p.month} value={p.month}>{String(p.month).slice(0, 7)}</option>)}</select></label></ActionForm></div> : null}
            </Card>
          </>
        ) : null}
      </div>
    </>
  );
}
