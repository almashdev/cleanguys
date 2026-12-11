import { requireAdminApi } from '@/lib/admin-auth'
import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET() {
  const denied = await requireAdminApi()
  if (denied) return denied
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('cleanguys_jobs')
    .select('*, cleanguys_fleets(name)')
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
