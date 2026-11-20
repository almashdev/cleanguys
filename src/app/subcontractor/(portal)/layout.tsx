import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Live } from '@/features/staff/Live';
import { SubShell } from '@/features/subs/Shell';
import { Refusal } from '@/lib/db';
import { subCall, subSession, type SubHome } from '@/server/sub';
import { DataCheckPopup, type Issue } from '@/features/checks/DataCheckPopup';
import Link from 'next/link';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Subcontractor portal | CleanGuys', robots: { index: false, follow: false } };

// The subcontractor portal: only a company signed in with its own email link gets in.
export default async function SubLayout({ children }: { children: React.ReactNode }) {
  if (!(await subSession())) redirect('/subcontractor/sign-in');
  let home: SubHome; let checks: { issues: Issue[] } = { issues: [] };
  // the frame's two reads together (release 48 speed); the data checks never stop the page
  try { [home, checks] = await Promise.all([subCall<SubHome>('sub_home'), subCall<{ issues: Issue[] }>('sub_data_checks').catch((e) => { if (e instanceof Refusal) return { issues: [] }; throw e; })]); }
  catch (e) { if (e instanceof Refusal) redirect('/subcontractor/sign-in?ended=1'); throw e; }
  return (
    <SubShell name={home.company.name} unread={home.unread}><Live topics={['sub']} />
      <DataCheckPopup issues={checks.issues} who="your company record"><p className="text-sm"><Link className="font-semibold text-teal-800 underline" href="/subcontractor/onboarding">Open Account to fix these details</Link></p></DataCheckPopup>
      {children}
    </SubShell>);
}
