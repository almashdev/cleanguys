import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import AdminSidebar, { AdminTopBar } from '@/components/admin/sidebar'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies()
  if (cookieStore.get('admin_auth')?.value !== '1') {
    redirect('/admin/login')
  }

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 md:flex-row">
      <AdminSidebar />
      <AdminTopBar />
      <main className="min-w-0 flex-1 p-4 md:p-6 overflow-auto">{children}</main>
    </div>
  )
}
