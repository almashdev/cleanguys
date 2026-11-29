import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'

export async function GET() {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  const supabase = auth.db
  const { data, error } = await supabase
    .from('cleanguys_customers')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
