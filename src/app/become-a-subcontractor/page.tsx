import type { Metadata } from 'next';
import Link from 'next/link';
import { faq, service } from '@almash/kit/seo';
import { JsonLd } from '@/components/json-ld';
import { PageShell } from '@/components/page-shell';
import { ApplyForm } from '@/features/subs/ApplyForm';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';
import { catalogue } from '@/server/facts';

export const metadata: Metadata = pageMeta(SITE, PAGES.subcontract);

// The public page for crew companies: how working with CleanGuys works, what it takes, and the application.
// Plain facts only: no counts, earnings figures or reviews that cannot be checked.
const STEPS: Array<[string, string]> = [
  ['Apply', 'Tell us your company, your services and the areas you cover. It takes three minutes.'],
  ['Get approved', 'Our dispatch team reviews every application, usually within two business days, and emails you the answer.'],
  ['Set up your account', 'Add your business details, upload your liability insurance and WSIB proof, set up your payout account and sign the subcontractor agreement online.'],
  ['Take the jobs you want', 'Job offers for your services in your areas reach you by email and in the portal, with the date, the area and your payout. Accept the ones that fit your week.'],
  ['Do the work, get paid', 'Follow the job checklist, add before and after photos, mark the job done. Your payout is approved and sent to your bank.']
];
const QA = [
  { question: 'Who can apply?', answer: 'Registered businesses and sole proprietors who do exterior property work in Toronto and the GTA: window and gutter cleaning, pressure washing, driveway sealing, landscaping, snow removal, junk removal and seasonal yard work.' },
  { question: 'What do I need to start?', answer: 'Commercial general liability insurance, a WSIB clearance certificate (or a WSIB exemption where the law allows it), a bank account for payouts, and a phone to run jobs from the portal.' },
  { question: 'How do I get paid?', answer: 'Each offer shows your payout before you accept. When the job is done and checked, the payout is approved and sent to your bank through our payment provider a few days later. You never chase a client for money.' },
  { question: 'Do I have to take every job?', answer: 'No. You choose which offers to accept. Some offers go to several companies and the first to accept takes the job; others are offered to your company only.' },
  { question: 'Can I take bookings under my own name?', answer: 'Yes. Active subcontractors can turn on their own branded booking site, with their name, logo, colours and a free address that is yours at once. A domain of your own is an optional monthly add-on. Clients book you directly at your prices, and you pay a platform fee only on the jobs booked there.' },
  { question: 'Who talks to the client?', answer: 'We handle quotes, booking, payment and reminders. On the job day you see the client\'s first name, the address and the job details, and you can call the client from the portal.' }
];

export default async function BecomeSubcontractor() {
  const c = await catalogue().catch(() => ({ services: [], areas: [], terms: [] }));
  const services = c.services.map((s) => ({ slug: s.slug, name: s.name }));
  const areas = c.areas.filter((a) => a.kind === 'municipality').map((a) => ({ slug: a.slug, name: a.name }));
  return (
    <PageShell title="Become a CleanGuys subcontractor" intro="Grow your crew's work without chasing clients. We bring the jobs and handle quotes, booking and payment; you do the work and get paid." trail={[['Become a subcontractor']]} path={PAGES.subcontract.path}>
      <div className="space-y-14">
        <section aria-labelledby="how">
          <h2 id="how" className="font-heading text-3xl font-bold text-foreground">How it works</h2>
          <ol className="mt-6 space-y-5">{STEPS.map(([t, d], i) => (
            <li key={t} className="flex gap-4"><span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">{i + 1}</span>
              <div><h3 className="text-xl font-bold text-foreground">{t}</h3><p className="mt-1 text-lg text-muted-foreground">{d}</p></div></li>))}</ol>
        </section>
        <section aria-labelledby="why">
          <h2 id="why" className="font-heading text-3xl font-bold text-foreground">What you get</h2>
          <ul className="mt-6 grid gap-4 text-lg text-foreground sm:grid-cols-2">
            <li className="rounded-xl border border-border bg-card p-5"><h3 className="font-bold">Jobs near you</h3><p className="mt-1 text-muted-foreground">Offers match your services and the cities you pick, so you are not driving across the GTA for one job.</p></li>
            <li className="rounded-xl border border-border bg-card p-5"><h3 className="font-bold">The payout before you say yes</h3><p className="mt-1 text-muted-foreground">Every offer shows what you earn. No bidding against other crews, no unpaid quoting visits.</p></li>
            <li className="rounded-xl border border-border bg-card p-5"><h3 className="font-bold">Paid to your bank</h3><p className="mt-1 text-muted-foreground">We collect from the client. Approved payouts go straight to your bank account.</p></li>
            <li className="rounded-xl border border-border bg-card p-5"><h3 className="font-bold">Your own booking site</h3><p className="mt-1 text-muted-foreground">Turn on a site in your own name and colours, set your prices, and take bookings from your own clients with payments and emails handled.</p></li>
          </ul>
        </section>
        <section aria-labelledby="questions">
          <h2 id="questions" className="font-heading text-3xl font-bold text-foreground">Questions crews ask</h2>
          <dl className="mt-6 space-y-6">{QA.map((q) => <div key={q.question}><dt><h3 className="text-xl font-bold text-foreground">{q.question}</h3></dt><dd className="mt-1 text-lg text-muted-foreground">{q.answer}</dd></div>)}</dl>
        </section>
        <section aria-labelledby="apply" className="rounded-xl border border-border bg-card p-6">
          <h2 id="apply" className="font-heading text-3xl font-bold text-foreground">Apply now</h2>
          <p className="mt-2 mb-6 text-lg text-muted-foreground">Already approved? <Link href="/subcontractor/sign-in" className="text-primary underline">Sign in to the subcontractor portal</Link>.</p>
          <ApplyForm services={services} areas={areas} />
        </section>
        <p className="text-lg">Looking for exterior work done at your own property instead? <Link href="/quote" className="text-primary underline">Get a free estimate</Link> or see <Link href="/services" className="text-primary underline">our services</Link>.</p>
      </div>
      <JsonLd nodes={[faq(QA), service(SITE, { name: 'Subcontractor program for exterior property crews', description: PAGES.subcontract.description, path: PAGES.subcontract.path, areaServed: areas.map((a) => a.name).slice(0, 30) })]} />
    </PageShell>
  );
}
