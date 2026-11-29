import { redirect } from 'next/navigation'
import AdminSidebar, { AdminTopBar } from '@/components/admin/sidebar'
import { getAdminUser } from '@/lib/admin'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

// Sign-in copied from the tokenrocket.ca build (app/admin/(portal)/layout.tsx):
// Supabase Auth plus a row in admin_users. RLS checks the same role again.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getAdminUser(await createClient())
  if (!user) redirect('/admin/login')

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 md:flex-row">
      <AdminSidebar />
      <AdminTopBar />
      <main className="min-w-0 flex-1 p-4 md:p-6 overflow-auto">{children}</main>
    </div>
  )
}
