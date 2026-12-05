import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Crumbs } from '@/components/crumbs';
import { QuoteForm } from '@/components/quote-form';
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
  const path = `/versus/${a.slug}/${b.slug}${place ? `/in/${place.slug}` : ''}`; const where = place ? ` in ${place.name}` : '';
  const price = (s: typeof a) => (s.from_price_cents ? `From $${(s.from_price_cents / 100).toLocaleString('en-CA', { maximumFractionDigits: 0 })}` : 'Written quote');
  const rows: Array<[string, string, string]> = [['What it covers', a.summary, b.summary], ['Price', price(a), price(b)], ['Season', a.seasonal ? 'Seasonal' : 'Any time of year', b.seasonal ? 'Seasonal' : 'Any time of year']];
  return (
    <>
      <section className="bg-secondary pt-32 pb-12 md:pt-40 md:pb-16"><div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <Crumbs trail={[['Services', '/services'], [`${a.name} or ${b.name}`]]} path={path} />
        <h1 className="mt-6 font-heading text-4xl font-bold text-secondary-foreground sm:text-5xl">{a.name} or {b.name}{where}</h1>
        <p className="mt-6 text-xl text-muted-foreground">Two services side by side: what each covers and which one fits your property.</p></div></section>
      <section className="bg-background py-12"><div className="mx-auto max-w-4xl space-y-5 px-4 text-lg text-muted-foreground sm:px-6 lg:px-8">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Comparison"><table className="w-full border text-left"><caption className="sr-only">{a.name} compared with {b.name}</caption>
          <thead><tr><th scope="col" className="p-3"><span className="sr-only">Detail</span></th><th scope="col" className="p-3">{a.name}</th><th scope="col" className="p-3">{b.name}</th></tr></thead>
          <tbody>{rows.map(([k, x, y]) => <tr key={k} className="border-t"><th scope="row" className="p-3 text-foreground">{k}</th><td className="p-3">{x}</td><td className="p-3">{y}</td></tr>)}</tbody></table></div>
        <h2 className="pt-4 font-heading text-3xl font-bold text-foreground">Booking both</h2>
        <p>{ok ? 'Ask for both on one quote request. The written quote lists each service.' : `We do not serve ${place!.name} yet. Service there is coming soon.`}</p>
        <ul className="flex flex-wrap gap-3"><li><Link className="text-primary underline" href={`/services/${a.slug}`}>{a.name}</Link></li><li><Link className="text-primary underline" href={`/services/${b.slug}`}>{b.name}</Link></li>{place ? <li><Link className="text-primary underline" href={`/in/${place.slug}`}>Exterior services in {place.name}</Link></li> : null}</ul>
      </div></section>
      {ok ? <QuoteForm defaultService={a.slug} defaultCity={place?.name} phone={f.support_phone} phoneDisplay={phoneDisplay(f.support_phone)} /> : null}
    </>
  );
}
