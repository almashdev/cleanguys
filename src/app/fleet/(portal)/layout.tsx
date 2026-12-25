import { redirect } from 'next/navigation'
import { PortalFrame } from '@/features/portal/PortalFrame'
import { SignOutButton } from '@/features/portal/SignOutButton'
import { Tray } from '@/features/uploads/Tray'
import { crewOf } from '@/server/legacy-portal'

export const dynamic = 'force-dynamic'
const MENU = [['/fleet', 'Home'], ['/fleet/jobs', 'Jobs'], ['/fleet/earnings', 'Earnings'], ['/fleet/account', 'Account']] as const
// The crew portal is for crew companies only. A signed-in client (or anyone with no crew record) is sent to the
// client account; before, any signed-in account could open these pages.
export default async function FleetLayout({ children }: { children: React.ReactNode }) {
  const crew = await crewOf()
  if (!crew) redirect('/account')
  return (
    <PortalFrame portal="Crew portal" home="/fleet" who={crew.fleet.name} tabs={MENU.map(([href]) => href)} groups={[{ title: 'Pages', items: MENU.map(([href, label]) => ({ href, label })) }]}
      signOut={<SignOutButton to="/fleet/login" side="fleet" />}>{children}<Tray side="fleet" user={crew.fleet.id} /></PortalFrame>
  )
}
