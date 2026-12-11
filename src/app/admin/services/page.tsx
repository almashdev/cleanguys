import AdminServicesList from '@/components/admin/services-list'
import { ADMIN_COPY } from '@/features/admin/copy'
import { adminServices } from '@/features/admin/legacy'

export default async function AdminServicesPage() {
  const services = await adminServices()
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{ADMIN_COPY.services.title}</h1>
      <AdminServicesList services={services} />
    </div>
  )
}
