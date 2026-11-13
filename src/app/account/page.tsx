import { createClient } from '@/lib/supabase/server'
import CustomerDashboardClient from '@/components/customer/dashboard-client'

const STATUS_STEPS = [
  'requested', 'quoted', 'quote_accepted', 'scheduled', 'assigned',
  'en_route', 'in_progress', 'completed',
]

export default async function AccountDashboard() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const [{ data: activeJobs }, { data: upcomingJobs }] = await Promise.all([
    supabase.from('cleanguys_jobs').select('*')
      .eq('customer_email', user!.email!)
      .in('status', ['requested', 'quoted', 'quote_accepted', 'scheduled', 'assigned', 'en_route', 'in_progress'])
      .order('scheduled_date'),
    supabase.from('cleanguys_jobs').select('*')
      .eq('customer_email', user!.email!)
      .in('status', ['scheduled', 'assigned'])
      .gt('scheduled_date', new Date().toISOString().split('T')[0])
      .order('scheduled_date')
      .limit(5),
  ])

  return (
    <CustomerDashboardClient
      activeJobs={activeJobs ?? []}
      upcomingJobs={upcomingJobs ?? []}
      statusSteps={STATUS_STEPS}
    />
  )
}
