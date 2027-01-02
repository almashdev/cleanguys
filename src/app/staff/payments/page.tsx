import Link from 'next/link';
import type { BankReceiptData } from '@almash/kit/payments/BankReceipts';
import { ActionForm } from '@/features/staff/ActionForm';
import { BankBox } from '@/features/staff/BankBox';
import { Anyway, PaidHow } from '@/features/staff/pay-fields';
import { PutRight } from '@/features/staff/PutRight';
import { Card, Empty, PageTitle, Refused, Pill, when, Numbers } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, Refusal } from '@/lib/db';
import { dollars, longDay } from '@/lib/money';
import { declineETransfer, matchPayment, recordPayment } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';

interface Data {
  payments: Array<{ id: string; reference: string; kind: string; method: string; status: string; amount_cents: number; refunded_cents: number; card: string | null; error: string | null; created_at: string; job_id: string | null; invoice_id: string | null }>;
  unlinked: Array<{ intent_id: string; amount_cents: number; status: string; description: string | null; seen_at: string }>;
  overdue: Array<{ id: string; number: string; job_id: string | null; amount_cents: number; due_date: string; reminders: number }>;
}
type Bank = BankReceiptData & { said: Array<{ ref: string; number: string; name: string | null; cents: number; what: string; said_at: string | null; quote_id: string | null; job_id: string | null; invoice_id: string | null }>;
  loose: Array<{ id: string; reference: string; name: string | null; amount_cents: number; created_at: string; from_bank: boolean; status: string }> };
