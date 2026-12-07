import 'server-only';
import { catalogue } from './facts';
import type { Loaded } from '@/features/site-pages/seo';
import { addressable, coreCount, corePlaces, parseVersus, PROPERTY_TYPES, servedMap, USE_CASES, versusPairs, type Addr } from '@/lib/seo/grid';
import { placeBySlug, placeIndex } from '@/lib/seo/world';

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

/** A grid address with everything it names looked up, or null when the service or the place does not exist. */
export async function findGrid(a: Addr): Promise<Loaded | null> {
  const { areas, cat } = await gridBase();
  const t = cat.terms.find((x) => x.slug === a.term); const canon = t ? (t.canonical ?? t.slug) : a.term;
  const svc = cat.services.find((s) => s.slug === canon); if (!svc) return null;
  const place = a.place ? placeBySlug(a.place) : null; if (a.place && !place) return null;
  const area = place ? servedMap(areas).get(place.slug) ?? null : null;
  return { a, place, area, svc, alias: canon !== a.term, termName: a.term.replace(/-/g, ' '), areas };
}
/** A service-against-service address with its two services and place, or null. */
export async function findVersus(parts: string[]) {
  const v = parseVersus(parts); if (!v) return null;
  const { cat, areas } = await gridBase();
  const a = cat.services.find((s) => s.slug === v.a); const b = cat.services.find((s) => s.slug === v.b); if (!a || !b) return null;
  const place = v.place ? placeBySlug(v.place) : null; if (v.place && !place) return null;
  return { a, b, place, ok: !place || !!servedMap(areas).get(place.slug) };
}
/** A place hub's data, or null when the slug is not a place. */
export async function findHub(slug: string) {
  const place = placeBySlug(slug); if (!place) return null;
  const { areas, cat } = await gridBase(); const area = servedMap(areas).get(place.slug) ?? null;
  return { place, area, services: cat.services, core: corePlaces(areas).some((x) => x.slug === place.slug) };
}
