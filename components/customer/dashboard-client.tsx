'use client'

import { useState, useEffect } from 'react'

const STATUS_STEPS = [
  'requested', 'quoted', 'quote_accepted', 'scheduled', 'assigned',
  'en_route', 'in_progress', 'completed',
]

const STATUS_LABELS: Record<string, string> = {
  requested: 'Requested',
  quoted: 'Quoted',
  quote_accepted: 'Quote Accepted',
  scheduled: 'Scheduled',
  assigned: 'Assigned',
  en_route: 'On the Way',
  in_progress: 'In Progress',
  completed: 'Completed',
  invoiced: 'Invoiced',
  paid: 'Paid',
}

interface Job {
  id: string
  job_number: string
  service_type: string
  status: string
  scheduled_date: string | null
  scheduled_time_start: string | null
  service_address: Record<string, string>
  quoted_amount_cad: number | null
}

export default function CustomerDashboardClient({
  activeJobs: initialActiveJobs,
  upcomingJobs,
  statusSteps,
}: {
  activeJobs: Job[]
  upcomingJobs: Job[]
  statusSteps: string[]
}) {
  const [activeJobs, setActiveJobs] = useState(initialActiveJobs)

  // Poll every 30s for status updates
  useEffect(() => {
    const interval = setInterval(async () => {
      const res = await fetch('/api/customer/jobs?active=true')
      if (res.ok) {
        const data = await res.json()
        setActiveJobs(data)
      }
    }, 30000)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Dashboard</h1>

      {activeJobs.length > 0 && (
        <div className="space-y-4">
          <h2 className="font-medium text-sm text-gray-700">Active Jobs</h2>
          {activeJobs.map(job => {
            const stepIdx = STATUS_STEPS.indexOf(job.status)
            return (
              <a
                key={job.id}
                href={`/account/jobs/${job.id}`}
                className="block bg-white rounded-xl border p-4 hover:border-blue-300 transition-colors"
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="font-medium text-sm">{job.job_number ?? job.id.slice(0, 8)}</p>
                    <p className="text-xs text-gray-500 capitalize mt-0.5">{job.service_type.replace(/_/g, ' ')}</p>
                  </div>
                  <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                    {STATUS_LABELS[job.status] ?? job.status}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="flex gap-1">
                  {STATUS_STEPS.map((s, i) => (
                    <div
                      key={s}
                      className={`h-1 flex-1 rounded-full ${i <= stepIdx ? 'bg-blue-500' : 'bg-gray-200'}`}
                    />
                  ))}
                </div>
                <div className="flex justify-between mt-1">
                  <span className="text-xs text-gray-400">Requested</span>
                  <span className="text-xs text-gray-400">Completed</span>
                </div>

                {job.scheduled_date && (
                  <p className="text-xs text-gray-500 mt-2">
                    Scheduled: {job.scheduled_date} {job.scheduled_time_start ?? ''}
                  </p>
                )}
              </a>
            )
          })}
        </div>
      )}

      {upcomingJobs.length > 0 && (
        <div>
          <h2 className="font-medium text-sm text-gray-700 mb-3">Upcoming</h2>
          <div className="space-y-2">
            {upcomingJobs.map(job => (
              <a
                key={job.id}
                href={`/account/jobs/${job.id}`}
                className="block bg-white rounded-xl border p-3 hover:border-blue-300 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium capitalize">{job.service_type.replace(/_/g, ' ')}</p>
                  <p className="text-xs text-gray-500">{job.scheduled_date}</p>
                </div>
                <p className="text-xs text-gray-400 mt-0.5">{job.service_address?.city}</p>
              </a>
            ))}
          </div>
        </div>
      )}

      {activeJobs.length === 0 && upcomingJobs.length === 0 && (
        <div className="text-center py-16">
          <p className="text-gray-500 mb-4">No active jobs</p>
          <a
            href="/account/request"
            className="bg-blue-600 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700"
          >
            Request a Job
          </a>
        </div>
      )}
    </div>
  )
}
