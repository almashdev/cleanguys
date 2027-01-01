import { stop } from '@almash/kit/time';
import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { FileForm } from '@/features/staff/FileForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, showable } from '@/lib/db';
import { addCompanyDocumentFile, saveCompanyDocument } from '@/server/actions/company-documents';
import { requireStaff } from '@/server/session';
import { COPY, KINDS } from '@/features/staff-ops/copy';

// From CarmaCars Company documents (REQ-068, row D11): the company's own papers, every version kept. Admin only. A document with an end
// date tells the Admins 30 days, 7 days and on the day before it ends.
interface Doc { id: string; kind: string; title: string; notes: string | null; expires_on: string | null; archived: boolean; version: number; days_left: number | null;
  current: { id: string; size_bytes: number; created_at: string; note: string | null } | null; history: Array<{ id: string; version: number; created_at: string; note: string | null }> }
const input = 'min-h-11 rounded-md border border-slate-300 px-3 text-sm font-normal';
export default async function CompanyDocuments() {
  const me = await requireStaff('/staff/company-documents');
  let d: { rows: Doc[] } | null = null, refused = '';
  try { d = await door<{ rows: Doc[] }>(me, 'admin_read', 'company_documents', {}); } catch (e) { refused = showable(e); }
  if (refused || !d) return <><PageTitle title="Company documents" /><Empty>{refused || 'Company documents are for administrators.'}</Empty></>;
  const label = (k: string) => KINDS.find(([x]) => x === k)?.[1] ?? k;
  const ending = d.rows.filter((r) => !r.archived && r.days_left !== null && r.days_left <= 30);
  const fields = (r?: Doc) => (<>
    <label className="text-sm font-semibold">Title<br /><input name="title" required minLength={3} maxLength={120} defaultValue={r?.title ?? ''} className={`${input} mt-1 w-56`} /></label>
    <label className="text-sm font-semibold">Kind<br /><select name="kind" defaultValue={r?.kind ?? 'other'} className={`${input} mt-1 w-52`}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
    <label className="text-sm font-semibold">Ends on (optional)<br /><input name="expires_on" type="date" defaultValue={r?.expires_on ?? ''} className={`${input} mt-1`} /></label>
    <label className="text-sm font-semibold">Notes (optional)<br /><input name="notes" maxLength={2000} defaultValue={r?.notes ?? ''} className={`${input} mt-1 w-56`} /></label></>);
  return (
    <>
      <PageTitle title={COPY.companyDocuments.title} sub={COPY.companyDocuments.sub} />
      {ending.length > 0 ? <p role="status" className="mb-4 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">{ending.length === 1 ? 'One document ends' : `${ending.length} documents end`} within 30 days: {ending.map((r) => r.title).join(', ')}.</p> : null}
      <Card title="Add a document"><ActionForm action={saveCompanyDocument} label="Add document">{fields()}</ActionForm></Card>
      {d.rows.length === 0 ? <div className="mt-4"><Empty>{COPY.companyDocuments.empty}</Empty></div> : (
        <Listed id="company-documents" filters={['Kind', 'State']} by={d.rows.map((r) => ({ Title: r.title, Added: when(r.current?.created_at), Kind: label(r.kind), State: r.archived ? 'Archived' : r.current ? 'In use' : 'No file yet' }))}><ul className="mt-4 flex flex-col gap-3" data-testid="company-documents">
          {d.rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <p className="font-semibold text-slate-900">{r.title} <span className="text-sm font-normal text-slate-700">({label(r.kind)})</span> {r.archived ? <Pill value="archived" /> : null}</p>
              <p className="text-sm text-slate-800">{r.version === 0 || !r.current ? 'No file yet.' : <>Version {r.version}, added {stop(when(r.current.created_at))} <Link href={`/staff/company-documents/file/${r.current.id}`} className="underline">Download</Link></>}
                {r.expires_on ? <> Ends {r.expires_on}{r.days_left !== null && r.days_left <= 30 ? <strong className="text-red-800">{r.days_left < 0 ? ` (ended ${-r.days_left} days ago)` : r.days_left === 0 ? ' (today)' : ` (${r.days_left} days left)`}</strong> : null}.</> : null}
                {r.notes ? <> {r.notes}</> : null}</p>
              {!r.archived ? <FileForm action={addCompanyDocumentFile} label="Add as new version" hidden={{ document: r.id }} /> : null}
              {r.history.length > 1 ? <details className="text-sm"><summary className="cursor-pointer">Earlier versions ({r.history.length - 1})</summary>
                <ul className="mt-2 flex flex-col gap-1">{r.history.slice(1).map((h) => <li key={h.id}>Version {h.version}, {when(h.created_at)}{h.note ? `: ${h.note}` : ''}. <Link href={`/staff/company-documents/file/${h.id}`} className="underline">Download</Link></li>)}</ul></details> : null}
              <ActionForm action={saveCompanyDocument} label="Save details" tone="quiet" hidden={{ id: r.id, archived: String(r.archived) }}>{fields(r)}</ActionForm>
              <ActionForm action={saveCompanyDocument} label={r.archived ? 'Bring back' : 'Archive'} tone="quiet" hidden={{ id: r.id, title: r.title, kind: r.kind, expires_on: r.expires_on ?? '', notes: r.notes ?? '', archived: String(!r.archived) }} />
            </li>))}
        </ul></Listed>
      )}
    </>
  );
}
