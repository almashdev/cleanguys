import { AgentsPage } from '@/features/agents/AgentsPage';
import { requireAdmin } from '@/server/session';

export const metadata = { title: 'Agents', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function Agents() { return <AgentsPage me={await requireAdmin('/admin/agents')} />; }
