import 'server-only';
import { cache } from 'react';
import { sharedRead } from '@almash/kit/db';
import { server } from '@/lib/db';
import { fromPrices, isHome } from '@/lib/quote-options';

export interface Facts {
  business_name: string; legal_name: string; tagline: string; founded_year: number; site_origin: string; support_phone: string; support_email: string;
  mailing_address: string; hours_line: string; price_from_show: boolean; cookie_notice_on: boolean; reviews_google_url: string; reviews_homestars_url: string;
  /** The Interac e-Transfer email the pay page shows while card payments are off (0057). */
  etransfer_email: string;
  /** How many photos a client can add to a quote request (0123). */
  quote_photos_max: number;
}
// What the pages show when the database cannot be read at build time or during an outage: the same public values the
// settings table is seeded with, so a page never renders empty.
export const FALLBACK_FACTS: Facts = {
  business_name: 'CleanGuys', legal_name: '', tagline: "If you don't take care of your home, we will.", founded_year: 2018, site_origin: 'https://cleanguys.ca',
  support_phone: '+16475753377', support_email: 'hello@cleanguys.ca', mailing_address: '', hours_line: 'Monday to Saturday, 8 am to 6 pm',
  price_from_show: false, cookie_notice_on: true, reviews_google_url: '', reviews_homestars_url: '', etransfer_email: '', quote_photos_max: 6
};
/** Public settings: shared by every visitor for 5 minutes, the last good copy for a day when the database is busy. */
export const facts = cache(async (): Promise<Facts> => {
  if (process.env.NEXT_PHASE === 'phase-production-build' || !process.env.DATABASE_URL) return FALLBACK_FACTS;
  try { return { ...FALLBACK_FACTS, ...(await sharedRead('site_facts', () => server<Partial<Facts>>('site_facts'))) }; } catch { return FALLBACK_FACTS; }
});
/** The answers an Admin allowed on the site (0282): the chat says them before it asks anybody. Nothing when they cannot be read. */
export const siteKnown = cache(async () => sharedRead('site_known', () => server<Array<{ ask: string; answer: string }>>('site_knowledge')).catch(() => []));

export interface CatalogueService { slug: string; name: string; summary: string; seasonal: boolean; has_page: boolean; from_price_cents: number | null; price_covers?: string | null; price_unit: string | null }
export interface CatalogueArea { slug: string; name: string; region: string; kind: string; has_page: boolean }
/** A service a client can pick (app.kinds, 0212); from_cents only when it has a set price. */
export interface Kind { code: string; label: string; open: boolean; line: string; href: string; from_cents: number | null; covers?: string | null }
export interface Catalogue { kinds?: Kind[]; services: CatalogueService[]; areas: CatalogueArea[]; terms: Array<{ slug: string; canonical: string | null }> }
/** A set price (0217) is the "from" price of its service on every page that names one; `price_covers` says what it is for. */
export const withSetPrice = <T extends { slug: string; from_price_cents: number | null }>(s: T, kinds: readonly Kind[] = []): T & { price_covers?: string | null } => {
  const k = kinds.find((x) => x.code === s.slug);
  return k && k.from_cents !== null ? { ...s, from_price_cents: k.from_cents, price_covers: k.covers ?? null } : s;
};
/** A set price is for a home: the quote form never books one for a business or a whole building, so their pages name none. */
export const priceFor = <T extends { from_price_cents: number | null; price_covers?: string | null }>(s: T, property: string | null): T =>
  property && !isHome(property) ? { ...s, from_price_cents: null, price_covers: null } : s;
export const catalogue = cache(async (): Promise<Catalogue> => {
  const c = await sharedRead('catalogue', () => server<Catalogue>('catalogue'));
  return { ...c, services: c.services.map((s) => withSetPrice(s, c.kinds)) };
});

/** "From $150" by service, or nothing while the database cannot be read: a page never waits for a price. */
export const servicePrices = cache(async (): Promise<Record<string, string>> => (process.env.NEXT_PHASE === 'phase-production-build' || !process.env.DATABASE_URL ? {} : fromPrices((await catalogue().catch(() => null))?.kinds)));

export { phoneText as phoneDisplay } from '@/lib/phone';
