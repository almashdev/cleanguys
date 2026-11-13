import { redirect } from 'next/navigation'
import FleetSidebar from '@/components/fleet/sidebar'
import { crewOf } from '@/server/legacy-portal'

export const dynamic = 'force-dynamic'
// The crew portal is for crew companies only. A signed-in client (or anyone with no crew record) is sent to the
// client account; before, any signed-in account could open these pages.
export default async function FleetLayout({ children }: { children: React.ReactNode }) {
  const crew = await crewOf()
  if (!crew) redirect('/account')
  return (
    <div className="flex min-h-screen bg-gray-50 pt-20">
      <FleetSidebar fleetName={crew.fleet.name} />
      <main className="flex-1 p-6 overflow-auto">{children}</main>
    </div>
  )
}
