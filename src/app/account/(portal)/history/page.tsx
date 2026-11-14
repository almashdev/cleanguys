import { dateTo } from '@/lib/clock'
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'

export default async function CustomerHistoryPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const [{ data: jobs }, { data: invoices }] = await Promise.all([
    supabase.from('cleanguys_jobs').select('*')
      .eq('customer_email', user!.email!)
      .in('status', ['completed', 'invoiced', 'paid', 'cancelled'])
      .order('scheduled_date', { ascending: false }),
    supabase.from('cleanguys_invoices').select('*')
      .eq('customer_email', user!.email!)
      .order('created_at', { ascending: false }),
  ])

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">History</h1>

      <div>
        <h2 className="font-medium text-sm text-gray-700 mb-3">Past Jobs</h2>
        <div className="space-y-2">
          {(jobs ?? []).map((job: {
            id: string
            job_number: string
            service_type: string
            status: string
            scheduled_date: string | null
            final_amount_cad: number | null
            quoted_amount_cad: number | null
          }) => (
            <Link
              key={job.id}
              href={`/account/jobs/${job.id}`}
              className="block bg-white rounded-xl border p-4 hover:border-blue-300 transition-colors"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-sm">{job.job_number ?? job.id.slice(0, 8)}</p>
                  <p className="text-xs text-gray-500 capitalize">{job.service_type.replace(/_/g, ' ')} · {job.scheduled_date ?? 'Not set'}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium">
                    {job.final_amount_cad ? `$${job.final_amount_cad}` : job.quoted_amount_cad ? `$${job.quoted_amount_cad}` : 'Not set'}
                  </p>
                  <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${
                    job.status === 'paid' ? 'bg-green-100 text-green-700' :
                    job.status === 'completed' ? 'bg-emerald-100 text-emerald-700' :
                    job.status === 'cancelled' ? 'bg-red-100 text-red-700' :
                    'bg-gray-100 text-gray-600'
                  }`}>
                    {job.status}
                  </span>
                </div>
              </div>
            </Link>
          ))}
          {!jobs?.length && <p className="text-sm text-gray-500">No past jobs</p>}
        </div>
      </div>

      <div>
        <h2 className="font-medium text-sm text-gray-700 mb-3">Invoices</h2>
        <div className="bg-white rounded-xl border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Date</th>
                <th className="text-right px-4 py-3 text-xs font-medium text-gray-500">Amount</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Status</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Due</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y">
              {(invoices ?? []).map((inv: {
                id: string
                amount_cad: number
                status: string
                due_date: string | null
                paid_at: string | null
                created_at: string
                job_id: string
              }) => (
                <tr key={inv.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-600">{dateTo(inv.created_at)}</td>
                  <td className="px-4 py-3 text-right font-medium">${inv.amount_cad?.toFixed(2)}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${
                      inv.status === 'paid' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                    }`}>
                      {inv.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{inv.due_date ?? 'Not set'}</td>
                  <td className="px-4 py-3">
                    {inv.status !== 'paid' && (
                      <a
                        href={`/api/checkout/job?invoice_id=${inv.id}`}
                        className="text-xs text-blue-600 hover:underline"
                      >
                        Pay →
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!invoices?.length && (
            <div className="text-center py-8 text-gray-500 text-sm">No invoices</div>
          )}
        </div>
      </div>
    </div>
  )
}
