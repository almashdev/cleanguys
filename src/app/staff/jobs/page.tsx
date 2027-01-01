import Link from 'next/link';
import { Card, Empty, PageTitle, Refused, Pill } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, Refusal } from '@/lib/db';
import { dollars, longDay } from '@/lib/money';
import { requireStaff } from '@/server/session';

interface Row { id: string; job_number: string; status: string; service: string; client: string | null; city: string | null; date: string | null; preferred_date: string | null; crew: string | null; total_cents: number; waiting_changes: number }
const FILTERS = [['unscheduled', 'To schedule'], ['open', 'Open'], ['done', 'Done'], ['cancelled', 'Cancelled'], ['all', 'All']] as const;

// The Dispatch list: booked jobs that still need a crew and a date first, then everything open.
export default async function Jobs({ searchParams }: { searchParams: Promise<{ filter?: string; q?: string }> }) {
  const me = await requireStaff('/staff/jobs');
  const sp = await searchParams;
  const filter = FILTERS.some(([k]) => k === sp.filter) ? sp.filter! : 'unscheduled';
  const q = (sp.q ?? '').trim().slice(0, 80);
  let rows: Row[];
  try { rows = await door<Row[]>(me, 'staff_read', 'jobs', { filter, q }); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  return (
    <>
      <PageTitle title="Jobs" sub="A quote the client accepts lands here to schedule, with a To-do for Dispatch." />
      <form role="search" action="/staff/jobs" className="mb-4 flex flex-wrap items-end gap-2">
        <label className="w-full text-sm font-semibold sm:w-auto">Find a job<input name="q" type="search" defaultValue={q} placeholder="Job number, client, email, phone, street" className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2 sm:w-80" /></label>
        <button className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">Search</button>
        {q ? <Link href="/staff/jobs" className="inline-flex min-h-11 items-center text-sm underline">Clear</Link> : null}
      </form>
      <nav aria-label="Job filter" className="mb-4 flex flex-wrap gap-2">{FILTERS.map(([k, l]) => <Link key={k} href={`/staff/jobs?filter=${k}`} className={`inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${k === filter ? 'bg-primary text-primary-foreground' : 'border border-slate-300 bg-white text-slate-800'}`}>{l}</Link>)}</nav>
      <Card title={`${rows.length} job${rows.length === 1 ? '' : 's'}${q ? ` matching \u201c${q}\u201d` : ''}`}>
        {rows.length === 0 ? <Empty>No jobs here.</Empty> : (
          <Listed id="staff-jobs" find={false} filters={['Service', 'City', 'Crew']} by={rows.map((j) => ({ Client: j.client, Date: j.date ?? j.preferred_date, Service: j.service, City: j.city, Crew: j.crew ?? 'No crew yet' }))}><ul className="divide-y divide-slate-100" data-testid="jobs-list">{rows.map((j) => (
            <li key={j.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><Link href={`/staff/jobs/${j.id}`} className="font-semibold text-slate-900 underline" data-guide="job-open">{j.job_number}</Link> <span className="text-sm text-slate-700">{j.client ?? 'Client'} · {j.service}{j.city ? ` · ${j.city}` : ''}</span>
                <p className="text-sm text-slate-700">{[j.date ? longDay(j.date) : j.preferred_date ? `asks for ${longDay(j.preferred_date)}` : 'no date yet', j.crew ?? 'no crew yet', dollars(j.total_cents), j.waiting_changes ? `${j.waiting_changes} change asked` : null].filter(Boolean).join(' · ')}</p></div>
              <Pill value={j.status} />
            </li>))}</ul></Listed>
        )}
      </Card>
    </>
  );
}
