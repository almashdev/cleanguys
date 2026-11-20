import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { restoreStaff } from '@/server/actions/staff';
import { requireAdmin } from '@/server/session';

interface Row { id: string; name: string; role: string; owner: boolean; last_seen_at: string | null; suspended_at: string | null; reason: string | null; restore_requested_at: string | null; chats: string[] }

// Admin: who used the portal last, who is suspended for inactivity, and one button to restore.
export default async function StaffAccess() {
  const me = await requireAdmin('/admin/staff-access');
  const d = await door<{ days: number; rows: Row[] }>(me, 'admin_read', 'staff_access');
  const out = d.rows.filter((r) => r.suspended_at);
  return (
    <>
      <PageTitle title="Staff access" sub={`A staff account that is not used for ${d.days} days in a row is suspended (warned by email first). Admins are never suspended. Change the days in Settings, section staff.`} />
      <div className="space-y-6">
        <Card title={`Suspended (${out.length})`}>
          {out.length === 0 ? <Empty>Nobody is suspended.</Empty> : <ul className="divide-y divide-slate-100 text-sm" data-testid="suspended">{out.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 py-3"><span className="font-semibold">{r.name}</span><Pill value={r.role} /><span className="text-slate-700">{r.reason} · since {when(r.suspended_at)}{r.restore_requested_at ? ` · asked for access back ${when(r.restore_requested_at)}` : ''}</span>
              <ActionForm action={restoreStaff} label="Restore access" hidden={{ staff_id: r.id }} /></li>))}</ul>}
        </Card>
        <Card title="Everyone">
          <ul className="divide-y divide-slate-100 text-sm">{d.rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 py-2"><span className="font-semibold">{r.name}</span><Pill value={r.owner ? 'admin' : r.role} />
              <span className="text-slate-700">{r.last_seen_at ? `last used ${when(r.last_seen_at)}` : 'never signed in'}{r.chats.length ? ` · work chats: ${r.chats.join(', ')}` : ' · work chats not confirmed'}</span></li>))}</ul>
        </Card>
      </div>
    </>
  );
}
