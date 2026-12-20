import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { gateAllows } from '@almash/kit/learn';
import { StaffShell } from '@/features/staff/Shell';
import { Live } from '@/features/staff/Live';
import { door } from '@/lib/db';
import { requireStaff } from '@/server/session';
import { learn, LEARN } from '@/features/learn/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Staff portal | CleanGuys', robots: { index: false, follow: false } };

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff('/staff');
  // the academy gate (off unless an Admin turns it on): until their path is passed, only the academy and the guide open
  const path = (await headers()).get('x-path') ?? '/staff';
  // one round of reads after the sign-in check (release 48 speed): the gate, the name and the unread count together
  const [gate, who, alerts] = await Promise.all([
    gateAllows(path, LEARN) ? null : learn.gate(me.id).catch(() => null),
    door<{ name: string }>(me, 'staff_read', 'whoami'), door<{ unread: number }>(me, 'staff_read', 'alerts').catch(() => ({ unread: 0 }))]);
  if (gate?.blocked) redirect(LEARN.academy);
  return <StaffShell me={me} name={who.name} unread={alerts.unread}><Live topics={['leads', 'todos', 'alerts', 'visitors', 'activity', 'quotes', 'jobs', 'approvals', 'subs', 'payouts', 'sites', 'listings', 'disputes', 'social']} />{children}</StaffShell>;
}
