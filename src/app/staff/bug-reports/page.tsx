import Link from 'next/link';
import { notFound } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { BUG_SEVERITY_LABEL, BUG_STATUS_LABEL } from '@almash/kit/bug-report';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { Listed } from '@/features/staff/Listed';
import { server } from '@/lib/db';
import { requireStaff } from '@/server/session';
import { COPY } from '@/features/staff-ops/copy';

export const metadata = { title: 'Bug reports', robots: { index: false, follow: false } };
type Log = { at: string; kind: string; msg: string; status?: number };
type Row = { id: string; number: string; status: keyof typeof BUG_STATUS_LABEL; severity: keyof typeof BUG_SEVERITY_LABEL; page_path: string; happened: string; created_at: string; reporter: { name: string } | null;
  expected?: string | null; steps?: string | null; context?: Record<string, unknown>; client_logs?: Log[]; screenshots?: Array<{ path: string }>; admin_notes?: string | null; fixed_in?: string | null };
const field = 'min-h-11 rounded-md border border-slate-300 px-3 py-2 text-sm';

// Report a bug (0059, as the Almash site's staff portal has it): an Admin sees every report and sets its status (the hub's
// Admin inbox lists the new ones too); staff see their own. ?id= opens one.
export default async function BugReports({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const sp = await searchParams;
  const me = await requireStaff('/staff/bug-reports');
  const admin = me.role === 'admin';
  if (sp.id) {
    if (!/^[0-9a-f-]{36}$/.test(sp.id)) notFound();
    const b = await server<Row>('kit_bug_reports_read', { p_by: me.id, p: { id: sp.id } }).catch(() => null);
    if (!b) notFound();
    async function save(fd: FormData) {
      'use server';
      const st = await requireStaff('/staff/bug-reports');
      await server('kit_bug_report_update', { p_by: st.id, p: { id: String(fd.get('id')), status: String(fd.get('status')), note: String(fd.get('note') ?? ''), fixed_in: String(fd.get('fixed_in') ?? '') } });
      revalidatePath('/staff/bug-reports');
    }
    return (
      <div className="grid gap-4">
        <p className="text-sm"><Link href="/staff/bug-reports" className="underline">All bug reports</Link></p>
        <PageTitle title={`${b.number}: ${BUG_STATUS_LABEL[b.status]}`} sub={`${BUG_SEVERITY_LABEL[b.severity]}, from ${b.reporter?.name ?? 'staff'}, ${when(b.created_at)}, on ${b.page_path}`} />
        <Card title="What happened">
          <p className="whitespace-pre-wrap break-words text-sm">{b.happened}</p>
          {b.expected ? <p className="mt-2 text-sm"><b>Expected:</b> {b.expected}</p> : null}
          {b.steps ? <pre className="mt-2 whitespace-pre-wrap break-words text-sm">{b.steps}</pre> : null}
          {b.screenshots?.length ? <div className="mt-3 flex flex-wrap gap-3">{b.screenshots.map((_, n) => (
            // eslint-disable-next-line @next/next/no-img-element
            <a key={n} href={`/api/bug-report?id=${b.id}&n=${n}`} target="_blank" rel="noreferrer"><img src={`/api/bug-report?id=${b.id}&n=${n}`} alt={`Picture ${n + 1} of ${b.number}`} loading="lazy" className="max-h-48 max-w-[16rem] rounded-md border border-slate-200 object-contain" /></a>))}</div> : null}
        </Card>
        <Card title="Last errors in the browser">
          {b.client_logs?.length ? <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="What the browser logged"><table className="text-sm"><tbody>{b.client_logs.map((l, i) => <tr key={i}><td className="whitespace-nowrap pr-3">{when(l.at)}</td><td className="pr-3">{l.kind}{l.status ? ` ${l.status}` : ''}</td><td className="break-words">{l.msg}</td></tr>)}</tbody></table></div> : <Empty>None were recorded.</Empty>}
        </Card>
        <Card title="Browser"><pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(b.context ?? {}, null, 2)}</pre></Card>
        {admin ? <Card title="Triage">
          <form action={save} className="grid max-w-xl gap-3 text-sm">
            <input type="hidden" name="id" value={b.id} />
            <label className="grid gap-1 font-semibold">Status <select name="status" defaultValue={b.status} className={field} data-guide="bug-report-status">{Object.entries(BUG_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="grid gap-1 font-semibold">Notes <textarea name="note" defaultValue={b.admin_notes ?? ''} maxLength={8000} className={field} /></label>
            <label className="grid gap-1 font-semibold">Fixed in <input name="fixed_in" maxLength={40} defaultValue={b.fixed_in ?? ''} className={field} /></label>
            <button type="submit" className="min-h-11 justify-self-start rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity duration-200 hover:opacity-90" data-guide="bug-report-save">Save</button>
          </form>
        </Card> : null}
      </div>
    );
  }
  const r = await server<{ reports: Row[] }>('kit_bug_reports_read', { p_by: me.id, p: {} });
  return (
    <>
      <PageTitle title={COPY.bugReports.title} sub={admin ? COPY.bugReports.subAdmin : COPY.bugReports.subStaff} />
      <Card title={`${r.reports.length} reports`}>
        {r.reports.length ? <Listed id="bug-reports" order="newest" filters={['How bad', 'Status', 'By']} by={r.reports.map((b) => ({ Report: b.number, Sent: when(b.created_at), 'How bad': BUG_SEVERITY_LABEL[b.severity], Status: b.status, By: b.reporter?.name }))}><div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bug reports"><table className="rows-on-phone w-full text-sm"><thead><tr className="text-left"><th className="p-2">Report</th><th className="p-2">How bad</th><th className="p-2">What happened</th><th className="p-2">Status</th><th className="p-2">Sent</th></tr></thead><tbody>
          {r.reports.map((b) => <tr key={b.id} className="border-t border-slate-100"><td className="p-2"><Link href={`/staff/bug-reports?id=${b.id}`} className="font-semibold underline" data-guide="bug-report-row">{b.number}</Link></td><td className="p-2" data-th="How bad">{BUG_SEVERITY_LABEL[b.severity]}</td><td className="break-words p-2">{b.happened}</td><td className="p-2"><Pill value={b.status} /></td><td className="whitespace-nowrap p-2" data-th="Sent">{when(b.created_at)}</td></tr>)}
        </tbody></table></div></Listed> : <Empty>{COPY.bugReports.empty}</Empty>}
      </Card>
    </>
  );
}
