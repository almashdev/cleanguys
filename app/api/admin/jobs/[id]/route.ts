import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const cookieStore = await cookies()
  if (cookieStore.get('admin_auth')?.value !== '1') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params
  const supabase = createServiceClient()
  const body = await request.json()

  const { data: existing } = await supabase
    .from('cleanguys_jobs')
    .select('status, customer_email, fleet_id, job_number')
    .eq('id', id)
    .single()

  const { data, error } = await supabase
    .from('cleanguys_jobs')
    .update({ ...body, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Email notifications on status or fleet changes
  if (existing && body.status && body.status !== existing.status) {
    if (body.status === 'completed') {
      await notifyEmail('job_completed', existing.customer_email, { job_number: existing.job_number })
    }
  }
  if (existing && body.fleet_id && body.fleet_id !== existing.fleet_id) {
    await notifyEmail('job_assigned', existing.customer_email, { job_number: existing.job_number })
  }

  return NextResponse.json(data)
}

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const cookieStore = await cookies()
  if (cookieStore.get('admin_auth')?.value !== '1') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('cleanguys_jobs')
    .select('*, cleanguys_fleets(name, owner_email)')
    .eq('id', id)
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
