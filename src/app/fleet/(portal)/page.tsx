import Link from 'next/link';
import { FLEET_COPY } from '@/features/site-pages/fleet';
import { FleetJobRow, type CrewJobRow } from '@/features/site-pages/FleetJobRow';
import { Card, Empty, PageTitle, Tile } from '@/features/staff/ui';
import { dollars } from '@/lib/money';
import { crewCall } from '@/server/legacy-portal';

interface Home { fleet: { id: string; name: string; plan: string }; earnings: { this_month: number; last_month: number }; today: CrewJobRow[]; upcoming: CrewJobRow[] }
const cad = (n: number) => dollars(Math.round(Number(n) * 100));

export default async function FleetDashboard() {
  const h = await crewCall<Home>('home');
  return (
    <>
      <PageTitle title="Your work today" sub={h.fleet.name} />
      <div className="space-y-6">
        <Card title="Today">{h.today.length ? <ul className="divide-y divide-slate-100" data-testid="crew-today">{h.today.map((j) => <FleetJobRow key={j.id} job={j} />)}</ul> : <Empty>{FLEET_COPY.noJobsToday}</Empty>}</Card>
        <Card title="Next jobs">{h.upcoming.length ? <ul className="divide-y divide-slate-100" data-testid="crew-next">{h.upcoming.map((j) => <FleetJobRow key={j.id} job={j} />)}</ul> : <Empty>{FLEET_COPY.noJobsUpcoming}</Empty>}</Card>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3 sm:gap-4">
          <Tile label="Earned this month" value={cad(h.earnings.this_month)} href="/fleet/earnings" />
          <Tile label="Earned last month" value={cad(h.earnings.last_month)} href="/fleet/earnings" />
        </div>
        <Card title="The new portal has more">
          <p className="text-sm text-slate-900">In the subcontractor portal you also get job offers, keep your calendar and send your insurance and WSIB papers. Use the same email address.</p>
          <p className="mt-3"><Link href="/subcontractor/sign-in" className="inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm font-semibold hover:border-teal-600">Go to the subcontractor portal</Link></p>
        </Card>
      </div>
    </>
  );
}
