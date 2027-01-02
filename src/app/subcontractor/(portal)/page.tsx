import Link from 'next/link';
import '@almash/kit/steps/steps.css';
import { StepsCard } from '@almash/kit/steps/StepsCard';
import { AGAIN } from '@/features/agreements/model';
import { COPY } from '@/features/subs/copy';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { slot } from '@/lib/clock';
import { directions } from '@/lib/maps';
import { dollars, longDay } from '@/lib/money';
import { readNotices, startSubAgreement } from '@/server/actions/sub';
import { subCall, type SubHome } from '@/server/sub';

const tap = 'inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold';

// The portal's home: the next thing first. Joining: the one step to do now (kit steps, REQ-112). Active: open offers, today, coming up.
export default async function SubHomePage() {
  const h = await subCall<SubHome>('sub_home');
  const route = h.today.map((j) => j.address).filter(Boolean);
  const first = (h.company.contact_name ?? '').split(' ')[0];
  return (
    <>
      <PageTitle title={COPY.home.greeting(first, h.company.name)} sub={h.company.status === 'active' ? COPY.home.sub : undefined} />
      <div className="space-y-6">
        {h.track ? <StepsCard t={h.track} viewer="owner" brand="CleanGuys" /> : null}
        {h.company.status === 'paused' ? (
          <Card title={COPY.home.pausedTitle}><p className="text-sm" role="status">{COPY.home.paused(h.company.paused_reason)}</p></Card>) : null}
        {h.sign_again ? (
          <Card title={AGAIN.home}><p className="mb-3 text-sm" role="status" data-testid="sign-again">{AGAIN.homeText(h.sign_again)}</p><p className="mb-3 text-sm text-slate-700">{AGAIN.homeStays}</p><ActionForm action={startSubAgreement} label={AGAIN.button} /></Card>) : null}
        {h.terms.length ? (
          <Card title={COPY.home.termsTitle}><ul className="divide-y divide-slate-100 text-sm" data-testid="sub-terms">{h.terms.map((t, i) => (
            <li key={i} className="py-2"><details><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline">From {longDay(t.from)}: {t.title}</summary><p className="mt-1 whitespace-pre-wrap text-slate-700">{t.detail}</p></details></li>))}</ul></Card>) : null}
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
                  <Link href={`/subcontractor/jobs/${j.id}`} className="min-w-0 font-semibold underline">{slot(j.start, j.end) || COPY.home.anyTime} · {j.service}</Link><span className="shrink-0"><Pill value={j.status} /></span>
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
          {h.upcoming.length === 0 ? <Empty>{COPY.home.upcomingEmpty}</Empty> : <ul className="space-y-2 text-sm">{h.upcoming.map((j) => <li key={j.id}><Link href={`/subcontractor/jobs/${j.id}`} className="underline">{j.job_number}</Link> · {j.service} · {longDay(j.date)}{slot(j.start, j.end) ? `, ${slot(j.start, j.end)}` : ''} · {j.city}</li>)}</ul>}
        </Card>
        <Card title={COPY.home.noticesTitle} action={h.unread ? <ActionForm action={readNotices} label={COPY.home.markRead} tone="quiet" /> : undefined}>
          {h.notices.length === 0 ? <Empty>{COPY.home.noticesEmpty}</Empty> : <ul className="space-y-2 text-sm" data-testid="sub-notices">{h.notices.map((n) => <li key={n.id} className={n.read ? 'text-slate-700' : 'font-semibold'}><Link href={n.url} className="underline">{n.title}</Link> · {when(n.at)}</li>)}</ul>}
        </Card>
      </div>
    </>
  );
}
