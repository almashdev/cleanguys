import type { Metadata } from 'next';
import Link from 'next/link';
import { breadcrumbs, organization, website } from '@almash/kit/seo';
import { JsonLd } from '@/components/json-ld';
import { RequestForm } from '@/features/partner/RequestForm';
import { pageMeta } from '@/lib/meta';
import { partnerSeo, partnerSite, requirePartner } from '@/server/partner';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const s = await partnerSite();
  if (!s) return { robots: { index: false, follow: false } };
  return pageMeta(partnerSeo(s), { title: `Free Quote from ${s.brand_name}`.slice(0, 60), description: `Ask ${s.brand_name} for a free quote: tell us the service, the property and your preferred date, and the quote comes by email.`.slice(0, 160), path: '/quote' });
}

export default async function PartnerQuote({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const [s, sp] = await Promise.all([requirePartner(), searchParams]);
  const seo = partnerSeo(s);
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground"><Link href="/" className="underline">Home</Link> / <span aria-current="page">Free quote</span></nav>
      <h1 className="mt-6 font-heading text-4xl font-bold sm:text-5xl">Get a free quote</h1>
      <p className="mt-4 mb-8 text-xl text-muted-foreground">Tell us what you need. Your quote comes by email, and you can book and pay online in a few minutes.</p>
      <RequestForm services={s.services.map((v) => ({ slug: v.slug, name: v.name }))} chosen={s.services.some((v) => v.slug === sp.service) ? sp.service : undefined} />
      <JsonLd nodes={[organization(seo), website(seo), breadcrumbs(seo, [['Home', '/'], ['Free quote', '/quote']], '/quote')]} />
    </div>
  );
}
