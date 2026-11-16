import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { dollars } from '@/lib/money';
import { subCall } from '@/server/sub';

interface Row { job_number: string; service: string; done_at: string | null; payout_cents: number; status: string; eligible_at: string | null; sent_at: string | null; minutes: number }

// What the company is paid per finished job: waiting for approval, approved with the day it goes, or sent.
export default async function Earnings() {
  const d = await subCall<{ rows: Row[]; totals: { waiting: number; sent: number } }>('sub_earnings');
  return (
    <>
      <PageTitle title="Earnings" sub="Each finished job's payout. CleanGuys checks the job, approves the payout, and sends it to your payout account after the hold days." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-3xl font-bold">{dollars(d.totals.waiting)}</p><p className="mt-1 text-sm text-slate-700">On its way</p></div>
        <div className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-3xl font-bold">{dollars(d.totals.sent)}</p><p className="mt-1 text-sm text-slate-700">Sent to you</p></div>
      </div>
      <Card title="Payouts">
        {d.rows.length === 0 ? <Empty>No payout yet. Finish a job and its payout shows here.</Empty> : (
          <ul className="divide-y divide-slate-100 text-sm" data-testid="sub-earnings">{d.rows.map((r) => (
            <li key={r.job_number} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span>{r.job_number} · {r.service}{r.done_at ? ` · done ${when(r.done_at)}` : ''}{r.minutes ? ` · ${Math.floor(r.minutes / 60)} h ${r.minutes % 60} min` : ''}</span>
              <span className="font-semibold">{dollars(r.payout_cents)} <Pill value={r.status} />{r.status === 'approved' && r.eligible_at ? <span className="ml-1 font-normal">goes {when(r.eligible_at)}</span> : null}</span>
            </li>))}</ul>)}
      </Card>
    </>
  );
}
