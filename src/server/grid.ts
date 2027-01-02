import 'server-only';
import { catalogue, priceFor } from './facts';
import type { Loaded } from '@/features/site-pages/seo';
import { gridTotal, homesOf, oneAddress, parseVersus, pathOf, PROPERTY_TYPES, servedMap, USE_CASES, type Addr } from '@/lib/seo/grid';
import { placeBySlug, placeIndex } from '@/lib/seo/world';

/** The services and areas the grid builds on, from the same catalogue the quote form reads. */
export async function gridBase() {
  const c = await catalogue();
  return { services: c.services.map((s) => s.slug).sort(), areas: c.areas, cat: c };
}
/** The real numbers behind the grid: its pages, all of them in the sitemaps, and the files they fill. */
export async function gridCounts() {
  const { services, areas } = await gridBase();
  const { pages, files } = gridTotal(services, areas);
  // `indexed`, `total` and `terms` are the names the apps already installed read
  return { indexed: pages, total: pages, files, terms: services.length, properties: PROPERTY_TYPES.length, uses: USE_CASES.length, places: placeIndex().all.length };
}

/** A grid address with everything it names looked up, or null when the service or the place does not exist. `moved`: the address of the page when this one uses an everyday name, or is the service page of an area. */
export async function findGrid(a: Addr): Promise<Loaded & { moved: string | null } | null> {
  const { areas, cat } = await gridBase();
  const t = cat.terms.find((x) => x.slug === a.term); const canon = t ? (t.canonical ?? t.slug) : a.term;
  const svc = cat.services.find((s) => s.slug === canon); if (!svc) return null;
  const place = a.place ? placeBySlug(a.place) : null; if (a.place && !place) return null;
  const area = place ? servedMap(areas).get(place.slug) ?? null : null;
  const own = { ...a, term: canon }, homes = homesOf(areas), one = oneAddress(own, homes);
  return { a: own, place, area, svc: priceFor(svc, own.property), homes, moved: one !== pathOf(a) ? one : null, also: cat.terms.filter((x) => x.canonical === canon).map((x) => x.slug.replace(/-/g, ' ')) };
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
  return { place, area, services: cat.services };
}
