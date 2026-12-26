import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, showable } from '@/lib/db';
import { answerProblem, bookVisit } from '@/server/actions/client-desk';
import { longDay } from '@/lib/money';
import { requireStaff } from '@/server/session';

// From CarmaCars Incidents: problems on a job, open first, from the crew or from the client (0127). The answer goes to
// whoever reported it. On a finished job Dispatch can book a free visit that makes it right.
interface Row { id: string; job_id: string; job_number: string; kind: string; body: string; status: 'open' | 'closed'; answer: string | null; crew: string | null; created_at: string; closed_at: string | null;
  by: 'crew' | 'client'; photos: string[]; fleet_id: string | null; client: string | null; can_visit: boolean; visit: { id: string; job_number: string; date: string | null; status: string } | null }
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2 font-normal';
export default async function Incidents() {
  const me = await requireStaff('/staff/incidents');
  let rows: Row[] = [], refused = '';
  try { rows = await door<Row[]>(me, 'staff_read', 'incidents'); } catch (e) { refused = showable(e); }
  if (refused) return <><PageTitle title="Problems on jobs" /><Empty>{refused}</Empty></>;
  const crews = rows.some((r) => r.can_visit) ? await door<Array<{ id: string; name: string }>>(me, 'staff_read', 'crews').catch(() => []) : [];
  const open = rows.filter((r) => r.status === 'open').length;
  return (
    <>
      <PageTitle title="Problems on jobs" sub="From crews on the job, and from clients after it. An open problem holds the crew's payout." />
      <Card title={`${open} open`}>
        {rows.length === 0 ? <Empty>No problems reported.</Empty> : (
          <Listed id="incidents" filters={['Status', 'Kind', 'From']} by={rows.map((r) => ({ Job: r.job_number, Reported: when(r.created_at), Status: r.status, Kind: r.kind, From: r.by === 'client' ? 'Client' : 'Crew' }))}><ul className="divide-y divide-slate-100" data-testid="incidents">
            {rows.map((r) => (
              <li key={r.id} className="space-y-2 py-3">
                <p className="font-semibold text-slate-900"><Link href={`/staff/jobs/${r.job_id}`} className="underline">{r.job_number}</Link> <Pill value={r.kind} /> <Pill value={r.status} /> <span className="text-sm font-normal text-slate-700">{r.by === 'client' ? `Client: ${r.client ?? 'no name'}${r.crew ? `, crew ${r.crew}` : ''}` : r.crew ?? ''} · {when(r.created_at)}</span></p>
                <p className="break-words text-sm text-slate-800">{r.body}</p>
                {r.photos?.length ? <p className="flex flex-wrap gap-2">{r.photos.map((k, i) => <a key={k} href={`/staff/files/${k}`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center rounded-md border border-slate-300 px-3 text-sm font-semibold underline">Photo {i + 1}</a>)}</p> : null}
                {r.visit ? <p className="text-sm">Free visit <Link href={`/staff/jobs/${r.visit.id}`} className="font-semibold underline">{r.visit.job_number}</Link>{r.visit.date ? ` on ${longDay(r.visit.date)}` : ''} <Pill value={r.visit.status} /></p> : null}
                {r.can_visit ? <details><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">{r.visit ? 'Move the visit' : 'Come back and make it right'}</summary>
                  <p className="mb-3 text-sm text-slate-700">A visit at the same address with no price. Nothing can be charged on it. The problem closes when the visit is done.</p>
                  <ActionForm action={bookVisit} label={r.visit ? 'Move it' : 'Book the free visit'} hidden={{ id: r.id }}>
                    <label className="text-sm font-semibold">Day<input type="date" name="date" required className={input} /></label>
                    <label className="text-sm font-semibold">From<input type="time" name="start" className={input} /></label>
                    <label className="text-sm font-semibold">To<input type="time" name="end" className={input} /></label>
                    <label className="text-sm font-semibold">Crew<select name="fleet_id" required defaultValue={r.fleet_id ?? ''} className={input}><option value="" disabled>Choose</option>{crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                    <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="force" className="h-5 w-5" />Book anyway when the crew is busy</label>
                  </ActionForm></details> : null}
                {r.status === 'closed' ? <p className="text-sm text-slate-700">Answer: {r.answer}</p> : (
                  <ActionForm action={answerProblem} label="Send answer" hidden={{ id: r.id, job_id: r.job_id }}>
                    <label className="min-w-0 flex-1 text-sm font-semibold">Answer<input name="answer" required maxLength={1000} className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 px-3 font-normal" /></label>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul></Listed>
        )}
      </Card>
    </>
  );
}
