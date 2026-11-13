import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, when } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { readAlerts } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';

interface Alerts { unread: number; rows: Array<{ id: string; tier: string; title: string; url: string; created_at: string; read_at: string | null }> }
export default async function AlertsPage() {
  const me = await requireStaff('/staff/alerts');
  const a = await door<Alerts>(me, 'staff_read', 'alerts');
  return (
    <>
      <PageTitle title="Alerts" sub="New requests, waiting leads and hot visitors." />
      <Card title={`${a.unread} unread`} action={a.unread ? <ActionForm action={readAlerts} label="Mark all as read" tone="quiet" /> : undefined}>
        {a.rows.length === 0 ? <Empty>No alerts yet. You are told here the moment a request arrives.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {a.rows.map((r) => <li key={r.id} className="py-3 text-sm"><Link href={r.url} className={`underline ${r.read_at ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>{r.title}</Link><span className="block text-xs text-slate-700">{when(r.created_at)}{r.tier === 'urgent' ? ' · urgent' : ''}</span></li>)}
          </ul>
        )}
      </Card>
    </>
  );
}
