import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door } from '@/lib/db';
import { ActionForm } from '@/features/staff/ActionForm';
import { allowEmail } from '@/server/actions/staff';
import { requireAdmin } from '@/server/session';
import { plainWord } from '@/features/admin/words';
import { ADMIN_COPY } from '@/features/admin/copy';

const C = ADMIN_COPY.logs;

interface Logs {
  undelivered: Array<{ address: string; reason: string; created_at: string }>;
  jobs: Array<{ name: string; at: string; ms: number; ok: boolean; error: string | null }>;
  emails: Array<{ id: string; template: string | null; category: string; status: string; attempts: number; provider: string | null; last_error: string | null; created_at: string; sent_at: string | null }>;
  errors: Array<{ path: string; message: string; seen: number; last_at: string }>;
  checks: Array<{ at: string; ok: boolean; detail: string | null }>;
  bugs: Array<{ id: string; path: string; body: string; status: string; at: string; by: string | null }>;
}
// Logs: scheduled tasks, email sends, page errors, site checks and bug reports. Ids and counts only. The one list with addresses is the
// one an Admin acts on: emails that do not arrive.
export default async function LogsPage() {
  const me = await requireAdmin('/admin/logs');
  const l = await door<Logs>(me, 'admin_read', 'logs');
  return (
    <>
      <PageTitle title={C.title} sub={C.sub} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={C.emails}>{l.emails.length ? <Listed id="log-emails" order="newest" filters={['Status', 'Category']} by={l.emails.map((e) => ({ Email: (e.template ? plainWord(e.template) : C.custom), Sent: when(e.sent_at ?? e.created_at), Status: e.status, Category: e.category }))}><ul className="divide-y divide-slate-100 text-sm">{l.emails.map((e) => <li key={e.id} className="py-2"><Pill value={e.status} /> {(e.template ? plainWord(e.template) : C.custom)} · {e.category}{e.provider ? ` · ${e.provider}` : ''} · {when(e.sent_at ?? e.created_at)}{e.last_error ? <span className="block text-xs text-red-800">{e.last_error}</span> : null}</li>)}</ul></Listed> : <Empty>{C.emailsEmpty}</Empty>}</Card>
        <Card title={C.undelivered}>{l.undelivered.length ? <ul className="divide-y divide-slate-100 text-sm" data-testid="undelivered">{l.undelivered.map((u) => (
          <li key={u.address} className="flex flex-wrap items-center justify-between gap-2 py-2"><div className="min-w-0"><p className="font-semibold [overflow-wrap:anywhere]">{u.address}</p><p className="text-slate-700">{u.reason === 'bounce' ? C.bounced : C.complained}, {when(u.created_at)}</p></div>
            {u.reason === 'bounce' ? <ActionForm action={allowEmail} label={C.allow} tone="quiet" hidden={{ address: u.address }} /> : null}</li>))}</ul> : <Empty>{C.undeliveredEmpty}</Empty>}</Card>
        <Card title={C.tasks}>{l.jobs.length ? <Listed id="log-tasks" order="newest" filters={['Result']} by={l.jobs.map((j) => ({ Task: j.name, When: when(j.at), Result: j.ok ? 'sent' : 'failed' }))}><ul className="divide-y divide-slate-100 text-sm">{l.jobs.map((j, i) => <li key={i} className="py-2"><Pill value={j.ok ? 'sent' : 'failed'} /> {j.name} · {j.ms} ms · {when(j.at)}{j.error ? ` · ${j.error}` : ''}</li>)}</ul></Listed> : <Empty>{C.tasksEmpty}</Empty>}</Card>
        <Card title={C.checks}>{l.checks.length ? <Listed id="log-checks" order="newest" filters={['Result']} by={l.checks.map((c) => ({ Check: c.detail, When: when(c.at), Result: c.ok ? 'sent' : 'failed' }))}><ul className="divide-y divide-slate-100 text-sm">{l.checks.map((c, i) => <li key={i} className="py-2"><Pill value={c.ok ? 'sent' : 'failed'} /> {when(c.at)}{c.detail ? ` · ${c.detail}` : ''}</li>)}</ul></Listed> : <Empty>{C.checksEmpty}</Empty>}</Card>
        <Card title={C.errors}>{l.errors.length ? <Listed id="log-errors" order="newest" by={l.errors.map((e) => ({ Page: e.path, 'Last seen': when(e.last_at) }))}><ul className="divide-y divide-slate-100 text-sm">{l.errors.map((e, i) => <li key={i} className="py-2">{e.path} · {e.message} · {C.seen} {e.seen} · {when(e.last_at)}</li>)}</ul></Listed> : <Empty>{C.errorsEmpty}</Empty>}</Card>
        <Card title={C.bugs}>{l.bugs.length ? <Listed id="log-bugs" order="newest" filters={['Status', 'By']} by={l.bugs.map((b) => ({ Page: b.path, Sent: when(b.at), Status: b.status, By: b.by ?? C.staff }))}><ul className="divide-y divide-slate-100 text-sm">{l.bugs.map((b) => <li key={b.id} className="py-2"><Pill value={b.status} /> {b.path} · {b.by ?? C.staff} · {when(b.at)}<span className="block whitespace-pre-wrap">{b.body}</span></li>)}</ul></Listed> : <Empty>{C.bugsEmpty}</Empty>}</Card>
      </div>
    </>
  );
}
