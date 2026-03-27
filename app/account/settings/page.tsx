import { createClient } from '@/lib/supabase/server'
import CustomerSettingsForm from '@/components/customer/settings-form'

export default async function CustomerSettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: customer } = await supabase
    .from('cleanguys_customers')
    .select('*')
    .eq('auth_user_id', user!.id)
    .single()

  return (
    <div className="space-y-4 max-w-md">
      <h1 className="text-xl font-semibold">Settings</h1>
      <CustomerSettingsForm customer={customer} userEmail={user!.email!} />
    </div>
  )
}
