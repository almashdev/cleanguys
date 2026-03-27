import { createServiceClient } from '@/lib/supabase/server'
import AdminQuotesList from '@/components/admin/quotes-list'

export default async function AdminQuotesPage() {
  const supabase = createServiceClient()
  const { data: quotes } = await supabase
    .from('cleanguys_quotes')
    .select('*')
    .order('created_at', { ascending: false })

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Quotes</h1>
      <AdminQuotesList quotes={quotes ?? []} />
    </div>
  )
}
