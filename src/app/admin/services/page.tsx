import AdminServicesList from '@/components/admin/services-list'
import { ADMIN_COPY } from '@/features/admin/copy'
import { adminServices } from '@/features/admin/legacy'
import { QuoteRates, type QuoteRate } from '@/features/admin/QuoteRates'
import { door } from '@/lib/db'
import { requireAdmin } from '@/server/session'

export default async function AdminServicesPage() {
  const me = await requireAdmin('/admin/services')
  const [services, rates] = await Promise.all([adminServices().catch(() => null), door<QuoteRate[]>(me, 'admin_read', 'quote_rates')])
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{ADMIN_COPY.services.title}</h1>
      {/* the catalogue lives in the older database; when it cannot be read the rates below still work */}
      {services ? <AdminServicesList services={services} /> : <p role="alert" className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700">{ADMIN_COPY.services.unread}</p>}
      <QuoteRates rates={rates} />
    </div>
  )
}
