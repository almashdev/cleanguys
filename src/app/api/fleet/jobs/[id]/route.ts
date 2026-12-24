import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { crewOf, crewStep } from '@/server/legacy-portal'

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  // a crew company signed in with a confirmed email (security audit, checklist 4)
  const crew = await crewOf()
  if (!crew) return NextResponse.json({ error: 'This is for crews.' }, { status: 403 })
  const fleet = crew.fleet

  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: 'Job not found' }, { status: 404 })
  const { status, gps } = ((await request.json().catch(() => null)) ?? {}) as { status?: string; gps?: { lat?: number; lng?: number } | null }
  const serviceClient = createServiceClient()

  const { data: existing } = await serviceClient
    .from('cleanguys_jobs')
    .select('status')
    .eq('id', id)
    .eq('fleet_id', fleet.id)
    .single()

  if (!existing) return NextResponse.json({ error: 'Job not found' }, { status: 404 })

  const { data: photos } = await serviceClient.from('cleanguys_job_photos').select('photo_type').eq('job_id', id)
  const refusal = crewStep(existing.status, status, (photos ?? []).map((p: { photo_type: string }) => p.photo_type))
  if (refusal) return NextResponse.json({ error: refusal }, { status: 422 })

  // only from the status that was checked, so two taps never take the same step twice
  const { data: job, error } = await serviceClient
    .from('cleanguys_jobs')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('fleet_id', fleet.id)
    .eq('status', existing.status)
    .select('id, status')
    .maybeSingle()

  if (error) return NextResponse.json({ error: 'The job could not be saved. Try again.' }, { status: 500 })
  if (!job) return NextResponse.json({ error: 'This job changed a moment ago. Open it again.' }, { status: 409 })

  // Handle time tracking
  const at = typeof gps?.lat === 'number' && typeof gps.lng === 'number' ? { lat: gps.lat, lng: gps.lng } : null
  let timeEntry = null
  if (status === 'in_progress') {
    // Clock in
    const { data } = await serviceClient
      .from('cleanguys_time_entries')
      .insert({
        job_id: id,
        fleet_id: fleet.id,
        clock_in: new Date().toISOString(),
        gps_location_start: at,
      })
      .select()
      .single()
    timeEntry = data
  } else if (status === 'completed') {
    // Clock out on most recent open entry
    const { data: openEntry } = await serviceClient
      .from('cleanguys_time_entries')
      .select('id, clock_in')
      .eq('job_id', id)
      .eq('fleet_id', fleet.id)
      .is('clock_out', null)
      .order('clock_in', { ascending: false })
      .limit(1)
      .single()

    if (openEntry) {
      const clockOut = new Date()
      const clockIn = new Date(openEntry.clock_in)
      const durationMins = Math.round((clockOut.getTime() - clockIn.getTime()) / 60000)

      const { data } = await serviceClient
        .from('cleanguys_time_entries')
        .update({
          clock_out: clockOut.toISOString(),
          duration_mins: durationMins,
          gps_location_end: at,
        })
        .eq('id', openEntry.id)
        .select()
        .single()
      timeEntry = data
    }
  }

  // the client's on the way, started and done emails are queued by the database (0029 job notices)

  return NextResponse.json({ job, timeEntry })
}
