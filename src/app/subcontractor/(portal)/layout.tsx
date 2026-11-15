import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Live } from '@/features/staff/Live';
import { SubShell } from '@/features/subs/Shell';
import { Refusal } from '@/lib/db';
import { subCall, subSession, type SubHome } from '@/server/sub';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Subcontractor portal | CleanGuys', robots: { index: false, follow: false } };

// The subcontractor portal: only a company signed in with its own email link gets in.
export default async function SubLayout({ children }: { children: React.ReactNode }) {
  if (!(await subSession())) redirect('/subcontractor/sign-in');
  let home: SubHome;
  try { home = await subCall<SubHome>('sub_home'); } catch (e) { if (e instanceof Refusal) redirect('/subcontractor/sign-in?ended=1'); throw e; }
  return <SubShell name={home.company.name} unread={home.unread}><Live topics={['sub']} />{children}</SubShell>;
}
