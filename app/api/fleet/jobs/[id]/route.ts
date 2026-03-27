import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: fleet } = await supabase
    .from('cleanguys_fleets')
    .select('id')
    .eq('owner_email', user.email!)
    .single()

  if (!fleet) return NextResponse.json({ error: 'No fleet found' }, { status: 403 })

  const { status, gps } = await request.json()
  const serviceClient = createServiceClient()

  const { data: existing } = await serviceClient
    .from('cleanguys_jobs')
    .select('status, customer_email, job_number')
    .eq('id', id)
    .eq('fleet_id', fleet.id)
    .single()

  if (!existing) return NextResponse.json({ error: 'Job not found' }, { status: 404 })

  const { data: job, error } = await serviceClient
    .from('cleanguys_jobs')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Handle time tracking
  let timeEntry = null
  if (status === 'in_progress') {
    // Clock in
    const { data } = await serviceClient
      .from('cleanguys_time_entries')
      .insert({
        job_id: id,
        fleet_id: fleet.id,
        clock_in: new Date().toISOString(),
        gps_location_start: gps ?? null,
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
          gps_location_end: gps ?? null,
        })
        .eq('id', openEntry.id)
        .select()
        .single()
      timeEntry = data
    }
  }

  // Email notifications
  if (status === 'en_route') {
    await notifyEmail('job_en_route', existing.customer_email, { job_number: existing.job_number })
  } else if (status === 'in_progress') {
    await notifyEmail('job_started', existing.customer_email, { job_number: existing.job_number })
  } else if (status === 'completed') {
    await notifyEmail('job_completed', existing.customer_email, { job_number: existing.job_number })
  }

  return NextResponse.json({ job, timeEntry })
}
