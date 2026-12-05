// The grid of SEO pages (almash REQ-071). A page address is
//   /get/<service or its everyday name>[/<property type>][/for/<use case>][/in/<place>]
//   /versus/<service>/<other service>[/in/<place>]
//   /in/<place>                                  a place hub
// Nothing here is stored: a page is built from the service catalogue, the service area table, the use-case table and the
// world place set when it is asked for, so the addressable count is arithmetic. Indexing (the long-tail gate, as CarmaCars
// REQ-667): a service, with or without a property type, in a place of our service area that has a position and a
// population, is indexable (and only when the database gate for that area passes). Every other combination is served at
// once with `noindex, follow`. A place outside the service area says coming soon, with no invented facts.
import { placeIndex, type Place, type PlaceIndex } from './world.ts';

export interface Area { slug: string; name: string; region: string; kind?: string; has_page?: boolean }
export interface PropertyType { slug: string; name: string; plural: string; note: string }
export const PROPERTY_TYPES: PropertyType[] = [
  { slug: 'house', name: 'House', plural: 'houses', note: 'A detached or semi-detached house has its own driveway, walkways, eavestroughs and yard, so most services apply.' },
  { slug: 'townhouse', name: 'Townhouse', plural: 'townhouses', note: 'A townhouse often shares walls, driveways or lanes with its neighbours, so say which parts are yours on the quote.' },
  { slug: 'condo', name: 'Condo', plural: 'condos', note: 'A condo owner usually looks after a balcony or terrace only; the rest of the building is the corporation\'s, so check who orders the work.' },
  { slug: 'commercial', name: 'Commercial property', plural: 'commercial properties', note: 'A shop, plaza or office needs a visit time that does not block customers, and a written quote that fits your property manager.' }
];
export const ptBySlug = (s: string): PropertyType | null => PROPERTY_TYPES.find((p) => p.slug === s) ?? null;

export interface UseCase { slug: string; name: string; audience: string; plan: string; tips: string[] }
export const USE_CASES: UseCase[] = [
  { slug: 'selling-the-house', name: 'Selling the house', audience: 'people selling their home', plan: 'You are about to list the property and want it to look its best from the street.',
    tips: ['Book before the photos are taken, so the listing shows the clean property.', 'Start with what a buyer sees first: the driveway, the walkway, the windows and the front of the house.', 'Ask for the written quote early, so the work fits your listing date.'] },
  { slug: 'move-out', name: 'Move-out', audience: 'people moving out', plan: 'You are leaving a property and want the outside left in good order.',
    tips: ['Agree the date with your landlord or the new owner first.', 'Put anything you are taking away on the quote as a note, so the crew works around it.', 'Keep the confirmation email as your record of the work.'] },
  { slug: 'after-construction', name: 'After construction', audience: 'owners finishing building or renovation work', plan: 'Building work has left dust, residue and debris outside the property.',
    tips: ['Wait until the trades are finished, so the crew cleans once.', 'Tell us what the work was; paint, stucco and concrete dust need different care.', 'Send photos with the quote request so we can see the job before the visit.'] },
  { slug: 'spring-clean', name: 'Spring clean', audience: 'owners clearing the winter away', plan: 'Winter is over and the outside of the property needs a reset.',
    tips: ['Book early in the season, when many owners ask at once.', 'Combine services on one visit when they suit the same crew.', 'Look at the eavestroughs and walkways first: winter leaves the most there.'] },
  { slug: 'condo-boards', name: 'Condo boards and HOAs', audience: 'condo boards and property managers', plan: 'A board or manager orders exterior work for shared property and needs a clear written quote.',
    tips: ['Ask for a written quote you can put in front of the board.', 'Say which areas are common property and which belong to owners.', 'Tell us about access rules, such as visit hours and parking.'] }
];
export const ucBySlug = (s: string): UseCase | null => USE_CASES.find((u) => u.slug === s) ?? null;

export interface Addr { term: string; property: string | null; use: string | null; place: string | null }
const SLUG = /^[a-z][a-z0-9-]{1,59}$/;
/** Read a /get address. Null for anything the grammar does not allow. Does not check that the term or place exist. */
export function parse(parts: string[]): Addr | null {
  const p = [...parts]; let place: string | null = null; let use: string | null = null;
  const inAt = p.lastIndexOf('in'); if (inAt >= 1 && inAt === p.length - 2) { place = p[inAt + 1]!; p.length = inAt; }
  const forAt = p.lastIndexOf('for'); if (forAt >= 1 && forAt === p.length - 2) { use = p[forAt + 1]!; p.length = forAt; }
  if (p.length < 1 || p.length > 2) return null;
  const [term, property = null] = p;
  if (!SLUG.test(term!) || (property !== null && !ptBySlug(property)) || (use !== null && !ucBySlug(use)) || (place !== null && !/^[a-z0-9][a-z0-9-]{0,99}$/.test(place))) return null;
  if (!place && !use && !property) return null; // the base page is /services/<service>
  return { term: term!, property, use, place };
}
export const pathOf = (a: Addr): string => `/get/${a.term}${a.property ? `/${a.property}` : ''}${a.use ? `/for/${a.use}` : ''}${a.place ? `/in/${a.place}` : ''}`;
/** /versus/<a>/<b>: the two service slugs in alphabetical order, so each pair has one address. */
export function parseVersus(parts: string[]): { a: string; b: string; place: string | null } | null {
  const p = [...parts]; let place: string | null = null;
  const inAt = p.lastIndexOf('in'); if (inAt >= 1 && inAt === p.length - 2) { place = p[inAt + 1]!; p.length = inAt; }
  if (p.length !== 2 || !SLUG.test(p[0]!) || !SLUG.test(p[1]!) || p[0]! >= p[1]!) return null;
  return { a: p[0]!, b: p[1]!, place };
}

