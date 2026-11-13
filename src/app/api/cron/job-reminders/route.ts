import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'

export async function GET(request: NextRequest) {
  const auth = request.headers.get('Authorization')
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()

  // Find jobs scheduled for tomorrow
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  const tomorrowStr = tomorrow.toISOString().split('T')[0]

  const { data: jobs, error } = await supabase
    .from('cleanguys_jobs')
    .select('customer_email, job_number, service_type, scheduled_time_start')
    .eq('scheduled_date', tomorrowStr)
    .in('status', ['scheduled', 'assigned'])

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const results = await Promise.allSettled(
    (jobs ?? []).map((job: { customer_email: string; job_number: string; service_type: string; scheduled_time_start: string | null }) =>
      notifyEmail('job_reminder', job.customer_email, {
        job_number: job.job_number,
        service_type: job.service_type,
        scheduled_date: tomorrowStr,
        scheduled_time: job.scheduled_time_start,
      })
    )
  )

  return NextResponse.json({ sent: results.length })
}
