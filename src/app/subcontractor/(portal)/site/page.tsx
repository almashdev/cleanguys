import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { dollars } from '@/lib/money';
import { publishSite, saveSite } from '@/server/actions/sub';
import { subCall } from '@/server/sub';

interface Site {
  on: boolean; company_status: string; root: string | null; sender_ready: boolean; fee_pct: number;
  site: { slug: string; custom_domain: string | null; brand_name: string; tagline: string | null; about: string | null; color: string; logo_key: string | null; phone: string | null; email: string | null; status: string; paused_reason: string | null; origin: string; live_at: string | null } | null;
  services: Array<{ slug: string; name: string; floor_cents: number | null; from_cents: number | null }>;
  leads: Array<{ id: string; number: string; name: string; service: string; city: string | null; status: string; created_at: string; quote: { number: string; status: string; total_cents: number } | null }>;
}
const input = 'mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2';

// The company's own branded site: its name, logo, colour and address, its prices (never below the floor), live or
// offline, and the requests that come in from it, quoted from here in the company's name.
export default async function MySite() {
  const d = await subCall<Site>('wl_site_get');
  const s = d.site;
  if (!d.on) return <><PageTitle title="My site" /><Empty>Partner sites are switched off right now.</Empty></>;
  if (!['active', 'paused'].includes(d.company_status)) return <><PageTitle title="My site" /><Empty>Your own booking site opens once your onboarding is done.</Empty></>;
  return (
    <>
      <PageTitle title="My site" sub={`Your own booking site in your name and colours. Clients book you at your prices; ${d.fee_pct} percent of the price before tax is kept as the platform fee on jobs booked there.`} />
      <div className="space-y-6">
        {s ? (
          <Card title="Status" action={<Pill value={s.status} />}>
            {s.status === 'live' ? <p className="text-sm">Live at <a className="font-semibold underline" href={s.origin} target="_blank" rel="noopener">{s.origin}</a>{s.live_at ? ` since ${when(s.live_at)}` : ''}.</p> : s.status === 'paused' ? <p className="text-sm">Paused: {s.paused_reason}</p> : <p className="text-sm">A draft: visitors cannot see it yet.</p>}
            {s.custom_domain ? <p className="mt-2 text-sm text-slate-700">For your own domain, add a DNS record at your domain provider: a CNAME from {s.custom_domain} to {d.root ? `sites.${d.root}` : 'the address Dispatch gives you'}. The secure certificate is made automatically the first time the site opens.</p> : null}
            <div className="mt-4">{s.status === 'live' ? <ActionForm action={publishSite} label="Take the site offline" tone="quiet" hidden={{ live: 'no' }} /> : s.status === 'draft' ? <ActionForm action={publishSite} label="Put the site live" hidden={{ live: 'yes' }} /> : null}</div>
          </Card>) : null}
        <Card title={s ? 'Your brand and prices' : 'Set up your site'}>
          <ActionForm action={saveSite} label="Save the site">
            <div className="grid w-full gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">Name clients know you by<input name="brand_name" required maxLength={60} defaultValue={s?.brand_name ?? ''} className={input} /></label>
              <label className="text-sm font-semibold">Site name (small letters and dashes){d.root ? <span className="font-normal"> for name.{d.root}</span> : null}<input name="slug" required maxLength={40} pattern="[a-z0-9-]+" defaultValue={s?.slug ?? ''} className={input} /></label>
              <label className="text-sm font-semibold">Your own domain (optional)<input name="custom_domain" maxLength={200} placeholder="yourcompany.ca" defaultValue={s?.custom_domain ?? ''} className={input} /></label>
              <label className="text-sm font-semibold">Main colour<input name="color" type="color" defaultValue={s?.color ?? '#1e40af'} className={`${input} h-11 w-24`} /></label>
              <label className="text-sm font-semibold">Phone on the site<input name="phone" type="tel" defaultValue={s?.phone ?? ''} className={input} /></label>
              <label className="text-sm font-semibold">Email clients write to<input name="email" type="email" required defaultValue={s?.email ?? ''} className={input} /></label>
              <label className="text-sm font-semibold sm:col-span-2">One line about you<input name="tagline" maxLength={120} defaultValue={s?.tagline ?? ''} className={input} /></label>
              <label className="text-sm font-semibold sm:col-span-2">About your company<textarea name="about" maxLength={1500} rows={4} defaultValue={s?.about ?? ''} className={`${input} py-2`} /></label>
              <label className="text-sm font-semibold">Logo (PNG or JPG, optional)<input name="logo" type="file" accept="image/png,image/jpeg" className={input} /></label>
            </div>
            <fieldset className="w-full"><legend className="text-sm font-semibold">Your starting prices before tax (leave empty to not sell a service on your site)</legend>
              <ul className="mt-2 space-y-2">{d.services.map((v) => (
                <li key={v.slug} className="flex flex-wrap items-end gap-3 text-sm"><input type="hidden" name="price_service" value={v.slug} />
                  <label className="font-semibold">{v.name} from ($)<input name="price_from" inputMode="decimal" defaultValue={v.from_cents ? (v.from_cents / 100).toFixed(2) : ''} className={`${input} w-32`} /></label>
                  <span className="pb-3 text-slate-700">{v.floor_cents ? `lowest allowed ${dollars(v.floor_cents)}` : 'not open for partner sites yet'}</span></li>))}</ul>
            </fieldset>
          </ActionForm>
        </Card>
        <Card title={`Requests from your site (${d.leads.length})`}>
          {d.leads.length === 0 ? <Empty>No request yet. They arrive here and by email.</Empty> : (
            <ul className="divide-y divide-slate-100" data-testid="site-leads">{d.leads.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span><Link href={`/subcontractor/site/leads/${l.id}`} className="font-semibold underline">{l.number} · {l.name}</Link> <span className="text-sm text-slate-700">{l.service}{l.city ? ` · ${l.city}` : ''} · {when(l.created_at)}{l.quote ? ` · quote ${dollars(l.quote.total_cents)}` : ''}</span></span><Pill value={l.status} /></li>))}</ul>)}
        </Card>
      </div>
    </>
  );
}
