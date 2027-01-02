import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { heatLine, type Heat } from '@/features/staff/heat';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, showable } from '@/lib/db';
import { claimLead, mailCustomer } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';
import { LeadDashboard } from '@almash/kit/lead-dashboard/view';
import { rangeOf, type LeadDashboardData } from '@almash/kit/lead-dashboard';
import '@almash/kit/lead-dashboard/lead-dashboard.css';
import { MailAside } from '@almash/kit/mail-in/MailAside';
import type { MailRow } from '@almash/kit/mail-in/MailList';

interface Lead { id: string; created_at: string; status: string; form: string; in_service_area: boolean | null; heat: Heat; name: string | null; city: string | null; service: string | null; owner_name: string | null; request_number: string | null; opens_at: string | null; claim_until: string | null }
const WHO = [['all', 'Everyone'], ['unassigned', 'No owner'], ['mine', 'Mine']] as const;
const STATUS = [['open', 'Open'], ['new', 'New'], ['contacted', 'Contacted'], ['quoted', 'Quoted'], ['won', 'Won'], ['lost', 'Lost'], ['all', 'All']] as const;

export default async function Leads({ searchParams }: { searchParams: Promise<{ who?: string; status?: string; view?: string; range?: string; before?: string }> }) {
  const me = await requireStaff('/staff/leads');
  const sp = await searchParams;
  const who = WHO.some(([k]) => k === sp.who) ? sp.who! : 'all';
  const status = STATUS.some(([k]) => k === sp.status) ? sp.status! : 'open';
  const mayDash = me.role === 'admin' || me.role === 'sales', dash = mayDash && sp.view === 'dashboard', aside = mayDash && sp.view === 'aside';
  const views = mayDash && <nav aria-label="Views" className="mb-4 flex flex-wrap gap-1 text-sm">{([['/staff/leads', 'List', !dash && !aside], ['/staff/leads?view=dashboard', 'Dashboard', dash], ['/staff/leads?view=aside', 'Set aside', aside]] as const).map(([href, label, on]) => <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`inline-flex min-h-9 items-center rounded-full px-3 ${on ? 'bg-primary text-primary-foreground' : 'bg-slate-100 text-slate-800'}`}>{label}</Link>)}</nav>;
  if (dash) {
    let d: LeadDashboardData | null = null, no = '';
    try { d = await door<LeadDashboardData>(me, 'staff_read', 'lead_dashboard', { range: rangeOf(sp.range) }); } catch (e) { no = showable(e); }
    return <><PageTitle title="Leads" sub="Every way people reach us, and what became of them." />{views}{d ? <LeadDashboard d={d} base="/staff/leads?view=dashboard" words={{ request: 'Quote requests', win: 'Jobs booked', money: 'Value booked' }} /> : <Empty>{no}</Empty>}</>;
  }
  if (aside) {
    const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : undefined, { rows } = await door<{ rows: MailRow[] }>(me, 'staff_read', 'mail_aside', { before });
    return <><PageTitle title="Leads" sub="Emails that made no lead, each with the reason, newest first." />{views}
      <Card title="Set aside"><MailAside rows={rows} time={when} customer={mailCustomer} older={rows.length === 50 ? `/staff/leads?view=aside&before=${encodeURIComponent(rows[49]!.at)}` : undefined}
        look={{ list: 'divide-y divide-slate-100', row: 'space-y-1 py-4', warn: 'inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900', title: 'font-semibold text-slate-900', note: 'text-sm text-slate-700', body: 'mt-2 text-sm text-slate-800', main: 'mt-2 inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground', empty: 'text-sm text-slate-700' }} /></Card></>;
  }
  let leads: Lead[] = [], refused = '';
  try { leads = await door<Lead[]>(me, 'staff_read', 'leads', { who, status }); } catch (e) { refused = showable(e); }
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
            <Listed id="leads" order={!['won', 'lost'].includes(status) ? 'usual' : 'newest'} filters={['Asked for', 'Status', 'Owner']} by={leads.map((l) => ({ Name: l.name, Received: when(l.created_at), 'Asked for': l.service ?? (l.form === 'quote' ? 'Quote' : 'Message'), Status: l.status, Owner: l.owner_name ?? 'No owner' }))}><div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Leads">
              <table className="w-full min-w-[640px] rows-on-phone text-left text-sm" data-testid="leads-table">
                <thead><tr className="border-b border-slate-200 text-slate-700"><th className="py-2 pr-3 font-semibold">Received</th><th className="py-2 pr-3 font-semibold">Who</th><th className="py-2 pr-3 font-semibold">Asked for</th><th className="py-2 pr-3 font-semibold">Where</th><th className="py-2 pr-3 font-semibold">Status</th><th className="py-2 font-semibold">Owner</th></tr></thead>
                <tbody>
                  {leads.map((l) => (
                    <tr key={l.id} className="border-b border-slate-100 align-top">
                      <td className="py-3 pr-3 whitespace-nowrap">{when(l.created_at)}</td>
                      <td className="py-3 pr-3"><Link href={`/staff/leads/${l.id}`} className="inline-flex items-center font-semibold text-slate-900 underline">{l.name ?? 'No name given'}</Link>{l.request_number ? <span className="block text-xs text-slate-700">{l.request_number}</span> : null}{heatLine(l.heat) ? <span className="block text-xs text-slate-700" data-testid="lead-heat">{heatLine(l.heat)}</span> : null}</td>
                      <td className="py-3 pr-3" data-th="Asked for">{l.service ?? (l.form === 'quote' ? 'Quote' : l.form === 'unfinished' ? 'Unfinished form' : 'Message')}</td>
                      <td className="py-3 pr-3" data-th="Where">{l.city ?? 'Not given'}{l.in_service_area === false ? <span className="block text-xs font-semibold text-red-800">Outside the service area</span> : null}</td>
                      <td className="py-3 pr-3"><Pill value={l.status} /></td>
                      <td className="min-w-24 py-3" data-th="Owner">{l.owner_name ? <>{l.owner_name}{l.claim_until ? <span className="block text-xs text-slate-700">until {when(l.claim_until)}</span> : null}</>
                        : l.opens_at ? <span className="text-slate-700">Open to you {when(l.opens_at)}</span> : <ActionForm action={claimLead} label="Take it" hidden={{ id: l.id }} />}</td>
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
