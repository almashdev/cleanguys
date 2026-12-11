import AdminFleetsList from '@/components/admin/fleets-list'
import { ADMIN_COPY } from '@/features/admin/copy'
import { adminFleets } from '@/features/admin/legacy'

export default async function AdminFleetsPage() {
  const { fleets, applications } = await adminFleets()
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">{ADMIN_COPY.fleets.title}</h1>
      <AdminFleetsList fleets={fleets} applications={applications} />
    </div>
  )
}
