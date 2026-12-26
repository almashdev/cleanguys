import Link from 'next/link';
import { ADMIN_COPY, JOB_FILTERS } from '@/features/admin/copy';
import { DeskFilters, DeskSearch } from '@/features/admin/desk-ui';
import { adminJobs } from '@/features/admin/legacy';
import { plainWord } from '@/features/admin/words';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { Listed } from '@/features/staff/Listed';
import { dollars, longDay } from '@/lib/money';
import { requireAdmin } from '@/server/session';

const C = ADMIN_COPY.jobs;
const amount = (n: number | null) => (n ? dollars(Math.round(Number(n) * 100)) : null);

export default async function AdminJobsPage({ searchParams }: { searchParams: Promise<{ status?: string; fleet?: string; q?: string }> }) {
  const me = await requireAdmin('/admin/jobs');
  const sp = await searchParams;
  const status = (JOB_FILTERS as readonly string[]).includes(sp.status ?? '') ? sp.status ?? '' : '';
  const q = (sp.q ?? '').trim().slice(0, 80);
  const jobs = await adminJobs(me, { status, fleet: sp.fleet, q });
  const search = q ? `&q=${encodeURIComponent(q)}` : '';
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageTitle title={C.title} sub={C.sub} />
        <Link href="/admin/jobs/new" className="mb-4 inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">{C.add}</Link>
      </div>
      <DeskSearch action="/admin/jobs" label={C.find} hint={C.findHint} q={q} button={C.search} clear={C.clear} keep={{ status }} />
      <DeskFilters label={C.cols.status} items={JOB_FILTERS.map((s) => ({ href: `/admin/jobs?status=${s}${search}`, text: s ? plainWord(s) : C.all, on: s === status }))} />
      <Card title={`${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'}`}>
        {jobs.length ? (
          <Listed id="desk-jobs" find={false} filters={['Service', 'Crew', 'Status']} by={jobs.map((j) => ({ Client: j.customer_name ?? j.customer_email, Date: j.scheduled_date, Service: plainWord(j.service_type), Crew: j.cleanguys_fleets?.name ?? C.noCrew, Status: j.status }))}><ul className="divide-y divide-slate-100" data-testid="desk-jobs">{jobs.map((j) => (
            <li key={j.id}>
              <Link href={`/admin/jobs/${j.id}`} className="-mx-2 flex min-h-11 items-center justify-between gap-3 rounded-md px-2 py-3 hover:bg-slate-50">
                <span className="min-w-0">
                  <span className="block font-semibold text-teal-800 underline">{j.job_number ?? 'Job'}</span>
                  <span className="block break-words text-sm text-slate-900">{plainWord(j.service_type)} · {j.customer_name ?? j.customer_email}</span>
                  <span className="block text-sm text-slate-700">{[j.scheduled_date ? longDay(j.scheduled_date) : C.noDate, j.cleanguys_fleets?.name ?? C.noCrew, amount(j.final_amount_cad ?? j.quoted_amount_cad)].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="shrink-0"><Pill value={j.status} /></span>
              </Link>
            </li>))}</ul></Listed>
        ) : <Empty>{q ? C.emptyFor : C.empty}</Empty>}
      </Card>
    </>
  );
}
