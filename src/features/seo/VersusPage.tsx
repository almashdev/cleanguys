import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Crumbs } from '@/components/crumbs';
import { QuoteForm } from '@/components/quote-form';
import { VizBoard } from '@/features/seo/board';
import { versusContent } from '@/features/site-pages/seo';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { facts, phoneDisplay } from '@/server/facts';
import { gridBase } from '@/server/grid';
import { parseVersus, servedMap } from '@/lib/seo/grid';
import { placeBySlug } from '@/lib/seo/world';

// Service against service (almash REQ-071): what each covers, from the service catalogue, and how to book both on one visit.
async function load(parts: string[]) {
  const v = parseVersus(parts); if (!v) notFound();
  const { cat, areas } = await gridBase();
  const a = cat.services.find((s) => s.slug === v.a); const b = cat.services.find((s) => s.slug === v.b); if (!a || !b) notFound();
  const place = v.place ? placeBySlug(v.place) : null; if (v.place && !place) notFound();
  return { a, b, place, ok: !place || !!servedMap(areas).get(place.slug) };
}
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 3).trimEnd()}...`);
export async function versusMetadata(parts: string[]): Promise<Metadata> {
  if (!parseVersus(parts)) return { title: 'Page not found', robots: { index: false, follow: false } };
  const { a, b, place } = await load(parts);
  const title = cut(`${a.name} or ${b.name}${place ? ` in ${place.name}` : ''}`, 60);
  return pageMeta(SITE, { title: title.length >= 20 ? title : `${title}: Which to Book`, description: cut(`${a.name} or ${b.name}${place ? ` in ${place.name}` : ''}: what each service covers, which one fits your property, and how to book both on one visit. ${a.summary}`, 160), path: `/versus/${a.slug}/${b.slug}${place ? `/in/${place.slug}` : ''}`, noindex: !!place });
}
export async function VersusPage({ parts }: { parts: string[] }) {
  const { a, b, place, ok } = await load(parts); const f = await facts();
  const c = versusContent(a, b, place, ok);
  return (
    <>
      <section className="bg-secondary pt-32 pb-12 md:pt-40 md:pb-16"><div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <Crumbs trail={[['Services', '/services'], [`${a.name} or ${b.name}`]]} path={c.path} />
        <h1 className="mt-6 font-heading text-4xl font-bold text-secondary-foreground sm:text-5xl">{c.title}</h1>
        <p className="mt-6 text-xl text-muted-foreground">{c.lead}</p></div></section>
      <section className="bg-background py-12"><div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <VizBoard sections={c.sections} />
      </div></section>
      {ok ? <QuoteForm defaultService={a.slug} defaultCity={place?.name} phone={f.support_phone} phoneDisplay={phoneDisplay(f.support_phone)} /> : null}
    </>
  );
}
