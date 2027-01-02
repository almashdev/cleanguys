import { signOutSub } from '@/server/actions/sub';
import { SignOutForm, Tray } from '@/features/uploads/Tray';
import { PortalFrame } from '@/features/portal/PortalFrame';

// The frame of the subcontractor portal: the company's name, the menu, sign out. Big tap targets for a phone on site.
const MENU: Array<[string, string]> = [['/subcontractor', 'Home'], ['/subcontractor/jobs', 'Jobs'], ['/subcontractor/calendar', 'Calendar'], ['/subcontractor/earnings', 'Earnings'], ['/subcontractor/statements', 'Statements'], ['/subcontractor/onboarding', 'Account'], ['/subcontractor/site', 'My site'], ['/subcontractor/guide', 'Guide']];
export function SubShell({ id, name, unread, children }: { id: string; name: string; unread: number; children: React.ReactNode }) {
  return (
    <PortalFrame portal="Crew portal" home="/subcontractor" who={name} width="narrow" tabs={['/subcontractor', '/subcontractor/jobs', '/subcontractor/calendar', '/subcontractor/earnings']}
      groups={[{ title: 'Pages', items: MENU.map(([href, label]) => ({ href, label, count: href === '/subcontractor' ? unread : undefined })) }]}
      signOut={<SignOutForm side="crew" action={signOutSub}><button type="submit" className="min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-100">Sign out</button></SignOutForm>}>
      {children}
      <Tray side="crew" user={id} />
    </PortalFrame>
  );
}
