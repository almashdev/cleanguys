import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { faq, service as serviceLd } from '@almash/kit/seo';
import { Crumbs } from '@/components/crumbs';
import { JsonLd } from '@/components/json-ld';
import { QuoteForm } from '@/components/quote-form';
import { linkSection, VizBoard, VizFaq } from '@/features/seo/board';
import { placeContent } from '@/features/site-pages/seo';
import { kitText } from '@/features/kit/engine';
import { pageMeta } from '@/lib/meta';
import { getServiceBySlug } from '@/lib/services';
import { SITE } from '@/lib/site';
import { earned } from '@/server/earned';
import { facts, phoneDisplay } from '@/server/facts';
import { seoPage } from '@/server/seo-page';

// Family CG1, "service in place". Rendered on demand from one database read; nothing is pre-built. A synonym answers
// a redirect to its group page, an unknown or switched-off term or place answers 404, and a page below the quality
// gate answers for people with noindex and no canonical, unless people found it in search already.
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
    path: `/services/${pg.service.slug}/${pg.place.slug}`, noindex: !pg.indexable && !(await earned.has(`/services/${pg.service.slug}/${pg.place.slug}`))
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
  const pc = placeContent(pg, text);
  return (
    <>
      <section className="bg-secondary pt-32 pb-12 md:pt-40 md:pb-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><div className="max-w-4xl">
          <Crumbs trail={[['Services', '/services'], ...(pg.service.has_page ? [[pg.service.name, `/services/${pg.service.slug}`] as const] : []), [pg.place.name]]} path={path} />
          <h1 className="mt-6 font-heading text-4xl font-bold text-secondary-foreground sm:text-5xl md:text-6xl">{pg.service.name} in {pg.place.name}</h1>
          <p className="mt-6 text-xl text-muted-foreground md:text-2xl">{pg.service.summary}</p>
          {pg.also_searched.length ? <p className="mt-4 text-base text-muted-foreground">Also searched as: {pg.also_searched.join(', ')}.</p> : null}
          <p className="mt-8"><a href="#quote" className="inline-flex min-h-14 max-w-full items-center justify-center rounded-md py-3 text-center bg-primary px-8 text-xl font-semibold text-primary-foreground">Get a Free Estimate in {pg.place.name}</a></p>
        </div></div>
      </section>

      <section className="bg-background py-12 md:py-16"><div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6 lg:px-8">
        <VizBoard sections={pc.sections} />
        {pc.sources.length ? <p className="text-sm text-muted-foreground">Sources: {pc.sources.join('; ')}.</p> : null}
        <VizFaq items={pc.qa} title={pc.qaTitle} />
        <VizBoard idPrefix="vzl" sections={[linkSection('more', 'More from CleanGuys', pc.more)]} />
      </div></section>

      <QuoteForm defaultService={pg.service.slug} defaultCity={pg.place.name} phone={f.support_phone} phoneDisplay={phoneDisplay(f.support_phone)} />
      <JsonLd nodes={[
        serviceLd(SITE, { name: `${pg.service.name} in ${pg.place.name}`, path, description: pg.service.summary, serviceType: pg.service.name, areaServed: [pg.place.name], fromPriceCents: pg.service.from_price_cents ?? undefined, currency: 'CAD' }),
        // FAQ markup only when at least three answers carry this page's own data
        pc.dataAnswers >= 3 ? faq(pc.qa) : null
      ]} />
    </>
  );
}
