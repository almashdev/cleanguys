import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { STEP_LABEL } from '@/features/subs/labels';
import { dollars, longDay } from '@/lib/money';
import { readNotices } from '@/server/actions/sub';
import { subCall, type SubHome, type SubJobRow } from '@/server/sub';

const slot = (j: SubJobRow) => [j.start?.slice(0, 5), j.end?.slice(0, 5)].filter(Boolean).join(' to ');

// The portal's home: the next thing first. Setting up: the steps left. Active: open offers, today, coming up.
export default async function SubHomePage() {
  const h = await subCall<SubHome>('sub_home');
  const left = Object.entries(h.steps).filter(([, ok]) => !ok).map(([k]) => STEP_LABEL[k] ?? k);
  const first = (h.company.contact_name ?? '').split(' ')[0];
  return (
    <>
      <PageTitle title={first ? `Hi, ${first}` : h.company.name} sub={h.company.status === 'active' ? 'Your offers and jobs. Offers go to the first company that accepts.' : undefined} />
      <div className="space-y-6">
        {h.company.status === 'onboarding' ? (
          <Card title="Finish setting up">
            <p className="text-sm">{left.length ? `${left.length} step${left.length === 1 ? '' : 's'} left: ${left.join(', ')}. Job offers start once every step is done.` : 'Every step is done. Your company becomes active in a moment.'}</p>
            <p className="mt-3"><Link href="/subcontractor/onboarding" className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">Continue setting up</Link></p>
          </Card>) : null}
        {h.company.status === 'applied' || h.company.status === 'pending' ? <Card title="Your application"><p className="text-sm">Dispatch is reviewing your application. You get an email as soon as it is answered, usually within two business days.</p></Card> : null}
        {h.company.status === 'paused' ? (
          <Card title="Offers are paused"><p className="text-sm" role="status">{h.company.paused_reason === 'documents' ? 'Your insurance or WSIB proof has expired. Upload the current copy on the Account page and offers come back once it is approved.'
            : h.company.paused_reason === 'quality' ? 'Quality concerns are being reviewed with Dispatch. Jobs you accepted stay yours.' : `Offers are paused: ${h.company.paused_reason ?? 'ask Dispatch why'}.`}</p></Card>) : null}
        <Card title={`Open offers (${h.offers.length})`}>
          {h.offers.length === 0 ? <Empty>No open offer right now. New ones arrive by email and here.</Empty> : (
            <ul className="divide-y divide-slate-100" data-testid="sub-offers">{h.offers.map((o) => (
              <li key={o.offer_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><Link href={`/subcontractor/jobs/${o.id}`} className="font-semibold underline">{o.service} on {longDay(o.date)}</Link>
                  <p className="text-sm text-slate-700">{o.area ?? o.city} · payout {dollars(o.offer_payout_cents)} · {o.mode === 'assigned' ? 'offered to you' : 'first to accept'} · open until {when(o.expires_at)}</p></div>
              </li>))}</ul>)}
        </Card>
        <Card title="Today">
          {h.today.length === 0 ? <Empty>No job today.</Empty> : <ul className="divide-y divide-slate-100">{h.today.map((j) => <li key={j.id} className="flex items-center justify-between gap-3 py-3"><Link href={`/subcontractor/jobs/${j.id}`} className="font-semibold underline">{j.job_number} · {j.service}</Link><span className="text-sm">{slot(j)} <Pill value={j.status} /></span></li>)}</ul>}
        </Card>
        <Card title="Coming up">
          {h.upcoming.length === 0 ? <Empty>Nothing booked yet.</Empty> : <ul className="space-y-2 text-sm">{h.upcoming.map((j) => <li key={j.id}><Link href={`/subcontractor/jobs/${j.id}`} className="underline">{j.job_number}</Link> · {j.service} · {longDay(j.date)}{slot(j) ? `, ${slot(j)}` : ''} · {j.city}</li>)}</ul>}
        </Card>
        <Card title="Notices" action={h.unread ? <ActionForm action={readNotices} label="Mark all read" tone="quiet" /> : undefined}>
          {h.notices.length === 0 ? <Empty>No notice yet.</Empty> : <ul className="space-y-2 text-sm" data-testid="sub-notices">{h.notices.map((n) => <li key={n.id} className={n.read ? 'text-slate-700' : 'font-semibold'}><Link href={n.url} className="underline">{n.title}</Link> · {when(n.at)}</li>)}</ul>}
        </Card>
      </div>
    </>
  );
}
