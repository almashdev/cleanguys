import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'

export async function POST(request: NextRequest) {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  const { job_id, message } = await request.json()
  const supabase = auth.db

  const { data, error } = await supabase
    .from('cleanguys_messages')
    .insert({
      job_id,
      sender_type: 'admin',
      sender_email: auth.user.email!,
      message,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ message: data })
}
