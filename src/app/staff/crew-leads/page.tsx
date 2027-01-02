import Link from 'next/link';
import { Listed } from '@almash/kit/list/listed';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { CREW_LEAD_STATUS, type CrewLeadStatus } from '@/features/referrals/crew-leads';
import { door, Refusal } from '@/lib/db';
import { dollars } from '@/lib/money';
import { crewLeadDo } from '@/server/actions/referrals';
import { phoneDisplay } from '@/server/facts';
import { requireStaff } from '@/server/session';

interface Row { id: string; created_at: string; company: string; contact: string; email: string | null; phone: string | null; city: string | null; note: string | null; status: CrewLeadStatus; why: string | null; fee_cents: number;
  finder: string; owner_id: string | null; owner_name: string | null; mine: boolean; fleet_id: string | null; active_at: string | null }
interface One extends Row { history: Array<{ at: string; from: string | null; to: string; by: string | null }>; applications: Array<{ id: string; name: string; status: string }> }
const input = 'mt-1 block min-h-11 max-w-full rounded-md border border-slate-300 bg-white px-2';
const say = (s: string) => CREW_LEAD_STATUS[s as CrewLeadStatus] ?? s;

// Crew companies that finders hand over (0252): a closer takes one, calls, sends the application, and the status follows it.
export default async function CrewLeads({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const me = await requireStaff('/staff/crew-leads');
  const { id } = await searchParams;
  let d: { open: boolean; rows: Row[]; one: One | null };
  try { d = await door(me, 'staff_read', 'crew_leads', id ? { id } : {}); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  const o = d.one, mine = !!o && (o.mine || me.role === 'admin'), before = !!o && ['new', 'talking', 'invited'].includes(o.status);
  const press = (what: string, label: string, quiet = true) => <ActionForm action={crewLeadDo} label={label} tone={quiet ? 'quiet' : 'primary'} hidden={{ id: o!.id, do: what }} />;
  return (
    <>
      <PageTitle title="Crew companies to call" sub="Companies our finders handed over. Take one, call them, and send the application." />
      <div className="space-y-6">
        {o ? (
          <Card title={o.company} action={<Pill value={say(o.status)} />}>
            <div data-testid="crew-lead-one" className="space-y-5 text-sm">
              <dl className="grid gap-3 sm:grid-cols-2">{([['Person', o.contact], ['Phone', o.phone ? <a key="p" className="underline" href={`tel:${o.phone}`}>{phoneDisplay(o.phone)}</a> : 'Not given'], ['Email', o.email ? <a key="e" className="break-all underline" href={`mailto:${o.email}`}>{o.email}</a> : 'Not given'], ['City', o.city ?? 'Not given'],
                ['Handed over', `${o.finder}, ${when(o.created_at)}`], ['Fee when active', dollars(o.fee_cents)], ['With', o.owner_name ?? 'Nobody yet']] as const).map(([k, x]) => <div key={k}><dt className="text-slate-700">{k}</dt><dd className="font-semibold">{x}</dd></div>)}</dl>
              {o.note ? <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3">{o.note}</p> : null}
              {o.fleet_id ? <p><Link className="font-semibold underline" href={`/staff/subcontractors/${o.fleet_id}`}>Open their application</Link></p> : null}
              {o.why ? <p>Closed because: {o.why}</p> : null}
              {before && !o.owner_id ? press('take', 'Take this company', false) : null}
              {mine && o.owner_id ? <div className="space-y-4">
                <div className="flex flex-wrap gap-3">
                  {o.status === 'new' ? press('talked', 'We talked', false) : null}
                  {['new', 'talking'].includes(o.status) && o.email ? press('invite', 'Send the application', o.status === 'new') : null}
                  {before ? press('release', 'Give it back') : null}
                  {o.status === 'closed' && !o.fleet_id ? press('reopen', 'Open it again') : null}
                </div>
                {['new', 'talking'].includes(o.status) && !o.email ? <p>There is no email address for the application. Help them apply on the site, then join the application here.</p> : null}
                {o.applications.length && o.status !== 'closed' ? <details><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline">They applied with another address</summary>
                  <ActionForm action={crewLeadDo} label="Join the application" tone="quiet" hidden={{ id: o.id, do: 'join' }}>
                    <label className="font-semibold">Application<select name="fleet_id" defaultValue="" required className={input}><option value="" disabled>Choose the company</option>{o.applications.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.status})</option>)}</select></label>
                  </ActionForm></details> : null}
                {before && !o.fleet_id ? <details><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline">It did not work out</summary>
                  <ActionForm action={crewLeadDo} label="Close it" tone="quiet" hidden={{ id: o.id, do: 'close' }}>
                    <label className="w-full font-semibold">Why (only staff read it)<input name="why" required minLength={3} maxLength={300} className={`${input} w-full`} /></label>
                  </ActionForm></details> : null}
              </div> : o.owner_id && before ? <p>{o.owner_name} has this company.</p> : null}
              {o.history.length ? <div><h3 className="font-bold">History</h3><ul className="mt-1 space-y-1">{o.history.map((h, i) => <li key={i}>{h.from ? `${say(h.from)} to ` : ''}{say(h.to)} · {h.by ?? 'by itself'} · {when(h.at)}</li>)}</ul></div> : null}
            </div>
          </Card>) : id ? <Empty>That company was not found.</Empty> : null}
        <Card title={`Companies (${d.rows.length})`}>
          {d.rows.length ? <Listed id="crew-leads" order="newest" filters={['Status', 'With', 'Finder']} by={d.rows.map((r) => ({ Company: r.company, Received: when(r.created_at), Status: say(r.status), With: r.owner_name ?? 'Nobody yet', Finder: r.finder }))}><ul className="divide-y divide-slate-100 text-sm" data-testid="crew-lead-list">{d.rows.map((r) => (
            <li key={r.id}><Link href={`/staff/crew-leads?id=${r.id}`} aria-current={r.id === id ? 'true' : undefined} className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 hover:underline">
              <span><span className="font-semibold">{r.company}</span> · {r.city ?? 'No city'} · {r.owner_name ?? 'Nobody yet'}</span><span><Pill value={say(r.status)} /> {when(r.created_at)}</span></Link></li>))}</ul></Listed>
            : <Empty>{d.open ? 'No company yet. A finder hands them over on their own page.' : 'Crew company finders are off. An Admin switches them on in Settings, Referral partners.'}</Empty>}
        </Card>
      </div>
    </>
  );
}
