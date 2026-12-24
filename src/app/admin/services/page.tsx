import AdminServicesList from '@/components/admin/services-list'
import { ADMIN_COPY } from '@/features/admin/copy'
import { adminServices } from '@/features/admin/legacy'
import { QuoteRates, type QuoteRate } from '@/features/admin/QuoteRates'
import { door } from '@/lib/db'
import { requireAdmin } from '@/server/session'

export default async function AdminServicesPage() {
  const me = await requireAdmin('/admin/services')
  const [services, rates] = await Promise.all([adminServices(), door<QuoteRate[]>(me, 'admin_read', 'quote_rates')])
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{ADMIN_COPY.services.title}</h1>
      <AdminServicesList services={services} />
      <QuoteRates rates={rates} />
    </div>
  )
}
