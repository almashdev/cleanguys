import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/page-shell';
import { ClientForm } from '@/features/client/ClientForm';
import { field, labelCls } from '@/features/client/fields';
import type { CallPage } from '@/features/meetings/model';
import { TimePick } from '@/features/meetings/TimePick';
import { server } from '@/lib/db';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { bookCall, cancelCall } from '@/server/actions/client';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, { title: 'Book a call with CleanGuys', description: 'Choose a time and we call you. Move or cancel the call on the same page. This page is private to the link in your email.', path: '/call', noindex: true });

// The private page to book, move or cancel a call (0257): opened from an email, the request page or the crew portal. The link is the key.
export default async function CallBooking({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  const c = await server<CallPage | null>('meeting_page', { token });
  if (!c) notFound();
  const started = c.call ? new Date(c.call.at) <= new Date() : false;
  const pick = (label: string) => (
    <ClientForm key={c.call?.at ?? 'new'} action={bookCall} label={label} hidden={{ token }} testId="call-form">
      <TimePick days={c.days} />
      <label className={labelCls}>{c.call ? `Another phone number (we call the one that ends in ${c.call.phone_end})` : c.phone_end ? `Phone number (empty: we call the one that ends in ${c.phone_end})` : 'Phone number we call'}
        <input name="phone" type="tel" autoComplete="tel" required={!c.call && !c.phone_end} maxLength={30} className={field} /></label>
      {c.call ? null : <label className={labelCls}>What is it about? (optional)<textarea name="topic" rows={3} maxLength={500} className={`${field} py-2`} /></label>}
    </ClientForm>);
  return (
    <PageShell title={c.call ? 'Your call' : 'Book a call'} intro={`${c.first_name ? `Hi ${c.first_name}. ` : ''}${c.call ? 'We call you, you do not need to do anything.' : `Choose a time and we call you. It takes about ${c.minutes} minutes.`}`} trail={[['Your call']]} path="/call">
      <div className="max-w-2xl space-y-8">
        {c.call ? (
          <section className="rounded-xl border border-border bg-card p-6" data-testid="call-booked">
            <p className="text-xl font-semibold text-foreground">{c.call.when}</p>
            <p className="mt-1 text-foreground">{c.call.with ? `${c.call.with} calls` : 'We call'} the number that ends in {c.call.phone_end}. About {c.call.minutes} minutes.</p>
            {started ? <p className="mt-3 text-foreground">It is time for your call. Did we miss each other? <Link href="/contact" className="text-primary underline">Contact us</Link>.</p> : null}
          </section>) : null}
        {!c.open && !c.call ? <p className="text-lg text-foreground">Calls cannot be booked here right now. <Link href="/contact" className="text-primary underline">Contact CleanGuys</Link> and we help you.</p> : null}
        {c.open && !c.call ? (c.days.length ? pick('Book the call') : <p className="text-lg text-foreground">No time is available in the next days. <Link href="/contact" className="text-primary underline">Contact CleanGuys</Link> and we find one.</p>) : null}
        {c.call && !started ? <>
          {c.open && c.days.length ? <section><h2 className="mb-3 text-xl font-semibold text-foreground">Choose another time</h2>{pick('Move the call')}</section> : null}
          <section><h2 className="mb-3 text-xl font-semibold text-foreground">Cancel the call</h2>
            <ClientForm action={cancelCall} label="Cancel the call" tone="quiet" hidden={{ token }} testId="call-cancel"><p className="text-foreground">You can book another one later with the same link.</p></ClientForm></section>
        </> : null}
      </div>
    </PageShell>
  );
}
