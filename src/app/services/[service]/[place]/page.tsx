import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { faq, service as serviceLd } from '@almash/kit/seo';
import { Crumbs } from '@/components/crumbs';
import { JsonLd } from '@/components/json-ld';
import { QuoteForm } from '@/components/quote-form';
import { kitText } from '@/features/kit/engine';
import { pageMeta } from '@/lib/meta';
import { getServiceBySlug } from '@/lib/services';
import { SITE } from '@/lib/site';
import { facts, phoneDisplay } from '@/server/facts';
import { factSentence, seoPage } from '@/server/seo-page';

// Family CG1, "service in place". Rendered on demand from one database read; nothing is pre-built. A synonym answers
// a redirect to its group page, an unknown or switched-off term or place answers 404, and a page below the quality
// gate answers for people with noindex and no canonical.
export const dynamic = 'force-dynamic';
interface Props { params: Promise<{ service: string; place: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { service, place } = await params;
  const pg = await seoPage(service, place);
  if (pg.status !== 'ok') return pageMeta(SITE, { title: 'Service page not found', description: 'That service page does not exist. See every CleanGuys service on the services page.', path: '/services', noindex: true });
  const where = pg.place.parent_name ? `${pg.place.name}, ${pg.place.parent_name}` : pg.place.name;
  return pageMeta(SITE, {
    title: `${pg.service.name} in ${where}`.length <= 48 ? `${pg.service.name} in ${where}` : `${pg.service.name} in ${pg.place.name}`,
    description: `${pg.service.name} in ${pg.place.name} from CleanGuys: what the service includes, how a visit works and how to get a written quote for your property within one business day.`.slice(0, 160),
    path: `/services/${pg.service.slug}/${pg.place.slug}`, noindex: !pg.indexable
  });
}

export default async function PlacePage({ params }: Props) {
  const { service, place } = await params;
  const pg = await seoPage(service, place);
  if (pg.status === 'redirect' && pg.to) permanentRedirect(pg.to);
  if (pg.status !== 'ok') notFound();
  const f = await facts();
  const path = `/services/${pg.service.slug}/${pg.place.slug}`;
  const content = getServiceBySlug(pg.service.slug);
  const text = kitText({ path, service: pg.service.name, serviceSlug: pg.service.slug, place: pg.place.name, region: pg.place.region, parent: pg.place.parent_name, seasonal: pg.service.seasonal, includes: content?.includes ?? [] });
  const qa = [
    { question: `Does CleanGuys offer ${pg.service.name.toLowerCase()} in ${pg.place.name}?`, answer: `Yes. ${pg.place.name} is inside the CleanGuys service area. Send the quote request with your address and the form confirms coverage right away.` },
    { question: `How do I get a price for ${pg.service.name.toLowerCase()} in ${pg.place.name}?`, answer: 'Fill in the quote request on this page. You get a request number by email and a written quote within one business day.' },
    ...pg.facts.filter((x) => x.key === 'next_crew_date' || x.key === 'median_quote_cents' || x.key === 'distance_km').map((x) => ({
      question: x.key === 'next_crew_date' ? `When is the next crew in ${pg.place.name}?` : x.key === 'median_quote_cents' ? `What does ${pg.service.name.toLowerCase()} cost in ${pg.place.name}?` : `How far is ${pg.place.name} from the CleanGuys crew base?`,
      answer: factSentence(x, pg.place.name)
    }))
  ];
  const dataAnswers = qa.length - 2;
  return (
    <>
      <section className="bg-secondary pt-32 pb-12 md:pt-40 md:pb-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <Crumbs trail={[['Services', '/services'], ...(pg.service.has_page ? [[pg.service.name, `/services/${pg.service.slug}`] as const] : []), [pg.place.name]]} path={path} />
          <h1 className="mt-6 font-heading text-4xl font-bold text-secondary-foreground sm:text-5xl md:text-6xl">{pg.service.name} in {pg.place.name}</h1>
          <p className="mt-6 text-xl text-muted-foreground md:text-2xl">{pg.service.summary}</p>
          {pg.also_searched.length ? <p className="mt-4 text-base text-muted-foreground">Also searched as: {pg.also_searched.join(', ')}.</p> : null}
          <p className="mt-8"><a href="#quote" className="inline-flex min-h-14 items-center rounded-md bg-primary px-8 text-xl font-semibold text-primary-foreground">Get a Free Estimate in {pg.place.name}</a></p>
        </div>
      </section>

      <section className="bg-background py-12 md:py-16">
        <div className="mx-auto max-w-4xl space-y-5 px-4 text-lg leading-relaxed text-muted-foreground sm:px-6 lg:px-8">
          {text.paragraphs.map((p) => <p key={p.slice(0, 40)}>{p}</p>)}
          <h2 className="pt-6 font-heading text-3xl font-bold text-foreground">How it works</h2>
          <ol className="list-decimal space-y-2 pl-6">{text.steps.map((s) => <li key={s}>{s}</li>)}</ol>

          {pg.facts.length ? (
            <>
              <h2 className="pt-6 font-heading text-3xl font-bold text-foreground">{pg.service.name} in {pg.place.name}: the local facts</h2>
              <ul className="list-disc space-y-2 pl-6" data-testid="local-facts">{pg.facts.map((x) => <li key={x.key}>{factSentence(x, pg.place.name)}</li>)}</ul>
            </>
          ) : null}

          <h2 className="pt-6 font-heading text-3xl font-bold text-foreground">Questions about {pg.service.name.toLowerCase()} in {pg.place.name}</h2>
          <dl className="space-y-5">{qa.map((x) => <div key={x.question}><dt className="font-semibold text-foreground">{x.question}</dt><dd>{x.answer}</dd></div>)}</dl>

          <h2 className="pt-6 font-heading text-3xl font-bold text-foreground">More from CleanGuys</h2>
          <ul className="flex flex-wrap gap-3">
            {pg.service.has_page ? <li><Link className="text-primary underline" href={`/services/${pg.service.slug}`}>{pg.service.name} across the GTA</Link></li> : null}
            {pg.place.has_page ? <li><Link className="text-primary underline" href={`/locations/${pg.place.slug}`}>Exterior services in {pg.place.name}</Link></li> : null}
            {pg.nearby.map((n) => <li key={n.slug}><Link className="text-primary underline" href={`/services/${pg.service.slug}/${n.slug}`}>{pg.service.name} in {n.name}</Link></li>)}
            {pg.related.map((r) => <li key={r.slug}><Link className="text-primary underline" href={`/services/${r.slug}`}>{r.name}</Link></li>)}
          </ul>
        </div>
      </section>

      <QuoteForm defaultService={pg.service.slug} defaultCity={pg.place.name} phone={f.support_phone} phoneDisplay={phoneDisplay(f.support_phone)} />
      <JsonLd nodes={[
        serviceLd(SITE, { name: `${pg.service.name} in ${pg.place.name}`, path, description: pg.service.summary, serviceType: pg.service.name, areaServed: [pg.place.name], fromPriceCents: pg.service.from_price_cents ?? undefined, currency: 'CAD' }),
        // FAQ markup only when at least three answers carry this page's own data
        dataAnswers >= 3 ? faq(qa) : null
      ]} />
    </>
  );
}
