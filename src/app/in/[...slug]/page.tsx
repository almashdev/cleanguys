import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { redirectIfRetired } from '@almash/kit/src/seo/removed-pages-next.ts';
import { retiredSlug } from '@/lib/seo/retired';
import { Crumbs } from '@/components/crumbs';
import { VizBoard } from '@/features/seo/board';
import { hubContent } from '@/features/site-pages/seo';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { earned } from '@/server/earned';
import { findHub } from '@/server/grid';
import { placeLabel } from '@/lib/seo/world';

// almash REQ-071: the hub of one place. Indexed only inside the core (our service area and its places with facts); coming soon elsewhere.
export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string[] }> };
const load = async (p: P['params']) => {
  const s = (await p).slug; const h = s.length === 1 ? await findHub(s[0]!) : null; if (!h) { redirectIfRetired(`/in/${s.join('/')}`, retiredSlug); notFound(); }
  return h;
};
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { place, area, core } = await load(params); const label = placeLabel(place);
  return pageMeta(SITE, { title: `Exterior Services in ${place.name}`.length >= 20 ? `Exterior Services in ${place.name}` : `Exterior Property Services in ${place.name}`, description: area ? `Window cleaning, gutter cleaning, pressure washing, snow removal and more in ${label}. Get a written quote within one business day.` : `CleanGuys works in the Greater Toronto Area. Service in ${label} is coming soon.`, path: `/in/${place.slug}`, noindex: !core && !(await earned.has(`/in/${place.slug}`)) });
}
export default async function Hub({ params }: P) {
  const { place, area, services } = await load(params); const h = hubContent(place, area, services);
  return (
    <>
      <section className="bg-secondary pt-32 pb-12 md:pt-40 md:pb-16"><div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><div className="max-w-4xl">
        <Crumbs trail={[['Places', '/in'], [place.name]]} path={`/in/${place.slug}`} />
        <h1 className="mt-6 font-heading text-4xl font-bold text-secondary-foreground sm:text-5xl">{h.title}</h1>
        <p className="mt-6 text-xl text-muted-foreground">{h.lead}</p></div></div></section>
      <section className="bg-background py-12"><div className="mx-auto max-w-7xl space-y-8 px-4 text-lg text-muted-foreground sm:px-6 lg:px-8">
        <VizBoard sections={h.sections} />
        {h.sources.length ? <p className="text-sm">Sources: {h.sources.join('; ')}.</p> : null}
      </div></section>
    </>
  );
}
