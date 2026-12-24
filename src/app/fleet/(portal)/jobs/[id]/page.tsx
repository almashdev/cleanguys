import { createServiceClient } from '@/lib/supabase/server'
import { notFound, redirect } from 'next/navigation'
import { CREW_JOB_COLUMNS, crewOf, withSignedUrls } from '@/server/legacy-portal'
import FleetJobDetail from '@/components/fleet/job-detail'

export default async function FleetJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const crew = await crewOf()
  if (!crew) redirect('/account')
  const supabase = createServiceClient()
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()

  // the job first: its photos and messages are read only once it is known to be this crew's
  const { data: job } = await supabase.from('cleanguys_jobs').select(CREW_JOB_COLUMNS).eq('id', id).eq('fleet_id', crew.fleet.id).maybeSingle()
  if (!job) notFound()
  const [{ data: photos }, { data: messages }, { data: timeEntries }] = await Promise.all([
    supabase.from('cleanguys_job_photos').select('id, url, storage_key, photo_type, uploaded_at').eq('job_id', id).order('uploaded_at'),
    supabase.from('cleanguys_messages').select('id, sender_type, message, created_at').eq('job_id', id).order('created_at'),
    supabase.from('cleanguys_time_entries').select('id, clock_in, clock_out, duration_mins').eq('job_id', id).eq('fleet_id', crew.fleet.id).order('clock_in'),
  ])

  return (
    <FleetJobDetail
      job={job}
      photos={await withSignedUrls(photos)}
      messages={messages ?? []}
      timeEntries={timeEntries ?? []}
    />
  )
}
