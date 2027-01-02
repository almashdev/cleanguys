import Link from 'next/link';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { slot } from '@/lib/clock';
import { readyState, type ReadyLine } from '@almash/kit/ready/model';
import { door, showable } from '@/lib/db';
import { longDay } from '@/lib/money';
import { requireStaff } from '@/server/session';

// From CarmaCars /admin/check-ins: the handover photos of every recent job. Here the handover is the crew's before and after
// photos; a job that started with no before photo, or finished with no after photo, comes first.
interface Row { job_id: string; job_number: string; status: string; date: string | null; crew: string | null; client: string | null; city: string | null; before: number; progress: number; after: number; missing: string[] }
interface Start { job_id: string; job_number: string; status: string; date: string | null; start: string | null; end: string | null; crew: string | null; client: string | null; city: string | null; lines: ReadyLine[] }
export default async function CheckIns() {
  const me = await requireStaff('/staff/check-ins');
  let rows: Row[] = [], starts: Start[] = [], refused = '';
  try { [rows, starts] = await Promise.all([door<Row[]>(me, 'staff_read', 'photo_checks', { days: 14 }), door<Start[]>(me, 'staff_read', 'start_checks')]); } catch (e) { refused = showable(e); }
  if (refused) return <><PageTitle title="Check-ins" /><Empty>{refused}</Empty></>;
  const gaps = rows.filter((r) => r.missing.length > 0).length;
  return (
    <>
      <PageTitle title="Check-ins" sub="Jobs that are ready to start, then the crew's photos of the last two weeks." />
      <div className="mb-6"><Card title="Starting today and in the next two days">
        {starts.length === 0 ? <Empty>No job starts in the next two days.</Empty> : (
          <Listed id="job-starts" filters={['State', 'Crew']} by={starts.map((j) => ({ Client: j.client, State: readyState(j.lines, 'this job').title, Crew: j.crew ?? 'No crew yet' }))}><ul className="divide-y divide-slate-100" data-testid="starts">{starts.map((j) => { const s = readyState(j.lines, 'this job'); return (
            <li key={j.job_id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3 text-sm">
              <div className="min-w-0"><Link href={`/staff/jobs/${j.job_id}`} className="font-semibold underline">{j.job_number}</Link> <Pill value={j.status} />
                <span className="block text-slate-700">{[longDay(j.date), j.start ? slot(j.start, j.end) : 'no time yet', j.client, j.city, j.crew ?? 'no crew yet'].filter(Boolean).join(' · ')}</span></div>
              <p className={`font-semibold ${s.good ? 'text-emerald-800' : 'text-amber-900'}`}>{s.title}{s.good ? '' : `: ${s.missing.map((l) => l.label).join(', ')}`}</p>
            </li>); })}</ul></Listed>)}
      </Card></div>
      <Card title={`Photos: ${rows.length} jobs${gaps ? `, ${gaps} missing photos` : ''}`}>
        {rows.length === 0 ? <Empty>No jobs in the last two weeks.</Empty> : (
          <Listed id="check-ins" filters={['Check', 'Status', 'Crew']} by={rows.map((r) => ({ Client: r.client, Date: r.date, Check: r.missing.length ? 'Photos missing' : 'Complete', Status: r.status, Crew: r.crew ?? 'No crew yet' }))}><div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Jobs and their photos">
            <table className="w-full min-w-[620px] rows-on-phone text-left text-sm" data-testid="check-ins">
              <thead><tr className="border-b border-slate-200 text-slate-700"><th className="py-2 pr-3 font-semibold">Job</th><th className="py-2 pr-3 font-semibold">Crew</th><th className="py-2 pr-3 font-semibold">Before</th><th className="py-2 pr-3 font-semibold">During</th><th className="py-2 pr-3 font-semibold">After</th><th className="py-2 font-semibold">Check</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.job_id} className="border-b border-slate-100 align-top">
                    <td className="py-3 pr-3"><Link href={`/staff/jobs/${r.job_id}`} className="inline-flex items-center font-semibold underline">{r.job_number}</Link><span className="block text-xs text-slate-700">{[r.client, r.city, longDay(r.date)].filter(Boolean).join(' · ')}</span></td>
                    <td className="py-3 pr-3" data-th="Crew">{r.crew ?? 'No crew yet'} <span className="md:block"><Pill value={r.status} /></span></td>
                    <td className="py-3 pr-3" data-th="Before">{r.before}</td><td className="py-3 pr-3" data-th="During">{r.progress}</td><td className="py-3 pr-3" data-th="After">{r.after}</td>
                    <td className="py-3">{r.missing.length ? <span className="font-semibold text-red-800">No {r.missing.join(' or ')} photo</span> : <span className="text-emerald-800">Complete</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div></Listed>
        )}
      </Card>
    </>
  );
}
