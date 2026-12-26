import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { Listed } from '@/features/staff/Listed';
import { door } from '@/lib/db';
import { dollars } from '@/lib/money';
import { savePromo } from '@/server/actions/staff';
import { requireAdmin } from '@/server/session';
import { ReferralsCard, SeasonCard, type Referral, type Season } from '@/features/admin/Offers';

interface Code { code: string; label: string; percent_bps: number | null; amount_cents: number | null; starts_on: string | null; ends_on: string | null; max_uses: number | null; uses: number; active: boolean }
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';

// Seasonal codes clients or Sales put on a quote. A code counts as used when its quote is booked.
export default async function Promos() {
  const me = await requireAdmin('/staff/promos');
  const [rows, refer, season] = await Promise.all([door<Code[]>(me, 'admin_read', 'promos'), door<Referral[]>(me, 'admin_read', 'refer_list'), door<Season>(me, 'admin_read', 'season_preview')]);
  return (
    <>
      <PageTitle title="Promo codes" sub="Percent or dollars off a quote. Prize game codes work on quotes too." />
      <div className="space-y-6">
        <Card title="Add or change a code">
          <ActionForm action={savePromo} label="Save the code">
            <label className="text-sm font-semibold">Code<input name="code" maxLength={20} className={`${input} w-36 uppercase`} /></label>
            <label className="text-sm font-semibold">Name clients see<input name="label" maxLength={60} placeholder="10% off spring cleaning" className={`${input} w-64 max-w-full`} /></label>
            <label className="text-sm font-semibold">Percent off<input name="percent" inputMode="decimal" className={`${input} w-24`} /></label>
            <label className="text-sm font-semibold">Or dollars off<input name="amount" inputMode="decimal" className={`${input} w-24`} /></label>
            <label className="text-sm font-semibold">From<input type="date" name="starts_on" className={input} /></label>
            <label className="text-sm font-semibold">Until<input type="date" name="ends_on" className={input} /></label>
            <label className="text-sm font-semibold">Uses (optional)<input name="max_uses" inputMode="numeric" className={`${input} w-24`} /></label>
            <label className="text-sm font-semibold">State<select name="active" className={input}><option value="on">On</option><option value="off">Off</option></select></label>
          </ActionForm>
        </Card>
        <Card title="Codes">{rows.length ? <Listed id="promo-codes" filters={['Status']} by={rows.map((c) => ({ Code: c.code, Status: c.active ? 'On' : 'Off' }))}><ul className="divide-y divide-slate-100 text-sm">{rows.map((c) => <li key={c.code} className="flex flex-wrap justify-between gap-2 py-2"><span><span className="font-semibold">{c.code}</span> · {c.label} · {c.percent_bps ? `${c.percent_bps / 100}% off` : `${dollars(c.amount_cents)} off`}{c.starts_on || c.ends_on ? ` · ${c.starts_on ?? 'now'} to ${c.ends_on ?? 'open'}` : ''} · used {c.uses}{c.max_uses ? ` of ${c.max_uses}` : ''}</span><Pill value={c.active ? 'on' : 'off'} /></li>)}</ul></Listed> : <Empty>No code yet.</Empty>}</Card>
        <ReferralsCard rows={refer} />
        <SeasonCard s={season} />
      </div>
    </>
  );
}
