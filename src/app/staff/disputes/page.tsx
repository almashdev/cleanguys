import Link from 'next/link';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, Refusal } from '@/lib/db';
import { dollars } from '@/lib/money';
import { requireStaff } from '@/server/session';

interface Row { id: string; number: string; variant: string; reason: string; amount_cents: number | null; due_at: string | null; status: string; job_id: string; job_number: string }
const KIND: Record<string, string> = { card: 'Card dispute', etransfer_cash: 'E-transfer or cash', small_claims: 'Small claims', payout: 'Payout dispute' };

// The dispute kit: every dispute with its deadline. A card dispute opens its case by itself; others are opened from the job.
export default async function Disputes() {
  const me = await requireStaff('/staff/disputes');
  let rows: Row[];
  try { rows = await door<Row[]>(me, 'staff_read', 'disputes'); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  return (
    <>
      <PageTitle title="Disputes" sub="Each has an evidence pack built from the job. Open a dispute from the job page." />
      <Card title={`Disputes (${rows.length})`}>
        {rows.length === 0 ? <Empty>No dispute. A card dispute from the payment processor appears here by itself.</Empty> : <Listed id="disputes" filters={['Kind', 'Status', 'Reason']} by={rows.map((r) => ({ Dispute: r.number, Kind: KIND[r.variant] ?? r.variant, Status: r.status, Reason: r.reason }))}><ul className="divide-y divide-slate-100 text-sm" data-testid="disputes">{rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 py-3"><Link className="font-semibold underline" href={`/staff/disputes/${r.id}`}>{r.number}</Link><Pill value={r.status} />
            <span>{KIND[r.variant] ?? r.variant} · job {r.job_number} · {r.reason.replace(/_/g, ' ')}{r.amount_cents ? ` · ${dollars(r.amount_cents)}` : ''}</span><span className="text-slate-700">{r.due_at ? `due ${when(r.due_at)}` : 'no due date'}</span></li>))}</ul></Listed>}
      </Card>
    </>
  );
}
