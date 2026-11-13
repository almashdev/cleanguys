import { requireAdminApi } from '@/lib/admin-auth'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  const denied = await requireAdminApi()
  if (denied) return denied
  const { job_id, message } = await request.json()
  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from('cleanguys_messages')
    .insert({
      job_id,
      sender_type: 'admin',
      sender_email: 'staff',
      message,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ message: data })
}
