import { requireAdminApi } from '@/lib/admin-auth'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { adminFleetPatch } from '@/features/admin/legacy'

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
  const { id, status, platform_fee_pct, ...rest } = await request.json()
  const { data, error } = await adminFleetPatch(id, { status, platform_fee_pct, ...rest })
  if (error) return NextResponse.json({ error }, { status: 500 })
  return NextResponse.json(data)
}
