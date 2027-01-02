import { ClientForm } from '@/features/client/ClientForm';
import { field, labelCls } from '@/features/client/fields';
import { dollars, longDay } from '@/lib/money';
import { handOverCompany } from '@/server/actions/refer';
import { FINDER_STATUS, type CrewLeadStatus } from './crew-leads';

export interface Finder { open: boolean; fee_cents: number; rows: Array<{ company: string; on: string; status: CrewLeadStatus; fee_cents: number }> }
/** The crew company finder's part of their own page: hand over a company, and where each one stands (0252). */
export function FinderPart({ finder, token }: { finder: Finder; token: string }) {
  return (
    <>
      <section data-testid="finder-form"><h2 className="font-heading text-2xl font-bold">Hand over a company</h2>
        {finder.open ? <><p className="mb-4 mt-2">Talk to them first. We call only companies that agreed.</p>
          <ClientForm action={handOverCompany} label="Hand it over" hidden={{ token }} testId="finder-company">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelCls}>Company name<input name="company" required maxLength={120} autoComplete="off" className={field} /></label>
              <label className={labelCls}>Person we talk to<input name="contact" required maxLength={120} autoComplete="off" className={field} /></label>
              <label className={labelCls}>Their phone<input name="phone" type="tel" maxLength={40} autoComplete="off" className={field} /></label>
              <label className={labelCls}>Their email<input name="email" type="email" maxLength={200} autoComplete="off" className={field} /></label>
              <label className={labelCls}>City (optional)<input name="city" maxLength={80} autoComplete="off" className={field} /></label>
            </div>
            <label className={labelCls}>What do they do? (optional)<textarea name="note" rows={3} maxLength={1000} className={`${field} py-2`} /></label>
            <label className="flex min-h-11 items-center gap-3 text-base"><input type="checkbox" name="agreed" required className="h-5 w-5 shrink-0" />They agreed that CleanGuys calls or emails them about work.</label>
          </ClientForm></> : <p className="mt-2" role="status">We take no new companies right now. What you earned stays yours.</p>}
      </section>
      <section><h2 className="font-heading text-2xl font-bold">Your companies</h2>
        {finder.rows.length ? <ul className="mt-3 divide-y divide-border" data-testid="finder-companies">{finder.rows.map((r, i) => <li key={i} className="flex justify-between gap-4 py-3"><span className="min-w-0 break-words">{r.company}<span className="block text-base text-muted-foreground">{longDay(r.on)}. {FINDER_STATUS[r.status]}</span></span>{r.status === 'closed' ? null : <span className="shrink-0 font-semibold">{dollars(r.fee_cents)}{r.status === 'active' ? '' : <span className="block text-base font-normal text-muted-foreground">when active</span>}</span>}</li>)}</ul>
          : <p className="mt-3 text-muted-foreground">No company yet. The first one shows here when you hand it over.</p>}</section>
    </>
  );
}
