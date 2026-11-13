import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  const cookieStore = await cookies()
  if (cookieStore.get('admin_auth')?.value !== '1') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { job_id, message } = await request.json()
  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from('cleanguys_messages')
    .insert({
      job_id,
      sender_type: 'admin',
      sender_email: process.env.ADMIN_EMAIL!,
      message,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ message: data })
}
