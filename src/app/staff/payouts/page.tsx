import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, Refusal } from '@/lib/db';
import { dollars } from '@/lib/money';
import { COMMISSION, type PayoutCommission } from '@/features/subs/program';
import { decidePayout } from '@/server/actions/subs-staff';
import { requireStaff } from '@/server/session';

interface Row { id: string; job_id: string; job_number: string; company: string; fleet_id: string; gross_cents: number; payout_cents: number; kept_cents: number; rule: string; status: string; sent: boolean;
  eligible_at: string | null; note: string | null; created_at: string; decided_by: string | null; payouts_ready: boolean; blocked: string | null; commission: PayoutCommission | null }
const RULE: Record<string, string> = { margin: 'standard margin', offer: 'offer payout', terms: 'its own pay terms', platform_fee: 'partner site, platform fee' };
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';

// Subcontractor payouts per finished job: what the job brought in before tax, what the company is paid, what
// CleanGuys keeps. Finance approve up to their limit, an Admin above it; approved payouts go after the hold days.
export default async function Payouts() {
  const me = await requireStaff('/staff/payouts');
  let d: { limit_cents: number; rows: Row[] };
  try { d = await door(me, 'staff_read', 'sub_payouts'); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  const waiting = d.rows.filter((r) => r.status === 'waiting' || r.status === 'held');
  const done = d.rows.filter((r) => r.status !== 'waiting' && r.status !== 'held');
  return (
    <>
      <PageTitle title="Payouts" sub={`Finance approve up to ${dollars(d.limit_cents)}, an Admin above it. An open problem or major flag holds a payout.`} />
      <div className="space-y-6">
        <Card title={`${waiting.length} to decide`}>
          {waiting.length === 0 ? <Empty>Nothing waiting.</Empty> : (
            <Listed id="payouts-waiting" filters={['Company', 'Status', 'State']} by={waiting.map((r) => ({ Company: r.company, Added: when(r.created_at), Status: r.status, State: r.blocked ? 'Something is open' : 'Ready to approve' }))}><ul className="divide-y divide-slate-100" data-testid="payouts-waiting">{waiting.map((r) => (
              <li key={r.id} className="space-y-2 py-4">
                <p className="text-sm"><span className="font-semibold">{r.company}</span> · <Link className="underline" href={`/staff/jobs/${r.job_id}`}>{r.job_number}</Link> · pay <span className="font-semibold">{dollars(r.payout_cents)}</span> of {dollars(r.gross_cents)} before tax, CleanGuys keeps {dollars(r.kept_cents)} ({RULE[r.rule] ?? r.rule}) · <Pill value={r.status} /></p>
                {r.commission ? <p className="text-sm text-slate-700">{COMMISSION.earns(r.commission)}</p> : null}
                {r.blocked ? <p className="text-sm font-semibold text-red-800">{r.blocked}</p> : null}
                {!r.payouts_ready ? <p className="text-sm text-slate-700">The company has not finished its payout account; it is sent once it does.</p> : null}
                {r.note ? <p className="text-sm text-slate-700">Note: {r.note}</p> : null}
                <div className="flex flex-wrap gap-4">
                  {me.role !== 'admin' && r.payout_cents > d.limit_cents ? <p className="text-sm font-semibold">An Admin approves this one.</p> : r.blocked ? null : r.commission?.own ? <p className="text-sm font-semibold">{COMMISSION.ownPayout}</p> : <ActionForm action={decidePayout} label={`Approve ${dollars(r.payout_cents)}`} hidden={{ id: r.id, decision: 'approve', cents: String(r.payout_cents), commission_cents: String(r.commission?.cents ?? 0) }} />}
                  {r.status === 'waiting' ? <ActionForm action={decidePayout} label="Hold" tone="quiet" hidden={{ id: r.id, decision: 'hold' }}><label className="text-sm font-semibold">Why<input name="note" maxLength={300} className={`${input} w-56 max-w-full`} /></label></ActionForm> : null}
                  {me.role === 'admin' ? <ActionForm action={decidePayout} label="Cancel" tone="quiet" hidden={{ id: r.id, decision: 'cancel' }}><label className="text-sm font-semibold">Why<input name="note" maxLength={300} className={`${input} w-56 max-w-full`} /></label></ActionForm> : null}
                </div>
              </li>))}</ul></Listed>)}
        </Card>
        <Card title="Decided">
          {done.length === 0 ? <Empty>None yet.</Empty> : <Listed id="payouts-decided" filters={['Company', 'Status']} by={done.map((r) => ({ Company: r.company, Added: when(r.created_at), Status: r.sent ? 'sent' : r.status }))}><ul className="space-y-1 text-sm">{done.map((r) => <li key={r.id}>{r.company} · {r.job_number} · {dollars(r.payout_cents)} · <Pill value={r.sent ? 'sent' : r.status} />{r.decided_by ? ` · ${r.decided_by}` : ''}{!r.sent && r.eligible_at ? ` · goes ${when(r.eligible_at)}` : ''}</li>)}</ul></Listed>}
        </Card>
      </div>
    </>
  );
}
