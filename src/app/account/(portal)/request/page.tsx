import { createClient } from '@/lib/supabase/server'
import JobRequestForm from '@/components/customer/job-request-form'

export default async function RequestJobPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: customer } = await supabase
    .from('cleanguys_customers')
    .select('name, address, city')
    .eq('auth_user_id', user!.id)
    .single()

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Request a Job</h1>
      <JobRequestForm userEmail={user!.email!} customer={customer} />
    </div>
  )
}
