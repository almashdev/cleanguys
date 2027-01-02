import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/page-shell';
import { server } from '@/lib/db';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { RequestPhotos } from '@/features/quote/RequestPhotos';
import { detailLines, rangeText, estimateLines, type Details, type Estimate } from '@/lib/quote-options';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, { title: 'Your quote request with CleanGuys', description: 'The status of your CleanGuys quote request. This page is private to the link in your confirmation email.', path: '/my-request', noindex: true });

const STATUS: Record<string, { label: string; next: string }> = {
  requested: { label: 'Received', next: 'We are preparing your quote. You will get it by email within one business day.' },
  quoted: { label: 'Quote sent', next: 'Your quote is in your email. Reply to it with any question.' },
  accepted: { label: 'Accepted', next: 'Thanks. We will confirm your date with you.' },
  expired: { label: 'Expired', next: 'This quote has expired. Ask for a new one any time.' },
  declined: { label: 'Closed', next: 'This request is closed. Ask for a new quote any time.' }
};
interface Mine { number: string; status: string; service: string; city: string | null; in_service_area: boolean | null; preferred_date: string | null; created_at: string; first_name: string;
  services: string[]; details: Details; call: { url: string; when: string | null } | null; photos: number; photos_max: number; can_add_photos: boolean; access_saved: boolean; estimate: Estimate | null }

export default async function MyRequest({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  const r = await server<Mine | null>('my_request', { token });
  if (!r) notFound();
  const s = STATUS[r.status] ?? STATUS.requested!;
  return (
    <PageShell title={`Request ${r.number}`} intro={r.first_name ? `Thanks, ${r.first_name}. Here is where your request stands.` : 'Here is where your request stands.'} trail={[['Your request']]} path="/my-request">
      <dl className="grid gap-4 text-lg sm:grid-cols-2">
        <div><dt className="text-muted-foreground">Status</dt><dd className="font-semibold text-foreground" data-testid="request-status">{s.label}</dd></div>
        <div><dt className="text-muted-foreground">{r.services.length > 1 ? 'Services' : 'Service'}</dt><dd className="font-semibold text-foreground">{r.services.length > 1 ? <ul>{r.services.map((x) => <li key={x}>{x}</li>)}</ul> : r.service}</dd></div>
        {r.city ? <div><dt className="text-muted-foreground">City</dt><dd className="font-semibold text-foreground">{r.city}</dd></div> : null}
        {r.preferred_date ? <div><dt className="text-muted-foreground">Preferred date</dt><dd className="font-semibold text-foreground">{r.preferred_date}</dd></div> : null}
        {detailLines(r.details).map((d) => <div key={d.key}><dt className="text-muted-foreground">{d.label}</dt><dd className="font-semibold text-foreground">{d.value}</dd></div>)}
        {r.estimate ? <div><dt className="text-muted-foreground">Estimate</dt><dd className="font-semibold text-foreground">{rangeText(r.estimate.low_cents, r.estimate.high_cents)} before HST<span className="block text-base font-normal">{estimateLines(r.estimate).map((l) => <span key={l} className="block">{l}</span>)}Your written quote is the price.{r.estimate.later.length ? ` Not in this range: ${r.estimate.later.join(', ')}.` : ''}</span></dd></div> : null}
        {r.access_saved ? <div><dt className="text-muted-foreground">Getting in</dt><dd className="font-semibold text-foreground">Saved for the crew only</dd></div> : null}
      </dl>
      <p className="mt-8 text-lg text-foreground">{r.in_service_area === false && r.status === 'requested' ? 'Your address looks to be outside the area our crews cover today. We saved your request and will contact you if we can help.' : s.next}</p>
      {r.call ? <p className="mt-4 text-lg text-foreground" data-testid="request-call">{r.call.when ? <>We call you on {r.call.when} <Link href={r.call.url} className="text-primary underline">Move or cancel the call</Link></> : <>Prefer to talk? <Link href={r.call.url} className="text-primary underline">Book a call</Link> and we call you at a time you choose.</>}</p> : null}
      <RequestPhotos token={token} count={r.photos} max={r.photos_max} canAdd={r.can_add_photos} />
      <p className="mt-10 text-lg"><Link href="/contact" className="text-primary underline">Contact CleanGuys</Link> if anything needs to change.</p>
    </PageShell>
  );
}
