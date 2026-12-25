import Link from 'next/link';
import { COPY } from '@/features/subs/copy';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { STEP_LABEL } from '@/features/subs/labels';
import { directions } from '@/lib/maps';
import { dollars, longDay } from '@/lib/money';
import { readNotices } from '@/server/actions/sub';
import { subCall, type SubHome, type SubJobRow } from '@/server/sub';

const tap = 'inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold';
const slot = (j: SubJobRow) => [j.start?.slice(0, 5), j.end?.slice(0, 5)].filter(Boolean).join(' to ');

// The portal's home: the next thing first. Setting up: the steps left. Active: open offers, today, coming up.
export default async function SubHomePage() {
  const h = await subCall<SubHome>('sub_home');
  const left = Object.entries(h.steps).filter(([, ok]) => !ok).map(([k]) => STEP_LABEL[k] ?? k);
  const route = h.today.map((j) => j.address).filter(Boolean);
  const first = (h.company.contact_name ?? '').split(' ')[0];
  return (
    <>
      <PageTitle title={COPY.home.greeting(first, h.company.name)} sub={h.company.status === 'active' ? COPY.home.sub : undefined} />
      <div className="space-y-6">
        {h.company.status === 'onboarding' ? (
          <Card title={COPY.home.finishTitle}>
            <p className="text-sm">{COPY.home.finish(left)}</p>
            <p className="mt-3"><Link href="/subcontractor/onboarding" className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">{COPY.home.finishButton}</Link></p>
          </Card>) : null}
        {h.company.status === 'applied' || h.company.status === 'pending' ? <Card title={COPY.home.applicationTitle}><p className="text-sm">{COPY.home.application}</p></Card> : null}
        {h.company.status === 'paused' ? (
          <Card title={COPY.home.pausedTitle}><p className="text-sm" role="status">{COPY.home.paused(h.company.paused_reason)}</p></Card>) : null}
        <Card title={COPY.home.offersTitle(h.offers.length)}>
          {h.offers.length === 0 ? <Empty>{COPY.home.offersEmpty}</Empty> : (
            <ul className="divide-y divide-slate-100" data-testid="sub-offers">{h.offers.map((o) => (
              <li key={o.offer_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><Link href={`/subcontractor/jobs/${o.id}`} className="font-semibold underline">{o.service} on {longDay(o.date)}</Link>
                  <p className="text-sm text-slate-700">{o.area ?? o.city} · payout {dollars(o.offer_payout_cents)} · {o.mode === 'assigned' ? 'offered to you' : 'first to accept'} · open until {when(o.expires_at)}</p></div>
              </li>))}</ul>)}
        </Card>
        <Card title={COPY.home.todayTitle} action={route.length > 1 ? <a href={directions(route)} target="_blank" rel="noopener" className={`${tap} bg-primary text-primary-foreground`}>{COPY.home.route}</a> : undefined}>
          {h.today.length === 0 ? <Empty>{COPY.home.todayEmpty}</Empty> : (
            <ol className="divide-y divide-slate-100" data-testid="crew-day">{h.today.map((j) => (
              <li key={j.id} className="space-y-2 py-4 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/subcontractor/jobs/${j.id}`} className="min-w-0 font-semibold underline">{slot(j) || COPY.home.anyTime} · {j.service}</Link><span className="shrink-0"><Pill value={j.status} /></span>
                </div>
                <p className="text-sm text-slate-700">{j.job_number} · {j.address || j.city}</p>
                <div className="flex flex-wrap gap-2">
                  {j.address ? <a href={directions([j.address])} target="_blank" rel="noopener" className={`${tap} border border-border bg-background text-foreground`}>{COPY.home.directions}</a> : null}
                  {j.client_phone ? <a href={`tel:${j.client_phone}`} className={`${tap} border border-border bg-background text-foreground`}>{COPY.home.call(j.client || 'the client')}</a> : null}
                  {j.alt_contact?.phone ? <a href={`tel:${j.alt_contact.phone}`} className={`${tap} border border-border bg-background text-foreground`}>{COPY.home.call(j.alt_contact.name)}</a> : null}
                </div>
              </li>))}</ol>)}
        </Card>
        <Card title={COPY.home.upcomingTitle}>
          {h.upcoming.length === 0 ? <Empty>{COPY.home.upcomingEmpty}</Empty> : <ul className="space-y-2 text-sm">{h.upcoming.map((j) => <li key={j.id}><Link href={`/subcontractor/jobs/${j.id}`} className="underline">{j.job_number}</Link> · {j.service} · {longDay(j.date)}{slot(j) ? `, ${slot(j)}` : ''} · {j.city}</li>)}</ul>}
        </Card>
        <Card title={COPY.home.noticesTitle} action={h.unread ? <ActionForm action={readNotices} label={COPY.home.markRead} tone="quiet" /> : undefined}>
          {h.notices.length === 0 ? <Empty>{COPY.home.noticesEmpty}</Empty> : <ul className="space-y-2 text-sm" data-testid="sub-notices">{h.notices.map((n) => <li key={n.id} className={n.read ? 'text-slate-700' : 'font-semibold'}><Link href={n.url} className="underline">{n.title}</Link> · {when(n.at)}</li>)}</ul>}
        </Card>
      </div>
    </>
  );
}
