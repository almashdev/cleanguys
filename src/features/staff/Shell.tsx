import { Suspense } from 'react';
import { PageSeen } from '@almash/kit/alerts/seen';
import type { SavedSorts } from '@almash/kit/list';
import { SortPrefs } from '@almash/kit/list/tools';
import '@almash/kit/list/list.css';
import { seeAlerts } from '@/server/actions/alert-seen';
import type { Staff } from '@/server/session';
import { VoiceEnhancer } from '@almash/kit/dictation/enhancer';
import { StaffHelp } from '@/features/guide-me/Help';
import { PortalFrame } from '@/features/portal/PortalFrame';
import { SignOutForm, Tray } from '@/features/uploads/Tray';
import { WhatsNew } from '@/features/whats-new/WhatsNew';
import { STAFF_TABS, staffMenu } from './menu';

// The one frame for the staff portal and the Admin pages: the same menu for everyone, with the entries a role may use.
export function StaffShell({ me, name, unread, waiting, sorts, children }: { me: Staff; name: string; unread: number; /** people who wait in the inbox */ waiting: number; sorts: SavedSorts; children: React.ReactNode }) {
  return (
    <PortalFrame portal="Staff portal" home="/staff" who={`${name} · ${me.role}`} tabs={STAFF_TABS[me.role] ?? ['/staff', '/staff/todos']}
      groups={staffMenu(me.role).map((g) => ({ title: g.title, items: g.items.map((i) => ({ href: i.href, label: i.label, count: i.href === '/staff/alerts' ? unread : i.href === '/staff/inbox' ? waiting : undefined })) }))}
      tools={<><WhatsNew me={me} /><StaffHelp role={me.role} /></>}
      signOut={<SignOutForm side="staff" action="/sso/logout"><button type="submit" className="min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-100">Sign out</button></SignOutForm>}
      notice={me.grace ? <p role="status" className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">The sign-in service is not answering. You can keep working for now; money actions wait until it is back.</p> : null}>
      <SortPrefs saved={sorts}>{children}</SortPrefs>
      <Tray side="staff" user={me.id} />
      <Suspense fallback={null}><PageSeen seen={seeAlerts} unread={unread} /></Suspense>
      <VoiceEnhancer buttonClass="min-h-9 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800" />
    </PortalFrame>
  );
}
