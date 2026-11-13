import { createServiceClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { withSignedUrls } from '@/server/legacy-portal'
import AdminJobDetail from '@/components/admin/job-detail'

export default async function AdminJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()

  const [
    { data: job },
    { data: fleets },
    { data: photos },
    { data: messages },
    { data: timeEntries },
    { data: items },
  ] = await Promise.all([
    supabase.from('cleanguys_jobs').select('*, cleanguys_fleets(name, owner_email)').eq('id', id).single(),
    supabase.from('cleanguys_fleets').select('id, name').eq('status', 'active'),
    supabase.from('cleanguys_job_photos').select('*').eq('job_id', id).order('uploaded_at'),
    supabase.from('cleanguys_messages').select('*').eq('job_id', id).order('created_at'),
    supabase.from('cleanguys_time_entries').select('*').eq('job_id', id).order('clock_in'),
    supabase.from('cleanguys_job_items').select('*').eq('job_id', id),
  ])

  if (!job) notFound()

  return (
    <AdminJobDetail
      job={job}
      fleets={fleets ?? []}
      photos={await withSignedUrls(photos)}
      messages={messages ?? []}
      timeEntries={timeEntries ?? []}
      items={items ?? []}
    />
  )
}
