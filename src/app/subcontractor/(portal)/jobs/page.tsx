import Link from 'next/link';
import { COPY } from '@/features/subs/copy';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { hhmm } from '@/lib/clock';
import { dollars, longDay } from '@/lib/money';
import { subCall, type SubJobRow } from '@/server/sub';

// The company's schedule: every open job by day, then the finished ones.
export default async function SubJobs() {
  const d = await subCall<{ open: SubJobRow[]; done: SubJobRow[] }>('sub_jobs');
  return (
    <>
      <PageTitle title={COPY.jobs.title} sub={COPY.jobs.sub} />
      <div className="space-y-6">
        <Card title={COPY.jobs.scheduleTitle(d.open.length)}>
          {d.open.length === 0 ? <Empty>{COPY.jobs.scheduleEmpty}</Empty> : (
            <ul className="divide-y divide-slate-100" data-testid="sub-schedule">{d.open.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><Link href={`/subcontractor/jobs/${j.id}`} className="font-semibold underline">{j.job_number} · {j.service}</Link>
                  <p className="text-sm text-slate-700">{longDay(j.date)}{j.start ? `, from ${hhmm(j.start)}` : ''} · {j.city}{j.payout_cents ? ` · payout ${dollars(j.payout_cents)}` : ''}{j.site ? ' · from your site' : ''}</p></div>
                <Pill value={j.status} />
              </li>))}</ul>)}
        </Card>
        <Card title={COPY.jobs.doneTitle}>
          {d.done.length === 0 ? <Empty>{COPY.jobs.doneEmpty}</Empty> : <ul className="space-y-1 text-sm">{d.done.map((j) => <li key={j.id}><Link href={`/subcontractor/jobs/${j.id}`} className="underline">{j.job_number}</Link> · {j.service} · {longDay(j.date)} · <Pill value={j.status} /></li>)}</ul>}
        </Card>
      </div>
    </>
  );
}
