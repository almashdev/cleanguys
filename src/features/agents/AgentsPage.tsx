import '@almash/kit/agents/agents.css';
import './agents.css';
import { cookies } from 'next/headers';
import type { AgentOverview } from '@almash/kit/agents';
import { AgentsPanel } from '@almash/kit/agents/view';
import { PageTitle } from '@/features/staff/ui';
import { COPY } from '@/features/staff-ops/copy';
import { door } from '@/lib/db';
import { agentDesk } from '@/server/actions/agents';
import type { Staff } from '@/server/session';
import { NOTICE, readNotice } from './notice';

// One Agents page for the staff portal and the Admin portal (REQ-050, kit agents). Staff see and ask the agent of their own role; an
// Admin sees every agent, what waits, what each run did, and switches agents on or off. The database decides who sees what.
export async function AgentsPage({ me }: { me: Staff }) {
  const [d, jar] = await Promise.all([door<AgentOverview>(me, 'staff_read', 'agents'), cookies()]);
  return (
    <>
      <PageTitle title={COPY.agents.title} sub={COPY.agents.sub} />
      <AgentsPanel d={d} act={agentDesk} notice={readNotice(jar.get(NOTICE)?.value)} />
    </>
  );
}
