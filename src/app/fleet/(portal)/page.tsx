import { createClient } from '@/lib/supabase/server'

export default async function FleetDashboard() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: fleet } = await supabase
    .from('cleanguys_fleets')
    .select('id, name, plan, stripe_account_id')
    .eq('owner_email', user!.email!)
    .single()

  if (!fleet) {
    return (
      <div className="text-center py-20">
        <p className="text-gray-500 mb-4">Your fleet account is being set up.</p>
        <a href="/fleet/account" className="text-blue-600 hover:underline text-sm">Finish your crew account setup</a>
      </div>
    )
  }

  const today = new Date().toISOString().split('T')[0]
  const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()
  const lastMonth = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).toISOString()
  const firstOfThisMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()

  const [
    { data: todayJobs },
    { data: upcomingJobs },
    { data: thisMonthJobs },
    { data: lastMonthJobs },
    { data: pendingMessages },
  ] = await Promise.all([
    supabase.from('cleanguys_jobs').select('*').eq('fleet_id', fleet.id).eq('scheduled_date', today),
    supabase.from('cleanguys_jobs').select('*').eq('fleet_id', fleet.id)
      .gt('scheduled_date', today).in('status', ['scheduled', 'assigned']).order('scheduled_date').limit(5),
    supabase.from('cleanguys_jobs').select('fleet_payout_cad').eq('fleet_id', fleet.id)
      .eq('status', 'paid').gte('updated_at', firstOfMonth),
    supabase.from('cleanguys_jobs').select('fleet_payout_cad').eq('fleet_id', fleet.id)
      .eq('status', 'paid').gte('updated_at', lastMonth).lt('updated_at', firstOfThisMonth),
    supabase.from('cleanguys_messages').select('id', { count: 'exact', head: true })
      .in('job_id',
        (await supabase.from('cleanguys_jobs').select('id').eq('fleet_id', fleet.id)).data?.map((j: { id: string }) => j.id) ?? []
      ),
  ])

  const thisMonthEarnings = (thisMonthJobs ?? []).reduce((s: number, j: { fleet_payout_cad: number }) => s + (j.fleet_payout_cad ?? 0), 0)
  const lastMonthEarnings = (lastMonthJobs ?? []).reduce((s: number, j: { fleet_payout_cad: number }) => s + (j.fleet_payout_cad ?? 0), 0)

  const STATUS_COLORS: Record<string, string> = {
    assigned: 'bg-cyan-100 text-cyan-700',
    en_route: 'bg-orange-100 text-orange-700',
    in_progress: 'bg-green-100 text-green-700',
    scheduled: 'bg-purple-100 text-purple-700',
    completed: 'bg-emerald-100 text-emerald-700',
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Dashboard</h1>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border p-4">
          <p className="text-xs text-gray-500 mb-1">Earnings This Month</p>
          <p className="text-2xl font-bold">${thisMonthEarnings.toFixed(2)}</p>
          <p className="text-xs text-gray-400 mt-1">
            Last month: ${lastMonthEarnings.toFixed(2)}
          </p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <p className="text-xs text-gray-500 mb-1">Today&apos;s Jobs</p>
          <p className="text-2xl font-bold">{todayJobs?.length ?? 0}</p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <p className="text-xs text-gray-500 mb-1">Plan</p>
          <p className="text-2xl font-bold capitalize">{fleet.plan}</p>
          {fleet.plan === 'free' && (
            <a href="/fleet/account" className="text-xs text-blue-600 hover:underline">Upgrade →</a>
          )}
        </div>
      </div>

      {!fleet.stripe_account_id && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-sm">
          <p className="font-medium text-yellow-800">Set up payouts</p>
          <p className="text-yellow-700 mt-1">Connect your Stripe account to receive payments.</p>
          <a href="/fleet/account" className="text-yellow-800 underline text-xs mt-2 block">Set up Stripe Connect →</a>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border p-4">
          <h2 className="font-medium text-sm mb-3">Today&apos;s Jobs</h2>
          {!todayJobs?.length ? (
            <p className="text-sm text-gray-500">No jobs today</p>
          ) : (
            <div className="space-y-2">
              {todayJobs.map((job: { id: string; job_number: string; service_type: string; status: string; service_address: Record<string, string> }) => (
                <a key={job.id} href={`/fleet/jobs/${job.id}`} className="block hover:bg-gray-50 rounded-lg p-2 -mx-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm">{job.job_number ?? job.id.slice(0, 8)}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${STATUS_COLORS[job.status] ?? 'bg-gray-100 text-gray-600'}`}>
                      {job.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5 capitalize">
                    {job.service_type.replace(/_/g, ' ')} · {job.service_address?.city ?? ''}
                  </p>
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border p-4">
          <h2 className="font-medium text-sm mb-3">Upcoming Jobs</h2>
          {!upcomingJobs?.length ? (
            <p className="text-sm text-gray-500">No upcoming jobs</p>
          ) : (
            <div className="space-y-2">
              {upcomingJobs.map((job: { id: string; job_number: string; service_type: string; scheduled_date: string; service_address: Record<string, string> }) => (
                <a key={job.id} href={`/fleet/jobs/${job.id}`} className="block hover:bg-gray-50 rounded-lg p-2 -mx-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm">{job.job_number ?? job.id.slice(0, 8)}</span>
                    <span className="text-xs text-gray-500">{job.scheduled_date}</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5 capitalize">
                    {job.service_type.replace(/_/g, ' ')} · {job.service_address?.city ?? ''}
                  </p>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
