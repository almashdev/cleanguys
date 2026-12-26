import Link from 'next/link';
import { Card, Empty, MONEY_GRID, PageTitle, Tile, TILE_GRID } from '@/features/staff/ui';
import { door, showable } from '@/lib/db';
import { requireStaff } from '@/server/session';

// From CarmaCars KPIs: the business in numbers for the last 7, 30 or 90 days.
interface K { days: number; leads: number; leads_won: number; quotes_sent: number; quotes_accepted: number; accept_rate: number | null; jobs_done: number; jobs_cancelled: number; revenue_cents: number; paid_cents: number; tips_cents: number; problems_opened: number; top_services: Array<{ service: string; jobs: number }> }
const usd = (c: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(c / 100);
export default async function Kpis({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const me = await requireStaff('/staff/kpis');
  const days = (await searchParams).days ?? '30';
  let k: K, refused = '';
  try { k = await door<K>(me, 'staff_read', 'kpis', { days }); } catch (e) { refused = showable(e); k = { days: 0, leads: 0, leads_won: 0, quotes_sent: 0, quotes_accepted: 0, accept_rate: null, jobs_done: 0, jobs_cancelled: 0, revenue_cents: 0, paid_cents: 0, tips_cents: 0, problems_opened: 0, top_services: [] }; }
  if (refused) return <><PageTitle title="Numbers" /><Empty>{refused}</Empty></>;
  return (
    <>
      <PageTitle title="Numbers" sub={`The last ${k.days} days.`} />
      <p className="mb-4 flex gap-1 text-sm">{['7', '30', '90'].map((d) => <Link key={d} href={`/staff/kpis?days=${d}`} className={`inline-flex min-h-9 items-center rounded-full px-3 ${String(k.days) === d ? 'bg-primary text-primary-foreground' : 'bg-slate-100 text-slate-800'}`}>{d} days</Link>)}</p>
      <div className="space-y-6">
        <Card title="Sales"><div className={TILE_GRID}><Tile label="Leads" value={k.leads} /><Tile label="Leads won" value={k.leads_won} /><Tile label="Quotes sent" value={k.quotes_sent} /><Tile label="Quotes accepted" value={k.accept_rate === null || k.accept_rate > 100 ? `${k.quotes_accepted}` : `${k.quotes_accepted} (${k.accept_rate}%)`} /></div></Card>
        <Card title="Jobs and money"><div className={MONEY_GRID}><Tile label="Jobs done" value={k.jobs_done} /><Tile label="Jobs cancelled" value={k.jobs_cancelled} /><Tile label="Work done (value)" value={usd(k.revenue_cents)} /><Tile label="Paid by clients" value={usd(k.paid_cents)} /><Tile label="Tips" value={usd(k.tips_cents)} /><Tile label="Problems reported" value={k.problems_opened} /></div></Card>
        <Card title="Top services">{k.top_services.length === 0 ? <Empty>No jobs in this period.</Empty> : <ol className="list-decimal pl-5 text-sm">{k.top_services.map((s) => <li key={s.service}>{s.service}: {s.jobs} jobs</li>)}</ol>}</Card>
      </div>
    </>
  );
}
