import { redirect } from 'next/navigation'
import { PortalFrame } from '@/features/portal/PortalFrame'
import { SignOutButton } from '@/features/portal/SignOutButton'
import { Tray } from '@/features/uploads/Tray'
import { LookBanner } from '@/features/view-as/Banner'
import { crewOf } from '@/server/legacy-portal'
import { viewNow } from '@/server/view-as'

export const dynamic = 'force-dynamic'
const MENU = [['/fleet', 'Home'], ['/fleet/jobs', 'Jobs'], ['/fleet/earnings', 'Earnings'], ['/fleet/account', 'Account']] as const
// The crew portal is for crew companies only. A signed-in client (or anyone with no crew record) is sent to the
// client account; before, any signed-in account could open these pages.
export default async function FleetLayout({ children }: { children: React.ReactNode }) {
  const look = await viewNow()
  if (look === 'ended') redirect('/staff/view-as')
  const crew = await crewOf()
  if (!crew) redirect('/account')
  return (
    <PortalFrame portal="Crew portal" home="/fleet" who={crew.fleet.name} notice={<LookBanner />} tabs={MENU.map(([href]) => href)} groups={[{ title: 'Pages', items: MENU.map(([href, label]) => ({ href, label })) }]}
      signOut={look ? null : <SignOutButton to="/fleet/login" side="fleet" />}>{children}{look ? null : <Tray side="fleet" user={crew.fleet.id} />}</PortalFrame>
  )
}
