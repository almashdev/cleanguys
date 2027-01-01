import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty } from '@/features/staff/ui';
import { QUOTE_ASKS, type Ask } from '@/lib/quote-options';
import { saveQuoteRate } from '@/server/actions/staff';
import { ADMIN_COPY } from './copy';

export interface QuoteRate { slug: string; name: string; asks: Ask[]; base_cents: number | null; storey_cents: number | null; medium_pct: number | null; large_pct: number | null; xlarge_pct: number | null; spread_pct: number | null; covers: string | null; on: boolean }
const C = ADMIN_COPY.quoteRates;
const box = 'mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2';
const dollars = (c: number | null) => (c === null ? '' : (c / 100).toFixed(2));

/** The rates behind the price range on the quote form. A service with no base price or no spread shows no range. */
export function QuoteRates({ rates }: { rates: QuoteRate[] }) {
  return (
    <Card title={C.title}>
      <p className="mb-4 max-w-3xl text-sm text-slate-700">{C.sub}</p>
      {rates.length ? (
        <ul className="divide-y divide-slate-200">
          {rates.map((r) => {
            const size = QUOTE_ASKS.find((q) => q.key !== 'storeys' && r.asks.includes(q.key));
            const label = (v: string) => size?.options.find((o) => o.value === v)?.label ?? v;
            const field = (name: string, text: string, value: string, hint?: string) => (
              <label className="w-full text-sm font-semibold sm:w-44">{text}<input name={name} defaultValue={value} inputMode="decimal" maxLength={10} className={box} />{hint ? <span className="block text-xs font-normal text-slate-700">{hint}</span> : null}</label>);
            return (
              <li key={r.slug} className="py-4" data-testid={`rate-${r.slug}`}>
                <h3 className="mb-2 text-sm font-bold text-slate-900">{r.name} <span className={`ml-2 rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.on ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-800'}`}>{r.on ? (r.spread_pct === 0 ? C.set : C.on) : C.off}</span></h3>
                <ActionForm action={saveQuoteRate} label={C.save} tone="quiet" hidden={{ slug: r.slug }}>
                  {field('base', C.base, dollars(r.base_cents), [size ? label('small') : null, r.asks.includes('storeys') ? '1 storey' : null].filter(Boolean).join(', '))}
                  {r.asks.includes('storeys') ? field('storey', C.storey, dollars(r.storey_cents), C.storeyHint) : null}
                  {size ? (['medium', 'large', 'xlarge'] as const).map((k) => <span key={k} className="contents">{field(`${k}_pct`, C.size, r[`${k}_pct`] === null ? '' : String(r[`${k}_pct`]), label(k))}</span>) : null}
                  {field('spread_pct', C.spread, r.spread_pct === null ? '' : String(r.spread_pct), C.spreadHint)}
                  <label className="w-full text-sm font-semibold sm:w-44">{C.covers}<input name="covers" defaultValue={r.covers ?? ''} maxLength={40} className={box} /><span className="block text-xs font-normal text-slate-700">{C.coversHint}</span></label>
                </ActionForm>
              </li>);
          })}
        </ul>
      ) : <Empty>{C.empty}</Empty>}
    </Card>
  );
}
