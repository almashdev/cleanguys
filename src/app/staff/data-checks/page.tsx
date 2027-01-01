import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import type { Issue } from '@/features/checks/DataCheckPopup';
import { door, Refusal } from '@/lib/db';
import { answerDataCheck, remindDataCheck } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';
import { COPY } from '@/features/staff-ops/copy';

interface Data { subs: Array<{ id: string; name: string; status: string; issues: Issue[] }>; clients: Array<{ id: string; name: string; job_id: string | null; issues: Issue[] }> }
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';

function Answer({ issue, subject }: { issue: Issue; subject: string }) {
  if (issue.severity === 'blocking') return <p className="text-sm font-semibold text-red-800">Must be fixed: it cannot be put off.</p>;
  return (
    <div className="flex flex-wrap items-end gap-3">
      <ActionForm action={answerDataCheck} label="It is correct" tone="quiet" hidden={{ key: issue.key, subject_id: subject, answer: 'correct' }}><label className="text-sm font-semibold">Why it is correct<input name="reason" maxLength={300} className={`${input} w-64 max-w-full`} /></label></ActionForm>
      <ActionForm action={answerDataCheck} label="Remind me later" tone="quiet" hidden={{ key: issue.key, subject_id: subject, answer: 'later' }} />
    </div>
  );
}

// Every open data check: companies and clients with a job coming whose record has something wrong.
export default async function DataChecks() {
  const me = await requireStaff('/staff/data-checks');
  let d: Data;
  try { d = await door<Data>(me, 'staff_read', 'data_issues'); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  const can = me.role === 'admin' || me.role === 'dispatch' || me.role === 'finance';
  return (
    <>
      <PageTitle title={COPY.dataChecks.title} sub={COPY.dataChecks.sub} />
      <div className="space-y-6">
        <Card title={`Subcontractor companies (${d.subs.length})`}>
          {d.subs.length === 0 ? <Empty>{COPY.dataChecks.subsEmpty}</Empty> : <Listed id="check-companies" filters={['Status']} by={d.subs.map((s) => ({ Company: s.name, Status: s.status }))}><ul className="divide-y divide-slate-100" data-testid="dc-subs">{d.subs.map((s) => (
            <li key={s.id} className="space-y-3 py-4 text-sm"><p><Link className="font-semibold underline" href={`/staff/subcontractors/${s.id}`}>{s.name}</Link> · {s.status}</p>
              {s.issues.map((i) => <div key={i.key} className="space-y-2"><p><span className="font-semibold">{i.label}.</span> {i.message} <span className="text-slate-700">{i.fix}</span></p><Answer issue={i} subject={s.id} /></div>)}
              {can ? <ActionForm action={remindDataCheck} label="Email the company what to fix" hidden={{ subject_id: s.id }} /> : null}</li>))}</ul></Listed>}
        </Card>
        <Card title={`Clients with a job coming (${d.clients.length})`}>
          {d.clients.length === 0 ? <Empty>{COPY.dataChecks.clientsEmpty}</Empty> : <Listed id="check-clients" by={d.clients.map((c) => ({ Client: c.name }))}><ul className="divide-y divide-slate-100" data-testid="dc-clients">{d.clients.map((c) => (
            <li key={c.id} className="space-y-3 py-4 text-sm"><p>{c.job_id ? <Link className="font-semibold underline" href={`/staff/jobs/${c.job_id}`}>{c.name}</Link> : <span className="font-semibold">{c.name}</span>}</p>
              {c.issues.map((i) => <div key={i.key} className="space-y-2"><p><span className="font-semibold">{i.label}.</span> {i.message} <span className="text-slate-700">{i.fix}</span></p><Answer issue={i} subject={c.id} /></div>)}
              {can ? <ActionForm action={remindDataCheck} label="Email the client what to fix" hidden={{ subject_id: c.id, subject: 'client' }} /> : null}</li>))}</ul></Listed>}
        </Card>
      </div>
    </>
  );
}
