import { createClient } from '@/lib/supabase/server'

export default async function FleetEarningsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: fleet } = await supabase
    .from('cleanguys_fleets')
    .select('id, stripe_account_id, plan')
    .eq('owner_email', user!.email!)
    .single()

  const { data: jobs } = await supabase
    .from('cleanguys_jobs')
    .select('job_number, service_type, scheduled_date, quoted_amount_cad, final_amount_cad, fleet_payout_cad, platform_fee_pct, status')
    .eq('fleet_id', fleet!.id)
    .in('status', ['completed', 'invoiced', 'paid'])
    .order('scheduled_date', { ascending: false })

  const paidJobs = (jobs ?? []).filter((j: { status: string }) => j.status === 'paid')
  const totalEarnings = paidJobs.reduce((s: number, j: { fleet_payout_cad: number }) => s + (j.fleet_payout_cad ?? 0), 0)

  const now = new Date()
  const thisMonthJobs = paidJobs.filter((j: { scheduled_date: string }) => {
    if (!j.scheduled_date) return false
    const d = new Date(j.scheduled_date)
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  })
  const thisMonthEarnings = thisMonthJobs.reduce((s: number, j: { fleet_payout_cad: number }) => s + (j.fleet_payout_cad ?? 0), 0)

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Earnings</h1>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border p-4">
          <p className="text-xs text-gray-500 mb-1">Total Earnings</p>
          <p className="text-2xl font-bold">${totalEarnings.toFixed(2)}</p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <p className="text-xs text-gray-500 mb-1">This Month</p>
          <p className="text-2xl font-bold">${thisMonthEarnings.toFixed(2)}</p>
        </div>
      </div>

      {!fleet!.stripe_account_id && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
          <p className="text-sm font-medium text-yellow-800">Payouts not set up</p>
          <p className="text-sm text-yellow-700 mt-1">Connect Stripe to receive your earnings.</p>
          <a href="/api/fleet/stripe/connect" className="mt-2 inline-block bg-yellow-800 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-yellow-900">
            Connect Stripe →
          </a>
        </div>
      )}

      <div className="bg-white rounded-xl border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Job</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Service</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Date</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-gray-500">Gross</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-gray-500">Fee</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-gray-500">Net Payout</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(jobs ?? []).map((job: {
              job_number: string
              service_type: string
              scheduled_date: string | null
              final_amount_cad: number | null
              quoted_amount_cad: number | null
              fleet_payout_cad: number | null
              platform_fee_pct: number
              status: string
            }, i: number) => {
              const gross = job.final_amount_cad ?? job.quoted_amount_cad ?? 0
              const fee = gross * (job.platform_fee_pct ?? 7) / 100
              return (
                <tr key={i} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium">{job.job_number ?? 'Not set'}</td>
                  <td className="px-4 py-3 capitalize text-gray-600">{job.service_type.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3 text-gray-600">{job.scheduled_date ?? 'Not set'}</td>
                  <td className="px-4 py-3 text-right">${gross.toFixed(2)}</td>
                  <td className="px-4 py-3 text-right text-red-600">-${fee.toFixed(2)}</td>
                  <td className="px-4 py-3 text-right font-medium">
                    ${job.fleet_payout_cad ? job.fleet_payout_cad.toFixed(2) : (gross - fee).toFixed(2)}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${
                      job.status === 'paid' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                    }`}>
                      {job.status}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!jobs?.length && (
          <div className="text-center py-12 text-gray-500 text-sm">No completed jobs yet</div>
        )}
      </div>
    </div>
  )
}
