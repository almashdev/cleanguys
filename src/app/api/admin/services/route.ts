import { requireAdminApi } from '@/lib/admin-auth'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET() {
  const denied = await requireAdminApi()
  if (denied) return denied
  const supabase = createServiceClient()
  const { data, error } = await supabase.from('cleanguys_services').select('*').order('name')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: NextRequest) {
  const denied = await requireAdminApi()
  if (denied) return denied
  const supabase = createServiceClient()
  const body = await request.json()
  const { data, error } = await supabase.from('cleanguys_services').insert(body).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function PATCH(request: NextRequest) {
  const denied = await requireAdminApi()
  if (denied) return denied
  const supabase = createServiceClient()
  const { id, ...rest } = await request.json()
  const { data, error } = await supabase.from('cleanguys_services').update(rest).eq('id', id).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
