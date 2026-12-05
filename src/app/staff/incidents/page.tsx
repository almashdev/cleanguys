import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { door, showable } from '@/lib/db';
import { answerIssue } from '@/server/actions/subs-staff';
import { requireStaff } from '@/server/session';

// From CarmaCars Incidents: problems crews report on a job, open first. The answer goes to the crew company.
interface Row { id: string; job_id: string; job_number: string; kind: string; body: string; status: 'open' | 'closed'; answer: string | null; crew: string | null; created_at: string; closed_at: string | null }
export default async function Incidents() {
  const me = await requireStaff('/staff/incidents');
  let rows: Row[] = [], refused = '';
  try { rows = await door<Row[]>(me, 'staff_read', 'incidents'); } catch (e) { refused = showable(e); }
  if (refused) return <><PageTitle title="Problems on jobs" /><Empty>{refused}</Empty></>;
  const open = rows.filter((r) => r.status === 'open').length;
  return (
    <>
      <PageTitle title="Problems on jobs" sub="What crews report from the job: a locked gate, weather, damage, extra work, safety." />
      <Card title={`${open} open`}>
        {rows.length === 0 ? <Empty>No problems reported.</Empty> : (
          <ul className="divide-y divide-slate-100" data-testid="incidents">
            {rows.map((r) => (
              <li key={r.id} className="space-y-2 py-3">
                <p className="font-semibold text-slate-900"><Link href={`/staff/jobs/${r.job_id}`} className="underline">{r.job_number}</Link> <Pill value={r.kind} /> <Pill value={r.status} /> <span className="text-sm font-normal text-slate-700">{r.crew ?? ''} · {when(r.created_at)}</span></p>
                <p className="break-words text-sm text-slate-800">{r.body}</p>
                {r.status === 'closed' ? <p className="text-sm text-slate-700">Answer: {r.answer}</p> : (
                  <ActionForm action={answerIssue} label="Send answer" hidden={{ id: r.id, job_id: r.job_id }}>
                    <label className="min-w-0 flex-1 text-sm font-semibold">Answer<input name="answer" required maxLength={1000} className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 px-3 font-normal" /></label>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
