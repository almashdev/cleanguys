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
import { SUB } from '@/features/site-pages/copy';

export const metadata: Metadata = pageMeta(SITE, PAGES.subcontract);

// The public page for crew companies: how working with CleanGuys works, what it takes, and the application.
// Plain facts only: no counts, earnings figures or reviews that cannot be checked.
const STEPS = SUB.steps;
const QA = SUB.qa;

export default async function BecomeSubcontractor() {
  const c = await catalogue().catch(() => ({ services: [], areas: [], terms: [] }));
  const services = c.services.map((s) => ({ slug: s.slug, name: s.name }));
  const areas = c.areas.filter((a) => a.kind === 'municipality').map((a) => ({ slug: a.slug, name: a.name }));
  return (
    <PageShell title={SUB.title} intro={SUB.intro} trail={[['Become a subcontractor']]} path={PAGES.subcontract.path}>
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
            {SUB.why.map(([t, d]) => <li key={t} className="rounded-xl border border-border bg-card p-5"><h3 className="font-bold">{t}</h3><p className="mt-1 text-muted-foreground">{d}</p></li>)}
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