const field = 'mt-1 block min-h-11 max-w-full rounded-md border border-slate-300 px-3';
const HAND: Record<string, string> = { etransfer: 'e-Transfer', gift_card: 'gift card' };
export default async function Payments() {
  const me = await requireStaff('/staff/payments');
  let d: Data, bank: Bank;
  try { [d, bank] = await Promise.all([door<Data>(me, 'staff_read', 'payments'), door<Bank>(me, 'staff_read', 'bank_receipts')]); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  return (
    <>
      <PageTitle title="Payments" sub="Newest first. A past-due invoice is chased by email, then text, then a To-do." />
      <div className="space-y-6">
        <Card title="e-Transfers from the bank"><BankBox data={bank} /></Card>
        {bank.said.length ? <Card title="e-Transfers and deposits to come"><ul className="divide-y divide-slate-100 text-sm">{bank.said.map((x) => (
          <li key={x.ref} data-row={x.ref} className="space-y-2 py-3" data-testid="said">
            <p>{x.job_id ? <Link className="whitespace-nowrap font-semibold underline" href={`/staff/jobs/${x.job_id}`}>{x.number}</Link> : x.invoice_id ? <Link className="whitespace-nowrap font-semibold underline" href={`/staff/invoices?on=${x.invoice_id}`}>{x.number}</Link> : <strong className="whitespace-nowrap">{x.number}</strong>} · {x.name ?? 'No name'} · {x.what} {dollars(x.cents)} · {x.said_at ? `the client said it is sent, ${when(x.said_at)}` : 'not paid yet'}</p>
            <details><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline">It is in the bank: record it</summary>
              <div className="mt-2"><ActionForm action={recordPayment} label="Record the payment" hidden={x.quote_id ? { quote_id: x.quote_id } : { job_id: x.job_id ?? '', invoice_id: x.invoice_id ?? '' }}>
                <label className="font-semibold">Received ($)<input name="amount" inputMode="decimal" required defaultValue={(x.cents / 100).toFixed(2)} className={`${field} w-28`} /></label><PaidHow className={field} />
                <label className="font-semibold">Note<input name="note" maxLength={200} className={`${field} w-48`} /></label><Anyway />
              </ActionForm></div></details>
            <details><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline">The e-Transfer did not work</summary>
              <div className="mt-2"><ActionForm action={declineETransfer} label="Tell the client" tone="quiet" hidden={{ ref: x.ref }}>
                <label className="font-semibold">What went wrong (the client reads it)<input name="reason" required minLength={5} maxLength={300} className={`${field} w-72`} /></label>
              </ActionForm></div></details>
          </li>))}</ul></Card> : null}
        {bank.loose.length ? <Card title="Paid on a quote with no job"><ul className="divide-y divide-slate-100 text-sm">{bank.loose.map((x) => (
          <li key={x.id} data-row={x.id} className="py-3" data-testid="loose"><p>{when(x.created_at)} · {dollars(x.amount_cents)} · {x.name ?? 'No name'} · <Numbers text={x.reference} /> · <Pill value={x.status} /></p><PutRight p={x} /></li>))}</ul></Card> : null}
        <Card title="Invoices past due">{d.overdue.length ? <Listed id="past-due" by={d.overdue.map((i) => ({ Invoice: i.number }))}><ul className="space-y-1 text-sm">{d.overdue.map((i) => <li key={i.number}><Link className="whitespace-nowrap underline" href={i.job_id ? `/staff/jobs/${i.job_id}` : `/staff/invoices?on=${i.id}`}>{i.number}</Link> · {dollars(i.amount_cents)} · due {longDay(i.due_date)} · {i.reminders} reminder{i.reminders === 1 ? '' : 's'}</li>)}</ul></Listed> : <Empty>No invoice is past due.</Empty>}</Card>
        <Card title="Payments" action={<span className="flex flex-wrap gap-4"><Link href="/staff/invoices" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Write an invoice</Link><Link href="/staff/gift-cards" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Gift cards</Link><a href="/staff/payments/export" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Download CSV</a></span>}>{d.payments.length ? <Listed id="payments" order="newest" filters={['Method', 'Status']} by={d.payments.map((p) => ({ Reference: p.reference, Received: when(p.created_at), Method: p.kind === 'manual' ? HAND[p.method] ?? p.method : 'card', Status: p.status === 'succeeded' ? 'paid' : p.status }))}><ul className="divide-y divide-slate-100 text-sm">{d.payments.map((p) => <li key={p.id} className="py-2">{when(p.created_at)} · {dollars(p.amount_cents)} · {p.kind === 'manual' ? HAND[p.method] ?? p.method.replace(/_/g, ' ') : p.card ?? 'card'} · <Pill value={p.status === 'succeeded' ? 'paid' : p.status} />{p.refunded_cents ? ` · refunded ${dollars(p.refunded_cents)}` : ''}{p.error ? ` · ${p.error}` : ''} · {p.job_id ? <Link className="whitespace-nowrap underline" href={`/staff/jobs/${p.job_id}`}>{p.reference}</Link> : p.invoice_id ? <Link className="whitespace-nowrap underline" href={`/staff/invoices?on=${p.invoice_id}`}>{p.reference}</Link> : <Numbers text={p.reference} />}</li>)}</ul></Listed> : <Empty>No payment yet.</Empty>}</Card>
        <Card title="At the processor, not on a job"><p className="mb-3 text-sm text-slate-700">Match each payment to its job. To give it back, refund it at the card processor first, then mark it here.</p>{d.unlinked.length ? <Listed id="payments-unmatched" filters={['Status']} by={d.unlinked.map((u) => ({ Description: u.description, Received: when(u.seen_at), Status: u.status === 'requires_capture' ? 'Held' : 'Charged' }))}><ul className="divide-y divide-slate-100 text-sm">{d.unlinked.map((u) => (
          <li key={u.intent_id} className="space-y-3 py-3" data-testid="unlinked">
            <p>{when(u.seen_at)} · <strong>{dollars(u.amount_cents)}</strong> · {u.status === 'requires_capture' ? 'held, not charged' : 'charged'} · {u.description ?? 'No description'}</p>
            <div className="flex flex-wrap items-end gap-3">
              {u.status === 'succeeded' ? <ActionForm action={matchPayment} label="Match" hidden={{ intent_id: u.intent_id }}><label className="text-sm font-medium text-slate-900">Job, invoice or quote number<input name="reference" required maxLength={40} autoComplete="off" className="mt-1 block min-h-11 w-48 rounded-md border border-slate-300 px-3" /></label></ActionForm> : null}
              <ActionForm action={matchPayment} label="Mark as given back" tone="quiet" hidden={{ intent_id: u.intent_id, given_back: '1' }} />
            </div>
          </li>))}</ul></Listed>: <Empty>Every processor payment is on a job.</Empty>}</Card>
      </div>
    </>
  );
}
