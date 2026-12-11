import { createClient } from '@/lib/supabase/server'
import { FLEET_COPY, FLEET_JOB_FILTERS } from '@/features/site-pages/fleet'

const STATUS_COLORS: Record<string, string> = {
  assigned: 'bg-cyan-100 text-cyan-700',
  en_route: 'bg-orange-100 text-orange-700',
  in_progress: 'bg-green-100 text-green-700',
  scheduled: 'bg-purple-100 text-purple-700',
  completed: 'bg-emerald-100 text-emerald-700',
  invoiced: 'bg-slate-100 text-slate-700',
  paid: 'bg-gray-100 text-gray-700',
}

export default async function FleetJobsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  const params = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: fleet } = await supabase
    .from('cleanguys_fleets')
    .select('id')
    .eq('owner_email', user!.email!)
    .single()

  let query = supabase
    .from('cleanguys_jobs')
    .select('*')
    .eq('fleet_id', fleet!.id)
    .order('scheduled_date', { ascending: false })

  if (params.status) query = query.eq('status', params.status)

  const { data: jobs } = await query

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Jobs</h1>

      <div className="flex gap-2 flex-wrap">
        {FLEET_JOB_FILTERS.map(s => (
          <a
            key={s}
            href={s ? `/fleet/jobs?status=${s}` : '/fleet/jobs'}
            className={`px-3 py-1 rounded-full text-xs font-medium border ${
              params.status === s || (!params.status && !s)
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
            }`}
          >
            {s ? s.replace(/_/g, ' ') : 'All'}
          </a>
        ))}
      </div>

      <div className="space-y-2">
        {jobs?.map((job: {
          id: string
          job_number: string
          service_type: string
          status: string
          scheduled_date: string | null
          scheduled_time_start: string | null
          service_address: Record<string, string>
          quoted_amount_cad: number | null
          fleet_payout_cad: number | null
        }) => (
          <a
            key={job.id}
            href={`/fleet/jobs/${job.id}`}
            className="block bg-white rounded-xl border p-4 hover:border-blue-300 transition-colors"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm">{job.job_number ?? job.id.slice(0, 8)}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${STATUS_COLORS[job.status] ?? 'bg-gray-100 text-gray-600'}`}>
                    {job.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-sm text-gray-600 mt-1 capitalize">{job.service_type.replace(/_/g, ' ')}</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {job.service_address?.line1}, {job.service_address?.city}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-medium">
                  {job.fleet_payout_cad ? `$${job.fleet_payout_cad}` : job.quoted_amount_cad ? `~$${job.quoted_amount_cad}` : 'Not set'}
                </p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {job.scheduled_date ?? 'No date'} {job.scheduled_time_start ?? ''}
                </p>
              </div>
            </div>
          </a>
        ))}
        {!jobs?.length && (
          <div className="text-center py-12 text-gray-500 text-sm">{FLEET_COPY.noJobs}</div>
        )}
      </div>
    </div>
  )
}
