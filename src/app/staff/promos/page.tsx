import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door } from '@/lib/db';
import { dollars } from '@/lib/money';
import { savePromo } from '@/server/actions/staff';
import { requireAdmin } from '@/server/session';
import { ReferralsCard, SeasonCard, type Referral, type Season } from '@/features/admin/Offers';
import { DeskFilters } from '@/features/admin/desk-ui';
import { Greetings } from '@/features/admin/Greetings';
import type { GreetingList } from '@almash/kit/greetings/model';

interface Code { code: string; label: string; percent_bps: number | null; amount_cents: number | null; starts_on: string | null; ends_on: string | null; max_uses: number | null; max_cents: number | null; once_per_client: boolean; uses: number; active: boolean }
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';

// Seasonal codes clients or Sales put on a quote. A code counts as used when its quote is booked.
const views = (greetings: boolean) => <DeskFilters label="Offers" items={[{ href: '/staff/promos', text: 'Codes', on: !greetings }, { href: '/staff/promos?view=greetings', text: 'Holiday greetings', on: greetings }]} />;

export default async function Promos({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const me = await requireAdmin('/staff/promos');
  if ((await searchParams).view === 'greetings') return <><PageTitle title="Promo codes" />{views(true)}<Greetings data={await door<GreetingList & { ready: boolean }>(me, 'admin_read', 'greetings')} /></>;
  const [rows, refer, season] = await Promise.all([door<Code[]>(me, 'admin_read', 'promos'), door<Referral[]>(me, 'admin_read', 'refer_list'), door<Season>(me, 'admin_read', 'season_preview')]);
  return (
    <>
      <PageTitle title="Promo codes" sub="Percent or dollars off a quote. Prize game codes work on quotes too." />
      {views(false)}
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
