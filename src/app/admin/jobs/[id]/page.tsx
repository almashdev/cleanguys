import { notFound } from 'next/navigation'
import { adminJob } from '@/features/admin/legacy'
import AdminJobDetail from '@/components/admin/job-detail'

export default async function AdminJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const d = await adminJob(id)
  if (!d) notFound()
  return <AdminJobDetail job={d.job} fleets={d.fleets} photos={d.photos} messages={d.messages} timeEntries={d.timeEntries} items={d.items} />
}
