import { requireAdminApi } from '@/lib/admin-auth'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdminApi()
  if (denied) return denied
  const { id } = await params
  const supabase = createServiceClient()
  const body = await request.json()

  const { data, error } = await supabase
    .from('cleanguys_jobs')
    .update({ ...body, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  // the client's emails for a status, crew or date change are queued by the database (0029 job notices)

  return NextResponse.json(data)
}

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdminApi()
  if (denied) return denied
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
