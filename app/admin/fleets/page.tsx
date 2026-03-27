import { createServiceClient } from '@/lib/supabase/server'
import AdminFleetsList from '@/components/admin/fleets-list'

export default async function AdminFleetsPage() {
  const supabase = createServiceClient()
  const [{ data: fleets }, { data: applications }] = await Promise.all([
    supabase.from('cleanguys_fleets').select('*').order('created_at', { ascending: false }),
    supabase.from('cleanguys_fleet_applications').select('*').eq('status', 'pending').order('created_at'),
  ])

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Fleets</h1>
      <AdminFleetsList fleets={fleets ?? []} applications={applications ?? []} />
    </div>
  )
}
