import Link from 'next/link';
import type { Metadata } from 'next';
import { Crumbs } from '@/components/crumbs';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { placeBySlug, placeIndex } from '@/lib/seo/world';

export const dynamic = 'force-dynamic';
export const generateMetadata = (): Metadata => pageMeta(SITE, { title: 'Where CleanGuys Works', description: 'CleanGuys cleans and maintains the outside of homes and businesses across the Greater Toronto Area. Pick a place to see the services there.', path: '/in' });
export default function Places() {
  const ca = placeBySlug('canada-ontario'); const kids = ca ? placeIndex().children(ca, 24) : [];
  return (
    <section className="bg-background pt-32 pb-12 md:pt-40"><div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
      <Crumbs trail={[['Places']]} path="/in" />
      <h1 className="mt-6 font-heading text-4xl font-bold text-foreground sm:text-5xl">Where we work</h1>
      <p className="mt-6 text-xl text-muted-foreground">We work across the Greater Toronto Area. Other places are coming soon.</p>
      <ul className="mt-8 flex flex-wrap gap-3">{ca ? <li><Link className="text-primary underline" href={`/in/${ca.slug}`}>Ontario</Link></li> : null}{kids.map((p) => <li key={p.slug}><Link className="text-primary underline" href={`/in/${p.slug}`}>{p.name}</Link></li>)}</ul>
    </div></section>
  );
}
