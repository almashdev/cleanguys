import { createServiceClient } from '@/lib/supabase/server'
import { TILE_GRID } from '@/features/staff/ui';

export default async function AdminDashboard() {
  const supabase = createServiceClient()

  const today = new Date().toISOString().split('T')[0]
  const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()

  const [
    { count: activeJobs },
    { count: pendingRequests },
    { count: completedToday },
    { data: revenueData },
    { data: attentionJobs },
    { data: upcomingJobs },
  ] = await Promise.all([
    supabase.from('cleanguys_jobs').select('*', { count: 'exact', head: true })
      .in('status', ['scheduled', 'assigned', 'en_route', 'in_progress']),
    supabase.from('cleanguys_jobs').select('*', { count: 'exact', head: true })
      .eq('status', 'requested'),
    supabase.from('cleanguys_jobs').select('*', { count: 'exact', head: true })
      .eq('status', 'completed').eq('scheduled_date', today),
    supabase.from('cleanguys_invoices').select('amount_cad')
      .eq('status', 'paid').gte('paid_at', firstOfMonth),
    supabase.from('cleanguys_jobs').select('*, cleanguys_fleets(name)')
      .in('status', ['requested', 'quoted'])
      .order('created_at', { ascending: true })
      .limit(10),
    supabase.from('cleanguys_jobs').select('*, cleanguys_fleets(name)')
      .gte('scheduled_date', today)
      .in('status', ['scheduled', 'assigned'])
      .order('scheduled_date', { ascending: true })
      .limit(10),
  ])

  const revenueThisMonth = (revenueData ?? []).reduce(
    (sum: number, inv: { amount_cad: number }) => sum + (inv.amount_cad ?? 0), 0
  )

  const stats = [
    { label: 'Active Jobs', value: activeJobs ?? 0 },
    { label: 'Pending Requests', value: pendingRequests ?? 0 },
    { label: 'Completed Today', value: completedToday ?? 0 },
    { label: 'Revenue This Month', value: `$${revenueThisMonth.toFixed(2)}` },
  ]

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Dashboard</h1>

      <div className={`${TILE_GRID} lg:grid-cols-4`}>
        {stats.map(s => (
          <div key={s.label} className="bg-white rounded-xl border p-3 sm:p-4">
            <p className="text-xs text-gray-500 mb-1 break-words">{s.label}</p>
            <p className="text-xl sm:text-2xl font-bold">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border p-4">
          <h2 className="font-medium text-sm mb-3">Jobs Needing Attention</h2>
          {!attentionJobs?.length ? (
            <p className="text-sm text-gray-500">All clear</p>
          ) : (
            <div className="space-y-2">
              {attentionJobs.map((job: { id: string; job_number: string; service_type: string; status: string; customer_email: string }) => (
                <a
                  key={job.id}
                  href={`/admin/jobs/${job.id}`}
                  className="block text-sm hover:bg-gray-50 rounded-lg p-2 -mx-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{job.job_number ?? job.id.slice(0, 8)}</span>
                    <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full capitalize">
                      {job.status}
                    </span>
                  </div>
                  <p className="text-gray-500 text-xs mt-0.5">{job.service_type} · {job.customer_email}</p>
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
              {upcomingJobs.map((job: { id: string; job_number: string; service_type: string; scheduled_date: string; cleanguys_fleets: { name: string } | null }) => (
                <a
                  key={job.id}
                  href={`/admin/jobs/${job.id}`}
                  className="block text-sm hover:bg-gray-50 rounded-lg p-2 -mx-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{job.job_number ?? job.id.slice(0, 8)}</span>
                    <span className="text-xs text-gray-500">{job.scheduled_date}</span>
                  </div>
                  <p className="text-gray-500 text-xs mt-0.5">
                    {job.service_type} · {job.cleanguys_fleets?.name ?? 'Unassigned'}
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
