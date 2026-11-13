import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const serviceClient = createServiceClient()

  // Upsert customer record
  const { data: customer } = await serviceClient
    .from('cleanguys_customers')
    .upsert({ email: user.email!, auth_user_id: user.id }, { onConflict: 'email' })
    .select()
    .single()

  const { data: quote, error } = await serviceClient
    .from('cleanguys_quotes')
    .insert({
      customer_email: user.email!,
      customer_name: customer?.name ?? null,
      service_type: body.service_type,
      service_address: body.service_address,
      preferred_date: body.preferred_date ?? null,
      notes: body.notes ?? null,
      status: 'pending',
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await notifyEmail('job_request_received', user.email!, {
    service_type: body.service_type,
    preferred_date: body.preferred_date,
  })

  return NextResponse.json(quote)
}
