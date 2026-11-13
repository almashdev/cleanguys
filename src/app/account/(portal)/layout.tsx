import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import CustomerNav from '@/components/customer/nav'

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/account/login')

  return (
    <div className="min-h-screen bg-gray-50">
      <CustomerNav userEmail={user.email!} />
      <main className="max-w-3xl mx-auto px-4 py-6">{children}</main>
    </div>
  )
}
