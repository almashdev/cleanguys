import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, Refusal } from '@/lib/db';
import { dollars } from '@/lib/money';
import { decideRefund, retryRefund, sentByEtransfer } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';

interface Ask { id: string; job_id: string | null; invoice_id: string | null; job_number: string; amount_cents: number; reason: string; status: string; asked_by: string; mine: boolean; decided_by: string | null; created_at: string; error: string | null; by_hand: boolean }

// Refunds that wait: above the Finance limit (an Admin approves, never the one who asked) and refunds owed after a
// cancellation (Finance sends them within the limit). An approved refund still listed as open had no clear answer from the
// card company: Check again asks with the same key, so it is never sent twice.
export default async function Approvals() {
  const me = await requireStaff('/staff/approvals');
  let rows: Ask[];
  try { rows = await door<Ask[]>(me, 'staff_read', 'approvals'); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  const waiting = rows.filter((r) => r.status === 'waiting');
  const toCheck = rows.filter((r) => r.status === 'approved').length;
  return (
    <>
      <PageTitle title="Approvals" sub="Nobody approves a refund they asked for, or a large one for a price they lowered." />
      <Card title={`${waiting.length} waiting${toCheck ? `, ${toCheck} to check` : ''}`}>
        {rows.length === 0 ? <Empty>Nothing waits for approval.</Empty> : (
          <Listed id="approvals" filters={['By', 'Status']} by={rows.map((a) => ({ Job: a.job_number, Asked: when(a.created_at), By: a.asked_by, Status: a.status === 'approved' ? 'To check' : a.status }))}><ul className="divide-y divide-slate-100">{rows.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><p className="font-semibold">{dollars(a.amount_cents)} on <Link className="underline" href={a.job_id ? `/staff/jobs/${a.job_id}` : `/staff/invoices?on=${a.invoice_id}`}>{a.job_number}</Link></p>
                <p className="text-sm text-slate-700">{a.reason} · asked by {a.asked_by} · {when(a.created_at)}{a.decided_by ? ` · decided by ${a.decided_by}` : ''}{a.error && a.status !== 'approved' ? ` · ${a.error}` : ''}</p></div>
              {a.status === 'waiting' && !a.mine ? (
                <ActionForm action={decideRefund} label="Save" hidden={{ id: a.id, amount: (a.amount_cents / 100).toFixed(2) }}><label className="text-sm font-semibold">Decision<select name="answer" className="mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2"><option value="approve">Approve and send</option><option value="decline">Decline</option></select></label></ActionForm>
              ) : a.status === 'approved' ? (
                <ActionForm action={retryRefund} label="Check again" hidden={{ id: a.id }}><p className="text-sm text-amber-900">No clear answer yet</p></ActionForm>
              ) : a.by_hand ? (
                <ActionForm action={sentByEtransfer} label={`I sent ${dollars(a.amount_cents)} by e-Transfer`} tone="quiet" hidden={{ id: a.id }}><Pill value={a.status} /><p className="text-sm text-amber-900">The card could not take it back. Send it by e-Transfer, then record it here.</p></ActionForm>
              ) : <Pill value={a.mine && a.status === 'waiting' ? 'waits for another person' : a.status} />}
            </li>))}</ul></Listed>
        )}
      </Card>
    </>
  );
}
