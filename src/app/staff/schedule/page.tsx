import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { door, Refusal } from '@/lib/db';
import { longDay } from '@/lib/money';
import { setSeries } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';

interface BoardJob { id: string; job_number: string; status: string; start: string | null; end: string | null; city: string | null; service: string; series: boolean; clash: string | null }
interface Board {
  from: string; days: string[];
  crews: Array<{ id: string; name: string; teams: number; days: Array<{ day: string; window: { starts: string; ends: string } | null; off: string | null; off_set: boolean; jobs: BoardJob[] }> }>;
  to_schedule: Array<{ id: string; job_number: string; service: string; city: string | null; preferred_date: string | null }>;
  series: Array<{ id: string; number: string; service: string; city: string | null; every_weeks: number; next_on: string; until_on: string | null; status: string; company: string | null; client: string | null }>;
}
const shift = (d: string, days: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + days); return x.toISOString().slice(0, 10); };
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

// The week board for Dispatch: each company's days (hours, time off, jobs with any clash), the jobs still to
// schedule, and the repeat visits. Sales and Finance read it.
export default async function Schedule({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const me = await requireStaff('/staff/schedule');
  const asked = (await searchParams).from;
  let b: Board;
  try { b = await door<Board>(me, 'staff_read', 'sched_board', /^\d{4}-\d{2}-\d{2}$/.test(asked ?? '') ? { from: asked } : {}); } catch (e) { if (e instanceof Refusal) return <Empty>{e.message}</Empty>; throw e; }
  const dispatch = me.role === 'admin' || me.role === 'dispatch';
  return (
    <>
      <PageTitle title="Schedule" sub="Each company's week: its hours, time off and jobs. A clash shows in red and alerts Dispatch at once. Repeat visits are made ahead of time." />
      <nav aria-label="Week" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href={`/staff/schedule?from=${shift(b.from, -7)}`} className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-3 font-semibold">Week before</Link>
        <span className="font-semibold">{longDay(b.from)} to {longDay(shift(b.from, 6))}</span>
        <Link href={`/staff/schedule?from=${shift(b.from, 7)}`} className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-3 font-semibold">Week after</Link>
        <Link href="/staff/schedule" className="inline-flex min-h-11 items-center px-2 underline">This week</Link>
      </nav>
      <div className="space-y-6">
        <Card title={`To schedule (${b.to_schedule.length})`}>
          {b.to_schedule.length === 0 ? <Empty>Every booked job has a company and a date.</Empty> : (
            <ul className="space-y-1 text-sm" data-testid="to-schedule">{b.to_schedule.map((j) => <li key={j.id}><Link className="font-semibold underline" href={`/staff/jobs/${j.id}`}>{j.job_number}</Link> · {j.service}{j.city ? ` · ${j.city}` : ''}{j.preferred_date ? ` · asks for ${longDay(j.preferred_date)}` : ''}</li>)}</ul>)}
        </Card>
        {b.crews.length === 0 ? <Empty>No active company yet.</Empty> : b.crews.map((c) => (
          <Card key={c.id} title={`${c.name}${c.teams > 1 ? ` (${c.teams} teams)` : ''}`}>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="crew-week">{c.days.map((d) => (
              <li key={d.day} className="min-w-0 rounded-lg border border-slate-200 p-3 text-sm">
                <p className="font-semibold">{short(d.day)}</p>
                <p className="text-xs text-slate-700">{d.off_set ? `Time off${d.off ? `: ${d.off}` : ''}` : d.window ? `${d.window.starts} to ${d.window.ends}` : 'Day off'}</p>
                {d.jobs.length ? <ul className="mt-2 space-y-1">{d.jobs.map((j) => (
                  <li key={j.id} className={j.clash ? 'rounded bg-red-50 p-1 text-red-900' : ''}>
                    <Link className="underline" href={`/staff/jobs/${j.id}`}>{j.start ? `${j.start} to ${j.end}` : 'Any time'} · {j.job_number}</Link>{j.series ? ' (repeat)' : ''}
                    <br /><span className="text-xs">{j.service}{j.city ? `, ${j.city}` : ''}</span>{j.clash ? <><br /><span className="text-xs font-semibold">Clash: {j.clash}</span></> : null}
                  </li>))}</ul> : null}
              </li>))}</ul>
          </Card>))}
        <Card title={`Repeat visits (${b.series.length})`}>
          {b.series.length === 0 ? <Empty>No job repeats yet. Open a job and use Repeat this job.</Empty> : (
            <ul className="divide-y divide-slate-100 text-sm" data-testid="series-list">{b.series.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span><span className="font-semibold">{s.number}</span> · {s.client ?? 'Client'} · {s.service}{s.city ? `, ${s.city}` : ''} · every {s.every_weeks === 1 ? 'week' : `${s.every_weeks} weeks`} · next {longDay(s.next_on)}{s.until_on ? ` · until ${longDay(s.until_on)}` : ''} · {s.company ?? 'no usual company'} <Pill value={s.status} /></span>
                {dispatch ? <span className="flex flex-wrap gap-2">
                  {s.status === 'active' ? <ActionForm action={setSeries} label="Pause" tone="quiet" hidden={{ id: s.id, status: 'paused' }} /> : <ActionForm action={setSeries} label="Resume" tone="quiet" hidden={{ id: s.id, status: 'active' }} />}
                  <ActionForm action={setSeries} label="End the repeat" tone="quiet" hidden={{ id: s.id, status: 'ended' }} />
                </span> : null}
              </li>))}</ul>)}
        </Card>
      </div>
    </>
  );
}
