import type { Metadata } from 'next';
import { StaffShell } from '@/features/staff/Shell';
import { Live } from '@/features/staff/Live';
import { door } from '@/lib/db';
import { requireStaff } from '@/server/session';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Staff portal | CleanGuys', robots: { index: false, follow: false } };

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff('/staff');
  const [who, alerts] = await Promise.all([door<{ name: string }>(me, 'staff_read', 'whoami'), door<{ unread: number }>(me, 'staff_read', 'alerts')]);
  return <StaffShell me={me} name={who.name} unread={alerts.unread}><Live topics={['leads', 'todos', 'alerts', 'visitors', 'activity']} />{children}</StaffShell>;
}
