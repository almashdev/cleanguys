import Link from 'next/link';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { door, Refusal } from '@/lib/db';
import { dollars, longDay } from '@/lib/money';
import { requireStaff } from '@/server/session';

interface Row { id: string; job_number: string; status: string; service: string; client: string | null; city: string | null; date: string | null; preferred_date: string | null; crew: string | null; total_cents: number; waiting_changes: number }
const FILTERS = [['unscheduled', 'To schedule'], ['open', 'Open'], ['done', 'Done'], ['cancelled', 'Cancelled'], ['all', 'All']] as const;

// The Dispatch list: booked jobs that still need a crew and a date first, then everything open.
export default async function Jobs({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const me = await requireStaff('/staff/jobs');
  const asked = (await searchParams).filter;
  const filter = FILTERS.some(([k]) => k === asked) ? asked! : 'unscheduled';
  let rows: Row[];
  try { rows = await door<Row[]>(me, 'staff_read', 'jobs', { filter }); } catch (e) { if (e instanceof Refusal) return <Empty>{e.message}</Empty>; throw e; }
  return (
    <>
      <PageTitle title="Jobs" sub="A quote the client accepts lands here to schedule, with a To-do for Dispatch. The client's change requests show on each job." />
      <nav aria-label="Job filter" className="mb-4 flex flex-wrap gap-2">{FILTERS.map(([k, l]) => <Link key={k} href={`/staff/jobs?filter=${k}`} className={`inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${k === filter ? 'bg-slate-900 text-white' : 'border border-slate-300 bg-white text-slate-800'}`}>{l}</Link>)}</nav>
      <Card title={`${rows.length} job${rows.length === 1 ? '' : 's'}`}>
        {rows.length === 0 ? <Empty>No jobs here.</Empty> : (
          <ul className="divide-y divide-slate-100" data-testid="jobs-list">{rows.map((j) => (
            <li key={j.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><Link href={`/staff/jobs/${j.id}`} className="font-semibold text-slate-900 underline">{j.job_number}</Link> <span className="text-sm text-slate-700">{j.client ?? 'Client'} · {j.service}{j.city ? ` · ${j.city}` : ''}</span>
                <p className="text-sm text-slate-700">{[j.date ? longDay(j.date) : j.preferred_date ? `asks for ${longDay(j.preferred_date)}` : 'no date yet', j.crew ?? 'no crew yet', dollars(j.total_cents), j.waiting_changes ? `${j.waiting_changes} change asked` : null].filter(Boolean).join(' · ')}</p></div>
              <Pill value={j.status} />
            </li>))}</ul>
        )}
      </Card>
    </>
  );
}
