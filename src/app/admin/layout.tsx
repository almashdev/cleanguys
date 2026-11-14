import type { Metadata } from 'next'
import AdminSidebar from '@/components/admin/sidebar'
import { StaffShell } from '@/features/staff/Shell'
import { door } from '@/lib/db'
import { requireAdmin } from '@/server/session'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Admin | CleanGuys', robots: { index: false, follow: false } }

// Admin pages: an Admin signed in through the hub with the second step. The existing job, quote, invoice, crew,
// service, client and money screens sit inside the same frame as the staff portal.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireAdmin('/admin')
  const [who, alerts] = await Promise.all([door<{ name: string }>(me, 'staff_read', 'whoami'), door<{ unread: number }>(me, 'staff_read', 'alerts').catch(() => ({ unread: 0 }))])
  return (
    <StaffShell me={me} name={who.name} unread={alerts.unread}>
      <div className="flex flex-col gap-6 md:flex-row">
        <AdminSidebar />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </StaffShell>
  )
}
