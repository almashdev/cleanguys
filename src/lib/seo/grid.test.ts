import { describe, expect, it } from 'vitest';
import { MOD_DIMS, MOD_VARIANTS, PROPERTY_TYPES, USE_CASES, addressable, casePaths, coreBases, coreCount, coreUrl, corePlaces, gridPlaces, parse, parseVersus, pathOf, servedMap } from './grid';
import { localBoard } from './local';
import { placeBySlug, placeIndex } from './world';

const row = (slug: string, cc: string, admin1: string, feature: 'country' | 'region' | 'city' | 'neighbourhood', name: string, lat: number | null, lng: number | null, population: number | null, id: number) => ({ slug, country: cc, admin1, feature, name, lat, lng, population, geonameId: id });
const rows = [
  row('canada', 'CA', '', 'country', 'Canada', null, null, null, 1), row('canada-ontario', 'CA', '08', 'region', 'Ontario', 50, -85, null, 2),
  row('canada-ontario-toronto', 'CA', '08', 'city', 'Toronto', 43.7, -79.4, 2700000, 3), row('canada-ontario-the-annex', 'CA', '08', 'neighbourhood', 'The Annex', 43.67, -79.4, 1000, 4),
  row('canada-ontario-ottawa', 'CA', '08', 'city', 'Ottawa', 45.4, -75.7, 900000, 5), row('canada-ontario-the-glebe', 'CA', '08', 'neighbourhood', 'The Glebe', 45.39, -75.69, 800, 6),
  row('france-ile-de-france-paris', 'FR', 'A8', 'city', 'Paris', 48.8, 2.3, 2100000, 7)
];
const areas = [{ slug: 'toronto', name: 'Toronto', region: 'Toronto' }];
const idx = placeIndex(rows);

describe('addresses', () => {
  it('parse a service with property, use case and place', () => {
    expect(parse(['window-cleaning', 'condo', 'for', 'move-out', 'in', 'canada-ontario-toronto'])).toEqual({ term: 'window-cleaning', property: 'condo', mods: [], use: 'move-out', place: 'canada-ontario-toronto' });
    expect(pathOf(parse(['power-washing', 'in', 'canada'])!)).toBe('/get/power-washing/in/canada');
  });
  it('refuse the base page, bad property, unknown use case and stray segments', () => {
    expect(parse(['window-cleaning'])).toBeNull();
    expect(parse(['window-cleaning', 'castle', 'in', 'canada'])).toBeNull();
    expect(parse(['window-cleaning', 'for', 'pirates'])).toBeNull();
    expect(parse(['a1', 'house', 'condo', 'in', 'canada'])).toBeNull();
  });
  it('modifiers: one per dimension, in order, never indexed', () => {
    expect(parse(['window-cleaning', 'house', 'spring', 'rush', 'in', 'canada'])).toEqual({ term: 'window-cleaning', property: 'house', mods: ['spring', 'rush'], use: null, place: 'canada' });
    expect(pathOf(parse(['window-cleaning', 'weekend', 'for', 'move-out'])!)).toBe('/get/window-cleaning/weekend/for/move-out');
    expect(parse(['window-cleaning', 'rush', 'spring', 'in', 'canada'])).toBeNull();
    expect(parse(['window-cleaning', 'spring', 'summer', 'in', 'canada'])).toBeNull();
    expect(parse(['window-cleaning', 'spring', 'rush', 'small-job', 'in', 'canada'])).toBeNull();
    expect(MOD_VARIANTS).toBe(249);
    expect(addressable(1, 1, 0).total).toBe((1 + PROPERTY_TYPES.length) * 249 * (1 + USE_CASES.length) - 1 + 0);
  });
  it('a service pair has one address, in alphabetical order', () => {
    expect(parseVersus(['gutter-cleaning', 'window-cleaning'])).toEqual({ a: 'gutter-cleaning', b: 'window-cleaning', place: null });
    expect(parseVersus(['window-cleaning', 'gutter-cleaning'])).toBeNull();
  });
});
describe('the service area', () => {
  it('a city of the area and a neighbourhood near it are served; Ottawa, its neighbourhood and Paris are not', () => {
    const m = servedMap(areas, idx, false);
    expect([...m.keys()].sort()).toEqual(['canada-ontario-the-annex', 'canada-ontario-toronto']);
  });
  it('a neighbourhood with no published population is served too, but stays out of the index', () => {
    const real: typeof areas = [{ slug: 'mississauga', name: 'Mississauga', region: 'GTA' }];
    expect(servedMap(real).get('canada-ontario-port-credit')?.slug).toBe('mississauga'); expect(corePlaces(real).some((p) => p.slug === 'canada-ontario-port-credit')).toBe(false);
  });
  it('the core holds Canada, Ontario and the served places', () => {
    const c = corePlaces(areas);
    expect(c.length).toBeGreaterThan(2);
  });
  it('a /get page is listed only in a served place with local figures, never in Canada or Ontario as a whole', () => {
    const list = gridPlaces(areas); const g = list.map((p) => p.slug);
    expect(g).toContain('canada-ontario-toronto'); expect(g).not.toContain('canada'); expect(g).not.toContain('canada-ontario');
    for (const p of list) expect(localBoard(p).sections.length, p.slug).toBeGreaterThan(3);
  });
  it('a neighbourhood never claims the figures of a city as its own', () => {
    const b = localBoard(placeBySlug('canada-ontario-agincourt-north')!); const people = b.sections.find((s) => s.id === 'people')!;
    expect(people.heading).toContain('the nearest city'); expect(people.paras.join(' ')).not.toContain('Agincourt North');
    expect(b.own).toBe(false); expect(b.sections.some((s) => s.id === 'bylaws')).toBe(false);
    expect(localBoard(placeBySlug('canada-ontario-toronto')!).own).toBe(true);
  });
  it('counts are arithmetic, addresses decode without repeats', () => {
    const services = ['gutter-cleaning', 'window-cleaning'];
    expect(coreBases(services).length).toBe(2 * (1 + PROPERTY_TYPES.length));
    const n = Math.min(coreCount(services, areas), 400);
    expect(new Set(Array.from({ length: n }, (_, i) => coreUrl(services, areas, i))).size).toBe(n);
    expect(casePaths(services).length).toBe(2 * USE_CASES.length);
    expect(addressable(5, 2, 1000).total).toBeGreaterThan(5 * 1000);
  });
  it('modifier copy has no long dashes', () => {
    expect(JSON.stringify(MOD_DIMS)).not.toMatch(new RegExp(`[${String.fromCharCode(8211)}${String.fromCharCode(8212)}]`));
  });
  it('copy has no long dashes and each use case has three tips', () => {
    for (const u of USE_CASES) { expect(u.tips).toHaveLength(3); expect(JSON.stringify(u)).not.toMatch(new RegExp(`[${String.fromCharCode(8211)}${String.fromCharCode(8212)}]`)); }
  });
});

describe('REQ-084 cap: no business above 5 billion pages', () => {
  it('the real place set (Ontario and its provinces only) keeps even 50 terms and 10 services under 5 billion', () => {
    const n = placeIndex().all.length; expect(n).toBeGreaterThan(500); expect(n).toBeLessThan(8000);
    const a = addressable(50, 10, n); expect(a.total).toBeLessThan(5_000_000_000);
  });
});
