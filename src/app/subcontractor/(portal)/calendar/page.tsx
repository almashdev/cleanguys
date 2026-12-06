import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle } from '@/features/staff/ui';
import { longDay } from '@/lib/money';
import { addTimeOff, removeTimeOff, saveHours } from '@/server/actions/sub';
import { subCall, type SubJobRow } from '@/server/sub';

interface Cal {
  teams: number; custom: boolean; hours: Record<string, { starts: string; ends: string } | null>;
  off: Array<{ id: string; from: string; to: string; reason: string | null }>;
  days: Array<{ day: string; window: { starts: string; ends: string } | null; off: boolean; jobs: SubJobRow[] }>;
}
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const input = 'mt-1 block min-h-12 rounded-md border border-slate-300 bg-white px-2';

// The company's calendar: working hours per day and how many teams work at once, time off, and the next two weeks.
// Offers go only to a company that is free for the job, so keeping this right brings the right offers.
export default async function SubCalendar() {
  const c = await subCall<Cal>('sub_calendar');
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageTitle title="Calendar" sub="Your hours, your time off and your next two weeks. Offers come only for times you are free, with travel time between jobs." />
      <div className="space-y-6">
        <Card title="Next two weeks">
          <ul className="grid gap-3 sm:grid-cols-2" data-testid="sub-calendar">{c.days.map((d) => (
            <li key={d.day} className="rounded-lg border border-slate-200 p-3 text-sm">
              <p className="font-semibold">{longDay(d.day)}</p>
              <p className="text-xs text-slate-700">{d.off ? 'Time off' : d.window ? `${d.window.starts} to ${d.window.ends}` : 'Day off'}</p>
              {d.jobs.length ? <ul className="mt-1 space-y-1">{d.jobs.map((j) => <li key={j.id}><Link className="underline" href={`/subcontractor/jobs/${j.id}`}>{j.start ? j.start.slice(0, 5) : 'Any time'} · {j.job_number}</Link> · {j.service}{j.city ? `, ${j.city}` : ''}</li>)}</ul> : null}
            </li>))}</ul>
        </Card>
        <Card title="Working hours">
          <p className="mb-3 text-sm text-slate-700">{c.custom ? 'Your own hours.' : 'Standard hours until you save your own.'}</p>
          <ActionForm action={saveHours} label="Save the hours">
            <fieldset className="w-full space-y-2"><legend className="sr-only">Days and hours</legend>{DAYS.map((name, d) => {
              const h = c.hours[String(d)];
              return (
                <div key={d} className="flex flex-wrap items-end gap-3">
                  <label className="flex min-h-12 w-36 items-center gap-2 text-sm font-semibold"><input type="checkbox" name={`on_${d}`} defaultChecked={!!h} role="switch" className="switch" />{name}</label>
                  <label className="text-sm">From<input type="time" name={`start_${d}`} defaultValue={h?.starts ?? '08:00'} className={input} /></label>
                  <label className="text-sm">To<input type="time" name={`end_${d}`} defaultValue={h?.ends ?? '18:00'} className={input} /></label>
                </div>);
            })}</fieldset>
            <label className="text-sm font-semibold">Teams working at once<input type="number" name="teams" min={1} max={20} defaultValue={c.teams} className={`${input} w-24`} /></label>
          </ActionForm>
        </Card>
        <Card title="Time off">
          {c.off.length ? <ul className="mb-4 space-y-2 text-sm">{c.off.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-3">{longDay(o.from)}{o.to !== o.from ? ` to ${longDay(o.to)}` : ''}{o.reason ? `: ${o.reason}` : ''}
              <ActionForm action={removeTimeOff} label="Remove" tone="quiet" hidden={{ id: o.id }} /></li>))}</ul> : <Empty>No time off coming up.</Empty>}
          <div className="mt-3"><ActionForm action={addTimeOff} label="Add time off" tone="quiet">
            <label className="text-sm font-semibold">First day<input type="date" name="from" min={today} required className={input} /></label>
            <label className="text-sm font-semibold">Last day<input type="date" name="to" min={today} className={input} /></label>
            <label className="text-sm font-semibold">Why (optional)<input name="reason" maxLength={200} className={`${input} w-56`} /></label>
          </ActionForm></div>
          <p className="mt-2 text-xs text-slate-700">A job you already have on those days stays yours; Dispatch are told at once so they can move it.</p>
        </Card>
      </div>
    </>
  );
}
