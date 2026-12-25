// The grid of SEO pages (almash REQ-071). A page address is
//   /get/<service or its everyday name>[/<property type>][/<season>][/<urgency>][/<job size>][/<frequency>][/for/<use case>][/in/<place>]
//   /versus/<service>/<other service>[/in/<place>]
//   /in/<place>                                  a place hub
// Nothing here is stored: a page is built from the service catalogue, the service area table, the use-case table and the
// world place set when it is asked for, so the addressable count is arithmetic. Indexing (the long-tail gate, as CarmaCars
// REQ-667): a service, with or without a property type, in a place of our service area that has a position and a
// population, is indexable when it has published local figures to show (gridPlaces). Every other combination is served at
// once with `noindex, follow`. A place outside the service area says coming soon, with no invented facts.
import { placeIndex, type Place, type PlaceIndex } from './world.ts';
import { figuresPlace } from './local.ts';

export interface Area { slug: string; name: string; region: string; kind?: string; has_page?: boolean }
export interface PropertyType { slug: string; name: string; plural: string; note: string }
export const PROPERTY_TYPES: PropertyType[] = [
  { slug: 'residential', name: 'Residential property', plural: 'residential properties', note: 'For a home of any kind, the quote lists what is yours to clean and what is shared, and the crew works around your family\'s day.' },
  { slug: 'house', name: 'House', plural: 'houses', note: 'A detached or semi-detached house has its own driveway, walkways, eavestroughs and yard, so most services apply.' },
  { slug: 'townhouse', name: 'Townhouse', plural: 'townhouses', note: 'A townhouse often shares walls, driveways or lanes with its neighbours, so say which parts are yours on the quote.' },
  { slug: 'condo', name: 'Condo', plural: 'condos', note: 'A condo owner usually looks after a balcony or terrace only; the rest of the building is the corporation\'s, so check who orders the work.' },
  { slug: 'apartment-building', name: 'Apartment building', plural: 'apartment buildings', note: 'A building manager usually orders for the whole property, so the quote names the entrances, balconies, parking and common areas it covers.' },
  { slug: 'office', name: 'Office', plural: 'offices', note: 'An office needs work done outside business hours or on a quiet day, with a written scope the property manager can sign off.' },
  { slug: 'retail-store', name: 'Retail store', plural: 'retail stores', note: 'A store front is part of how customers find you, so visits are timed before opening or after closing.' },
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

/** Modifiers: one optional choice from each dimension, always written in this order. Every modifier page is served with
 *  `noindex, follow`; they exist to match what a person actually searches (a season, a rush, a size, a schedule). */
export interface Mod { slug: string; name: string; note: string }
export interface ModDim { key: 'season' | 'urgency' | 'size' | 'frequency' | 'priority'; label: string; options: Mod[] }
export const MOD_DIMS: ModDim[] = [
  { key: 'season', label: 'Season', options: [
    { slug: 'spring', name: 'Spring', note: 'Spring is when winter salt, grit and leaves come off, and crews book up early.' },
    { slug: 'summer', name: 'Summer', note: 'Summer has long dry days that suit outdoor work and quick drying.' },
    { slug: 'fall', name: 'Fall', note: 'Fall is the time to clear leaves and debris before the first frost.' },
    { slug: 'winter', name: 'Winter', note: 'Winter work depends on the weather, so the crew confirms the day once the forecast is clear.' }] },
  { key: 'urgency', label: 'Timing', options: [
    { slug: 'emergency', name: 'Emergency', note: 'For an urgent problem, say so on the quote request and the crew lead looks at it first.' },
    { slug: 'rush', name: 'Rush', note: 'A rush job needs a firm date, so tell us your deadline when you ask.' },
    { slug: 'weekend', name: 'Weekend', note: 'Weekend visits suit owners who are away on weekdays; ask for the days that work for you.' },
    { slug: 'planned', name: 'Planned', note: 'A planned job gives the best choice of dates and the most time to compare quotes.' }] },
  { key: 'size', label: 'Job size', options: [
    { slug: 'small-job', name: 'Small job', note: 'A small job is a single area, such as one walkway or a few windows.' },
    { slug: 'medium-job', name: 'Medium job', note: 'A medium job covers most of one property in a single visit.' },
    { slug: 'large-job', name: 'Large job', note: 'A large job covers a big property or several services, and may take more than one visit.' },
    { slug: 'multi-building', name: 'Multi-building', note: 'For several buildings, list each address on the quote request so the crew can plan the route.' }] },
  { key: 'frequency', label: 'How often', options: [
    { slug: 'one-time', name: 'One time', note: 'A one-time job has one visit and one written quote.' },
    { slug: 'seasonal-contract', name: 'Seasonal contract', note: 'A seasonal contract sets the visits for the season in one quote.' },
    { slug: 'monthly', name: 'Monthly', note: 'A monthly plan keeps the property in order with a visit each month.' },
    { slug: 'yearly', name: 'Yearly', note: 'A yearly visit keeps the work on a schedule you do not have to remember.' }] },
  { key: 'priority', label: 'What matters most', options: [
    { slug: 'cheapest', name: 'Cheapest', note: 'If price comes first, tell us your budget and we quote the plainest scope that does the job. Compare written quotes, not just the number.' },
    { slug: 'best-value', name: 'Best value', note: 'Best value means the right scope at a fair price, with no extras you did not ask for.' },
    { slug: 'best', name: 'Best', note: 'If you want the best result, ask for the full scope, a named crew lead and a check of the work at the end of the visit.' },
    { slug: 'fastest', name: 'Fastest', note: 'The fastest route is to send your address and photos with the quote request, so the crew can plan the first free day.' },
    { slug: 'most-thorough', name: 'Most thorough', note: 'A thorough job covers the edges and the hard-to-reach places, and the crew lead walks the property with you at the end.' },
    { slug: 'most-reliable', name: 'Most reliable', note: 'Reliability means the crew arrives in the window we gave you, and tells you early if the weather changes the plan.' },
    { slug: 'eco-friendly', name: 'Eco-friendly', note: 'Ask for low-impact products and water-saving methods on the quote, and the crew plans the job around them.' },
    { slug: 'fully-insured', name: 'Fully insured', note: 'Property managers and boards often need proof of insurance, so ask for it with the written quote.' }] }
];
export const modBySlug = (s: string): { dim: number; mod: Mod } | null => { for (let i = 0; i < MOD_DIMS.length; i++) { const m = MOD_DIMS[i]!.options.find((o) => o.slug === s); if (m) return { dim: i, mod: m }; } return null; };
/** A page carries at most this many modifiers (owner, Dec 6: keeps the total in the hundreds of billions, not trillions). */
export const MAX_MODS = 2;
/** How many modifier combinations an address can carry: none, one option, or one option from each of two dimensions. */
export const MOD_VARIANTS = (() => { const o = MOD_DIMS.map((d) => d.options.length); let n = 1 + o.reduce((a, b) => a + b, 0); for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) n += o[i]! * o[j]!; return n; })();

