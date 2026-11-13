import { createServiceClient } from '@/lib/supabase/server'
import AdminServicesList from '@/components/admin/services-list'

export default async function AdminServicesPage() {
  const supabase = createServiceClient()
  const { data: services } = await supabase
    .from('cleanguys_services')
    .select('*')
    .order('name')

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Services Catalog</h1>
      <AdminServicesList services={services ?? []} />
    </div>
  )
}
