import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '@/components/json-ld';
import { PageShell } from '@/components/page-shell';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';

export const metadata: Metadata = pageMeta(SITE, PAGES.howItWorks);

// From CarmaCars /how-it-works: the steps in order, each with who does it, plus a HowTo block for search. The steps are the
// flow this build runs: quote request, written quote, booking with agreement and deposit, crew with photos, invoice, review.
const STEPS = [
  { title: 'Ask for a free estimate', who: 'You', body: 'Choose the service, tell us about the property and send the form. It takes a few minutes and costs nothing. You get an email with your request number and a private link to follow it.' },
  { title: 'Get a written quote', who: 'CleanGuys', body: 'We reply within one business day with a written quote: the work, the price, the tax and the dates we can do. A quote request creates no obligation.' },
  { title: 'Pick a date and book', who: 'You', body: 'Open the quote from the email, pick a date, sign the service agreement online and, on larger jobs, pay the deposit by card. You are booked and we email you the crew and the arrival window.' },
  { title: 'The crew does the work', who: 'Crew', body: 'The crew arrives in the window, takes photos before and after, and reports anything unexpected. You can follow the job and see the photos in your account.' },
  { title: 'Pay and leave a review', who: 'You', body: 'The invoice arrives by email with a link to pay by card. E-transfer and cheque work too. You can add a tip for the crew and rate the job.' }
] as const;

export default function HowItWorks() {
  return (
    <PageShell title="How CleanGuys works" intro="Five steps from first question to a finished job. The first one is free." trail={[['How it works']]} path="/how-it-works">
      <ol className="space-y-8">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-5">
            <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">{i + 1}</span>
            <div><h2 className="font-heading text-2xl font-bold text-foreground">{s.title}</h2><p className="mt-2 text-lg leading-relaxed text-muted-foreground">{s.body}</p><p className="mt-1 text-sm font-semibold text-foreground">Who: {s.who}</p></div>
          </li>
        ))}
      </ol>
      <p className="mt-12 text-lg">Ready? <Link href="/quote" className="text-primary underline">Ask for a free estimate</Link>. Questions about moving or cancelling are answered in the <Link href="/cancellation-policy" className="text-primary underline">cancellation policy</Link> and the <Link href="/faq" className="text-primary underline">FAQ</Link>.</p>
      <JsonLd nodes={[{ '@type': 'HowTo', name: 'How to book a CleanGuys job', step: STEPS.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: s.title, text: s.body })) }]} />
    </PageShell>
  );
}
