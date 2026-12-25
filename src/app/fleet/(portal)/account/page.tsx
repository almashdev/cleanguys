import { redirect } from 'next/navigation'
import { createServiceClient } from '@/lib/supabase/server'
import { crewOf, signedUrl } from '@/server/legacy-portal'
import FleetAccountForm from '@/components/fleet/account-form'

export default async function FleetAccountPage() {
  const crew = await crewOf()
  if (!crew) redirect('/account')
  const supabase = createServiceClient()

  const { data: fleet } = await supabase
    .from('cleanguys_fleets')
    .select('name, phone, services, service_areas, owner_email, plan, logo_key, logo_url')
    .eq('id', crew.fleet.id)
    .single()

  return (
    <div className="space-y-6 max-w-xl">
      <h1 className="text-xl font-semibold">Account</h1>
      <FleetAccountForm fleet={fleet ? { ...fleet, logo_url: (await signedUrl(fleet.logo_key)) ?? fleet.logo_url } : fleet} />
    </div>
  )
}
