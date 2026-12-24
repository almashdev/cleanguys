// The ten city pages as data: the published figures of the city (kit place data and place set), its neighbourhoods, the season
// from the nearest weather station and the words of city-copy.ts with every figure filled in. The website page and the native
// app (locationDoc) both read cityLocal(), so they always say the same.
import path from 'node:path';
import { dataset } from '@almash/kit/place-data';
import { getLocationBySlug, locations } from '../locations.ts';
import { QUOTE_SERVICES } from '../quote-options.ts';
import { CITY_COPY, type CityRule } from './city-copy.ts';
import { km } from './grid.ts';
import { MONTHS, monthSpan, seasonOf } from './season.ts';
import { placeBySlug } from './world.ts';

const DIR = path.join(process.cwd(), 'node_modules', '@almash', 'kit', 'data', 'place-data');
const ON = (s: string) => `canada-ontario-${s}`;
/** The three Toronto districts have no census profile of their own: homes and by-laws are published for Toronto. */
const DISTRICT = new Set(['etobicoke', 'scarborough', 'north-york']);
/** A place with no climate row reads the row of the closest place that has one. */
const CLIMATE_OF: Record<string, string> = { scarborough: 'markham', 'north-york': 'willowdale' };

export interface CityStat { value: string; label: string }
export interface CitySource { name: string; url: string }
export interface CityLocal {
  slug: string; city: string; lead: string; stats: CityStat[];
  homes: { text: string; caption: string; bars: Array<{ label: string; value: number; text: string }>; source: string };
  services: Array<{ slug: string; name: string; note: string; href: string }>; others: Array<{ slug: string; name: string; href: string }>;
  season: { text: string; temps: Array<{ month: string; temp: number }>; rows: Array<{ names: string[]; months: boolean[]; span: string }>; station: string; source: string };
  rules: CityRule[]; bylaws: { label: string; url: string } | null;
  hoodsText: string; hoods: Array<{ name: string; href: string; people: string | null }>;
  nearby: Array<{ slug: string; city: string; km: number }>; sources: CitySource[];
}
const num = (v: number) => v.toLocaleString('en-CA');
const pct = (v: number) => `${Math.round(v)}%`;
const deg = (t: number) => `${t.toFixed(1)}°C`;
const title = (station: string) => station.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/'L\b/, "'l").replace(/ A$/, ' Airport').replace(/Wwtp/, 'WWTP');

