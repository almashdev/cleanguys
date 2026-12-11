import { requireAdminApi } from '@/lib/admin-auth'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { adminJobPatch } from '@/features/admin/legacy'

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdminApi()
  if (denied) return denied
  const { id } = await params
  const { data, error } = await adminJobPatch(id, await request.json())
  if (error) return NextResponse.json({ error }, { status: 500 })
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
