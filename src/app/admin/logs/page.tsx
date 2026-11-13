import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { requireAdmin } from '@/server/session';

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
      <PageTitle title="Logs" sub="What the site did by itself, newest first." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Emails">{l.emails.length ? <ul className="divide-y divide-slate-100 text-sm">{l.emails.map((e) => <li key={e.id} className="py-2"><Pill value={e.status} /> {e.template ?? 'custom'} · {e.category}{e.provider ? ` · ${e.provider}` : ''} · {when(e.sent_at ?? e.created_at)}{e.last_error ? <span className="block text-xs text-red-800">{e.last_error}</span> : null}</li>)}</ul> : <Empty>No email has been queued yet.</Empty>}</Card>
        <Card title="Scheduled tasks">{l.jobs.length ? <ul className="divide-y divide-slate-100 text-sm">{l.jobs.map((j, i) => <li key={i} className="py-2"><Pill value={j.ok ? 'sent' : 'failed'} /> {j.name} · {j.ms} ms · {when(j.at)}{j.error ? ` · ${j.error}` : ''}</li>)}</ul> : <Empty>No task has run yet. The server calls the tick every minute.</Empty>}</Card>
        <Card title="Site checks">{l.checks.length ? <ul className="divide-y divide-slate-100 text-sm">{l.checks.map((c, i) => <li key={i} className="py-2"><Pill value={c.ok ? 'sent' : 'failed'} /> {when(c.at)}{c.detail ? ` · ${c.detail}` : ''}</li>)}</ul> : <Empty>No check has run yet.</Empty>}</Card>
        <Card title="Page errors">{l.errors.length ? <ul className="divide-y divide-slate-100 text-sm">{l.errors.map((e, i) => <li key={i} className="py-2">{e.path} · {e.message} · seen {e.seen} · {when(e.last_at)}</li>)}</ul> : <Empty>No page error has been reported.</Empty>}</Card>
        <Card title="Bug reports">{l.bugs.length ? <ul className="divide-y divide-slate-100 text-sm">{l.bugs.map((b) => <li key={b.id} className="py-2"><Pill value={b.status} /> {b.path} · {b.by ?? 'Staff'} · {when(b.at)}<span className="block whitespace-pre-wrap">{b.body}</span></li>)}</ul> : <Empty>No bug has been reported.</Empty>}</Card>
      </div>
    </>
  );
}
