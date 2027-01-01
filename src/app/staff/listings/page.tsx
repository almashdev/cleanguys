import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, Refusal } from '@/lib/db';
import { draftListing, saveListing } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';

interface Listing { id: string; number: string; audience: string; service: string; area: string | null; channel: string; title: string; body: string; link: string; status: string; posted_url: string | null; posted_at: string | null; renew_due: boolean; leads: number; applications: number }
interface Data { rows: Listing[]; services: Array<{ slug: string; name: string; crews: number; needs_contractors: boolean; contractor_listings: number; customer_listings: number }>; areas: Array<{ slug: string; name: string }> }
const CHANNELS: Array<[string, string]> = [['kijiji', 'Kijiji'], ['facebook_marketplace', 'Facebook Marketplace'], ['facebook_group', 'Facebook group'], ['craigslist', 'Craigslist'], ['nextdoor', 'Nextdoor'], ['indeed', 'Indeed'],
  ['google_business', 'Google Business Profile'], ['homestars', 'HomeStars'], ['instagram', 'Instagram'], ['google_ads', 'Google ad'], ['meta_ads', 'Meta ad'], ['other', 'Other']];
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';
const name = (c: string) => CHANNELS.find(([k]) => k === c)?.[1] ?? c;

// Recruiting and listings: ads and marketplace listings per service, to find contractors and to find clients. Each has
// a tracked link, so the leads and applications it brings are counted here.
export default async function Listings() {
  const me = await requireStaff('/staff/listings');
  let d: Data;
  try { d = await door<Data>(me, 'staff_read', 'listings'); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  const need = d.services.filter((s) => s.needs_contractors);
  return (
    <>
      <PageTitle title="Listings" sub="Write it, post it by hand, paste its address here. Leads are counted per listing." />
      <div className="space-y-6">
        <Card title="Where we stand, per service">
          {need.length ? <p className="mb-3 text-sm text-amber-900" role="status">Contractors needed for: {need.map((s) => s.name).join(', ')}.</p> : null}
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Crews and listings per service"><table className="w-full min-w-[32rem] rows-on-phone text-left text-sm"><thead><tr className="text-slate-700"><th className="py-1 pr-3">Service</th><th className="py-1 pr-3">Active crews</th><th className="py-1 pr-3">Listings for contractors</th><th className="py-1">Listings for clients</th></tr></thead>
            <tbody>{d.services.map((s) => <tr key={s.slug} className="border-t border-slate-100"><td className="py-1 pr-3 font-semibold">{s.name}</td><td className="py-1 pr-3" data-th="Active crews">{s.crews}{s.needs_contractors ? ' (needs more)' : ''}</td><td className="py-1 pr-3" data-th="Listings for contractors">{s.contractor_listings}</td><td className="py-1" data-th="Listings for clients">{s.customer_listings}</td></tr>)}</tbody></table></div>
        </Card>
        <Card title="Write a listing">
          <ActionForm action={draftListing} label="Write the draft">
            <label className="text-sm font-semibold">For<select name="audience" className={input}><option value="contractor">Contractors (find crews)</option><option value="customer">Clients (find jobs)</option></select></label>
            <label className="text-sm font-semibold">Service<select name="service" className={input}>{d.services.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select></label>
            <label className="text-sm font-semibold">Area<select name="area" className={input}><option value="">All of the GTA</option>{d.areas.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</select></label>
            <label className="text-sm font-semibold">Where<select name="channel" className={input}>{CHANNELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          </ActionForm>
        </Card>
        <Card title={`Listings (${d.rows.length})`}>
          {d.rows.length === 0 ? <Empty>No listing yet. Write the first one above.</Empty> : <Listed id="listings" filters={['Status', 'For', 'Service']} by={d.rows.map((r) => ({ Title: r.title, Status: r.status, For: r.audience === 'contractor' ? 'Contractors' : 'Clients', Service: r.service, Where: name(r.channel) }))}><ul className="divide-y divide-slate-100" data-testid="listings">{d.rows.map((r) => (
            <li key={r.id} className="space-y-3 py-4 text-sm">
              <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{r.number}</span><Pill value={r.status} /><span>{r.audience === 'contractor' ? 'For contractors' : 'For clients'} · {r.service}{r.area ? ` in ${r.area}` : ''} · {name(r.channel)}</span>
                <span className="text-slate-700">{r.leads} leads · {r.applications} applications{r.posted_at ? ` · posted ${when(r.posted_at)}` : ''}</span>{r.renew_due ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">renew it</span> : null}</p>
              {r.status === 'ended' ? <p className="text-slate-700">{r.title}</p> : (
                <ActionForm action={saveListing} label="Save the text" tone="quiet" hidden={{ id: r.id }}>
                  <label className="w-full text-sm font-semibold">Title<input name="title" defaultValue={r.title} maxLength={120} className={`${input} w-full`} /></label>
                  <label className="w-full text-sm font-semibold">Text<textarea name="body" defaultValue={r.body} rows={6} maxLength={4000} className="mt-1 block w-full rounded-md border border-slate-300 p-2" /></label>
                </ActionForm>)}
              <p className="break-all text-slate-700">Link to put in the listing: <span className="font-mono">{r.link}</span></p>
              {r.status === 'draft' ? (
                <ActionForm action={saveListing} label="Mark as posted" hidden={{ id: r.id, status: 'posted' }}><label className="text-sm font-semibold">Address of the live listing<input name="posted_url" inputMode="url" placeholder="https://" className={`${input} w-72 max-w-full`} /></label></ActionForm>
              ) : r.status === 'posted' ? (
                <div className="flex flex-wrap gap-3">{r.posted_url ? <a className="inline-flex min-h-11 items-center text-teal-800 underline" href={r.posted_url} target="_blank" rel="noopener noreferrer">Open the live listing {r.number}</a> : null}
                  <ActionForm action={saveListing} label="I renewed it" tone="quiet" hidden={{ id: r.id, status: 'renewed' }} /><ActionForm action={saveListing} label="End it" tone="quiet" hidden={{ id: r.id, status: 'ended' }} /></div>
              ) : null}
            </li>))}</ul></Listed>}
        </Card>
      </div>
    </>
  );
}
