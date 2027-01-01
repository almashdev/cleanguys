import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, Refusal } from '@/lib/db';
import { dollars } from '@/lib/money';
import { saveFloor, saveSite, setSitePlan } from '@/server/actions/subs-staff';
import { requireAdmin } from '@/server/session';
import { ADMIN_COPY, sitePlanLine, sitesSub, type SitePlanRow } from '@/features/admin/copy';

const C = ADMIN_COPY.sites;

interface Data { fee_pct: number; root: string; domain_price_cents: number; grace_days: number; services: Array<{ slug: string; name: string; floor_cents: number | null }>;
  rows: Array<SitePlanRow & { fleet_id: string; company: string; brand_name: string; status: string; origin: string; fee_bps: number; own_fee: boolean; paused_reason: string | null; live_at: string | null; leads: number; jobs: number; fees_cents: number }> }
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';

// Partner sites: the subcontractors' own branded sites. The minimum price per service, the platform fee (one for all,
// or one site's own), and pausing a site. The address root, the own-domain price and its grace are in Settings.
export default async function Sites() {
  const me = await requireAdmin('/admin/sites');
  let d: Data;
  try { d = await door<Data>(me, 'admin_read', 'wl_sites'); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  return (
    <>
      <PageTitle title={C.title} sub={sitesSub(d.fee_pct, d.root, dollars(d.domain_price_cents), d.grace_days)} />
      <div className="space-y-6">
        {!d.root ? <p role="status" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">{C.notReady}</p> : null}
        <Card title={C.floors}>
          <p className="mb-3 text-sm text-slate-700">{C.floorsSub}</p>
          <ul className="space-y-3" data-testid="floors">{d.services.map((s) => (
            <li key={s.slug}><ActionForm action={saveFloor} label={C.save} tone="quiet" hidden={{ slug: s.slug }}>
              <label className="text-sm font-semibold">{s.name} {C.floorLabel}<input name="floor" inputMode="decimal" defaultValue={s.floor_cents ? (s.floor_cents / 100).toFixed(2) : ''} className={`${input} w-32`} /></label>
              {!s.floor_cents ? <span className="pb-3 text-sm text-slate-700">{C.closed}</span> : null}
            </ActionForm></li>))}</ul>
        </Card>
        <Card title={`${d.rows.length} site${d.rows.length === 1 ? '' : 's'}`}>
          {d.rows.length === 0 ? <Empty>{C.empty}</Empty> : (
            <Listed id="partner-sites" filters={['Status']} by={d.rows.map((r) => ({ Company: r.brand_name, Started: when(r.live_at), Status: r.status }))}><ul className="divide-y divide-slate-100">{d.rows.map((r) => (
              <li key={r.fleet_id} className="space-y-2 py-4">
                <p className="text-sm"><span className="font-semibold">{r.brand_name}</span> ({r.company}) · <a className="underline" href={r.origin} target="_blank" rel="noopener">{r.origin}</a> · <Pill value={r.status} />{r.live_at ? ` · live since ${when(r.live_at)}` : ''}</p>
                <p className="text-sm text-slate-700">{r.leads} requests · {r.jobs} jobs · fees kept {dollars(r.fees_cents)} · fee {(r.fee_bps / 100).toFixed(2)} percent{r.own_fee ? ' (its own)' : ''}{r.paused_reason ? ` · paused: ${r.paused_reason}` : ''}</p>
                <p className="break-words text-sm text-slate-700" data-testid="site-plan">{sitePlanLine(r)}</p>
                <div className="flex flex-wrap gap-4">
                  <ActionForm action={saveSite} label={C.saveFee} tone="quiet" hidden={{ fleet_id: r.fleet_id }}><label className="text-sm font-semibold">{C.ownFee}<input name="fee_pct" inputMode="decimal" defaultValue={r.own_fee ? (r.fee_bps / 100).toString() : ''} className={`${input} w-24`} /></label></ActionForm>
                  {r.status === 'paused' ? <ActionForm action={saveSite} label={C.unpause} tone="quiet" hidden={{ fleet_id: r.fleet_id, status: 'draft' }} />
                    : <ActionForm action={saveSite} label={C.pause} tone="quiet" hidden={{ fleet_id: r.fleet_id, status: 'paused' }}><label className="text-sm font-semibold">{C.reason}<input name="reason" maxLength={300} className={`${input} w-56 max-w-full`} /></label></ActionForm>}
                  {r.plan?.source === 'granted' ? <ActionForm action={setSitePlan} label={C.proEnd} tone="quiet" hidden={{ fleet_id: r.fleet_id, do: 'end' }} />
                    : r.plan ? null : <ActionForm action={setSitePlan} label={C.pro} tone="quiet" hidden={{ fleet_id: r.fleet_id, do: 'grant' }}>
                      <label className="text-sm font-semibold">{C.proUntil}<input name="until" type="date" className={`${input} w-44`} /></label>
                      <label className="text-sm font-semibold">{C.proNote}<input name="note" maxLength={300} className={`${input} w-56 max-w-full`} /></label></ActionForm>}
                </div>
              </li>))}</ul></Listed>)}
        </Card>
      </div>
    </>
  );
}
