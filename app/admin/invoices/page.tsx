import { createServiceClient } from '@/lib/supabase/server'
import AdminInvoicesList from '@/components/admin/invoices-list'

export default async function AdminInvoicesPage() {
  const supabase = createServiceClient()
  const { data: invoices } = await supabase
    .from('cleanguys_invoices')
    .select('*, cleanguys_jobs(job_number, service_type)')
    .order('created_at', { ascending: false })

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Invoices</h1>
      <AdminInvoicesList invoices={invoices ?? []} />
    </div>
  )
}
