import { dateTo } from '@/lib/clock'
import { createServiceClient } from '@/lib/supabase/server'

export default async function AdminFinancialsPage() {
  const supabase = createServiceClient()

  const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()

  const [
    { data: paidInvoices },
    { data: pendingInvoices },
    { data: jobsThisMonth },
  ] = await Promise.all([
    supabase.from('cleanguys_invoices').select('amount_cad, paid_at').eq('status', 'paid'),
    supabase.from('cleanguys_invoices').select('amount_cad').in('status', ['pending', 'sent', 'overdue']),
    supabase.from('cleanguys_jobs')
      .select('final_amount_cad, platform_fee_pct, fleet_payout_cad, service_type')
      .eq('status', 'paid')
      .gte('updated_at', firstOfMonth),
  ])

  const totalRevenue = (paidInvoices ?? []).reduce((s: number, i: { amount_cad: number }) => s + (i.amount_cad ?? 0), 0)
  const outstanding = (pendingInvoices ?? []).reduce((s: number, i: { amount_cad: number }) => s + (i.amount_cad ?? 0), 0)
  const platformFees = (jobsThisMonth ?? []).reduce((s: number, j: { final_amount_cad: number; platform_fee_pct: number }) => {
    return s + ((j.final_amount_cad ?? 0) * (j.platform_fee_pct ?? 7) / 100)
  }, 0)
  const fleetPayouts = (jobsThisMonth ?? []).reduce((s: number, j: { fleet_payout_cad: number }) => s + (j.fleet_payout_cad ?? 0), 0)

  const stats = [
    { label: 'Total Revenue (All Time)', value: `$${totalRevenue.toFixed(2)}` },
    { label: 'Outstanding', value: `$${outstanding.toFixed(2)}` },
    { label: 'Platform Fees (This Month)', value: `$${platformFees.toFixed(2)}` },
    { label: 'Fleet Payouts (This Month)', value: `$${fleetPayouts.toFixed(2)}` },
  ]

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Financials</h1>

      <div className="grid grid-cols-2 max-[22.5rem]:grid-cols-1 lg:grid-cols-4 gap-4">
        {stats.map(s => (
          <div key={s.label} className="bg-white rounded-xl border p-4">
            <p className="text-xs text-gray-500 mb-1">{s.label}</p>
            <p className="text-2xl font-bold">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border p-4">
        <h2 className="font-medium text-sm mb-3">Recent Payments</h2>
        <div className="space-y-2">
          {(paidInvoices ?? []).slice(-20).reverse().map((inv: { amount_cad: number; paid_at: string | null }, i: number) => (
            <div key={i} className="flex items-center justify-between text-sm py-1 border-b last:border-0">
              <span className="text-gray-600">{inv.paid_at ? dateTo(inv.paid_at) : 'Not set'}</span>
              <span className="font-medium">${inv.amount_cad?.toFixed(2)}</span>
            </div>
          ))}
          {!paidInvoices?.length && <p className="text-sm text-gray-500">No payments yet</p>}
        </div>
      </div>
    </div>
  )
}
