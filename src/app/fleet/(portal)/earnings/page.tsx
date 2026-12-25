import Link from 'next/link';
import { plainWord } from '@/features/admin/words';
import { earningTotals, FLEET_COPY, FLEET_PAYOUT_WORDS, type EarningJob } from '@/features/site-pages/fleet';
import { payWords } from '@/features/site-pages/FleetJobRow';
import { Card, Empty, PageTitle, Tile } from '@/features/staff/ui';
import { dollars, longDay } from '@/lib/money';
import { crewCall } from '@/server/legacy-portal';

interface Row extends EarningJob { id: string; job_number: string | null; service_type: string; payout_status: string | null }
const cad = (n: number) => dollars(Math.round(n * 100));

export default async function FleetEarningsPage() {
  const { this_month_start, jobs } = await crewCall<{ this_month_start: string; jobs: Row[] }>('earnings');
  const { total, thisMonth } = earningTotals(jobs, this_month_start.slice(0, 7));
  return (
    <>
      <PageTitle title="Earnings" sub="Totals count the jobs the client has paid." />
      <div className="space-y-6">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3 sm:gap-4"><Tile label="This month" value={cad(thisMonth)} /><Tile label="All time" value={cad(total)} /></div>
        <p className="text-sm">{FLEET_COPY.earningsNote}</p>
        <Card title="Finished jobs">
          {jobs.length ? (
            <ul className="divide-y divide-slate-100" data-testid="crew-earnings">{jobs.map((j) => (
              <li key={j.id}><Link href={`/fleet/jobs/${j.id}`} className="-mx-2 flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-md px-2 py-3 text-sm hover:bg-slate-50">
                <span className="min-w-0"><span className="block font-semibold text-teal-800 underline">{plainWord(j.service_type)}</span><span className="block text-slate-700">{[j.job_number, j.scheduled_date ? longDay(j.scheduled_date) : null].filter(Boolean).join(' · ')}</span></span>
                <span className="sm:text-right"><span className="block font-semibold text-slate-900">{payWords(j.fleet_payout_cad)}</span>{j.payout_status ? <span className="block text-slate-700">{FLEET_PAYOUT_WORDS[j.payout_status] ?? plainWord(j.payout_status)}</span> : null}</span>
              </Link></li>))}</ul>
          ) : <Empty>{FLEET_COPY.noEarnings}</Empty>}
        </Card>
      </div>
    </>
  );
}
