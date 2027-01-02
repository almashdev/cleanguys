import type { Metadata } from 'next'
import { StaffShell } from '@/features/staff/Shell'
import { door } from '@/lib/db'
import { sortsOf } from '@/server/list-sorts'
import { requireAdmin } from '@/server/session'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Admin | CleanGuys', robots: { index: false, follow: false } }

// Admin pages: an Admin signed in through the hub with the second step. The existing job, quote, invoice, crew,
// service, client and money screens sit inside the same frame and menu as the staff portal.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireAdmin('/admin')
  const [who, alerts, waiting, sorts] = await Promise.all([door<{ name: string }>(me, 'staff_read', 'whoami'), door<{ unread: number }>(me, 'staff_read', 'alerts').catch(() => ({ unread: 0 })), door<number>(me, 'staff_read', 'inbox_waiting').catch(() => 0), sortsOf(me.id)])
  return (
    <StaffShell me={me} name={who.name} unread={alerts.unread} waiting={waiting} sorts={sorts}>{children}</StaffShell>
  )
}