export interface Addr { term: string; property: string | null; mods: string[]; use: string | null; place: string | null }
const SLUG = /^[a-z][a-z0-9-]{1,59}$/;
/** Read a /get address. Null for anything the grammar does not allow. Does not check that the term or place exist. */
export function parse(parts: string[]): Addr | null {
  const p = [...parts]; let place: string | null = null; let use: string | null = null;
  const inAt = p.lastIndexOf('in'); if (inAt >= 1 && inAt === p.length - 2) { place = p[inAt + 1]!; p.length = inAt; }
  const forAt = p.lastIndexOf('for'); if (forAt >= 1 && forAt === p.length - 2) { use = p[forAt + 1]!; p.length = forAt; }
  if (p.length < 1) return null;
  const [term, ...rest] = p; let property: string | null = null;
  if (rest.length && ptBySlug(rest[0]!)) property = rest.shift()!;
  const mods = rest; let last = -1; if (mods.length > MAX_MODS) return null;
  for (const m of mods) { const f = modBySlug(m); if (!f || f.dim <= last) return null; last = f.dim; }
  if (!SLUG.test(term!) || (use !== null && !ucBySlug(use)) || (place !== null && !/^[a-z0-9][a-z0-9-]{0,99}$/.test(place))) return null;
  if (!place && !use && !property && !mods.length) return null; // the base page is /services/<service>
  return { term: term!, property, mods, use, place };
}
export const pathOf = (a: Addr): string => `/get/${a.term}${a.property ? `/${a.property}` : ''}${a.mods.map((m) => `/${m}`).join('')}${a.use ? `/for/${a.use}` : ''}${a.place ? `/in/${a.place}` : ''}`;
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
/** Downtown Toronto and the service radius around it (owner, Dec 6: every neighbourhood within 100 km). */
export const DOWNTOWN: readonly [number, number] = [43.6532, -79.3832];
export const RADIUS_KM = 100;
export const km = (la1: number, ln1: number, la2: number, ln2: number): number => {
  const r = Math.PI / 180; const a = Math.sin(((la2 - la1) * r) / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((ln2 - ln1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
};
let served: { key: string; map: Map<string, Area> } | null = null;
/** For every Ontario city and neighbourhood of the service area, the area (municipality) it belongs to, with or without a
 *  published population (only the indexed core asks for one). A city belongs
 *  to the area of its own name or one of the area's other names; a neighbourhood to the area of its nearest city. */
export function servedMap(areas: readonly Area[], idx: PlaceIndex = placeIndex(), cache = idx === undefined): Map<string, Area> {
  const key = areas.map((a) => a.slug).join(',');
  if (cache && served?.key === key) return served.map;
  const byName = new Map<string, Area>();
  for (const a of areas) { byName.set(norm(a.name), a); for (const k of (a as Area & { also_known?: string[] }).also_known ?? []) byName.set(norm(k), a); }
  const map = new Map<string, Area>();
  for (const p of idx.all) if (p.cc === ON && p.kind === 'city' && p.lat !== null) { const a = byName.get(norm(p.name)); if (a && p.region === 'Ontario') map.set(p.slug, a); }
  for (const p of idx.all) if (p.cc === ON && p.kind === 'neighbourhood' && p.lat !== null && p.region === 'Ontario') { const c = idx.nearestCity(p); const a = c ? map.get(c.slug) : undefined; if (a) map.set(p.slug, a); }
  // Beyond the listed areas: every Ontario city and neighbourhood within RADIUS_KM of downtown Toronto is served from the nearest listed area.
  const anchors = idx.all.filter((p) => map.has(p.slug) && p.kind === 'city' && p.lat !== null && p.lng !== null);
  if (anchors.length) for (const p of idx.all) {
    if (map.has(p.slug) || p.cc !== ON || p.region !== 'Ontario' || p.lat === null || (p.kind !== 'city' && p.kind !== 'neighbourhood') || km(p.lat!, p.lng!, DOWNTOWN[0], DOWNTOWN[1]) > RADIUS_KM) continue;
    let best: Place | null = null; let bd = Infinity;
    for (const q of anchors) { const d = km(p.lat!, p.lng!, q.lat!, q.lng!); if (d < bd) { bd = d; best = q; } }
    if (best) map.set(p.slug, map.get(best.slug)!);
  }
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
  const list = [idx.bySlug.get('canada'), idx.bySlug.get('canada-ontario'), ...idx.all.filter((p) => p.facts && m.has(p.slug))].filter((p): p is Place => !!p).sort((x, y) => x.slug.localeCompare(y.slug));
  coreCache = { key, list }; return list;
}

// ---- counts and sitemap addresses -------------------------------------------------------------------------------
export const CORE_FILE = 50_000;
/** The base addresses of the core: each service alone and with each property type. */
export const coreBases = (services: readonly string[]): string[] => services.flatMap((s) => [`/get/${s}`, ...PROPERTY_TYPES.map((p) => `/get/${s}/${p.slug}`)]);
let gridCache: { of: Place[]; list: Place[] } | null = null;
/** The places a /get page is indexed in: served, with published local figures to show. The page's own index rule and the
 *  sitemap both read this list, so a listed page is never noindex. (Canada and Ontario have hubs only.) */
export function gridPlaces(areas: readonly Area[]): Place[] {
  const core = corePlaces(areas);
  if (gridCache?.of !== core) { const m = servedMap(areas); gridCache = { of: core, list: core.filter((p) => m.has(p.slug) && figuresPlace(p)) }; }
  return gridCache.list;
}
export const coreCount = (services: readonly string[], areas: readonly Area[]): number => coreBases(services).length * gridPlaces(areas).length;
export const coreFiles = (services: readonly string[], areas: readonly Area[]): number => Math.ceil(coreCount(services, areas) / CORE_FILE);
export const coreUrl = (services: readonly string[], areas: readonly Area[], i: number): string => { const b = coreBases(services), c = gridPlaces(areas); return `${b[i % b.length]}/in/${c[Math.floor(i / b.length)]!.slug}`; };
export const casePaths = (services: readonly string[]): string[] => services.flatMap((s) => USE_CASES.map((u) => `/get/${s}/for/${u.slug}`));
export const versusPairs = (services: readonly string[]): Array<[string, string]> => { const s = [...services].sort(); return s.flatMap((a, i) => s.slice(i + 1).map((b) => [a, b] as [string, string])); };
/** How many addresses the grammar can serve: terms (services and their everyday names) x (1 + property types) x modifier combinations x (1 + use cases) x (1 + places), plus the service pairs in every place. */
export function addressable(terms: number, services: number, places: number): { terms: number; places: number; total: number } {
  const per = (1 + PROPERTY_TYPES.length) * MOD_VARIANTS * (1 + USE_CASES.length);
  const pairs = (services * (services - 1)) / 2;
  return { terms, places, total: terms * (per * (1 + places) - 1) + pairs * (1 + places) + places };
}