const cache = new Map<string, CityLocal>();
export function cityLocal(slug: string): CityLocal | null {
  const l = getLocationBySlug(slug); const copy = CITY_COPY[slug]; if (!l || !copy) return null;
  const hit = cache.get(slug); if (hit) return hit;
  const census = dataset('census', DIR); const climate = dataset('climate', DIR); const bylaws = dataset('bylaws', DIR);
  const c = census?.rows[ON(DISTRICT.has(slug) ? 'toronto' : slug)] as { population: number; density: number; growth: number; medianAge: number; ownerShare: number; dwellingShare: Record<string, number> } | undefined;
  const w = climate?.rows[ON(CLIMATE_OF[slug] ?? slug)] as { tempC: number[]; station: string; precipMm: number; snowCm: number } | undefined;
  const here = placeBySlug(ON(slug)); if (!census || !climate || !c || !w || !here) return null;
  const share = c.dwellingShare; const fill: Record<string, string> = {
    detached: pct(share['Detached houses']!), semi: pct(share['Semi-detached']!), town: pct(share.Townhouses!), tower: pct(share['Apartments, 5+ storeys']!), lowrise: pct(share['Apartments, under 5 storeys']!),
    own: pct(c.ownerShare), rent: pct(100 - c.ownerShare), growth: `${c.growth}%`, age: String(c.medianAge), snow: num(w.snowCm), precip: num(w.precipMm),
    jan: deg(w.tempC[0]!), apr: deg(w.tempC[3]!), jul: deg(w.tempC[6]!), sep: deg(w.tempC[8]!), oct: deg(w.tempC[9]!), nov: deg(w.tempC[10]!)
  };
  const t = (s: string) => s.replace(/\{([a-z]+)\}/g, (_, k: string) => { if (!(k in fill)) throw new Error(`city copy ${slug}: no figure for ${k}`); return fill[k]!; });
  // a place with a position and a population has the indexed /get page; the others have their /services page
  const href = (s: string) => (here.facts ? `/get/${s}/in/${here.slug}` : `/services/${s}/${slug}`);
  const hoods = copy.hoods.map((h) => { const p = placeBySlug(ON(h)); if (!p) throw new Error(`city copy ${slug}: no place ${h}`); return p; });
  const counted = hoods.filter((p) => p.population !== null).sort((a, b) => b.population! - a.population!);
  const homes = DISTRICT.has(slug)
    ? { caption: 'Residents of the largest neighbourhoods listed below, 2021', bars: counted.slice(0, 7).map((p) => ({ label: p.name, value: p.population!, text: num(p.population!) })) }
    : { caption: 'Share of homes by type, 2021', bars: Object.entries(share).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, text: `${value}%` })) };
  const months = new Map<string, { names: string[]; months: boolean[] }>();
  for (const s of QUOTE_SERVICES) {
    const x = seasonOf(s.slug, { temp: w.tempC, station: w.station, snowCm: w.snowCm, source: climate.source.name }); if (!x || x.months.every(Boolean)) continue;
    const k = x.months.join(); (months.get(k) ?? months.set(k, { names: [], months: x.months }).get(k)!).names.push(s.name);
  }
  const noted = new Set(copy.notes.map(([s]) => s)); const nameOf = (s: string) => QUOTE_SERVICES.find((q) => q.slug === s)!.name;
  const law = bylaws?.rows[ON(DISTRICT.has(slug) ? 'toronto' : slug)] as { url: string } | undefined;
  const station = title(w.station);
  const out: CityLocal = {
    slug, city: l.city, lead: t(copy.lead),
    stats: DISTRICT.has(slug)
      ? [{ value: num(counted[0]!.population!), label: `People in ${counted[0]!.name}` }, { value: `${w.snowCm} cm`, label: 'Snow in an average year' }, { value: deg(w.tempC[0]!), label: 'Average in January' }, { value: deg(w.tempC[6]!), label: 'Average in July' }]
      : [{ value: num(c.population), label: 'Residents' }, { value: fill.detached!, label: 'Homes that are detached' }, { value: fill.own!, label: 'Households that own' }, { value: `${w.snowCm} cm`, label: 'Snow in an average year' }],
    homes: { ...homes, text: t(copy.homes), source: DISTRICT.has(slug) ? 'Statistics Canada, 2021 census areas, on OpenStreetMap neighbourhood boundaries' : census.source.name },
    services: copy.notes.map(([s, note]) => ({ slug: s, name: nameOf(s), note: t(note), href: href(s) })),
    others: QUOTE_SERVICES.filter((q) => !noted.has(q.slug)).map((q) => ({ slug: q.slug, name: q.name, href: href(q.slug) })),
    season: { text: t(copy.season), temps: w.tempC.map((temp, i) => ({ month: MONTHS[i]!, temp })), rows: [...months.values()].map((m) => ({ ...m, span: monthSpan(m.months) })), station, source: climate.source.name },
    rules: [...copy.rules], bylaws: law ? { label: DISTRICT.has(slug) ? 'City of Toronto by-laws' : `All ${l.city} by-laws`, url: law.url } : null,
    hoodsText: copy.hoodsText,
    hoods: hoods.map((p) => ({ name: p.name, href: `/in/${p.slug}`, people: p.population !== null && DISTRICT.has(slug) ? num(p.population) : null })),
    nearby: locations.filter((o) => o.slug !== slug).map((o) => { const p = placeBySlug(ON(o.slug))!; return { slug: o.slug, city: o.city, km: Math.round(km(here.lat!, here.lng!, p.lat!, p.lng!)) }; }).sort((a, b) => a.km - b.km),
    sources: [{ name: census.source.name, url: census.source.url }, { name: `${climate.source.name}. Station: ${station}`, url: climate.source.url }, { name: 'Places: GeoNames (CC BY 4.0)', url: 'https://www.geonames.org/' }, { name: 'OpenStreetMap contributors (ODbL)', url: 'https://www.openstreetmap.org/copyright' }]
  };
  cache.set(slug, out); return out;
}
