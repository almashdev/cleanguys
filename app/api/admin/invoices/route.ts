import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'

export async function GET() {
  const cookieStore = await cookies()
  if (cookieStore.get('admin_auth')?.value !== '1') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('cleanguys_invoices')
    .select('*, cleanguys_jobs(job_number, service_type)')
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: NextRequest) {
  const cookieStore = await cookies()
  if (cookieStore.get('admin_auth')?.value !== '1') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = createServiceClient()
  const { job_id } = await request.json()

  const { data: job } = await supabase
    .from('cleanguys_jobs')
    .select('customer_email, final_amount_cad, quoted_amount_cad, job_number')
    .eq('id', job_id)
    .single()

  if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 })

  const amount = job.final_amount_cad ?? job.quoted_amount_cad
  if (!amount) return NextResponse.json({ error: 'No amount set on job' }, { status: 400 })

  const dueDate = new Date()
  dueDate.setDate(dueDate.getDate() + 14)

  const { data: invoice, error } = await supabase
    .from('cleanguys_invoices')
    .insert({
      job_id,
      customer_email: job.customer_email,
      amount_cad: amount,
      status: 'sent',
      due_date: dueDate.toISOString().split('T')[0],
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase
    .from('cleanguys_jobs')
    .update({ status: 'invoiced', updated_at: new Date().toISOString() })
    .eq('id', job_id)

  await notifyEmail('job_invoiced', job.customer_email, {
    job_number: job.job_number,
    amount_cad: amount,
    due_date: dueDate.toISOString().split('T')[0],
  })

  return NextResponse.json(invoice)
}

export async function PATCH(request: NextRequest) {
  const cookieStore = await cookies()
  if (cookieStore.get('admin_auth')?.value !== '1') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = createServiceClient()
  const { id, status } = await request.json()

  const { data, error } = await supabase
    .from('cleanguys_invoices')
    .update({ status, paid_at: status === 'paid' ? new Date().toISOString() : null })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
