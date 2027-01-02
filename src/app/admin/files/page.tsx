import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, when } from '@/features/staff/ui';
import { ADMIN_COPY } from '@/features/admin/copy';
import { dueWords, type FilesKept } from '@/features/admin/files-kept';
import { door } from '@/lib/db';
import { longDay } from '@/lib/money';
import { endFileHold, saveSetting, switchFiles } from '@/server/actions/staff';
import { requireAdmin } from '@/server/session';

// Admin > Files kept (0273): how long each kind of private file is kept, what would be deleted and what stays with the reason.
// The switch is off until an Admin has looked at the list; it only goes on for the number of files shown here.
export const metadata = { title: 'Files kept', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
const C = ADMIN_COPY.files;
const input = 'min-h-11 w-24 rounded-md border border-slate-300 bg-white px-2 text-sm';
export default async function FilesPage() {
  const me = await requireAdmin('/admin/files');
  const d = await door<FilesKept>(me, 'admin_read', 'files_kept');
  const link = (x: { label: string; key: string }) => <a href={`/staff/files/${x.key}`} target="_blank" rel="noopener" className="font-semibold underline">{x.label}</a>;
  return (
    <>
      <PageTitle title={C.title} sub={C.sub} />
      <div className="space-y-6">
        <Card title={d.on ? C.on : C.off}>
          <p className="mb-3 text-sm" data-testid="files-due">{dueWords(d)}</p>
          <ActionForm action={switchFiles} label={d.on ? C.turnOff : C.turnOn} tone="quiet" hidden={{ on: d.on ? 'false' : 'true', seen: String(d.due) }} />
          <p className="mt-2 text-xs text-slate-700">{C.switchNote}</p>
        </Card>
        <Card title={C.kinds}>
          <ul className="divide-y divide-slate-100">{d.kinds.map((k) => (
            <li key={k.key} className="py-3"><ActionForm action={saveSetting} label={C.save} tone="quiet" hidden={{ key: k.key, nullable: '0' }}>
              <label htmlFor={k.key} className="min-w-0 grow basis-full text-sm font-semibold sm:basis-64">{k.label}<span className="block font-normal text-slate-700">{k.hint} {k.files} on file, {k.due} past their time, {k.held} of those kept.</span></label>
              <input id={k.key} name="value" inputMode="numeric" defaultValue={String(k.months)} className={input} />
            </ActionForm></li>))}</ul>
          <p className="mt-3 text-sm text-slate-700">{C.never}</p>
        </Card>
        <Card title={`${C.would} (${d.due})`}>
          {d.would_go.length ? <ul className="space-y-1 text-sm" data-testid="would-go">{d.would_go.map((x) => <li key={x.key}>{link(x)} · {C.since} {longDay(x.due_on)}{x.job_id ? <> · <Link className="underline" href={`/staff/jobs/${x.job_id}`}>{C.job}</Link></> : null}</li>)}</ul> : <Empty>{C.wouldEmpty}</Empty>}
          {d.due > d.would_go.length ? <p className="mt-2 text-sm text-slate-700">{C.first}</p> : null}
        </Card>
        <Card title={`${C.stays} (${d.kept})`}>
          {d.stays.length ? <ul className="space-y-1 text-sm">{d.stays.map((x) => <li key={x.key}>{link(x)} · {x.why}{x.job_id ? <> · <Link className="underline" href={`/staff/jobs/${x.job_id}`}>{C.job}</Link></> : null}</li>)}</ul> : <Empty>{C.staysEmpty}</Empty>}
        </Card>
        <Card title={C.holds}>
          {d.holds.length ? <ul className="space-y-4 text-sm">{d.holds.map((h) => (
            <li key={h.id}><p><Link className="font-semibold underline" href={`/staff/jobs/${h.job_id}`}>{h.job_number}</Link> · {h.reason} · {h.by ?? 'Staff'} · {when(h.at)}</p>
              <div className="mt-2"><ActionForm action={endFileHold} label={C.end} tone="quiet" hidden={{ id: h.id, job_id: h.job_id }}>
                <label className="text-sm font-semibold">{C.endWhy}<input name="reason" required minLength={5} maxLength={300} className="mt-1 block min-h-11 w-64 max-w-full rounded-md border border-slate-300 bg-white px-2 font-normal" /></label>
              </ActionForm></div></li>))}</ul> : <Empty>{C.holdsEmpty}</Empty>}
        </Card>
      </div>
    </>
  );
}
