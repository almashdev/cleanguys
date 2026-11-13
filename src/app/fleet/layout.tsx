import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import FleetSidebar from '@/components/fleet/sidebar'

export default async function FleetLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/fleet/login')

  const { data: fleet } = await supabase
    .from('cleanguys_fleets')
    .select('id, name, status')
    .eq('owner_email', user.email!)
    .single()

  return (
    <div className="flex min-h-screen bg-gray-50">
      <FleetSidebar fleetName={fleet?.name ?? 'Fleet'} />
      <main className="flex-1 p-6 overflow-auto">{children}</main>
    </div>
  )
}
