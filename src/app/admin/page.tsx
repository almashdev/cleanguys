import { TILE_GRID } from '@/features/staff/ui';
import { ADMIN_COPY } from '@/features/admin/copy';
import { adminDashboard } from '@/features/admin/legacy';

const C = ADMIN_COPY.dashboard;

export default async function AdminDashboard() {
  const d = await adminDashboard()

  const stats = [
    { label: C.active, value: d.active },
    { label: C.pending, value: d.pending },
    { label: C.completedToday, value: d.completedToday },
    { label: C.revenue, value: `$${d.revenue.toFixed(2)}` },
  ]

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">{C.title}</h1>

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
          <h2 className="font-medium text-sm mb-3">{C.attention}</h2>
          {!d.attention.length ? (
            <p className="text-sm text-gray-500">{C.attentionEmpty}</p>
          ) : (
            <div className="space-y-2">
              {d.attention.map((job) => (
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
          <h2 className="font-medium text-sm mb-3">{C.upcoming}</h2>
          {!d.upcoming.length ? (
            <p className="text-sm text-gray-500">{C.upcomingEmpty}</p>
          ) : (
            <div className="space-y-2">
              {d.upcoming.map((job) => (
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
                    {job.service_type} · {job.cleanguys_fleets?.name ?? C.unassigned}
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
