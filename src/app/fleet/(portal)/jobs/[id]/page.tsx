import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { withSignedUrls } from '@/server/legacy-portal'
import FleetJobDetail from '@/components/fleet/job-detail'

export default async function FleetJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: fleet } = await supabase
    .from('cleanguys_fleets')
    .select('id')
    .eq('owner_email', user!.email!)
    .single()

  const [{ data: job }, { data: photos }, { data: messages }, { data: timeEntries }] = await Promise.all([
    supabase.from('cleanguys_jobs').select('*').eq('id', id).eq('fleet_id', fleet!.id).single(),
    supabase.from('cleanguys_job_photos').select('*').eq('job_id', id).order('uploaded_at'),
    supabase.from('cleanguys_messages').select('*').eq('job_id', id).order('created_at'),
    supabase.from('cleanguys_time_entries').select('*').eq('job_id', id).eq('fleet_id', fleet!.id).order('clock_in'),
  ])

  if (!job) notFound()

  return (
    <FleetJobDetail
      job={job}
      fleetId={fleet!.id}
      photos={await withSignedUrls(photos)}
      messages={messages ?? []}
      timeEntries={timeEntries ?? []}
      userEmail={user!.email!}
    />
  )
}
