import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, when } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { readAlerts, setNoticePref } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';

interface Pref { code: string; label: string; trigger: string; locked: boolean; email: boolean }
interface Alerts { unread: number; rows: Array<{ id: string; tier: string; title: string; url: string; created_at: string; read_at: string | null }> }
export default async function AlertsPage() {
  const me = await requireStaff('/staff/alerts');
  const [a, prefs] = await Promise.all([door<Alerts>(me, 'staff_read', 'alerts'), door<Pref[]>(me, 'staff_read', 'notice_prefs').catch(() => [] as Pref[])]);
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
      <div className="mt-6"><Card title="Your notification preferences">
        <p className="mb-3 text-sm text-slate-700">Every notice shows here in the portal. Choose which ones also come by email. Notices about money, security and access always come.</p>
        <ul className="divide-y divide-slate-100" data-testid="notice-prefs">{prefs.map((p) => (
          <li key={p.code} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span className="min-w-0 flex-1"><span className="font-semibold">{p.label}</span><span className="block text-slate-700">{p.trigger}</span></span>
            {p.locked ? <span className="text-slate-700">Email always on</span> : <ActionForm action={setNoticePref} label={p.email ? `Turn the email off: ${p.label}` : `Turn the email on: ${p.label}`} tone="quiet" hidden={{ code: p.code, email: p.email ? 'off' : 'on' }} />}</li>))}</ul>
      </Card></div>
    </>
  );
}