// ---- the service area ---------------------------------------------------------------------------------------------
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ON = 'CA';
let served: { key: string; map: Map<string, Area> } | null = null;
/** For every Ontario city and neighbourhood of the service area, the area (municipality) it belongs to. A city belongs
 *  to the area of its own name or one of the area's other names; a neighbourhood to the area of its nearest city. */
export function servedMap(areas: readonly Area[], idx: PlaceIndex = placeIndex(), cache = idx === undefined): Map<string, Area> {
  const key = areas.map((a) => a.slug).join(',');
  if (cache && served?.key === key) return served.map;
  const byName = new Map<string, Area>();
  for (const a of areas) { byName.set(norm(a.name), a); for (const k of (a as Area & { also_known?: string[] }).also_known ?? []) byName.set(norm(k), a); }
  const map = new Map<string, Area>();
  for (const p of idx.all) if (p.cc === ON && p.kind === 'city' && p.facts) { const a = byName.get(norm(p.name)); if (a && p.region === 'Ontario') map.set(p.slug, a); }
  for (const p of idx.all) if (p.cc === ON && p.kind === 'neighbourhood' && p.facts && p.region === 'Ontario') { const c = idx.nearestCity(p); const a = c ? map.get(c.slug) : undefined; if (a) map.set(p.slug, a); }
  if (cache) served = { key, map };
  return map;
}
export const servedPlaces = (areas: readonly Area[], idx: PlaceIndex = placeIndex()): Place[] => { const m = servedMap(areas, idx, false); return idx.all.filter((p) => m.has(p.slug)); };
let coreCache: { key: string; list: Place[] } | null = null;
/** The indexed core: Canada, Ontario and every served place with a position and a population. Ordered by slug, so a number decodes to the same address every time. */
export function corePlaces(areas: readonly Area[]): Place[] {
  const key = areas.map((a) => a.slug).join(',');
  if (coreCache?.key === key) return coreCache.list;
  const idx = placeIndex(); const m = servedMap(areas, idx);
  const list = [idx.bySlug.get('canada'), idx.bySlug.get('canada-ontario'), ...idx.all.filter((p) => m.has(p.slug))].filter((p): p is Place => !!p).sort((x, y) => x.slug.localeCompare(y.slug));
  coreCache = { key, list }; return list;
}

// ---- counts and sitemap addresses -------------------------------------------------------------------------------
export const CORE_FILE = 50_000;
/** The base addresses of the core: each service alone and with each property type. */
export const coreBases = (services: readonly string[]): string[] => services.flatMap((s) => [`/get/${s}`, ...PROPERTY_TYPES.map((p) => `/get/${s}/${p.slug}`)]);
export const coreCount = (services: readonly string[], areas: readonly Area[]): number => coreBases(services).length * corePlaces(areas).length;
export const coreFiles = (services: readonly string[], areas: readonly Area[]): number => Math.ceil(coreCount(services, areas) / CORE_FILE);
export const coreUrl = (services: readonly string[], areas: readonly Area[], i: number): string => { const b = coreBases(services), c = corePlaces(areas); return `${b[i % b.length]}/in/${c[Math.floor(i / b.length)]!.slug}`; };
export const casePaths = (services: readonly string[]): string[] => services.flatMap((s) => USE_CASES.map((u) => `/get/${s}/for/${u.slug}`));
export const versusPairs = (services: readonly string[]): Array<[string, string]> => { const s = [...services].sort(); return s.flatMap((a, i) => s.slice(i + 1).map((b) => [a, b] as [string, string])); };
/** How many addresses the grammar can serve: terms (services and their everyday names) x (1 + property types) x (1 + use cases) x (1 + places), plus the service pairs in every place. */
export function addressable(terms: number, services: number, places: number): { terms: number; places: number; total: number } {
  const per = (1 + PROPERTY_TYPES.length) * (1 + USE_CASES.length);
  const pairs = (services * (services - 1)) / 2;
  return { terms, places, total: terms * (per * (1 + places) - 1) + pairs * (1 + places) + places };
}
