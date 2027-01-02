import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { CommissionCards } from '@/features/subs/CommissionCards';
import type { Commission } from '@/features/subs/program';
import { door, Refusal } from '@/lib/db';
import { dollars } from '@/lib/money';
import { markTipsPaid, overrideTip } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';

interface Tips {
  commission: Commission;
  mine: Array<{ number: string; job_number: string; cents: number; paid_at: string | null; at: string }>; mine_owed_cents: number;
  all: Array<{ id: string; number: string; job_id: string; job_number: string; amount_cents: number; source: string; paid_at: string; overridden: boolean;
    shares: Array<{ kind: string; who: string; staff_id: string | null; fleet_id: string | null; cents: number; paid: boolean }> }> | null;
  owed: Array<{ staff_id: string; name: string; cents: number }> | null; staff: Array<{ id: string; name: string }> | null;
}
const SOURCE: Record<string, string> = { checkout: 'at checkout', completion: 'on the job page', link: 'from the email or text', cash: 'cash', etransfer: 'e-transfer' };
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';

// Tips: each person's own share (sold jobs), and for Finance and Admin every tip with its split, what is owed to staff
// (paid with pay) and, for an Admin, a new split while nothing of it is paid out.
export default async function TipsPage() {
  const me = await requireStaff('/staff/tips');
  let t: Tips;
  try { t = await door<Tips>(me, 'staff_read', 'tips'); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  return (
    <>
      <PageTitle title="Tips" sub="Split between the salesperson and the crew. Crews get theirs on a payout, staff with pay." />
      <div className="space-y-6">
        <Card title={`Your tips (owed to you ${dollars(t.mine_owed_cents)})`}>
          {t.mine.length === 0 ? <Empty>No tip on a job you sold yet.</Empty> : <Listed id="my-tips" filters={['State']} by={t.mine.map((m) => ({ Job: m.job_number, Received: when(m.at), State: m.paid_at ? 'Paid with pay' : 'Owed' }))}><ul className="space-y-1 text-sm" data-testid="my-tips">{t.mine.map((m) => <li key={m.number}>{m.job_number} · {dollars(m.cents)} · {when(m.at)} · {m.paid_at ? 'paid with pay' : 'owed'}</li>)}</ul></Listed>}
        </Card>
        <CommissionCards c={t.commission} />
        {t.owed ? <Card title="Owed to staff">
          {t.owed.length === 0 ? <Empty>Nothing owed to staff.</Empty> : <Listed id="tips-owed" by={t.owed.map((o) => ({ Name: o.name }))}><ul className="space-y-3 text-sm">{t.owed.map((o) => (
            <li key={o.staff_id} className="flex flex-wrap items-center gap-3"><span>{o.name} · {dollars(o.cents)}</span>
              {me.role === 'admin' || me.role === 'finance' ? <ActionForm action={markTipsPaid} label="Paid with pay" tone="quiet" hidden={{ staff_id: o.staff_id }} /> : null}</li>))}</ul></Listed>}
        </Card> : null}
        {t.all ? <Card title={`Every tip (${t.all.length})`}>
          {t.all.length === 0 ? <Empty>No tip yet.</Empty> : <Listed id="tips" order="newest" filters={['How']} by={t.all.map((x) => ({ Job: x.job_number, Received: when(x.paid_at), How: SOURCE[x.source] ?? x.source }))}><ul className="divide-y divide-slate-100 text-sm" data-testid="all-tips">{t.all.map((x) => (
            <li key={x.id} className="py-3">
              <p><Link className="font-semibold underline" href={`/staff/jobs/${x.job_id}`}>{x.job_number}</Link> · {dollars(x.amount_cents)} {SOURCE[x.source] ?? x.source} · {when(x.paid_at)}{x.overridden ? ' · split changed by an Admin' : ''}</p>
              <p className="text-slate-700">{x.shares.map((s) => `${s.who} ${dollars(s.cents)}${s.paid ? ' (paid)' : ''}`).join(' · ')}</p>
              {me.role === 'admin' && !x.shares.some((s) => s.paid) ? (
                <details className="mt-2"><summary className="cursor-pointer font-semibold">Change the split</summary>
                  <div className="mt-2"><ActionForm action={overrideTip} label="Save the split" tone="quiet" hidden={{ id: x.id, crew_id: x.shares.find((s) => s.kind === 'crew')?.fleet_id ?? '' }}>
                    {x.shares.some((s) => s.kind === 'crew') ? <label className="text-sm font-semibold">Crew ($)<input name="crew" inputMode="decimal" defaultValue={((x.shares.find((s) => s.kind === 'crew')?.cents ?? 0) / 100).toFixed(2)} className={`${input} w-28`} /></label> : null}
                    <label className="text-sm font-semibold">Salesperson<select name="sales_id" defaultValue={x.shares.find((s) => s.kind === 'sales')?.staff_id ?? ''} className={input}><option value="">None</option>{(t.staff ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
                    <label className="text-sm font-semibold">Salesperson ($)<input name="sales" inputMode="decimal" defaultValue={((x.shares.find((s) => s.kind === 'sales')?.cents ?? 0) / 100).toFixed(2)} className={`${input} w-28`} /></label>
                    <label className="text-sm font-semibold">CleanGuys keeps ($)<input name="company" inputMode="decimal" defaultValue={((x.shares.find((s) => s.kind === 'company')?.cents ?? 0) / 100).toFixed(2)} className={`${input} w-28`} /></label>
                  </ActionForm></div></details>) : null}
            </li>))}</ul></Listed>}
        </Card> : null}
      </div>
    </>
  );
}
