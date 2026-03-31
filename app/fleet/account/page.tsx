import { createClient } from '@/lib/supabase/server'
import FleetAccountForm from '@/components/fleet/account-form'

export default async function FleetAccountPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: fleet } = await supabase
    .from('cleanguys_fleets')
    .select('*')
    .eq('owner_email', user!.email!)
    .single()

  return (
    <div className="space-y-6 max-w-xl">
      <h1 className="text-xl font-semibold">Account</h1>
      <FleetAccountForm fleet={fleet} />
    </div>
  )
}
