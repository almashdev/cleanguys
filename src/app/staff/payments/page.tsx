import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, Pill, when, Numbers } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, Refusal } from '@/lib/db';
import { dollars, longDay } from '@/lib/money';
import { matchPayment } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';

interface Data {
  payments: Array<{ id: string; reference: string; kind: string; method: string; status: string; amount_cents: number; refunded_cents: number; card: string | null; error: string | null; created_at: string; job_id: string | null }>;
  unlinked: Array<{ intent_id: string; amount_cents: number; status: string; description: string | null; seen_at: string }>;
  overdue: Array<{ number: string; job_id: string; amount_cents: number; due_date: string; reminders: number }>;
}
const HAND: Record<string, string> = { etransfer: 'e-Transfer', gift_card: 'gift card' };
export default async function Payments() {
  const me = await requireStaff('/staff/payments');
  let d: Data;
  try { d = await door<Data>(me, 'staff_read', 'payments'); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  return (
    <>
      <PageTitle title="Payments" sub="Newest first. A past-due invoice is chased by email, then text, then a To-do." />
      <div className="space-y-6">
        <Card title="Invoices past due">{d.overdue.length ? <Listed id="past-due" by={d.overdue.map((i) => ({ Invoice: i.number }))}><ul className="space-y-1 text-sm">{d.overdue.map((i) => <li key={i.number}><Link className="whitespace-nowrap underline" href={`/staff/jobs/${i.job_id}`}>{i.number}</Link> · {dollars(i.amount_cents)} · due {longDay(i.due_date)} · {i.reminders} reminder{i.reminders === 1 ? '' : 's'}</li>)}</ul></Listed> : <Empty>No invoice is past due.</Empty>}</Card>
        <Card title="Payments" action={<span className="flex flex-wrap gap-4"><Link href="/staff/gift-cards" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Gift cards</Link><a href="/staff/payments/export" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Download CSV</a></span>}>{d.payments.length ? <Listed id="payments" order="newest" filters={['Method', 'Status']} by={d.payments.map((p) => ({ Reference: p.reference, Received: when(p.created_at), Method: p.kind === 'manual' ? HAND[p.method] ?? p.method : 'card', Status: p.status === 'succeeded' ? 'paid' : p.status }))}><ul className="divide-y divide-slate-100 text-sm">{d.payments.map((p) => <li key={p.id} className="py-2">{when(p.created_at)} · {dollars(p.amount_cents)} · {p.kind === 'manual' ? HAND[p.method] ?? p.method.replace(/_/g, ' ') : p.card ?? 'card'} · <Pill value={p.status === 'succeeded' ? 'paid' : p.status} />{p.refunded_cents ? ` · refunded ${dollars(p.refunded_cents)}` : ''}{p.error ? ` · ${p.error}` : ''} · {p.job_id ? <Link className="whitespace-nowrap underline" href={`/staff/jobs/${p.job_id}`}>{p.reference}</Link> : <Numbers text={p.reference} />}</li>)}</ul></Listed> : <Empty>No payment yet.</Empty>}</Card>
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
