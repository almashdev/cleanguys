import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { door, Refusal } from '@/lib/db';
import { dollars } from '@/lib/money';
import { saveFloor, saveSite } from '@/server/actions/subs-staff';
import { requireAdmin } from '@/server/session';

interface Data { fee_pct: number; root: string; sender: string; services: Array<{ slug: string; name: string; floor_cents: number | null }>;
  rows: Array<{ fleet_id: string; company: string; brand_name: string; status: string; origin: string; fee_bps: number; own_fee: boolean; paused_reason: string | null; live_at: string | null; leads: number; jobs: number; fees_cents: number }> }
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';

// Partner sites: the subcontractors' own branded sites. The minimum price per service, the platform fee (one for all,
// or one site's own), and pausing a site. The partner root domain and sender address are in Settings.
export default async function Sites() {
  const me = await requireAdmin('/admin/sites');
  let d: Data;
  try { d = await door<Data>(me, 'admin_read', 'wl_sites'); } catch (e) { if (e instanceof Refusal) return <Empty>{e.message}</Empty>; throw e; }
  return (
    <>
      <PageTitle title="Partner sites" sub={`Subcontractors' own booking sites. Standard platform fee ${d.fee_pct} percent of the price before tax. Root domain: ${d.root || 'not set'}. Sender: ${d.sender || 'not set'} (Settings, section partner sites).`} />
      <div className="space-y-6">
        {!d.root || !d.sender ? <p role="status" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">Sites can go live once the partner root domain and the sender address are set in Settings. Until then companies can build their site as a draft.</p> : null}
        <Card title="Minimum prices (before tax)">
          <p className="mb-3 text-sm text-slate-700">A partner site cannot sell a service below its minimum, and a service with no minimum cannot be sold on partner sites at all.</p>
          <ul className="space-y-3" data-testid="floors">{d.services.map((s) => (
            <li key={s.slug}><ActionForm action={saveFloor} label="Save" tone="quiet" hidden={{ slug: s.slug }}>
              <label className="text-sm font-semibold">{s.name} minimum ($)<input name="floor" inputMode="decimal" defaultValue={s.floor_cents ? (s.floor_cents / 100).toFixed(2) : ''} className={`${input} w-32`} /></label>
              {!s.floor_cents ? <span className="pb-3 text-sm text-slate-700">not open for partner sites</span> : null}
            </ActionForm></li>))}</ul>
        </Card>
        <Card title={`${d.rows.length} site${d.rows.length === 1 ? '' : 's'}`}>
          {d.rows.length === 0 ? <Empty>No company has made a site yet.</Empty> : (
            <ul className="divide-y divide-slate-100">{d.rows.map((r) => (
              <li key={r.fleet_id} className="space-y-2 py-4">
                <p className="text-sm"><span className="font-semibold">{r.brand_name}</span> ({r.company}) · <a className="underline" href={r.origin} target="_blank" rel="noopener">{r.origin}</a> · <Pill value={r.status} />{r.live_at ? ` · live since ${when(r.live_at)}` : ''}</p>
                <p className="text-sm text-slate-700">{r.leads} requests · {r.jobs} jobs · fees kept {dollars(r.fees_cents)} · fee {(r.fee_bps / 100).toFixed(2)} percent{r.own_fee ? ' (its own)' : ''}{r.paused_reason ? ` · paused: ${r.paused_reason}` : ''}</p>
                <div className="flex flex-wrap gap-4">
                  <ActionForm action={saveSite} label="Save the fee" tone="quiet" hidden={{ fleet_id: r.fleet_id }}><label className="text-sm font-semibold">Own fee (percent, empty for the standard)<input name="fee_pct" inputMode="decimal" defaultValue={r.own_fee ? (r.fee_bps / 100).toString() : ''} className={`${input} w-24`} /></label></ActionForm>
                  {r.status === 'paused' ? <ActionForm action={saveSite} label="Unpause (back to draft)" tone="quiet" hidden={{ fleet_id: r.fleet_id, status: 'draft' }} />
                    : <ActionForm action={saveSite} label="Pause the site" tone="quiet" hidden={{ fleet_id: r.fleet_id, status: 'paused' }}><label className="text-sm font-semibold">Reason<input name="reason" maxLength={300} className={`${input} w-56 max-w-full`} /></label></ActionForm>}
                </div>
              </li>))}</ul>)}
        </Card>
      </div>
    </>
  );
}
