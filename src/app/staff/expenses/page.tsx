import Link from 'next/link';
import { BookExpense, SendExpense } from '@/features/money/ExpenseForms';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, Refused } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { isoDay } from '@almash/kit/time';
import { door, Refusal } from '@/lib/db';
import { dollars, longDay } from '@/lib/money';
import { addReceipt, decideExpense, reimburseExpense } from '@/server/actions/money';
import { requireStaff } from '@/server/session';

interface Row { id: string; spent_on: string; vendor: string; memo: string | null; account: string | null; amount_cents: number; tax_cents: number; paid_from: string; paid_by: string | null; sent_by: string | null; status: string; answer: string | null; repeats: string | null;
  has_receipt: boolean; reimbursed_at: string | null; reimbursed_from: string | null; can_decide: boolean; can_reimburse: boolean; can_undo: boolean; can_add_receipt: boolean }
interface Data { finance: boolean; accounts: Array<{ code: string; name: string }>; staff: Array<{ id: string; name: string }>; due: Array<{ vendor: string; repeats: string; last_on: string; amount_cents: number }>; owed: Array<{ name: string; cents: number }>; expenses: Row[] }
const input = 'mt-1 block min-h-11 max-w-full rounded-md border border-slate-300 bg-white px-2';
const FROM: Record<string, string> = { '1010': 'the bank', '1020': 'cash', '1000': 'the card processor balance' };
const state = (e: Row) => (e.status === 'waiting' ? 'waits for Finance' : e.status !== 'booked' ? e.status : e.paid_from !== '2230' ? 'booked' : e.reimbursed_at ? 'paid back' : 'to pay back');

/** Receipts of every staff member. Finance books each one, and writes down when a person's own money went back to them. */
export default async function Expenses({ searchParams }: { searchParams: Promise<{ on?: string }> }) {
  const me = await requireStaff('/staff/expenses');
  let d: Data;
  try { d = await door<Data>(me, 'staff_read', 'expenses'); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  const on = (await searchParams).on, today = isoDay(new Date()), missing = d.expenses.filter((e) => e.status === 'booked' && !e.has_receipt).length;
  return (
    <>
      <PageTitle title="Expenses" sub={d.finance ? 'Every expense with its receipt. What you record here is in the books at once, your own money after another person books it. No money moves from this page.' : 'Send a receipt and Finance books it. Did you pay with your own money? You see here when it is paid back.'} />
      <div className="space-y-6">
        {d.finance && (d.owed.length || d.due.length || missing) ? <Card title="To look at"><ul className="space-y-2 text-sm" data-testid="expenses-open">
          {d.owed.map((o) => <li key={o.name}>{o.name} is owed <strong>{dollars(o.cents)}</strong></li>)}
          {d.due.map((x) => <li key={x.vendor}>{x.vendor} comes back every {x.repeats}: no bill since {longDay(x.last_on)} ({dollars(x.amount_cents)})</li>)}
          {missing ? <li>{missing} booked {missing === 1 ? 'expense has' : 'expenses have'} no receipt</li> : null}</ul></Card> : null}
        {d.finance ? <Card title="Record an expense" action={<Link href="/staff/accounting?view=journal" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Accounting</Link>}><BookExpense requestKey={crypto.randomUUID()} today={today} accounts={d.accounts} staff={d.staff} /><p className="mt-2 text-xs text-slate-700">The GST/HST is an input tax credit on line 106 of the return.</p></Card> : null}
        {d.finance ? null : <Card title="Send a receipt"><SendExpense requestKey={crypto.randomUUID()} today={today} /></Card>}
        <Card title={d.finance ? 'All expenses' : 'Your expenses'}>
          {d.expenses.length === 0 ? <Empty>No expense yet.</Empty> : <Listed id="expenses" order="newest" filters={['State']} by={d.expenses.map((e) => ({ 'Paid to': e.vendor, Day: e.spent_on, State: state(e), By: e.sent_by ?? '' }))}><ul className="divide-y divide-slate-100 text-sm" data-testid="expenses">{d.expenses.map((e) => (
            <li key={e.id} id={e.id} className={`space-y-2 py-4 ${on === e.id ? 'bg-teal-50' : ''}`}>
              <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{dollars(e.amount_cents)}</span><span className="break-words">{e.vendor}</span><Pill value={state(e)} />{e.repeats ? <Pill value={`every ${e.repeats}`} /> : null}</p>
              <p className="break-words text-slate-700">{longDay(e.spent_on)}{e.account ? ` · ${e.account}` : ''}{e.memo ? ` · ${e.memo}` : ''}{e.tax_cents ? ` · HST ${dollars(e.tax_cents)}` : ''} · paid {e.paid_from === '2230' ? `by ${e.paid_by ?? 'a former colleague'}` : `from ${FROM[e.paid_from] ?? 'CleanGuys'}`}{e.sent_by && e.sent_by !== e.paid_by ? ` · sent by ${e.sent_by}` : ''}{e.reimbursed_at ? ` · paid back ${longDay(e.reimbursed_at)} from ${FROM[e.reimbursed_from ?? ''] ?? 'CleanGuys'}` : ''}</p>
              {e.answer ? <p>Finance: {e.answer}</p> : null}
              {e.has_receipt ? <a className="inline-flex min-h-11 items-center font-semibold underline" href={`/staff/expenses/${e.id}/receipt`} aria-label={`Download the receipt of ${e.vendor}`}>Receipt</a> : <p className="text-amber-900">No receipt yet.</p>}
              {e.can_add_receipt ? <ActionForm action={addReceipt} label="Add the receipt" tone="quiet" hidden={{ id: e.id }}><label className="font-semibold">Receipt (PDF, PNG or JPEG)<input type="file" name="receipt" required accept="application/pdf,image/png,image/jpeg" className="mt-1 block min-h-11 max-w-full py-2 font-normal" /></label></ActionForm> : null}
              {e.can_decide ? <><ActionForm action={decideExpense} label="Book it" hidden={{ id: e.id, do: 'book' }}>
                <label className="font-semibold">For<select name="account" required defaultValue="" className={input}><option value="" disabled>Choose</option>{d.accounts.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select></label>
                <label className="font-semibold">GST/HST on the bill ($)<input name="tax" inputMode="decimal" defaultValue={(e.tax_cents / 100).toFixed(2)} className={`${input} w-28`} /></label></ActionForm>
                <ActionForm action={decideExpense} label="Decline" tone="quiet" hidden={{ id: e.id, do: 'decline' }}><label className="font-semibold">Why (the person reads it)<input name="answer" required minLength={3} maxLength={300} className={`${input} w-64`} /></label></ActionForm></> : e.status === 'waiting' && d.finance ? <p>You sent this one, so another person books it.</p> : null}
              {e.can_reimburse ? <ActionForm action={reimburseExpense} label={`I paid ${dollars(e.amount_cents)} back`} hidden={{ id: e.id }}><label className="font-semibold">From<select name="from" className={input}><option value="1010">The bank or e-Transfer</option><option value="1020">Cash</option></select></label><label className="font-semibold">On<input type="date" name="on" defaultValue={today} max={today} className={input} /></label></ActionForm> : null}
              {e.can_undo ? <ActionForm action={reimburseExpense} label="It was not paid back" tone="quiet" hidden={{ id: e.id, do: 'undo' }} /> : null}
            </li>))}</ul></Listed>}
        </Card>
      </div>
    </>
  );
}
