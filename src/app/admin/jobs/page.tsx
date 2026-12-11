import Link from 'next/link'
import { ADMIN_COPY, JOB_FILTERS } from '@/features/admin/copy'
import { adminJobs } from '@/features/admin/legacy'

const C = ADMIN_COPY.jobs

const STATUS_COLORS: Record<string, string> = {
  requested: 'bg-yellow-100 text-yellow-700',
  quoted: 'bg-blue-100 text-blue-700',
  quote_accepted: 'bg-indigo-100 text-indigo-700',
  scheduled: 'bg-purple-100 text-purple-700',
  assigned: 'bg-cyan-100 text-cyan-700',
  en_route: 'bg-orange-100 text-orange-700',
  in_progress: 'bg-green-100 text-green-700',
  completed: 'bg-emerald-100 text-emerald-700',
  invoiced: 'bg-slate-100 text-slate-700',
  paid: 'bg-gray-100 text-gray-700',
  cancelled: 'bg-red-100 text-red-700',
}

export default async function AdminJobsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; fleet?: string }>
}) {
  const params = await searchParams
  const jobs = await adminJobs(params)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{C.title}</h1>
        <Link
          href="/admin/jobs/new"
          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700"
        >
          {C.newJob}
        </Link>
      </div>

      <div className="flex gap-2 flex-wrap">
        {JOB_FILTERS.map(s => (
          <Link
            key={s}
            href={s ? `/admin/jobs?status=${s}` : '/admin/jobs'}
            className={`px-3 py-1 rounded-full text-xs font-medium border ${
              params.status === s || (!params.status && !s)
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
            }`}
          >
            {s || C.all}
          </Link>
        ))}
      </div>

      <div className="bg-white rounded-xl border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.number}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.service}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.customer}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.fleet}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.date}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.status}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.amount}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {jobs.map((job) => (
              <tr key={job.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <Link href={`/admin/jobs/${job.id}`} className="text-blue-600 hover:underline font-medium">
                    {job.job_number ?? job.id.slice(0, 8)}
                  </Link>
                </td>
                <td className="px-4 py-3 capitalize">{job.service_type.replace('_', ' ')}</td>
                <td className="px-4 py-3 text-gray-600">{job.customer_email}</td>
                <td className="px-4 py-3 text-gray-600">{job.cleanguys_fleets?.name ?? C.notSet}</td>
                <td className="px-4 py-3 text-gray-600">{job.scheduled_date ?? C.notSet}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${STATUS_COLORS[job.status] ?? ''}`}>
                    {job.status.replace('_', ' ')}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {job.final_amount_cad
                    ? `$${job.final_amount_cad}`
                    : job.quoted_amount_cad
                    ? `$${job.quoted_amount_cad}`
                    : C.notSet}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!jobs.length && (
          <div className="text-center py-12 text-gray-500 text-sm">{C.empty}</div>
        )}
      </div>
    </div>
  )
}
