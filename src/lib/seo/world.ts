// The places of the SEO grid (almash REQ-071): every country, region, city and neighbourhood of the shared world place set
// (@almash/kit/world-places: GeoNames CC BY 4.0, Canadian neighbourhoods also OpenStreetMap ODbL). Read once from the
// committed files, held in memory, found by slug. A page for a place is built when it is asked for; nothing is stored per page.
import path from 'node:path';
import { loadWorldPlaces, type WorldPlace } from '@almash/kit/world-places';

export type PlaceKind = WorldPlace['feature'];
export interface Place {
  slug: string; name: string; kind: PlaceKind; cc: string; country: string; admin1: string; region: string;
  lat: number | null; lng: number | null; population: number | null; facts: boolean;
  /** The name that tells it from another place of the same name: "Richmond near Ottawa", "Georgia, United States". */
  full: string;
}

export const DIR = path.join(process.cwd(), 'node_modules', '@almash', 'kit', 'data', 'world-places');
export interface PlaceIndex {
  all: Place[]; bySlug: Map<string, Place>;
  nearby(p: Place, n?: number): Place[]; nearestCity(p: Place): Place | null; children(p: Place, n?: number): Place[];
}
let cache: PlaceIndex | null = null;
let twins = new Map<string, string>();
/** The place a second entry of the same town moves to, or null. */
export const sameTown = (slug: string): string | null => { placeIndex(); return twins.get(slug) ?? null; };

