import 'server-only';
import { cache } from 'react';
import { server } from '@/lib/db';
import { catalogue, withSetPrice } from './facts';

export interface SeoFact { key: string; label: string; value: string | number; source?: string; operating?: boolean }
export interface SeoPage {
  status: 'ok' | 'redirect' | 'gone'; to?: string; indexable: boolean; fact_count: number; facts: SeoFact[];
  service: { slug: string; name: string; summary: string; seasonal: boolean; has_page: boolean; from_price_cents: number | null; price_covers?: string | null; price_unit: string | null };
  place: { slug: string; name: string; region: string; kind: string; parent: string | null; parent_name: string | null; has_page: boolean; also_known: string[] };
  also_searched: string[]; nearby: Array<{ slug: string; name: string }>; related: Array<{ slug: string; name: string }>;
}
/** One database read per programmatic page (metadata and the page share it). */
export const seoPage = cache(async (term: string, place: string): Promise<SeoPage> => {
  if (!/^[a-z][a-z0-9-]{1,59}$/.test(term) || !/^[a-z][a-z0-9-]{1,59}$/.test(place)) return { status: 'gone' } as SeoPage;
  const [pg, c] = await Promise.all([server<SeoPage>('seo_page', { family: 'cg1', term, place }), catalogue().catch(() => null)]);
  return pg.status === 'ok' ? { ...pg, service: withSetPrice(pg.service, c?.kinds) } : pg;
});

/** A fact as a sentence for the page. Only facts the database returned are ever shown. */
export function factSentence(f: SeoFact, place: string): string {
  switch (f.key) {
    case 'distance_km': return `${place} is about ${f.value} km from our crew base.`;
    case 'next_crew_date': return `The next date a crew is in ${place}: ${new Date(`${f.value}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })}.`;
    case 'jobs_12m': return `Jobs we completed in ${place} in the last 12 months: ${f.value}.`;
    case 'median_quote_cents': return `The median accepted quote for this service in ${place} is $${(Number(f.value) / 100).toLocaleString('en-CA', { maximumFractionDigits: 0 })}, from our own accepted quotes.`;
    default: return `${f.label}: ${typeof f.value === 'number' || /^\d{4,}$/.test(f.value) ? Number(f.value).toLocaleString('en-CA') : f.value}${f.source ? ` (source: ${f.source})` : ''}.`;
  }
}
