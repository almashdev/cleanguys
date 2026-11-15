import { requireAdminApi } from '@/lib/admin-auth'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { door, showable } from '@/lib/db'
import { staff } from '@/server/session'

export async function GET() {
  const denied = await requireAdminApi()
  if (denied) return denied
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('cleanguys_invoices')
    .select('*, cleanguys_jobs(job_number, service_type)')
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: NextRequest) {
  const denied = await requireAdminApi()
  if (denied) return denied
  const s = await staff()
  const { job_id } = await request.json()
  // the one rule for an invoice: the balance of the job (quote, extra charges, less what was paid), emailed with its pay link
  try { return NextResponse.json(await door(s!, 'staff_do', 'invoice_make', { job_id })) }
  catch (e) { return NextResponse.json({ error: showable(e) }, { status: 400 }) }
}

export async function PATCH(request: NextRequest) {
  const denied = await requireAdminApi()
  if (denied) return denied
  const supabase = createServiceClient()
  const { id, status } = await request.json()
  // a payment is recorded in the ledger (with how it was paid, and a receipt to the client), never by a status flip
  if (status === 'paid') return NextResponse.json({ error: 'Record the payment on the job in the staff portal (Jobs, Record the payment), so it is in the ledger and the client gets a receipt.' }, { status: 400 })
  if (status !== 'void' && status !== 'sent') return NextResponse.json({ error: 'An invoice can be cancelled (void) or sent again.' }, { status: 400 })

  const { data, error } = await supabase
    .from('cleanguys_invoices')
    .update({ status })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
