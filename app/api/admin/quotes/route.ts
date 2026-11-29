import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { notifyEmail } from '@/lib/notify'

export async function GET() {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  const supabase = auth.db
  const { data, error } = await supabase
    .from('cleanguys_quotes')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  const supabase = auth.db
  const { id, quoted_amount_cad, valid_until, status } = await request.json()

  const { data, error } = await supabase
    .from('cleanguys_quotes')
    .update({ quoted_amount_cad, valid_until, status: status ?? 'sent' })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await notifyEmail('job_quoted', data.customer_email, {
    quoted_amount_cad,
    valid_until,
  })

  return NextResponse.json(data)
}
