import { requireAdminApi } from '@/lib/admin-auth'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'

export async function GET() {
  const denied = await requireAdminApi()
  if (denied) return denied
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('cleanguys_fleets')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function PATCH(request: NextRequest) {
  const denied = await requireAdminApi()
  if (denied) return denied
  const supabase = createServiceClient()
  const { id, status, platform_fee_pct, ...rest } = await request.json()

  const { data: existing } = await supabase
    .from('cleanguys_fleets')
    .select('status, owner_email, name')
    .eq('id', id)
    .single()

  const { data, error } = await supabase
    .from('cleanguys_fleets')
    .update({ status, platform_fee_pct, ...rest })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (existing && status === 'active' && existing.status !== 'active') {
    await notifyEmail('fleet_approved', existing.owner_email, { name: existing.name })
  }

  return NextResponse.json(data)
}
