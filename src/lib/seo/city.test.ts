import { describe, expect, it } from 'vitest';
import type { Blk } from '@/features/site-pages/doc';
import { ctxOf, locationDoc } from '@/features/site-pages/pages';
import { FALLBACK_FACTS } from '@/server/facts';
import { locations } from '../locations';
import { cityLocal } from './city';
import { km } from './grid';
import { placeBySlug } from './world';

const all = locations.map((l) => cityLocal(l.slug)!);
/** Every word of the page from the top to the quote form, as the visitor (and a search engine) reads it. */
const pageText = (slug: string): string => {
  const doc = locationDoc(ctxOf(FALLBACK_FACTS, 'https://cleanguys.ca'), slug)!; const end = doc.blocks.findIndex((b) => b.id === 'quote');
  const of = (b: Blk): string[] => b.type === 'hero' ? [b.title, b.lead ?? ''] : b.type === 'heading' ? [b.text] : b.type === 'text' ? [b.runs.map((r) => r.t).join('')] : b.type === 'cards' ? b.items.flatMap((i) => [i.title, i.body ?? ''])
    : b.type === 'chips' || b.type === 'links' ? b.items.map((i) => i.label) : b.type === 'table' ? [...b.head, ...b.rows.flat()] : b.type === 'stats' ? b.items.flatMap((i) => [i.value, i.label]) : [];
  return doc.blocks.slice(0, end).flatMap(of).join(' ');
};
const shingles = (text: string, city: string): Set<string> => {
  const w = text.toLowerCase().replaceAll(city.toLowerCase(), 'thecity').match(/[a-z0-9']+/g) ?? []; // a swapped city name must not make two pages look different
  return new Set(w.slice(4).map((_, i) => w.slice(i, i + 5).join(' ')));
};
/** The share of the smaller page's five-word runs that the other page also has. */
const alike = (a: Set<string>, b: Set<string>) => [...a].filter((x) => b.has(x)).length / Math.min(a.size, b.size);
const LIMIT = 0.25;

describe('the ten city pages', () => {
  it(`no two are alike: at most ${LIMIT * 100}% shared five-word runs between any pair`, () => {
    const sets = locations.map((l) => ({ slug: l.slug, s: shingles(pageText(l.slug), l.city) }));
    const pairs = sets.flatMap((a, i) => sets.slice(i + 1).map((b) => ({ pair: `${a.slug} and ${b.slug}`, share: alike(a.s, b.s) }))).sort((a, b) => b.share - a.share);
    expect(pairs.filter((p) => p.share > LIMIT)).toEqual([]);
  });
  it('the measure catches a page that only swaps the city name', () => {
    const t = pageText('brampton'); expect(alike(shingles(t, 'Brampton'), shingles(t.replaceAll('Brampton', 'Vaughan'), 'Vaughan'))).toBeGreaterThan(0.95);
  });
  it('each has at least 450 words before the form, every figure filled in and no long dash', () => {
    for (const l of locations) { const t = pageText(l.slug); expect(t.split(/\s+/).length, l.slug).toBeGreaterThan(450); expect(t, l.slug).not.toMatch(/[{}]|undefined|NaN/); expect(t, l.slug).not.toMatch(/[\u2012-\u2015]/); }
  });
  it('a neighbourhood is a real place near its city and is on one page only', () => {
    const seen = new Map<string, string>();
    for (const d of all) for (const h of d.hoods) {
      const p = placeBySlug(h.href.slice(4))!; const c = placeBySlug(`canada-ontario-${d.slug}`)!;
      expect(km(p.lat!, p.lng!, c.lat!, c.lng!), `${h.name}, ${d.city}`).toBeLessThan(16);
      expect(seen.get(h.href), h.name).toBeUndefined(); seen.set(h.href, d.slug);
    }
  });
  it('every service is listed once, and every rule links to the municipality that made it', () => {
    const site: Record<string, string> = { mississauga: 'mississauga.ca', brampton: 'brampton.ca', vaughan: 'vaughan.ca', markham: 'markham.ca', 'richmond-hill': 'richmondhill.ca', oakville: 'oakville.ca' };
    for (const d of all) {
      const s = [...d.services, ...d.others].map((x) => x.slug); expect(new Set(s).size).toBe(9); expect(s).toHaveLength(9);
      expect(d.rules.length).toBeGreaterThanOrEqual(3); expect(d.bylaws?.url).toMatch(/^https:/);
      for (const r of d.rules) expect(new URL(r.url).hostname, d.city).toMatch(new RegExp(`(^|\\.)${(site[d.slug] ?? 'toronto.ca').replace('.', '\\.')}$`));
    }
  });
  it('what the words claim about the figures is true', () => {
    const share = (slug: string, label: string) => cityLocal(slug)!.homes.bars.find((b) => b.label === label)?.value ?? 0;
    const cities = ['toronto', 'mississauga', 'brampton', 'vaughan', 'markham', 'richmond-hill', 'oakville'];
    const most = (label: string) => cities.reduce((a, b) => (share(b, label) > share(a, label) ? b : a));
    expect(most('Detached houses')).toBe('vaughan'); expect(most('Townhouses')).toBe('oakville');
    const own = share('brampton', 'Detached houses') + share('brampton', 'Semi-detached') + share('brampton', 'Townhouses'); expect(own).toBeGreaterThan(76); expect(own).toBeLessThan(80);
    const jan = (s: string) => cityLocal(s)!.season.temps[0]!.temp; expect(cities.every((s) => jan(s) <= jan('toronto'))).toBe(true);
    expect(cityLocal('etobicoke')!.homes.bars.slice(0, 2).map((b) => b.label)).toEqual(['Islington-City Centre West', 'Mimico']);
    expect(cityLocal('north-york')!.homes.bars.slice(0, 3).map((b) => b.value)).toEqual([50434, 35052, 34805]);
    expect(cityLocal('scarborough')!.homes.bars.filter((b) => b.value > 40000)).toHaveLength(4);
  });
});
