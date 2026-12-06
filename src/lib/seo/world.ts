// The places of the SEO grid (almash REQ-071): every country, region, city and neighbourhood of the shared world place set
// (@almash/kit/world-places: GeoNames CC BY 4.0, Canadian neighbourhoods also OpenStreetMap ODbL). Read once from the
// committed files, held in memory, found by slug. A page for a place is built when it is asked for; nothing is stored per page.
import path from 'node:path';
import { loadWorldPlaces, type WorldPlace } from '@almash/kit/world-places';

export type PlaceKind = WorldPlace['feature'];
export interface Place {
  slug: string; name: string; kind: PlaceKind; cc: string; country: string; admin1: string; region: string;
  lat: number | null; lng: number | null; population: number | null; facts: boolean;
}

const DIR = path.join(process.cwd(), 'node_modules', '@almash', 'kit', 'data', 'world-places');
export interface PlaceIndex {
  all: Place[]; bySlug: Map<string, Place>;
  nearby(p: Place, n?: number): Place[]; nearestCity(p: Place): Place | null; children(p: Place, n?: number): Place[];
}
let cache: PlaceIndex | null = null;
const haversine = (la1: number, ln1: number, la2: number, ln2: number): number => { const r = Math.PI / 180; const a = Math.sin(((la2 - la1) * r) / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((ln2 - ln1) * r) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(a)); };

/** The index. `rows` is for tests; the site reads the committed files. */
export function placeIndex(rows?: WorldPlace[]): PlaceIndex {
  if (!rows && cache) return cache;
  // the owner, Dec 5: cities and neighbourhoods only in Canada; every other country has its states or provinces only
  const every = (rows ?? loadWorldPlaces(DIR).all()).filter((r) => r.country === 'CA' || r.feature === 'country' || r.feature === 'region');
  // REQ-084 (Abbas Dec 6: "there's no point in having more than 1 billion pages per business", then "do it strategically"): the places that matter
  // to a cleaner in Ontario: Canada and its provinces, every Ontario city, and the Ontario neighbourhoods within the service radius. Elsewhere in Canada
  // is not served and has no page. (Tests pass their own rows and keep every Canadian place.)
  const near = (r: WorldPlace) => r.lat !== null && r.lng !== null && haversine(r.lat, r.lng, 43.6532, -79.3832) <= 100;
  const src = rows ? every : every.filter((r) => r.feature === 'country' ? r.country === 'CA' : r.feature === 'region' ? r.country === 'CA' : r.admin1 === '08' && (r.feature === 'city' || (r.feature === 'neighbourhood' && near(r))));
  const countryName = new Map<string, string>(); const regionName = new Map<string, string>();
  for (const r of src) { if (r.feature === 'country') countryName.set(r.country, r.name); else if (r.feature === 'region') regionName.set(`${r.country}:${r.admin1}`, r.name); }
  const all: Place[] = src.map((r) => ({
    slug: r.slug, name: r.name, kind: r.feature, cc: r.country, country: countryName.get(r.country) ?? r.country, admin1: r.admin1,
    region: r.feature === 'country' ? '' : regionName.get(`${r.country}:${r.admin1}`) ?? '', lat: r.lat, lng: r.lng, population: r.population,
    facts: r.lat !== null && r.lng !== null && r.population !== null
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
  if (!rows) cache = idx;
  return idx;
}
export const placeBySlug = (s: string): Place | null => placeIndex().bySlug.get(s) ?? null;
/** The label of a place in running text: "Toronto, Ontario", "Ontario, Canada", "Canada". */
export const placeLabel = (p: Place): string => (p.kind === 'country' ? p.name : p.kind === 'region' ? `${p.name}, ${p.country}` : `${p.name}, ${p.region || p.country}`);
