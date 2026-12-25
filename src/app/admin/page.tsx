import Link from 'next/link';
import { ADMIN_COPY } from '@/features/admin/copy';
import { adminDashboard, type LegacyJobRow } from '@/features/admin/legacy';
import { plainWord } from '@/features/admin/words';
import { Card, Empty, PageTitle, Pill, Tile, TILE_GRID } from '@/features/staff/ui';
import { dollars, longDay } from '@/lib/money';
import { requireAdmin } from '@/server/session';

const C = ADMIN_COPY.dashboard;

function JobLine({ job, side, under }: { job: LegacyJobRow; side: React.ReactNode; under: string }) {
  return (
    <li>
      <Link href={`/admin/jobs/${job.id}`} className="-mx-2 flex min-h-11 items-center justify-between gap-3 rounded-md px-2 py-2 hover:bg-slate-50">
        <span className="min-w-0"><span className="block font-semibold text-teal-800 underline">{job.job_number ?? 'Job'}</span><span className="block break-words text-sm text-slate-700">{under}</span></span>{side}
      </Link>
    </li>
  );
}

export default async function AdminDashboard() {
  const d = await adminDashboard(await requireAdmin('/admin'));
  return (
    <>
      <PageTitle title={C.title} sub={C.sub} />
      <div className="space-y-6">
        <div className={`${TILE_GRID} lg:grid-cols-4`}>
          <Tile label={C.active} value={d.active} href="/admin/jobs" />
          <Tile label={C.pending} value={d.pending} href="/admin/jobs?status=requested" />
          <Tile label={C.completedToday} value={d.completedToday} href="/admin/jobs?status=completed" />
          <div className="max-sm:col-span-3"><Tile label={C.revenue} value={dollars(Math.round(d.revenue * 100))} href="/admin/financials" /></div>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title={C.attention}>
            {d.attention.length ? <ul className="divide-y divide-slate-100" data-testid="desk-attention">{d.attention.map((j) => <JobLine key={j.id} job={j} under={`${plainWord(j.service_type)} · ${j.customer_name ?? j.customer_email}`} side={<Pill value={j.status} />} />)}</ul> : <Empty>{C.attentionEmpty}</Empty>}
          </Card>
          <Card title={C.upcoming}>
            {d.upcoming.length ? <ul className="divide-y divide-slate-100" data-testid="desk-upcoming">{d.upcoming.map((j) => <JobLine key={j.id} job={j} under={`${plainWord(j.service_type)} · ${j.cleanguys_fleets?.name ?? C.unassigned}`} side={<span className="shrink-0 text-right text-sm text-slate-700">{longDay(j.scheduled_date)}</span>} />)}</ul> : <Empty>{C.upcomingEmpty}</Empty>}
          </Card>
        </div>
      </div>
    </>
  );
}
