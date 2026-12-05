import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Crumbs } from '@/components/crumbs';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { gridBase } from '@/server/grid';
import { corePlaces, servedMap } from '@/lib/seo/grid';
import { placeBySlug, placeIndex, placeLabel } from '@/lib/seo/world';

// almash REQ-071: the hub of one place. Indexed only inside the core (our service area and its places with facts); coming soon elsewhere.
export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string[] }> };
const load = async (p: P['params']) => {
  const s = (await p).slug; const place = s.length === 1 ? placeBySlug(s[0]!) : null; if (!place) notFound();
  const { areas, cat } = await gridBase(); const area = servedMap(areas).get(place.slug) ?? null;
  return { place, area, services: cat.services, core: corePlaces(areas).some((x) => x.slug === place.slug) };
};
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { place, area, core } = await load(params); const label = placeLabel(place);
  return pageMeta(SITE, { title: `Exterior Services in ${place.name}`.length >= 20 ? `Exterior Services in ${place.name}` : `Exterior Property Services in ${place.name}`, description: area ? `Window cleaning, gutter cleaning, pressure washing, snow removal and more in ${label}. Get a written quote within one business day.` : `CleanGuys works in the Greater Toronto Area. Service in ${label} is coming soon.`, path: `/in/${place.slug}`, noindex: !core });
}
export default async function Hub({ params }: P) {
  const { place, area, services } = await load(params); const near = placeIndex().nearby(place, 12); const kids = placeIndex().children(place, 24); const ok = !!area;
  return (
    <>
      <section className="bg-secondary pt-32 pb-12 md:pt-40 md:pb-16"><div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <Crumbs trail={[['Places', '/in'], [place.name]]} path={`/in/${place.slug}`} />
        <h1 className="mt-6 font-heading text-4xl font-bold text-secondary-foreground sm:text-5xl">Exterior services in {place.name}</h1>
        <p className="mt-6 text-xl text-muted-foreground">{ok ? `${place.name} is in our service area${area.name !== place.name ? `, served from ${area.name}` : ''}. Pick a service for a written quote within one business day.` : `We work in the Greater Toronto Area. Service in ${placeLabel(place)} is coming soon.`}</p></div></section>
      <section className="bg-background py-12"><div className="mx-auto max-w-4xl space-y-8 px-4 text-lg text-muted-foreground sm:px-6 lg:px-8">
        {place.population ? <p>{place.name} has about {place.population.toLocaleString('en-CA')} people (GeoNames, CC BY 4.0).</p> : null}
        {ok ? <div><h2 className="mb-3 font-heading text-2xl font-bold text-foreground">Services in {place.name}</h2><ul className="flex flex-wrap gap-3">{services.map((s) => <li key={s.slug}><Link className="text-primary underline" href={`/get/${s.slug}/in/${place.slug}`}>{s.name} in {place.name}</Link></li>)}</ul></div> : null}
        {kids.length ? <div><h2 className="mb-3 font-heading text-2xl font-bold text-foreground">{place.kind === 'country' ? 'Provinces' : 'Biggest places'}</h2><ul className="flex flex-wrap gap-3">{kids.map((q) => <li key={q.slug}><Link className="text-primary underline" href={`/in/${q.slug}`}>{q.name}</Link></li>)}</ul></div> : null}
        {near.length ? <div><h2 className="mb-3 font-heading text-2xl font-bold text-foreground">Nearby places</h2><ul className="flex flex-wrap gap-3">{near.map((q) => <li key={q.slug}><Link className="text-primary underline" href={`/in/${q.slug}`}>{q.name}</Link></li>)}</ul></div> : null}
      </div></section>
    </>
  );
}
