import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { breadcrumbs, organization, service, website } from '@almash/kit/seo';
import { JsonLd } from '@/components/json-ld';
import { pageMeta } from '@/lib/meta';
import { dollars } from '@/lib/money';
import { partnerSeo, partnerSite, requirePartner } from '@/server/partner';

export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const [s, { slug }] = await Promise.all([partnerSite(), params]);
  const v = s?.services.find((x) => x.slug === slug);
  if (!s || !v) return { robots: { index: false, follow: false } };
  return pageMeta(partnerSeo(s), { title: `${v.name} by ${s.brand_name}`.slice(0, 60), description: `${v.summary} From ${dollars(v.from_cents)} before HST. Ask ${s.brand_name} for a free quote online.`.slice(0, 160), path: `/services/${v.slug}` });
}

export default async function PartnerService({ params }: { params: Promise<{ slug: string }> }) {
  const [s, { slug }] = await Promise.all([requirePartner(), params]);
  const v = s.services.find((x) => x.slug === slug);
  if (!v) notFound();
  const seo = partnerSeo(s);
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground"><Link href="/" className="underline">Home</Link> / <span aria-current="page">{v.name}</span></nav>
      <h1 className="mt-6 font-heading text-4xl font-bold sm:text-5xl">{v.name}</h1>
      <p className="mt-4 text-xl text-muted-foreground">{v.summary}</p>
      <p className="mt-6 text-2xl font-bold">From {dollars(v.from_cents)}{v.price_unit ? ` ${v.price_unit}` : ''} <span className="text-base font-normal text-muted-foreground">before HST</span></p>
      {s.areas.length ? <p className="mt-6 text-lg">We do {v.name.toLowerCase()} in {s.areas.join(', ')}.</p> : null}
      <p className="mt-8"><Link href={`/quote?service=${v.slug}`} className="inline-flex min-h-12 items-center rounded-md bg-primary px-6 text-lg font-semibold text-primary-foreground">Get a free {v.name.toLowerCase()} quote</Link></p>
      <JsonLd nodes={[organization(seo), website(seo), breadcrumbs(seo, [['Home', '/'], [v.name, `/services/${v.slug}`]], `/services/${v.slug}`),
        service(seo, { name: v.name, description: v.summary, path: `/services/${v.slug}`, areaServed: s.areas, fromPriceCents: v.from_cents })]} />
    </div>
  );
}
