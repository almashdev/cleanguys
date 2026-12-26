import '@almash/kit/lens/lens.css';
import '@almash/kit/live-map/live-map.css';
import Link from 'next/link';
import { LiveMap } from '@almash/kit/live-map/LiveMap';
import { LensPanel } from '@almash/kit/lens';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, showable } from '@/lib/db';
import { liveMap } from '@/server/live-map';
import { requireStaff } from '@/server/session';
import { COPY } from '@/features/staff-ops/copy';

interface Visitors { on_site_now: number; live_minutes: number; rows: Array<{ sid: string; first_at: string; last_at: string; landing: string | null; last_path: string | null; device: string | null; referrer: string | null; from_ad: boolean; pages: number; score: number; level: string; reasons: string[]; live: boolean; lead_id: string | null; name: string | null }> }
export default async function VisitorsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const me = await requireStaff('/staff/visitors');
  const view = (await searchParams).view === 'history' ? 'history' : 'live';
  let v: Visitors | null = null, refused = '';
  const [list, map] = await Promise.allSettled([door<Visitors>(me, 'staff_read', 'visitors', { view }), liveMap.read(me)]);
  if (list.status === 'fulfilled') v = list.value; else refused = showable(list.reason);
  return (
    <>
      <PageTitle title={COPY.visitors.title} sub={COPY.visitors.sub} />
      {me.role === 'admin' || me.role === 'sales' ? <section className="mb-6"><LiveMap endpoint="/api/staff/live-map" initial={map.status === 'fulfilled' ? map.value : undefined} words={{ area: 'Ontario', order: 'Job', leads: 'Leads and jobs' }} /></section> : null}
      {refused || !v ? <Empty>{refused}</Empty> : (
        <Card title={view === 'live' ? `Visits in the last ${v.live_minutes} minutes` : 'Last 30 days'} action={<p className="flex gap-1 text-sm">
          <Link href="/staff/visitors" className={`inline-flex min-h-9 items-center rounded-full px-3 ${view === 'live' ? 'bg-primary text-primary-foreground' : 'bg-slate-100 text-slate-800'}`}>Live now</Link>
          <Link href="/staff/visitors?view=history" className={`inline-flex min-h-9 items-center rounded-full px-3 ${view === 'history' ? 'bg-primary text-primary-foreground' : 'bg-slate-100 text-slate-800'}`}>History</Link></p>}>
          {v.rows.length === 0 ? <Empty>{view === 'live' ? `Nobody has been on the site in the last ${v.live_minutes} minutes.` : 'No visits recorded yet.'}</Empty> : (
            <Listed id="visitors" filters={['Interest', 'Device']} by={v.rows.map((r) => ({ Name: r.name, 'Last seen': when(r.last_at), Interest: r.level, Device: r.device }))}><div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Visitors">
              <table className="w-full min-w-[640px] rows-on-phone text-left text-sm">
                <thead><tr className="border-b border-slate-200 text-slate-700"><th className="py-2 pr-3 font-semibold">Last seen</th><th className="py-2 pr-3 font-semibold">Who</th><th className="py-2 pr-3 font-semibold">Page</th><th className="py-2 pr-3 font-semibold">Pages</th><th className="py-2 pr-3 font-semibold">Score</th><th className="py-2 font-semibold">Why</th></tr></thead>
                <tbody>
                  {v.rows.map((r) => (
                    <tr key={r.sid} className="border-b border-slate-100 align-top">
                      <td className="py-3 pr-3 whitespace-nowrap">{when(r.last_at)}</td>
                      <td className="py-3 pr-3">{r.lead_id ? <Link href={`/staff/leads/${r.lead_id}`} className="font-semibold underline">{r.name ?? 'Lead'}</Link> : 'Visitor'}<span className="block text-xs text-slate-700">{[r.device, r.referrer, r.from_ad ? 'from an ad' : null].filter(Boolean).join(' · ')}</span></td>
                      <td className="py-3 pr-3" data-th="Page">{r.last_path ?? r.landing}</td>
                      <td className="py-3 pr-3" data-th="Pages">{r.pages}</td>
                      <td className="py-3 pr-3"><Pill value={r.level} /> {r.score}</td>
                      <td className="py-3">{r.reasons.join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div></Listed>
          )}
        </Card>
      )}
      {/* Lens (REQ-103): Admin and Sales see the clicks, replays and heat maps and can watch a live visitor's page */}
      {me.role === 'admin' || me.role === 'sales' ? <div className="mt-6"><Card title="Lens"><LensPanel admin={me.role === 'admin'} /></Card></div> : null}
    </>
  );
}
