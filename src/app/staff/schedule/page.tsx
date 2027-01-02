import { isoDay } from '@almash/kit/time';
import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, Pill } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, Refusal } from '@/lib/db';
import { longDay } from '@/lib/money';
import { WeatherSource, WeekGrid, type Crew } from '@/features/staff-ops/WeekGrid';
import { setSeries } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';
import { CallsOnSchedule } from '@/features/meetings/StaffCalls';
import type { CallPerson, CallsWeek } from '@/features/meetings/model';

interface Board {
  from: string; days: string[];
  crews: Crew[];
  to_schedule: Array<{ id: string; job_number: string; service: string; city: string | null; preferred_date: string | null }>;
  series: Array<{ id: string; number: string; service: string; city: string | null; every_weeks: number; next_on: string; until_on: string | null; status: string; company: string | null; client: string | null }>;
}
const shift = (d: string, days: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + days); return x.toISOString().slice(0, 10); };

// The week board for Dispatch: days across, companies down, the jobs still to schedule beside them, the repeat visits below. Sales and Finance read it.
export default async function Schedule({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const me = await requireStaff('/staff/schedule');
  const asked = (await searchParams).from;
  let b: Board;
  try { b = await door<Board>(me, 'staff_read', 'sched_board', /^\d{4}-\d{2}-\d{2}$/.test(asked ?? '') ? { from: asked } : {}); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  const today = isoDay();
  const [calls, people] = await Promise.all([me.role === 'finance' ? null : door<CallsWeek>(me, 'staff_read', 'meetings', { from: b.from }), me.role === 'admin' ? door<{ people: CallPerson[] }>(me, 'admin_read', 'meeting_hours').then((r) => r.people) : null]);
  const dispatch = me.role === 'admin' || me.role === 'dispatch';
  return (
    <>
      <PageTitle title="Schedule" sub="Red is a clash. Amber is weather the job cannot take. Repeats are made ahead." />
      <nav aria-label="Week" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href={`/staff/schedule?from=${shift(b.from, -7)}`} className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-3 font-semibold">Week before</Link>
        <span className="font-semibold">{longDay(b.from)} to {longDay(shift(b.from, 6))}</span>
        <Link href={`/staff/schedule?from=${shift(b.from, 7)}`} className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-3 font-semibold">Week after</Link>
        <Link href="/staff/schedule" className="inline-flex min-h-11 items-center px-2 underline">This week</Link>
      </nav>
      <div className="space-y-6">
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_14rem]">
          <div className="order-2 min-w-0 space-y-2 xl:order-1"><WeekGrid days={b.days} crews={b.crews} today={today} />{b.crews.some((c) => c.days.some((d) => d.jobs.some((j) => j.weather))) ? <WeatherSource /> : null}</div>
          <div className="order-1 min-w-0 xl:order-2">
            <Card title={`To schedule (${b.to_schedule.length})`}>
              {b.to_schedule.length === 0 ? <Empty>Every booked job has a company and a date.</Empty> : (
                <ul className="space-y-2 text-sm sm:grid sm:grid-cols-2 sm:gap-2 sm:space-y-0 xl:block xl:space-y-2" data-testid="to-schedule">{b.to_schedule.map((j) => (
                  <li key={j.id}><Link className="block min-h-11 break-words rounded-md border border-slate-300 bg-white px-3 py-2 hover:border-primary" href={`/staff/jobs/${j.id}`}>
                    <span className="font-semibold">{j.job_number}</span><span className="block text-xs text-slate-700">{j.service}{j.city ? `, ${j.city}` : ''}</span>{j.preferred_date ? <span className="block text-xs text-slate-700">Asks for {longDay(j.preferred_date)}</span> : null}</Link></li>))}</ul>)}
            </Card>
          </div>
        </div>
        {calls && (calls.set || people) ? <CallsOnSchedule w={calls} people={people} /> : null}
        <Card title={`Repeat visits (${b.series.length})`}>
          {b.series.length === 0 ? <Empty>No job repeats yet. Open a job and use Repeat this job.</Empty> : (
            <Listed id="repeat-visits" filters={['Status', 'Service', 'Crew']} by={b.series.map((s) => ({ Client: s.client, Status: s.status, Service: s.service, Crew: s.company ?? 'No usual company' }))}><ul className="divide-y divide-slate-100 text-sm" data-testid="series-list">{b.series.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span><span className="font-semibold">{s.number}</span> · {s.client ?? 'Client'} · {s.service}{s.city ? `, ${s.city}` : ''} · every {s.every_weeks === 1 ? 'week' : `${s.every_weeks} weeks`} · next {longDay(s.next_on)}{s.until_on ? ` · until ${longDay(s.until_on)}` : ''} · {s.company ?? 'no usual company'} <Pill value={s.status} /></span>
                {dispatch ? <span className="flex flex-wrap gap-2">
                  {s.status === 'active' ? <ActionForm action={setSeries} label="Pause" tone="quiet" hidden={{ id: s.id, status: 'paused' }} /> : <ActionForm action={setSeries} label="Resume" tone="quiet" hidden={{ id: s.id, status: 'active' }} />}
                  <ActionForm action={setSeries} label="End the repeat" tone="quiet" hidden={{ id: s.id, status: 'ended' }} />
                </span> : null}
              </li>))}</ul></Listed>)}
        </Card>
      </div>
    </>
  );
}
