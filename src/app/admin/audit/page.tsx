import Link from 'next/link';
import { Card, Empty, PageTitle, when } from '@/features/staff/ui';
import { Listed } from '@/features/staff/Listed';
import { door } from '@/lib/db';
import { requireAdmin } from '@/server/session';
import { ADMIN_COPY } from '@/features/admin/copy';

const C = ADMIN_COPY.audit;

interface Row { id: number; at: string; actor: string; action: string; subject: string | null }
interface Person { id: string; name: string; role: string; active: boolean; last_sign_in_at: string | null }
// The audit log: every staff action, sign-in and setting change, with a per-person view. It cannot be edited.
export default async function AuditPage({ searchParams }: { searchParams: Promise<{ actor?: string }> }) {
  const me = await requireAdmin('/admin/audit');
  const actor = /^[0-9a-f-]{36}$/.test((await searchParams).actor ?? '') ? (await searchParams).actor! : '';
  const [rows, people] = await Promise.all([door<Row[]>(me, 'admin_read', 'audit', { actor }), door<Person[]>(me, 'admin_read', 'staff')]);
  return (
    <>
      <PageTitle title={C.title} sub={C.sub} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={C.people}>
          <ul className="space-y-2 text-sm">
            <li><Link href="/admin/audit" className={`underline ${actor ? '' : 'font-bold'}`}>{C.everyone}</Link></li>
            {people.map((p) => <li key={p.id}><Link href={`/admin/audit?actor=${p.id}`} className={`underline ${actor === p.id ? 'font-bold' : ''}`}>{p.name}</Link> · {p.role}{p.active ? '' : ` · ${C.ended}`}{p.last_sign_in_at ? ` · ${C.lastSignIn} ${when(p.last_sign_in_at)}` : ''}</li>)}
          </ul>
        </Card>
        <div className="lg:col-span-2">
          <Card title={`${rows.length} ${C.latest}`}>
            {rows.length ? <Listed id="audit" order="newest" filters={['Who', 'Action']} by={rows.map((r) => ({ Who: r.actor, When: when(r.at), Action: r.action }))}><ul className="divide-y divide-slate-100 text-sm">{rows.map((r) => <li key={r.id} className="py-2"><span className="text-slate-700">{when(r.at)}</span> <span className="font-semibold">{r.actor}</span> {r.action.replace(/_/g, ' ')}{r.subject ? `: ${r.subject.replace(/_/g, ' ')}` : ''}</li>)}</ul></Listed> : <Empty>{C.empty}</Empty>}
          </Card>
        </div>
      </div>
    </>
  );
}
