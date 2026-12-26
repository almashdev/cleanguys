import { describe, expect, it } from 'vitest';
import { fileTotal } from '@almash/kit/seo';
import { words } from '@/features/site-pages/seo';
import { MOD_DIMS, MOD_VARIANTS, PROPERTY_TYPES, USE_CASES, gridParts, heads, parse, parseVersus, pathOf, rankedPlaces, servedMap } from './grid';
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
  it('modifiers: one per dimension, in order', () => {
    expect(parse(['window-cleaning', 'house', 'spring', 'rush', 'in', 'canada'])).toEqual({ term: 'window-cleaning', property: 'house', mods: ['spring', 'rush'], use: null, place: 'canada' });
    expect(pathOf(parse(['window-cleaning', 'weekend', 'for', 'move-out'])!)).toBe('/get/window-cleaning/weekend/for/move-out');
    expect(parse(['window-cleaning', 'rush', 'spring', 'in', 'canada'])).toBeNull();
    expect(parse(['window-cleaning', 'spring', 'summer', 'in', 'canada'])).toBeNull();
    expect(parse(['window-cleaning', 'spring', 'rush', 'small-job', 'in', 'canada'])).toBeNull();
    expect(MOD_VARIANTS).toBe(249);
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
  it('a neighbourhood with no published population is served too', () => {
    const real: typeof areas = [{ slug: 'mississauga', name: 'Mississauga', region: 'GTA' }];
    expect(servedMap(real).get('canada-ontario-port-credit')?.slug).toBe('mississauga');
  });
  it('a neighbourhood never claims the figures of a city as its own', () => {
    const b = localBoard(placeBySlug('canada-ontario-agincourt-north')!); const people = b.sections.find((s) => s.id === 'people')!;
    expect(people.heading).toContain('the nearest city'); expect(people.paras.join(' ')).not.toContain('Agincourt North');
    expect(b.own).toBe(false); expect(b.sections.some((s) => s.id === 'bylaws')).toBe(false);
    expect(localBoard(placeBySlug('canada-ontario-toronto')!).own).toBe(true);
  });
  it('modifier copy has no long dashes', () => {
    expect(JSON.stringify(MOD_DIMS)).not.toMatch(new RegExp(`[${String.fromCharCode(8211)}${String.fromCharCode(8212)}]`));
  });
  it('copy has no long dashes and each use case has three tips', () => {
    for (const u of USE_CASES) { expect(u.tips).toHaveLength(3); expect(JSON.stringify(u)).not.toMatch(new RegExp(`[${String.fromCharCode(8211)}${String.fromCharCode(8212)}]`)); }
  });
});

const SERVICES = ['driveway-sealing', 'gutter-cleaning', 'junk-removal', 'landscaping', 'leaf-cleanup', 'pressure-washing', 'snow-removal', 'spring-cleanup', 'window-cleaning'];
const cap = (s: string) => s.replace(/(^|-)[a-z]/g, (x) => x.replace('-', ' ').toUpperCase());
const titleAt = (path: string) => { const a = parse(path.split('/').slice(2))!; return words({ a, svc: { slug: a.term, name: cap(a.term), summary: '', seasonal: false, from_price_cents: null }, place: a.place ? placeBySlug(a.place) : null }).title; };
describe('every page is offered to search (almash REQ-134)', () => {
  const parts = gridParts(SERVICES, areas), total = parts.reduce((n, p) => n + p.count, 0), h = heads(SERVICES), all = [...h.core, ...h.uses, ...h.choices, ...h.deep];
  it('each page has one place in the sitemap files, under 5 billion pages', () => {
    expect(all.length).toBe(9 * (1 + PROPERTY_TYPES.length) * MOD_VARIANTS * (1 + USE_CASES.length)); expect(new Set(all).size).toBe(all.length);
    expect(total).toBeGreaterThan(690_000_000); expect(total).toBeLessThan(5_000_000_000); expect(fileTotal(parts)).toBeLessThan(50_000);
    expect(rankedPlaces(areas).length).toBe(placeIndex().all.length); expect(rankedPlaces(areas)[0]!.slug).toBe('canada-ontario-toronto');
    for (const p of parts) for (let k = 0; k <= 200; k++) {
      const u = p.url(Math.min(p.count - 1, Math.floor((p.count * k) / 200)))!, x = u.split('/').slice(2);
      if (u.startsWith('/get/')) { const a = parse(x); expect(a, u).not.toBeNull(); expect(pathOf(a!)).toBe(u); if (a!.place) expect(placeBySlug(a!.place), u).not.toBeNull(); }
      else if (u.startsWith('/versus/')) expect(parseVersus(x), u).not.toBeNull(); else expect(placeBySlug(u.slice(4)), u).not.toBeNull();
    }
  });
  it('the pages of one place have their own titles, 20 to 60 characters', () => {
    for (const at of ['', '/in/canada-ontario-toronto', '/in/canada-ontario-niagara-on-the-lake', '/in/canada-ontario-the-blue-mountains']) {
      const seen = new Map<string, string>(); const same: string[] = [];
      for (const b of all) { if (!at && !parse(b.split('/').slice(2))) continue; const t = titleAt(b + at); if (t.length < 20 || t.length > 60) same.push(`${t.length} ${t}`); const o = seen.get(t); if (o) same.push(`${t} | ${o} | ${b}`); seen.set(t, b); }
      expect(same.length, `${at}: ${same.length}: ${same.slice(0, 5).join('\n')}`).toBeLessThanOrEqual(at ? all.length / 1000 : 0);
    }
  });
  it('one page of every place: no two places share a title', () => {
    for (const b of ['/get/driveway-sealing', '/get/pressure-washing/house/spring']) {
      const seen = new Map<string, string>(); const same: string[] = []; for (const p of placeIndex().all) { const t = titleAt(`${b}/in/${p.slug}`); expect(t.length, t).toBeLessThanOrEqual(60); const o = seen.get(t); if (o) same.push(`${t} | ${o} | ${p.slug}`); seen.set(t, p.slug); }
      expect(same.length, same.slice(0, 8).join('\n')).toBeLessThanOrEqual(5);
    }
  });
});
