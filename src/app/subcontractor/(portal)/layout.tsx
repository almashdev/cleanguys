import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Live } from '@/features/staff/Live';
import { SubShell } from '@/features/subs/Shell';
import { Refusal } from '@/lib/db';
import { viewNow } from '@/server/view-as';
import { subCall, subSession, type SubHome } from '@/server/sub';
import type { Issue } from '@/features/checks/DataCheckPopup';
import { RecordChecks } from '@/features/subs/RecordChecks';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Subcontractor portal | CleanGuys', robots: { index: false, follow: false } };

// The subcontractor portal: only a company signed in with its own email link gets in.
export default async function SubLayout({ children }: { children: React.ReactNode }) {
  const look = await viewNow();
  if (look === 'ended') redirect('/staff/view-as');
  if (!(await subSession())) redirect('/subcontractor/sign-in');
  let home: SubHome; let checks: { issues: Issue[] } = { issues: [] };
  // the frame's two reads together (release 48 speed); the data checks never stop the page
  try { [home, checks] = await Promise.all([subCall<SubHome>('sub_home'), subCall<{ issues: Issue[] }>('sub_data_checks').catch((e) => { if (e instanceof Refusal) return { issues: [] }; throw e; })]); }
  catch (e) { if (e instanceof Refusal) redirect('/subcontractor/sign-in?ended=1'); throw e; }
  return (
    <SubShell id={home.company.id} name={home.company.name} unread={home.unread} look={look !== null}><Live topics={['sub']} />
      {look ? null : <RecordChecks issues={checks.issues} />}
      {children}
    </SubShell>);
}
