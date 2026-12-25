import 'server-only';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { SiteSeo } from '@almash/kit/seo';
import { linkTokenHash } from '@almash/kit/payments';
import { server } from '@/lib/db';
import { SITE } from '@/lib/site';

// Partner sites (0038): a subcontractor company's own branded copy of the site. The proxy decides from the host name
// whether a request is for a partner site and passes the host on in x-wl-host (a value a visitor sends is dropped);
// the database says which live site that host is. A partner page shows the company; CleanGuys only in the one line at the foot of a free site.
export interface PartnerSite {
  id: string; brand_name: string; tagline: string | null; about: string | null; color: string; logo_key: string | null; phone: string | null; email: string | null; origin: string; slug: string;
  services: Array<{ slug: string; name: string; summary: string; from_cents: number; price_unit: string | null }>; areas: string[]; tax_rate_bp: number; badge: boolean;
}
export const partnerHost = cache(async (): Promise<string | null> => {
  const h = (await headers()).get('x-wl-host');
  return h && /^[a-z0-9.-]{3,253}$/.test(h) ? h : null;
});
/** The live partner site of this request, or null on CleanGuys' own site (or a host that is no live site). */
export const partnerSite = cache(async (): Promise<PartnerSite | null> => {
  const host = await partnerHost();
  if (!host) return null;
  return server<PartnerSite | null>('wl_site_public', { host }).catch(() => null);
});
/** On a partner host with no live site: nothing to show. */
export async function requirePartner(): Promise<PartnerSite> {
  const s = await partnerSite();
  if (!s) notFound();
  return s;
}
export const partnerSeo = (s: PartnerSite): SiteSeo => ({ origin: s.origin, name: s.brand_name, titleSuffix: ` | ${s.brand_name}`, locale: 'en-CA', defaultImage: '/api/wl/logo', logo: '/api/wl/logo' });

/** What a private client page (quote, agreement, pay, invoice) shows itself as: CleanGuys on its own site, the
 *  company on its partner site. A link opened on the wrong site answers 404, so a page never mixes the two. */
export interface PageBrand { name: string; partner: boolean; seo: SiteSeo; site: PartnerSite | null }
export async function pageBrand(kind: 'quote' | 'invoice' | 'pay' | 'sign' | 'tip', token: string): Promise<PageBrand> {
  const [site, owner] = await Promise.all([
    partnerSite(),
    server<{ site: string | null }>('wl_token_site', kind === 'pay' || kind === 'sign' ? { kind, token_sha256: await linkTokenHash(token).catch(() => '') } : { kind, token }).catch(() => ({ site: null }))
  ]);
  if ((await partnerHost()) && !site) notFound();
  if ((site?.id ?? null) !== (owner.site ?? null)) notFound();
  return site ? { name: site.brand_name, partner: true, seo: partnerSeo(site), site } : { name: SITE.name, partner: false, seo: SITE, site: null };
}
/** Brand for metadata of a private page (no record check: the page itself checks): its name and its SEO frame. */
export async function brandName(): Promise<string> { return (await partnerSite())?.brand_name ?? SITE.name; }
export async function privateSeo(): Promise<SiteSeo> { const s = await partnerSite(); return s ? partnerSeo(s) : SITE; }
