import { ADMIN_COPY } from '@/features/admin/copy';
import { deskInput } from '@/features/admin/desk-ui';
import { adminServices } from '@/features/admin/legacy';
import { QuoteRates, type QuoteRate } from '@/features/admin/QuoteRates';
import { ActionForm } from '@/features/staff/ActionForm';
import { Empty, PageTitle, Pill } from '@/features/staff/ui';
import { Listed } from '@/features/staff/Listed';
import { door } from '@/lib/db';
import { dollars } from '@/lib/money';
import { saveDeskService } from '@/server/actions/admin-desk';
import { requireAdmin } from '@/server/session';

const C = ADMIN_COPY.services;

export default async function AdminServicesPage() {
  const me = await requireAdmin('/admin/services');
  const [rows, rates] = await Promise.all([adminServices(me), door<QuoteRate[]>(me, 'admin_read', 'quote_rates')]);
  return (
    <>
      <PageTitle title={C.title} sub={C.sub} />
      {rows.length ? (
        <Listed id="desk-services" filters={['Status']} by={rows.map((s) => ({ Service: s.name, Status: s.active ? C.active : C.inactive }))}><ul className="space-y-4" data-testid="desk-services">{rows.map((s) => (
          <li key={s.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">{s.name}</h2><Pill value={s.active ? C.active : C.inactive} />
            </div>
            <p className="mt-1 text-sm text-slate-700">{s.base_price_cad ? `${C.cols.price} ${dollars(Math.round(Number(s.base_price_cad) * 100))}${s.unit ? ` ${s.unit}` : ''}` : C.notSet}</p>
            <details className="mt-1">
              <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-teal-800 underline">{C.edit}<span className="sr-only"> {s.name}</span></summary>
              <div className="mt-2">
                <ActionForm action={saveDeskService} label={C.save} hidden={{ slug: s.id }}>
                  <label className="w-full text-sm font-semibold sm:w-56">{C.basePrice}<input name="price" inputMode="decimal" maxLength={12} defaultValue={s.base_price_cad ?? ''} className={deskInput} /></label>
                  <label className="w-full text-sm font-semibold sm:w-56">{C.unit}<input name="unit" maxLength={40} defaultValue={s.unit ?? ''} className={deskInput} /></label>
                  <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name="active" defaultChecked={s.active} className="h-5 w-5 accent-teal-700" />{C.active}</label>
                </ActionForm>
              </div>
            </details>
          </li>))}</ul></Listed>
      ) : <Empty>{C.empty}</Empty>}
      <div className="mt-6"><QuoteRates rates={rates} /></div>
    </>
  );
}
