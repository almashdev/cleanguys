import Link from 'next/link';
import { Empty } from '@/features/staff/ui';
import { slot } from '@/lib/clock';

export interface BoardJob { id: string; job_number: string; status: string; start: string | null; end: string | null; city: string | null; service: string; series: boolean; clash: string | null; weather: string | null }
export interface CrewDay { day: string; window: { starts: string; ends: string } | null; off: string | null; off_set: boolean; jobs: BoardJob[] }
export interface Crew { id: string; name: string; teams: number; days: CrewDay[] }
const parts = (d: string) => { const x = new Date(`${d}T12:00:00Z`); return [x.toLocaleDateString('en-CA', { weekday: 'short', timeZone: 'UTC' }), x.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' })] as const; };
const hours = (d: CrewDay) => (d.off_set ? 'Time off' : d.window ? slot(d.window.starts, d.window.ends) : 'Day off');

function JobChip({ j, crew }: { j: BoardJob; crew?: string }) {
  const tone = j.clash ? 'border-red-300 bg-red-50 text-red-950' : j.weather ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-teal-200 bg-teal-50 text-slate-900';
  return (
    <Link href={`/staff/jobs/${j.id}`} className={`block min-h-11 break-words rounded-md border px-2.5 py-2 text-xs leading-snug hover:border-primary ${tone}`}>
      <span className="block font-bold">{slot(j.start, j.end) || 'Any time'}</span>
      <span className="block">{j.service}{j.city ? `, ${j.city}` : ''}</span>
      <span className="block">{j.job_number}{j.series ? ' (repeat)' : ''}{crew ? ` · ${crew}` : ''}</span>
      {j.clash ? <span className="mt-1 block font-semibold">Clash: {j.clash}</span> : null}
      {j.weather ? <span className="mt-1 block font-semibold">Weather: {j.weather}</span> : null}
    </Link>
  );
}

/** The week: days across and companies down on a wide screen; on a phone one day after another, each with its jobs by time. */
export function WeekGrid({ days, crews, today }: { days: string[]; crews: Crew[]; today: string }) {
  if (!crews.length) return <Empty>No active company yet.</Empty>;
  return (
    <div data-testid="crew-week">
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white lg:block" tabIndex={0} role="region" aria-label="The week by company">
        <table className="w-full min-w-[56rem] table-fixed border-collapse text-sm">
          <caption className="sr-only">Jobs by company and day</caption>
          <thead><tr className="bg-slate-50 text-left">
            <th scope="col" className="w-40 border-b border-slate-200 px-3 py-3 font-semibold text-slate-900">Company</th>
            {days.map((d) => { const [w, m] = parts(d); return (
              <th key={d} scope="col" className={`border-b border-l border-slate-200 px-2 py-3 font-semibold ${d === today ? 'bg-teal-50 text-teal-900' : 'text-slate-900'}`}>{w}<span className="block text-xs font-normal">{m}{d === today ? ', today' : ''}</span></th>); })}
          </tr></thead>
          <tbody>{crews.map((c) => (
            <tr key={c.id} className="align-top">
              <th scope="row" className="break-words border-b border-slate-200 px-3 py-3 text-left font-semibold text-slate-900"><Link href={`/staff/subcontractors/${c.id}`} className="inline-block min-h-11 max-w-full [overflow-wrap:anywhere] hover:underline">{c.name}{c.teams > 1 ? <span className="block text-xs font-normal text-slate-700">{c.teams} teams</span> : null}</Link></th>
              {c.days.map((d) => (
                <td key={d.day} className={`space-y-1.5 border-b border-l border-slate-200 p-1.5 ${d.off_set || !d.window ? 'bg-slate-100' : ''}`}>
                  {d.jobs.map((j) => <JobChip key={j.id} j={j} />)}
                  <p className="px-1 py-1 text-xs text-slate-600">{hours(d)}{d.off_set && d.off ? `: ${d.off}` : ''}</p>
                </td>))}
            </tr>))}</tbody>
        </table>
      </div>
      <ol className="space-y-3 lg:hidden">{days.map((day, i) => {
        const [w, m] = parts(day);
        const jobs = crews.flatMap((c) => c.days[i]!.jobs.map((j) => ({ j, crew: c.name }))).sort((a, b) => (a.j.start ?? '99').localeCompare(b.j.start ?? '99'));
        const off = crews.filter((c) => c.days[i]!.off_set || !c.days[i]!.window).map((c) => c.name);
        return (
          <li key={day} className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="flex items-baseline justify-between gap-3 text-base font-bold text-slate-900"><span>{w}, {m}{day === today ? ', today' : ''}</span><span className="text-xs font-normal text-slate-700">{jobs.length === 1 ? '1 job' : `${jobs.length} jobs`}</span></h2>
            {jobs.length ? <ul className="mt-2 space-y-2">{jobs.map(({ j, crew }) => <li key={j.id}><JobChip j={j} crew={crew} /></li>)}</ul> : null}
            {off.length ? <p className="mt-2 text-xs text-slate-700">Off: {off.join(', ')}</p> : null}
          </li>);
      })}</ol>
    </div>
  );
}

/** The line ECCC's licence asks for, shown wherever its forecast is. */
export function WeatherSource() {
  return <p className="text-xs text-slate-600">Contains information licenced under the <a className="underline" href="https://eccc-msc.github.io/open-data/licence/readme_en" target="_blank" rel="noopener">Data Server End-use Licence</a> of Environment and Climate Change Canada.</p>;
}
