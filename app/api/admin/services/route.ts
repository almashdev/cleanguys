import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'

export async function GET() {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  const supabase = auth.db
  const { data, error } = await supabase.from('cleanguys_services').select('*').order('name')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  const supabase = auth.db
  const body = await request.json()
  const { data, error } = await supabase.from('cleanguys_services').insert(body).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  const supabase = auth.db
  const { id, ...rest } = await request.json()
  const { data, error } = await supabase.from('cleanguys_services').update(rest).eq('id', id).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
