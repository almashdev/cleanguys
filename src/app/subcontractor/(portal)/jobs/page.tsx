import Link from 'next/link';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { dollars, longDay } from '@/lib/money';
import { subCall, type SubJobRow } from '@/server/sub';

// The company's schedule: every open job by day, then the finished ones.
export default async function SubJobs() {
  const d = await subCall<{ open: SubJobRow[]; done: SubJobRow[] }>('sub_jobs');
  return (
    <>
      <PageTitle title="Jobs" sub="Your schedule, soonest first. Open a job for the address, the checklist and the photos." />
      <div className="space-y-6">
        <Card title={`Schedule (${d.open.length})`}>
          {d.open.length === 0 ? <Empty>No job booked. Open offers are on the home page.</Empty> : (
            <ul className="divide-y divide-slate-100" data-testid="sub-schedule">{d.open.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><Link href={`/subcontractor/jobs/${j.id}`} className="font-semibold underline">{j.job_number} · {j.service}</Link>
                  <p className="text-sm text-slate-700">{longDay(j.date)}{j.start ? `, from ${j.start.slice(0, 5)}` : ''} · {j.city}{j.payout_cents ? ` · payout ${dollars(j.payout_cents)}` : ''}{j.site ? ' · from your site' : ''}</p></div>
                <Pill value={j.status} />
              </li>))}</ul>)}
        </Card>
        <Card title="Done">
          {d.done.length === 0 ? <Empty>No finished job yet.</Empty> : <ul className="space-y-1 text-sm">{d.done.map((j) => <li key={j.id}><Link href={`/subcontractor/jobs/${j.id}`} className="underline">{j.job_number}</Link> · {j.service} · {longDay(j.date)} · <Pill value={j.status} /></li>)}</ul>}
        </Card>
      </div>
    </>
  );
}
