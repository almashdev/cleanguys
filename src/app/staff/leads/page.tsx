import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { heatLine, hottest, OPEN_LEAD, type Heat, type Warm } from '@/features/staff/heat';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, showable } from '@/lib/db';
import { claimLead } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';
import { LeadDashboard } from '@almash/kit/lead-dashboard/view';
import { rangeOf, type LeadDashboardData } from '@almash/kit/lead-dashboard';
import '@almash/kit/lead-dashboard/lead-dashboard.css';

interface Lead extends Warm { id: string; name: string | null; city: string | null; service: string | null; owner_name: string | null; request_number: string | null }
const WHO = [['all', 'Everyone'], ['unassigned', 'No owner'], ['mine', 'Mine']] as const;
const STATUS = [['open', 'Open'], ['new', 'New'], ['contacted', 'Contacted'], ['quoted', 'Quoted'], ['won', 'Won'], ['lost', 'Lost'], ['all', 'All']] as const;

export default async function Leads({ searchParams }: { searchParams: Promise<{ who?: string; status?: string; view?: string; range?: string }> }) {
  const me = await requireStaff('/staff/leads');
  const sp = await searchParams;
  const who = WHO.some(([k]) => k === sp.who) ? sp.who! : 'all';
  const status = STATUS.some(([k]) => k === sp.status) ? sp.status! : 'open';
  const mayDash = me.role === 'admin' || me.role === 'sales', dash = mayDash && sp.view === 'dashboard';
  const views = mayDash && <nav aria-label="Views" className="mb-4 flex flex-wrap gap-1 text-sm">{([['/staff/leads', 'List', !dash], ['/staff/leads?view=dashboard', 'Dashboard', dash]] as const).map(([href, label, on]) => <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`inline-flex min-h-9 items-center rounded-full px-3 ${on ? 'bg-primary text-primary-foreground' : 'bg-slate-100 text-slate-800'}`}>{label}</Link>)}</nav>;
  if (dash) {
    let d: LeadDashboardData | null = null, no = '';
    try { d = await door<LeadDashboardData>(me, 'staff_read', 'lead_dashboard', { range: rangeOf(sp.range) }); } catch (e) { no = showable(e); }
    return <><PageTitle title="Leads" sub="Every way people reach us, and what became of them." />{views}{d ? <LeadDashboard d={d} base="/staff/leads?view=dashboard" words={{ request: 'Quote requests', win: 'Jobs booked', money: 'Value booked' }} /> : <Empty>{no}</Empty>}</>;
  }
  let leads: Array<Lead & { heat: Heat }> = [], refused = '';
  try { leads = hottest(await door<Lead[]>(me, 'staff_read', 'leads', { who, status }), new Date().getTime()); } catch (e) { refused = showable(e); }
  const link = (w: string, s: string) => `/staff/leads?who=${w}&status=${s}`;
  return (
    <>
      <PageTitle title="Leads" sub="The ones to call now are first. Take a lead to make it yours." />
      {views}
      {refused ? <Empty>{refused}</Empty> : (
        <Card title={`${leads.length} lead${leads.length === 1 ? '' : 's'}`}>
          <div className="mb-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <p className="flex flex-wrap items-center gap-1">{WHO.map(([k, l]) => <Link key={k} href={link(k, status)} aria-current={who === k ? 'true' : undefined} className={`inline-flex min-h-9 items-center rounded-full px-3 ${who === k ? 'bg-primary text-primary-foreground' : 'bg-slate-100 text-slate-800'}`}>{l}</Link>)}</p>
            <p className="flex flex-wrap items-center gap-1">{STATUS.map(([k, l]) => <Link key={k} href={link(who, k)} aria-current={status === k ? 'true' : undefined} className={`inline-flex min-h-9 items-center rounded-full px-3 ${status === k ? 'bg-primary text-primary-foreground' : 'bg-slate-100 text-slate-800'}`}>{l}</Link>)}</p>
          </div>
          {leads.length === 0 ? <Empty>No leads match. When someone sends a form it shows here within seconds.</Empty> : (
            <Listed id="leads" order={status === 'all' || status === 'open' || OPEN_LEAD.includes(status) ? 'usual' : 'newest'} filters={['Asked for', 'Status', 'Owner']} by={leads.map((l) => ({ Name: l.name, Received: when(l.created_at), 'Asked for': l.service ?? (l.form === 'quote' ? 'Quote' : 'Message'), Status: l.status, Owner: l.owner_name ?? 'No owner' }))}><div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Leads">
              <table className="w-full min-w-[640px] rows-on-phone text-left text-sm" data-testid="leads-table">
                <thead><tr className="border-b border-slate-200 text-slate-700"><th className="py-2 pr-3 font-semibold">Received</th><th className="py-2 pr-3 font-semibold">Who</th><th className="py-2 pr-3 font-semibold">Asked for</th><th className="py-2 pr-3 font-semibold">Where</th><th className="py-2 pr-3 font-semibold">Status</th><th className="py-2 font-semibold">Owner</th></tr></thead>
                <tbody>
                  {leads.map((l) => (
                    <tr key={l.id} className="border-b border-slate-100 align-top">
                      <td className="py-3 pr-3 whitespace-nowrap">{when(l.created_at)}</td>
                      <td className="py-3 pr-3"><Link href={`/staff/leads/${l.id}`} className="font-semibold text-slate-900 underline">{l.name ?? 'No name given'}</Link>{l.request_number ? <span className="block text-xs text-slate-700">{l.request_number}</span> : null}{heatLine(l.heat) ? <span className="block text-xs text-slate-700" data-testid="lead-heat">{heatLine(l.heat)}</span> : null}</td>
                      <td className="py-3 pr-3" data-th="Asked for">{l.service ?? (l.form === 'quote' ? 'Quote' : l.form === 'unfinished' ? 'Unfinished form' : 'Message')}</td>
                      <td className="py-3 pr-3" data-th="Where">{l.city ?? 'Not given'}{l.in_service_area === false ? <span className="block text-xs font-semibold text-red-800">Outside the service area</span> : null}</td>
                      <td className="py-3 pr-3"><Pill value={l.status} /></td>
                      <td className="min-w-24 py-3" data-th="Owner">{l.owner_name ?? <ActionForm action={claimLead} label="Take it" hidden={{ id: l.id }} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div></Listed>
          )}
        </Card>
      )}
    </>
  );
}
