import Link from 'next/link';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { COPY } from '@/features/subs/copy';
import { dollars } from '@/lib/money';
import { subCall } from '@/server/sub';

interface Row { job_number: string; service: string; done_at: string | null; payout_cents: number; status: string; eligible_at: string | null; sent_at: string | null; minutes: number }

// What the company is paid per finished job: waiting for approval, approved with the day it goes, or sent.
export default async function Earnings() {
  const d = await subCall<{ rows: Row[]; tips: Array<{ job_number: string; cents: number; at: string; status: string; eligible_at: string | null }>; totals: { waiting: number; sent: number; tips: number } }>('sub_earnings');
  return (
    <>
      <PageTitle title={COPY.earnings.title} sub={COPY.earnings.sub} />
      <p className="mb-4 text-sm"><Link href="/subcontractor/statements" className="inline-flex min-h-11 items-center font-semibold underline">{COPY.statements.open}</Link></p>
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-3xl font-bold">{dollars(d.totals.waiting)}</p><p className="mt-1 text-sm text-slate-700">{COPY.earnings.waiting}</p></div>
        <div className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-3xl font-bold">{dollars(d.totals.sent)}</p><p className="mt-1 text-sm text-slate-700">{COPY.earnings.sent}</p></div>
      </div>
      <Card title={COPY.earnings.tipsTitle(dollars(d.totals.tips))}>
        {d.tips.length === 0 ? <Empty>{COPY.earnings.tipsEmpty}</Empty> : (
          <ul className="divide-y divide-slate-100 text-sm" data-testid="sub-tips">{d.tips.map((t, i) => <li key={i} className="flex flex-wrap justify-between gap-3 py-2"><span>{t.job_number} · {when(t.at)}</span><span className="font-semibold">{dollars(t.cents)} <Pill value={t.status} /></span></li>)}</ul>)}
      </Card>
      <div className="h-6" />
      <Card title={COPY.earnings.payoutsTitle}>
        {d.rows.length === 0 ? <Empty>{COPY.earnings.payoutsEmpty}</Empty> : (
          <ul className="divide-y divide-slate-100 text-sm" data-testid="sub-earnings">{d.rows.map((r) => (
            <li key={r.job_number} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span>{r.job_number} · {r.service}{r.done_at ? ` · done ${when(r.done_at)}` : ''}{r.minutes ? ` · ${Math.floor(r.minutes / 60)} h ${r.minutes % 60} min` : ''}</span>
              <span className="font-semibold">{dollars(r.payout_cents)} <Pill value={r.status} />{r.status === 'approved' && r.eligible_at ? <span className="ml-1 font-normal">goes {when(r.eligible_at)}</span> : null}</span>
            </li>))}</ul>)}
      </Card>
    </>
  );
}
