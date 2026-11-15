import type { Metadata } from 'next';
import Link from 'next/link';
import { organization, website } from '@almash/kit/seo';
import { JsonLd } from '@/components/json-ld';
import { pageMeta } from '@/lib/meta';
import { dollars } from '@/lib/money';
import { partnerSeo, partnerSite, requirePartner } from '@/server/partner';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const s = await partnerSite();
  if (!s) return { robots: { index: false, follow: false } };
  return pageMeta(partnerSeo(s), { title: `${s.brand_name}: Exterior Property Services`, description: (s.tagline ?? `${s.brand_name} cleans and cares for the outside of homes and businesses. See our services and prices and ask for a free quote online.`).slice(0, 160), path: '/' });
}

// A partner site's home: the company, its services at its own prices, the areas it covers, the quote button.
export default async function PartnerHome() {
  const s = await requirePartner();
  const seo = partnerSeo(s);
  return (
    <>
      <section className="py-16 md:py-24" style={{ background: `linear-gradient(135deg, ${s.color}14, transparent)` }}>
        <div className="mx-auto max-w-5xl px-4">
          <h1 className="font-heading text-4xl font-bold sm:text-5xl md:text-6xl">{s.brand_name}</h1>
          {s.tagline ? <p className="mt-4 max-w-2xl text-xl text-muted-foreground md:text-2xl">{s.tagline}</p> : null}
          <p className="mt-8 flex flex-wrap gap-3"><Link href="/quote" className="inline-flex min-h-12 items-center rounded-md bg-primary px-6 text-lg font-semibold text-primary-foreground">Get a free quote</Link>
            {s.phone ? <a href={`tel:${s.phone}`} className="inline-flex min-h-12 items-center rounded-md border border-border px-6 text-lg font-semibold">Call us</a> : null}</p>
        </div>
      </section>
      <section id="services" aria-labelledby="services-h" className="mx-auto max-w-5xl px-4 py-12">
        <h2 id="services-h" className="font-heading text-3xl font-bold">Services and prices</h2>
        <p className="mt-2 text-muted-foreground">Prices are starting prices before HST. Your quote is exact for your property.</p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2" data-testid="wl-services">{s.services.map((v) => (
          <li key={v.slug} className="rounded-xl border border-border bg-card p-5">
            <h3 className="text-xl font-bold"><Link href={`/services/${v.slug}`} className="underline-offset-4 hover:underline">{v.name}</Link></h3>
            <p className="mt-1 text-muted-foreground">{v.summary}</p>
            <p className="mt-3 font-semibold">From {dollars(v.from_cents)}{v.price_unit ? ` ${v.price_unit}` : ''}</p>
          </li>))}</ul>
      </section>
      {s.areas.length ? <section aria-labelledby="areas-h" className="mx-auto max-w-5xl px-4 pb-12"><h2 id="areas-h" className="font-heading text-3xl font-bold">Where we work</h2><p className="mt-3 text-lg">{s.areas.join(', ')}.</p></section> : null}
      {s.about ? <section aria-labelledby="about-h" className="mx-auto max-w-5xl px-4 pb-12"><h2 id="about-h" className="font-heading text-3xl font-bold">About us</h2><p className="mt-3 whitespace-pre-wrap text-lg">{s.about}</p></section> : null}
      <section aria-labelledby="contact-h" className="mx-auto max-w-5xl px-4 pb-16">
        <h2 id="contact-h" className="font-heading text-3xl font-bold">Get in touch</h2>
        <p className="mt-3 text-lg">The quickest way to a price is the <Link href="/quote" className="text-primary underline">free quote form</Link>.{s.email ? <> Or write to <a href={`mailto:${s.email}`} className="text-primary underline">{s.email}</a>.</> : null}</p>
      </section>
      <JsonLd nodes={[organization(seo, { description: s.tagline ?? undefined, email: s.email ?? undefined, phone: s.phone ?? undefined }), website(seo)]} />
    </>
  );
}
