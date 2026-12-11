import AdminInvoicesList from '@/components/admin/invoices-list'
import { ADMIN_COPY } from '@/features/admin/copy'
import { adminInvoices } from '@/features/admin/legacy'

export default async function AdminInvoicesPage() {
  const invoices = await adminInvoices()
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{ADMIN_COPY.invoices.title}</h1>
      <AdminInvoicesList invoices={invoices} />
    </div>
  )
}
