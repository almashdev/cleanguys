import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { Listed } from '@/features/staff/Listed';
import { door } from '@/lib/db';
import { restoreStaff } from '@/server/actions/staff';
import { requireAdmin } from '@/server/session';
import { ADMIN_COPY, staffAccessSub } from '@/features/admin/copy';

const C = ADMIN_COPY.staffAccess;

interface Row { id: string; name: string; role: string; owner: boolean; last_seen_at: string | null; suspended_at: string | null; reason: string | null; restore_requested_at: string | null; chats: string[] }

// Admin: who used the portal last, who is suspended for inactivity, and one button to restore.
export default async function StaffAccess() {
  const me = await requireAdmin('/admin/staff-access');
  const d = await door<{ days: number; rows: Row[] }>(me, 'admin_read', 'staff_access');
  const out = d.rows.filter((r) => r.suspended_at);
  return (
    <>
      <PageTitle title={C.title} sub={staffAccessSub(d.days)} />
      <div className="space-y-6">
        <Card title={`${C.suspended} (${out.length})`}>
          {out.length === 0 ? <Empty>{C.empty}</Empty> : <Listed id="suspended-staff" filters={['Role']} by={out.map((r) => ({ Name: r.name, Since: when(r.suspended_at), Role: r.role }))}><ul className="divide-y divide-slate-100 text-sm" data-testid="suspended">{out.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 py-3"><span className="font-semibold">{r.name}</span><Pill value={r.role} /><span className="text-slate-700">{r.reason} · {C.since} {when(r.suspended_at)}{r.restore_requested_at ? ` · ${C.asked} ${when(r.restore_requested_at)}` : ''}</span>
              <ActionForm action={restoreStaff} label={C.restore} hidden={{ staff_id: r.id }} /></li>))}</ul></Listed>}
        </Card>
        <Card title={C.everyone}>
          <Listed id="staff-access" filters={['Role']} by={d.rows.map((r) => ({ Name: r.name, 'Last active': when(r.last_seen_at), Role: r.owner ? 'admin' : r.role }))}><ul className="divide-y divide-slate-100 text-sm">{d.rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 py-2"><span className="font-semibold">{r.name}</span><Pill value={r.owner ? 'admin' : r.role} />
              <span className="text-slate-700">{r.last_seen_at ? `${C.lastUsed} ${when(r.last_seen_at)}` : C.never}{r.chats.length ? ` · ${C.chats}: ${r.chats.join(', ')}` : ` · ${C.chatsNone}`}</span></li>))}</ul></Listed>
        </Card>
      </div>
    </>
  );
}
