import Link from 'next/link';
import { plainWord } from '@/features/admin/words';
import { hhmm } from '@/lib/clock';
import { dollars, longDay } from '@/lib/money';
import { FLEET_STATUS_WORDS } from './fleet';

export interface CrewJobRow { id: string; job_number: string | null; status: string; service_type: string; scheduled_date: string | null; time_start: string | null; line1: string | null; city: string | null; fleet_payout_cad: number | null }
/** The crew's own pay for a job; what the client pays is not the crew's to see here. */
export const payWords = (n: number | null) => (n ? dollars(Math.round(Number(n) * 100)) : 'Payout to be confirmed');
export function StatusPill({ status }: { status: string }) {
  const tone = status === 'cancelled' ? 'bg-slate-200 text-slate-800' : ['completed', 'invoiced', 'paid'].includes(status) ? 'bg-emerald-100 text-emerald-900' : ['en_route', 'in_progress'].includes(status) ? 'bg-amber-100 text-amber-900' : 'bg-teal-50 text-teal-900';
  return <span className={`inline-block shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{FLEET_STATUS_WORDS[status] ?? plainWord(status)}</span>;
}
/** One job of the crew, as every list of the older crew portal shows it. */
export function FleetJobRow({ job }: { job: CrewJobRow }) {
  return (
    <li>
      <Link href={`/fleet/jobs/${job.id}`} className="-mx-2 flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md px-2 py-3 hover:bg-slate-50">
        <span className="min-w-0">
          <span className="block font-semibold text-teal-800 underline">{plainWord(job.service_type)}</span>
          <span className="block break-words text-sm text-slate-900">{[job.line1, job.city].filter(Boolean).join(', ') || 'Address to be confirmed'}</span>
          <span className="block text-sm text-slate-700">{[job.scheduled_date ? longDay(job.scheduled_date) : 'No date yet', hhmm(job.time_start), job.job_number, payWords(job.fleet_payout_cad)].filter(Boolean).join(' · ')}</span>
        </span>
        <StatusPill status={job.status} />
      </Link>
    </li>
  );
}
