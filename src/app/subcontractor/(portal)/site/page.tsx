import Link from 'next/link';
import { COPY } from '@/features/subs/copy';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { dollars } from '@/lib/money';
import { PlanCard } from '@/features/subs/PlanCard';
import { planNote, planShown, type SitePlan } from '@/features/subs/plan';
import { paymentsReady } from '@/integrations/payments';
import { checkDomain, publishSite, saveSite, setDomain } from '@/server/actions/sub';
import { subCall } from '@/server/sub';
import { phoneDisplay } from '@/server/facts';

interface Site extends SitePlan {
  on: boolean; company_status: string; root: string | null; fee_pct: number; service_limit: number | null;
  site: { slug: string; brand_name: string; tagline: string | null; about: string | null; color: string; logo_key: string | null; phone: string | null; email: string | null; status: string; paused_reason: string | null; origin: string; free_origin: string; live_at: string | null;
    domain: { name: string | null; verified: boolean; live: boolean; target: string; txt_name: string | null; token: string } } | null;
  services: Array<{ slug: string; name: string; floor_cents: number | null; from_cents: number | null }>;
  leads: Array<{ id: string; number: string; name: string; service: string; city: string | null; status: string; created_at: string; quote: { number: string; status: string; total_cents: number } | null }>;
}
const input = 'mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2';

