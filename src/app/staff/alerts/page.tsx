import { ActionForm } from '@/features/staff/ActionForm';
import { Card, PageTitle } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { readAlerts, setNoticePref } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';
import { groupPerson } from '@almash/kit/alerts';
import { AlertList } from '@almash/kit/alerts/list';
import { OpenedSeen } from '@almash/kit/alerts/seen';
import { seeAlerts } from '@/server/actions/alert-seen';
import '@almash/kit/alerts/alert-list.css';
import { COPY } from '@/features/staff-ops/copy';

interface Pref { code: string; label: string; trigger: string; locked: boolean; email: boolean }
interface Alerts { unread: number; rows: Array<{ id: string; tier: string; title: string; body: string | null; url: string; created_at: string; read_at: string | null }> }
export default async function AlertsPage() {
  const me = await requireStaff('/staff/alerts');
  const [a, prefs] = await Promise.all([door<Alerts>(me, 'staff_read', 'alerts'), door<Pref[]>(me, 'staff_read', 'notice_prefs').catch(() => [] as Pref[])]);
  return (
    <>
      <PageTitle title={COPY.alerts.title} sub={COPY.alerts.sub} />
      <Card title={`${a.unread} unread`} action={a.unread ? <ActionForm action={readAlerts} label="Mark all as read" tone="quiet" /> : undefined}>
        <OpenedSeen cards={groupPerson(a.rows).map((g) => g.lines.map((l) => l.id))} seen={seeAlerts}><AlertList items={a.rows} empty={COPY.alerts.empty} /></OpenedSeen>
      </Card>
      <div className="mt-6"><Card title="Your notification preferences">
        <p className="mb-3 text-sm text-slate-700">{COPY.alerts.prefs}</p>
        <ul className="divide-y divide-slate-100" data-testid="notice-prefs">{prefs.map((p) => (
          <li key={p.code} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span className="min-w-56 flex-1"><span className="font-semibold">{p.label}</span><span className="block text-slate-700">{p.trigger}</span></span>
            {p.locked ? <span className="text-slate-700">Email always on</span> : <ActionForm action={setNoticePref} label={p.email ? `Turn the email off: ${p.label}` : `Turn the email on: ${p.label}`} tone="quiet" hidden={{ code: p.code, email: p.email ? 'off' : 'on' }} />}</li>))}</ul>
      </Card></div>
    </>
  );
}
