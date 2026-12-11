import { dateTo } from '@/lib/clock'
import { ADMIN_COPY } from '@/features/admin/copy'
import { adminFinancials } from '@/features/admin/legacy'

const C = ADMIN_COPY.financials

export default async function AdminFinancialsPage() {
  const d = await adminFinancials()

  const stats = [
    { label: C.total, value: `$${d.totalRevenue.toFixed(2)}` },
    { label: C.outstanding, value: `$${d.outstanding.toFixed(2)}` },
    { label: C.fees, value: `$${d.platformFees.toFixed(2)}` },
    { label: C.payouts, value: `$${d.fleetPayouts.toFixed(2)}` },
  ]

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">{C.title}</h1>

      <div className="grid grid-cols-2 max-[22.5rem]:grid-cols-1 lg:grid-cols-4 gap-4">
        {stats.map(s => (
          <div key={s.label} className="bg-white rounded-xl border p-4">
            <p className="text-xs text-gray-500 mb-1">{s.label}</p>
            <p className="text-2xl font-bold">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border p-4">
        <h2 className="font-medium text-sm mb-3">{C.recent}</h2>
        <div className="space-y-2">
          {d.recent.map((inv, i) => (
            <div key={i} className="flex items-center justify-between text-sm py-1 border-b last:border-0">
              <span className="text-gray-600">{inv.paid_at ? dateTo(inv.paid_at) : C.notSet}</span>
              <span className="font-medium">${inv.amount_cad?.toFixed(2)}</span>
            </div>
          ))}
          {!d.recent.length && <p className="text-sm text-gray-500">{C.empty}</p>}
        </div>
      </div>
    </div>
  )
}
