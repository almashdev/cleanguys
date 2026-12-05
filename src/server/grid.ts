import 'server-only';
import { catalogue } from './facts';
import { addressable, coreCount, corePlaces, PROPERTY_TYPES, USE_CASES, versusPairs } from '@/lib/seo/grid';
import { placeIndex } from '@/lib/seo/world';

/** The services and areas the grid builds on, from the same catalogue the quote form reads. */
export async function gridBase() {
  const c = await catalogue();
  return { services: c.services.map((s) => s.slug).sort(), areas: c.areas, terms: c.terms, cat: c };
}
/** The real numbers behind the grid: what is in the sitemaps, and what the grammar can serve. */
export async function gridCounts() {
  const { services, areas, terms } = await gridBase();
  const core = coreCount(services, areas); const pairs = versusPairs(services).length;
  return { indexed: core + services.length * USE_CASES.length + corePlaces(areas).length + pairs, core, properties: PROPERTY_TYPES.length, ...addressable(terms.length, services.length, placeIndex().all.length) };
}
