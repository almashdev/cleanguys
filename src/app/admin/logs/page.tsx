import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { requireAdmin } from '@/server/session';
import { ADMIN_COPY } from '@/features/admin/copy';

const C = ADMIN_COPY.logs;

interface Logs {
  jobs: Array<{ name: string; at: string; ms: number; ok: boolean; error: string | null }>;
  emails: Array<{ id: string; template: string | null; category: string; status: string; attempts: number; provider: string | null; last_error: string | null; created_at: string; sent_at: string | null }>;
  errors: Array<{ path: string; message: string; seen: number; last_at: string }>;
  checks: Array<{ at: string; ok: boolean; detail: string | null }>;
  bugs: Array<{ id: string; path: string; body: string; status: string; at: string; by: string | null }>;
}
// Logs: scheduled tasks, email sends, page errors, site checks and bug reports. Ids and counts only, no addresses.
export default async function LogsPage() {
  const me = await requireAdmin('/admin/logs');
  const l = await door<Logs>(me, 'admin_read', 'logs');
  return (
    <>
      <PageTitle title={C.title} sub={C.sub} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={C.emails}>{l.emails.length ? <ul className="divide-y divide-slate-100 text-sm">{l.emails.map((e) => <li key={e.id} className="py-2"><Pill value={e.status} /> {e.template ?? C.custom} · {e.category}{e.provider ? ` · ${e.provider}` : ''} · {when(e.sent_at ?? e.created_at)}{e.last_error ? <span className="block text-xs text-red-800">{e.last_error}</span> : null}</li>)}</ul> : <Empty>{C.emailsEmpty}</Empty>}</Card>
        <Card title={C.tasks}>{l.jobs.length ? <ul className="divide-y divide-slate-100 text-sm">{l.jobs.map((j, i) => <li key={i} className="py-2"><Pill value={j.ok ? 'sent' : 'failed'} /> {j.name} · {j.ms} ms · {when(j.at)}{j.error ? ` · ${j.error}` : ''}</li>)}</ul> : <Empty>{C.tasksEmpty}</Empty>}</Card>
        <Card title={C.checks}>{l.checks.length ? <ul className="divide-y divide-slate-100 text-sm">{l.checks.map((c, i) => <li key={i} className="py-2"><Pill value={c.ok ? 'sent' : 'failed'} /> {when(c.at)}{c.detail ? ` · ${c.detail}` : ''}</li>)}</ul> : <Empty>{C.checksEmpty}</Empty>}</Card>
        <Card title={C.errors}>{l.errors.length ? <ul className="divide-y divide-slate-100 text-sm">{l.errors.map((e, i) => <li key={i} className="py-2">{e.path} · {e.message} · {C.seen} {e.seen} · {when(e.last_at)}</li>)}</ul> : <Empty>{C.errorsEmpty}</Empty>}</Card>
        <Card title={C.bugs}>{l.bugs.length ? <ul className="divide-y divide-slate-100 text-sm">{l.bugs.map((b) => <li key={b.id} className="py-2"><Pill value={b.status} /> {b.path} · {b.by ?? C.staff} · {when(b.at)}<span className="block whitespace-pre-wrap">{b.body}</span></li>)}</ul> : <Empty>{C.bugsEmpty}</Empty>}</Card>
      </div>
    </>
  );
}