/** The index. `rows` is for tests; the site reads the committed files. */
export function placeIndex(rows?: WorldPlace[]): PlaceIndex {
  if (!rows && cache) return cache;
  // the owner, Dec 5: cities and neighbourhoods only in Canada; every other country has its states or provinces only
  const every = (rows ?? loadWorldPlaces(DIR).all()).filter((r) => r.country === 'CA' || r.feature === 'country' || r.feature === 'region');
  // REQ-084 (owner Dec 6 08:14: "I think 1 billion pages is too little. Let's keep it at 5 billion pages"): the places that matter to a cleaner in
  // Ontario: every country and every state or province (coming soon outside Canada, as before), every Ontario city and every Ontario neighbourhood. Elsewhere in Canada is not served and has no page.
  // (Tests pass their own rows and keep every Canadian place.)
  const kept = rows ? every : every.filter((r) => r.feature === 'country' || r.feature === 'region' ? true : r.country === 'CA' && r.admin1 === '08' && (r.feature === 'city' || r.feature === 'neighbourhood'));
  // The source lists some places twice, a few km apart: only the larger entry is a place, and the address of the other one moves to it (retired.ts).
  const big = kept.filter((r) => r.feature === 'city' || r.feature === 'neighbourhood').sort((a, b) => (a.feature === b.feature ? 0 : a.feature === 'city' ? -1 : 1) || (b.population ?? 0) - (a.population ?? 0) || a.slug.localeCompare(b.slug));
  const twin = new Map<string, string>(); const seen = new Map<string, WorldPlace[]>();
  for (const r of big) {
    if (r.lat === null || r.lng === null) continue; const k = `${r.country}:${r.admin1}:${r.name}`, same = seen.get(k) ?? seen.set(k, []).get(k)!;
    const one = same.find((q) => Math.hypot(q.lat! - r.lat!, (q.lng! - r.lng!) * Math.cos(r.lat! * Math.PI / 180)) * 111 < 10); if (one) twin.set(r.slug, one.slug); else same.push(r);
  }
  if (!rows) twins = twin;
  const src = twin.size ? kept.filter((r) => !twin.has(r.slug)) : kept;
  const countryName = new Map<string, string>(); const regionName = new Map<string, string>();
  for (const r of src) { if (r.feature === 'country') countryName.set(r.country, r.name); else if (r.feature === 'region') regionName.set(`${r.country}:${r.admin1}`, r.name); }
  const all: Place[] = src.map((r) => ({
    slug: r.slug, name: r.name, kind: r.feature, cc: r.country, country: countryName.get(r.country) ?? r.country, admin1: r.admin1,
    region: r.feature === 'country' ? '' : regionName.get(`${r.country}:${r.admin1}`) ?? '', lat: r.lat, lng: r.lng, population: r.population,
    facts: r.lat !== null && r.lng !== null && r.population !== null, full: r.name
  }));
  const bySlug = new Map(all.map((p) => [p.slug, p]));
  // half-degree cells find the nearest places without scanning every row
  const cell = (lat: number, lng: number) => `${Math.floor(lat * 2)},${Math.floor(lng * 2)}`;
  const grid = new Map<string, Place[]>();
  for (const p of all) if ((p.kind === 'city' || p.kind === 'neighbourhood') && p.lat !== null && p.lng !== null) (grid.get(cell(p.lat, p.lng)) ?? grid.set(cell(p.lat, p.lng), []).get(cell(p.lat, p.lng))!).push(p);
  const byRegion = new Map<string, Place[]>();
  for (const p of all) if (p.kind === 'city') (byRegion.get(`${p.cc}:${p.admin1}`) ?? byRegion.set(`${p.cc}:${p.admin1}`, []).get(`${p.cc}:${p.admin1}`)!).push(p);
  for (const l of byRegion.values()) l.sort((a, b) => (b.population ?? 0) - (a.population ?? 0) || a.slug.localeCompare(b.slug));
  const byCountry = new Map<string, Place[]>();
  for (const p of all) if (p.kind === 'region') (byCountry.get(p.cc) ?? byCountry.set(p.cc, []).get(p.cc)!).push(p);
  const idx: PlaceIndex = {
    all, bySlug,
    nearby(p, n = 8) {
      if (p.lat === null || p.lng === null) return [];
      const [cy, cx] = [Math.floor(p.lat * 2), Math.floor(p.lng * 2)]; const found: Array<[number, Place]> = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of grid.get(`${cy + dy},${cx + dx}`) ?? []) if (q !== p) found.push([(q.lat! - p.lat) ** 2 + ((q.lng! - p.lng) * Math.cos(p.lat * Math.PI / 180)) ** 2, q]);
      return found.sort((a, b) => a[0] - b[0] || a[1].slug.localeCompare(b[1].slug)).slice(0, n).map(([, q]) => q);
    },
    nearestCity(p) {
      if (p.lat === null || p.lng === null) return null;
      const [cy, cx] = [Math.floor(p.lat * 2), Math.floor(p.lng * 2)]; let best: [number, Place] | null = null;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of grid.get(`${cy + dy},${cx + dx}`) ?? []) {
        if (q.kind !== 'city' || q.cc !== p.cc || q.admin1 !== p.admin1) continue;
        const d = (q.lat! - p.lat) ** 2 + ((q.lng! - p.lng) * Math.cos(p.lat * Math.PI / 180)) ** 2; if (!best || d < best[0]) best = [d, q];
      }
      return best ? best[1] : null;
    },
    children(p, n = 12) { return p.kind === 'country' ? (byCountry.get(p.cc) ?? []).slice(0, n) : p.kind === 'region' ? (byRegion.get(`${p.cc}:${p.admin1}`) ?? []).slice(0, n) : []; }
  };
  const same = new Map<string, Place[]>(); for (const p of all) (same.get(p.name) ?? same.set(p.name, []).get(p.name)!).push(p);
  for (const l of same.values()) if (l.length > 1) for (const p of l) {
    const c = p.kind === 'neighbourhood' ? idx.nearestCity(p) : null;
    p.full = p.kind === 'country' || p.kind === 'city' ? p.name : p.kind === 'region' ? `${p.name}, ${p.country}` : c && c.name !== p.name ? `${p.name} near ${c.name}` : `${p.name}, a neighbourhood`;
  }
  if (!rows) cache = idx;
  return idx;
}
export const placeBySlug = (s: string): Place | null => placeIndex().bySlug.get(s) ?? null;
/** The label of a place in running text: "Toronto, Ontario", "Ontario, Canada", "Canada". */
export const placeLabel = (p: Place): string => (p.kind === 'country' ? p.name : p.kind === 'region' ? `${p.name}, ${p.country}` : `${p.name}, ${p.region || p.country}`);
/** The label that no other place has: "Richmond near Ottawa" where the name is shared, else "Toronto, Ontario". */
export const ownLabel = (p: Place): string => (p.full === p.name ? placeLabel(p) : p.full);
