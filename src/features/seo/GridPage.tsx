import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { redirectIfRetired } from '@almash/kit/src/seo/removed-pages-next.ts';
import { retiredSlug } from '@/lib/seo/retired';
import { faq, service as serviceLd } from '@almash/kit/seo';
import { Crumbs } from '@/components/crumbs';
import { JsonLd } from '@/components/json-ld';
import { QuoteForm } from '@/components/quote-form';
import { linkSection, VizBoard, VizFaq } from '@/features/seo/board';
import { gridContent, words, type Loaded } from '@/features/site-pages/seo';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { earned } from '@/server/earned';
import { facts, phoneDisplay } from '@/server/facts';
import { findGrid } from '@/server/grid';
import { seoPage } from '@/server/seo-page';
import { parse, pathOf, gridPlaces, type Addr } from '@/lib/seo/grid';
import { placeLabel } from '@/lib/seo/world';

// The grid pages (almash REQ-071): a service (or its everyday name), for a property type and/or a use case, in a place.
// A place of the service area uses that area's real figures; a place outside it says coming soon and shows no quote form.
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 3).trimEnd()}...`);

export async function loadGrid(a: Addr): Promise<Loaded> {
  const l = await findGrid(a); if (!l) { redirectIfRetired(pathOf(a), retiredSlug); notFound(); }
  return l;
}
/** The pages that may be indexed: the service itself in a place the sitemap lists (gridPlaces: served, with published local figures); or a service use-case page.
 *  A property type changes one paragraph of the page (95% of the text is the same), so those pages stay open for people and out of search. */
function indexable(l: Loaded): boolean {
  if (l.alias || l.a.property || l.a.mods.length) return false;
  if (l.a.place) {
    if (l.a.use || !l.place || !l.area) return false;
    return gridPlaces(l.areas).some((p) => p.slug === l.place!.slug);
  }
  return !!l.a.use;
}

export async function gridMetadata(parts: string[]): Promise<Metadata> {
  const a = parse(parts); if (!a) return { title: 'Page not found', robots: { index: false, follow: false } };
  const l = await loadGrid(a); const w = words(l); const ok = !a.place || !!l.area;
  const where = l.place ? ` in ${placeLabel(l.place)}` : '';
  const description = cut(`${w.core}${w.use ? ` for ${w.use.audience}` : ''}${where}. ${ok ? `${l.svc.summary} Get a written quote within one business day.` : 'This place is outside our service area. Service there is coming soon.'}`, 160);
  return pageMeta(SITE, { title: w.title, description: description.length < 70 ? `${description} Serving the Greater Toronto Area.` : description, path: pathOf(a), noindex: !indexable(l) && (l.alias || !(await earned.has(pathOf(a)))) });
}

export async function GridPage({ parts }: { parts: string[] }) {
  const a = parse(parts); if (!a) notFound();
  const l = await loadGrid(a); const f = await facts(); const path = pathOf(a);
  const { svc, place, area } = l;
  const pg = area ? await seoPage(svc.slug, area.slug) : null;
  const c = gridContent(l, pg, path);
  return (
    <>
      <section className="bg-secondary pt-32 pb-12 md:pt-40 md:pb-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><div className="max-w-4xl">
          <Crumbs trail={c.crumbs} path={path} />
          <h1 className="mt-6 font-heading text-4xl font-bold text-secondary-foreground sm:text-5xl md:text-6xl">{c.heading}</h1>
          <p className="mt-6 text-xl text-muted-foreground md:text-2xl">{c.lead}</p>
          {c.ok ? <p className="mt-8"><a href="#quote" className="inline-flex min-h-14 items-center rounded-md bg-primary px-8 py-3 text-xl font-semibold text-primary-foreground">{c.cta}</a></p> : null}
        </div></div>
      </section>
      <section className="bg-background py-12 md:py-16"><div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6 lg:px-8">
        <VizBoard sections={c.sections} />
        {c.sources.length ? <p className="text-sm text-muted-foreground">Sources: {c.sources.join('; ')}.</p> : null}
        <VizFaq items={c.qa} title={c.qaTitle} />
        <VizBoard idPrefix="vzl" sections={[linkSection('more', 'More from CleanGuys', c.more)]} />
      </div></section>
      {c.ok ? <QuoteForm defaultService={svc.slug} defaultCity={area?.name ?? place?.name} defaultPropertyType={a.property === 'commercial' ? 'commercial' : a.property ? 'residential' : undefined} phone={f.support_phone} phoneDisplay={phoneDisplay(f.support_phone)} /> : null}
      <JsonLd nodes={[
        c.ok ? serviceLd(SITE, { name: c.heading, path, description: svc.summary, serviceType: svc.name, areaServed: [area?.name ?? place?.name ?? 'Greater Toronto Area'], fromPriceCents: svc.from_price_cents ?? undefined, currency: 'CAD' }) : null,
        c.dataFacts.length >= 3 ? faq(c.qa) : null
      ]} />
    </>
  );
}
