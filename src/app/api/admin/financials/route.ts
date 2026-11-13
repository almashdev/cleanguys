import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET() {
  const cookieStore = await cookies()
  if (cookieStore.get('admin_auth')?.value !== '1') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = createServiceClient()

  const [
    { data: paidInvoices },
    { data: pendingInvoices },
    { data: jobs },
  ] = await Promise.all([
    supabase.from('cleanguys_invoices').select('amount_cad, paid_at').eq('status', 'paid'),
    supabase.from('cleanguys_invoices').select('amount_cad').in('status', ['pending', 'sent', 'overdue']),
    supabase.from('cleanguys_jobs').select('final_amount_cad, platform_fee_pct, fleet_payout_cad, fleet_id, service_type, cleanguys_fleets(name)').eq('status', 'paid'),
  ])

  const totalRevenue = (paidInvoices ?? []).reduce((s: number, i: { amount_cad: number }) => s + (i.amount_cad ?? 0), 0)
  const outstanding = (pendingInvoices ?? []).reduce((s: number, i: { amount_cad: number }) => s + (i.amount_cad ?? 0), 0)
  const platformFees = (jobs ?? []).reduce((s: number, j: { final_amount_cad: number; platform_fee_pct: number }) => {
    return s + ((j.final_amount_cad ?? 0) * (j.platform_fee_pct ?? 7) / 100)
  }, 0)
  const fleetPayouts = (jobs ?? []).reduce((s: number, j: { fleet_payout_cad: number }) => s + (j.fleet_payout_cad ?? 0), 0)

  return NextResponse.json({
    totalRevenue,
    outstanding,
    platformFees,
    fleetPayouts,
    paidInvoices: paidInvoices ?? [],
    jobs: jobs ?? [],
  })
}
