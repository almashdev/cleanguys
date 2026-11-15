import type { Metadata } from 'next';
import Link from 'next/link';
import { breadcrumbs, organization, website } from '@almash/kit/seo';
import { JsonLd } from '@/components/json-ld';
import { pageMeta } from '@/lib/meta';
import { partnerSeo, partnerSite, requirePartner } from '@/server/partner';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const s = await partnerSite();
  if (!s) return { robots: { index: false, follow: false } };
  return pageMeta(partnerSeo(s), { title: `Privacy at ${s.brand_name}`.slice(0, 60), description: `How ${s.brand_name} uses the details you send with a quote request or a booking, who processes your payment, and how to ask about your information.`.slice(0, 160), path: '/privacy' });
}

// The partner site's privacy notice: what is collected through it and why, in the company's name.
export default async function PartnerPrivacy() {
  const s = await requirePartner();
  const seo = partnerSeo(s);
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-12 text-lg">
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground"><Link href="/" className="underline">Home</Link> / <span aria-current="page">Privacy</span></nav>
      <h1 className="font-heading text-4xl font-bold sm:text-5xl">Privacy</h1>
      <p>{s.brand_name} collects the details you send on this site: your name, email, phone, the property address and what you need done. We use them only to quote, book, carry out and invoice your work, and to send you the messages about it.</p>
      <h2 className="font-heading text-2xl font-bold">Payments</h2>
      <p>Card payments are taken by a secure payment provider on our behalf. Your card number goes straight to the provider and is never stored on this site.</p>
      <h2 className="font-heading text-2xl font-bold">Sharing and keeping</h2>
      <p>Your details are never sold and never used for anyone else's marketing. They are kept by the platform that runs this site for as long as the law asks us to keep job and payment records, then deleted.</p>
      <h2 className="font-heading text-2xl font-bold">Questions</h2>
      <p>{s.email ? <>Write to <a className="text-primary underline" href={`mailto:${s.email}`}>{s.email}</a> to see, correct or delete your details.</> : 'Reply to any email from us to see, correct or delete your details.'}</p>
      <JsonLd nodes={[organization(seo), website(seo), breadcrumbs(seo, [['Home', '/'], ['Privacy', '/privacy']], '/privacy')]} />
    </div>
  );
}
