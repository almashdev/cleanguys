import Link from 'next/link';
import { monthName } from '@/features/money/days';
import { StatementLines, type Statement } from '@/features/money/StatementLines';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, Refused, when } from '@/features/staff/ui';
import { door, Refusal } from '@/lib/db';
import { dollars } from '@/lib/money';
import { approveStatement, redoStatement } from '@/server/actions/money';
import { requireStaff } from '@/server/session';

type Row = Statement & { approved_by: string | null; fleet_id: string };
const input = 'mt-1 block min-h-11 max-w-full rounded-md border border-slate-300 bg-white px-2';
/** One statement a month for each crew company, drafted from its finished jobs. Finance approves; only then the company sees it. */
export default async function Statements({ searchParams }: { searchParams: Promise<{ month?: string; on?: string }> }) {
  const me = await requireStaff('/staff/statements');
  const sp = await searchParams, month = /^\d{4}-\d{2}-01$/.test(sp.month ?? '') ? sp.month! : '', on = /^[0-9a-f-]{36}$/.test(sp.on ?? '') ? sp.on! : '';
  let d: { on: boolean; day: number; months: string[]; statements: Row[] };
  try { d = await door(me, 'staff_read', 'statements', { ...(month ? { month } : {}), ...(on ? { on } : {}) }); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  const drafts = d.statements.filter((s) => s.status === 'draft'), done = d.statements.filter((s) => s.status !== 'draft');
  const item = (s: Row) => (
    <li key={s.id} id={s.id} className="py-3 text-sm">
      <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{s.company}</span><span>{monthName(s.month)}</span><span className="whitespace-nowrap">{s.number}</span><Pill value={s.status} /></p>
      <p className="text-slate-700">Earned {dollars(s.earned_cents + s.tips_cents)}, paid {dollars(s.paid_cents)}, carried forward {s.closing_cents < 0 ? 'minus ' : ''}{dollars(Math.abs(s.closing_cents))}{s.approved_at ? `. Approved ${when(s.approved_at)}${s.approved_by ? ` by ${s.approved_by}` : ''}` : ''}</p>
      <details open={on === s.id || s.status === 'draft' && drafts.length === 1}><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline">Read it</summary>
        <div className="space-y-4 pt-2"><StatementLines s={s} /><a className="inline-flex min-h-11 items-center font-semibold underline" href={`/staff/statements/${s.id}/pdf`}>Download PDF</a>
          {s.status === 'draft' ? <div className="flex flex-wrap items-end gap-3"><ActionForm action={approveStatement} label={`Approve and send, ${s.closing_cents < 0 ? 'minus ' : ''}${dollars(Math.abs(s.closing_cents))} carried forward`} hidden={{ id: s.id, closing_cents: String(s.closing_cents) }}><label className="font-semibold">Note for the company (optional)<input name="note" maxLength={500} className={`${input} w-72`} /></label></ActionForm>
            <ActionForm action={redoStatement} label="Work it out again" tone="quiet" hidden={{ id: s.id }} /></div> : null}</div></details>
    </li>);
  return (
    <>
      <PageTitle title="Company statements" sub={d.on ? `Drafted on day ${d.day} of each month for the month before. A company sees its statement after you approve it.` : 'Drafts by themselves are off. An Admin turns them on in Settings.'} />
      {d.months.length > 1 ? <nav aria-label="Month" className="mb-4 flex flex-wrap gap-2">{[['', 'All'] as const, ...d.months.slice(0, 12).map((m) => [m, monthName(m)] as const)].map(([m, t]) => <Link key={m} href={m ? `/staff/statements?month=${m}` : '/staff/statements'} aria-current={m === month ? 'page' : undefined} className={`inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${m === month ? 'bg-primary text-primary-foreground' : 'border border-slate-300 bg-white text-slate-800'}`}>{t}</Link>)}</nav> : null}
      <div className="space-y-6">
        <Card title={`${drafts.length} to approve`}>{drafts.length ? <ul className="divide-y divide-slate-100" data-testid="statements-draft">{drafts.map(item)}</ul> : <Empty>No statement waits for you.</Empty>}</Card>
        <Card title="Approved">{done.length ? <ul className="divide-y divide-slate-100">{done.map(item)}</ul> : <Empty>None yet.</Empty>}</Card>
      </div>
    </>
  );
}
