import Link from 'next/link';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { door, showable } from '@/lib/db';
import { longDay } from '@/lib/money';
import { requireStaff } from '@/server/session';

// From CarmaCars /admin/check-ins: the handover photos of every recent job. Here the handover is the crew's before and after
// photos; a job that started with no before photo, or finished with no after photo, comes first.
interface Row { job_id: string; job_number: string; status: string; date: string | null; crew: string | null; client: string | null; city: string | null; before: number; progress: number; after: number; missing: string[] }
export default async function CheckIns() {
  const me = await requireStaff('/staff/check-ins');
  let rows: Row[] = [], refused = '';
  try { rows = await door<Row[]>(me, 'staff_read', 'photo_checks', { days: 14 }); } catch (e) { refused = showable(e); }
  if (refused) return <><PageTitle title="Check-ins" /><Empty>{refused}</Empty></>;
  const gaps = rows.filter((r) => r.missing.length > 0).length;
  return (
    <>
      <PageTitle title="Check-ins" sub="The crew's before and after photos on each job of the last two weeks. Jobs missing a photo come first." />
      <Card title={`${rows.length} jobs${gaps ? `, ${gaps} missing photos` : ''}`}>
        {rows.length === 0 ? <Empty>No jobs in the last two weeks.</Empty> : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Jobs and their photos">
            <table className="w-full min-w-[620px] rows-on-phone text-left text-sm" data-testid="check-ins">
              <thead><tr className="border-b border-slate-200 text-slate-700"><th className="py-2 pr-3 font-semibold">Job</th><th className="py-2 pr-3 font-semibold">Crew</th><th className="py-2 pr-3 font-semibold">Before</th><th className="py-2 pr-3 font-semibold">During</th><th className="py-2 pr-3 font-semibold">After</th><th className="py-2 font-semibold">Check</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.job_id} className="border-b border-slate-100 align-top">
                    <td className="py-3 pr-3"><Link href={`/staff/jobs/${r.job_id}`} className="font-semibold underline">{r.job_number}</Link><span className="block text-xs text-slate-700">{[r.client, r.city, longDay(r.date)].filter(Boolean).join(' · ')}</span></td>
                    <td className="py-3 pr-3" data-th="Crew">{r.crew ?? 'No crew yet'} <span className="md:block"><Pill value={r.status} /></span></td>
                    <td className="py-3 pr-3" data-th="Before">{r.before}</td><td className="py-3 pr-3" data-th="During">{r.progress}</td><td className="py-3 pr-3" data-th="After">{r.after}</td>
                    <td className="py-3">{r.missing.length ? <span className="font-semibold text-red-800">No {r.missing.join(' or ')} photo</span> : <span className="text-emerald-800">Complete</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