// Free and Pro. While cards are off the page says so, and Pro cannot be started.
function Plan({ d }: { d: Site }) {
  const cards = paymentsReady(), note = planNote(d, cards);
  return (
    <Card title={COPY.plan.title}>
      <div className="space-y-3">
        {note ? <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900" role="status" data-testid="plan-note">{note}</p> : null}
        {d.before_plans && !d.old_plan && d.plan.current === 'free' ? <p className="text-sm text-slate-700">{COPY.plan.before}</p> : null}
        {d.old_plan ? null : <PlanCard d={planShown(d, cards)} />}
      </div>
    </Card>);
}

// The own domain: written, proven by the company's own TXT record, open on Pro. Free address first, always.
function DomainCard({ s }: { s: NonNullable<Site['site']> }) {
  const dm = s.domain;
  return (
    <Card title={COPY.site.domainTitle} action={dm.name ? <Pill value={dm.live ? 'live' : 'draft'} /> : undefined}>
      <p className="text-sm text-slate-700" data-testid="free-address">Your free address is <a className="break-all font-semibold underline" href={s.free_origin} target="_blank" rel="noopener">{s.free_origin}</a>. {COPY.site.domainFree}</p>
      <div className="mt-3"><ActionForm action={setDomain} label={dm.name ? 'Save the domain' : 'Add a domain'} tone="quiet">
        <label className="text-sm font-semibold">Your domain<input name="domain" maxLength={200} placeholder="yourcompany.ca" defaultValue={dm.name ?? ''} className={`${input} w-64 max-w-full`} /></label>
      </ActionForm></div>
      {dm.name && !dm.verified ? (
        <div className="mt-4 space-y-3 text-sm" data-testid="domain-record">
          <p>{COPY.site.domainRecords}</p>
          {([['TXT', dm.txt_name, dm.token], ['CNAME', dm.name, dm.target]] as const).map(([type, name, value]) => (
            <dl key={type} className="grid gap-x-3 gap-y-1 rounded-md bg-slate-50 p-3 sm:grid-cols-[5rem_1fr]">
              <dt className="font-semibold">Type</dt><dd className="font-mono text-xs leading-5">{type}</dd>
              <dt className="font-semibold">Name</dt><dd className="break-all font-mono text-xs leading-5">{name}</dd>
              <dt className="font-semibold">Value</dt><dd className="break-all font-mono text-xs leading-5">{value}</dd>
            </dl>))}
          <p className="text-slate-700">{COPY.site.domainAlias}</p>
          <ActionForm action={checkDomain} label="Check my domain" />
        </div>) : null}
      {dm.name && dm.verified ? <p className="mt-4 text-sm" data-testid="domain-state">{dm.live ? COPY.site.domainServes(dm.name) : COPY.site.domainWaits(dm.name)}</p> : null}
    </Card>
  );
}

// The company's own branded site: its name, logo, colour and address, its prices (never below the floor), live or
// offline, and the requests that come in from it, quoted from here in the company's name.
export default async function MySite() {
  const d = await subCall<Site>('wl_site_get');
  const s = d.site;
  if (!d.on) return <><PageTitle title="My site" /><Empty>{COPY.site.off}</Empty></>;
  if (!['active', 'paused'].includes(d.company_status)) return <><PageTitle title="My site" /><Empty>{COPY.site.notReady}</Empty></>;
  return (
    <>
      <PageTitle title="My site" sub={COPY.site.sub(d.fee_pct)} />
      <div className="space-y-6">
        {s ? (
          <Card title="Status" action={<Pill value={s.status} />}>
            {s.status === 'live' ? <p className="text-sm">Live at <a className="font-semibold underline" href={s.origin} target="_blank" rel="noopener">{s.origin}</a>{s.live_at ? ` since ${when(s.live_at)}` : '.'}</p> : s.status === 'paused' ? <p className="text-sm">Paused: {s.paused_reason}</p> : <p className="text-sm">{COPY.site.draft}</p>}
            <div className="mt-4">{s.status === 'live' ? <ActionForm action={publishSite} label="Take the site offline" tone="quiet" hidden={{ live: 'no' }} /> : s.status === 'draft' ? <ActionForm action={publishSite} label="Put the site live" hidden={{ live: 'yes' }} /> : null}</div>
          </Card>) : null}
        {s ? <Plan d={d} /> : null}
        {s ? <DomainCard s={s} /> : null}
        <Card title={s ? 'Your brand and prices' : 'Set up your site'}>
          <ActionForm action={saveSite} label="Save the site">
            <div className="grid w-full gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">Name clients know you by<input name="brand_name" required maxLength={60} defaultValue={s?.brand_name ?? ''} className={input} /></label>
              <label className="text-sm font-semibold">Site name (small letters and dashes){d.root ? <span className="font-normal"> for name.{d.root}</span> : null}<input name="slug" required maxLength={40} pattern="[a-z0-9\-]+" defaultValue={s?.slug ?? ''} className={input} /></label>
              <label className="text-sm font-semibold">Main colour<input name="color" type="color" defaultValue={s?.color ?? '#1e40af'} className={`${input} h-11 w-24`} /></label>
              <label className="text-sm font-semibold">Phone on the site<input name="phone" type="tel" defaultValue={phoneDisplay(s?.phone ?? '')} className={input} /></label>
              <label className="text-sm font-semibold">Email clients write to<input name="email" type="email" required defaultValue={s?.email ?? ''} className={input} /></label>
              <label className="text-sm font-semibold sm:col-span-2">One line about you<input name="tagline" maxLength={120} defaultValue={s?.tagline ?? ''} className={input} /></label>
              <label className="text-sm font-semibold sm:col-span-2">About your company<textarea name="about" maxLength={1500} rows={4} defaultValue={s?.about ?? ''} className={`${input} py-2`} /></label>
              <label className="text-sm font-semibold">Logo (PNG or JPG, optional)<input name="logo" type="file" accept="image/png,image/jpeg" className={input} /></label>
            </div>
            <fieldset className="w-full"><legend className="text-sm font-semibold">Your starting prices before tax (leave empty to not sell a service on your site)</legend>
              {d.service_limit !== null && d.services.length > d.service_limit ? <p className="mt-1 text-sm text-slate-700" data-testid="service-limit">{COPY.site.limit(d.service_limit)}</p> : null}
              <ul className="mt-2 space-y-2">{d.services.map((v) => (
                <li key={v.slug} className="flex flex-wrap items-end gap-3 text-sm"><input type="hidden" name="price_service" value={v.slug} />
                  <label className="font-semibold">{v.name} from ($)<input name="price_from" inputMode="decimal" defaultValue={v.from_cents ? (v.from_cents / 100).toFixed(2) : ''} className={`${input} w-32`} /></label>
                  <span className="pb-3 text-slate-700">{v.floor_cents ? `lowest allowed ${dollars(v.floor_cents)}` : 'not open for partner sites yet'}</span></li>))}</ul>
            </fieldset>
          </ActionForm>
        </Card>
        <Card title={COPY.site.leadsTitle(d.leads.length)}>
          {d.leads.length === 0 ? <Empty>{COPY.site.leadsEmpty}</Empty> : (
            <ul className="divide-y divide-slate-100" data-testid="site-leads">{d.leads.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span><Link href={`/subcontractor/site/leads/${l.id}`} className="font-semibold underline">{l.number} · {l.name}</Link> <span className="text-sm text-slate-700">{l.service}{l.city ? ` · ${l.city}` : ''} · {when(l.created_at)}{l.quote ? ` · quote ${dollars(l.quote.total_cents)}` : ''}</span></span><Pill value={l.status} /></li>))}</ul>)}
        </Card>
      </div>
    </>
  );
}
