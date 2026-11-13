import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fleschReadingEase, kitText, similarity } from './engine';
import * as banks from './banks';

// Every real address of the first page family: each service in each place of the seeded catalogue.
const sql = readFileSync(new URL('../../../db/migrations/0009_catalogue.sql', import.meta.url), 'utf8');
const services = [...sql.matchAll(/^\s+\('([a-z-]+)', '([^']+)', '[^']*(?:''[^']*)*', '(?:both|residential|commercial)', (true|false),/gm)].map((m) => ({ slug: m[1]!, name: m[2]!, seasonal: m[3] === 'true' }));
const places = [...sql.matchAll(/^\s+\('([a-z-]+)', '([^']+)', '(Toronto|Peel|York|Durham|Halton)', '(municipality|district)', (null|'[a-z-]+'),/gm)].map((m) => ({ slug: m[1]!, name: m[2]!, region: m[3]!, parent: m[5] === 'null' ? null : 'Toronto' }));
const pages = services.flatMap((s) => places.map((p) => ({ s, p, path: `/services/${s.slug}/${p.slug}`, text: kitText({ path: `/services/${s.slug}/${p.slug}`, service: s.name, serviceSlug: s.slug, place: p.name, region: p.region, parent: p.parent, seasonal: s.seasonal, includes: ['Exterior work', 'Clean up after the visit', 'A message when the job is done'] }) })));

describe('writing kit', () => {
  it('covers the seeded catalogue: 9 services in 28 places', () => {
    expect(services.length).toBe(9);
    expect(places.length).toBe(28);
    expect(pages.length).toBe(252);
  });
  it('every page has 250 to 600 words and no unfilled slot', () => {
    for (const pg of pages) {
      const all = [...pg.text.paragraphs, ...pg.text.steps].join(' ');
      expect(all, pg.path).not.toMatch(/\{|\}|undefined/);
      expect(pg.text.words, pg.path).toBeGreaterThanOrEqual(250);
      expect(pg.text.words, pg.path).toBeLessThanOrEqual(600);
    }
  });
  it('reads easily (Flesch 50 or more) on every page', () => {
    for (const pg of pages) expect(fleschReadingEase(pg.text.paragraphs.join(' ')), pg.path).toBeGreaterThanOrEqual(50);
  });
  it('the same address always reads the same', () => {
    const a = pages[10]!;
    expect(kitText({ path: a.path, service: a.s.name, serviceSlug: a.s.slug, place: a.p.name, region: a.p.region, parent: a.p.parent, seasonal: a.s.seasonal, includes: ['Exterior work', 'Clean up after the visit', 'A message when the job is done'] })).toEqual(a.text);
  });
  it('sibling pages are not near-duplicates: under 1% of pairs share half their five-word runs', () => {
    let pairs = 0, near = 0;
    for (const s of services) {
      const sib = pages.filter((x) => x.s.slug === s.slug);
      for (let i = 0; i < sib.length; i++) for (let j = i + 1; j < sib.length; j++) { pairs++; if (similarity(sib[i]!.text.paragraphs.join(' '), sib[j]!.text.paragraphs.join(' ')) >= 0.5) near++; }
    }
    expect(pairs).toBe(9 * (28 * 27) / 2);
    expect(near / pairs).toBeLessThan(0.01);
  });
  it('the banks carry no number, price, long dash or word from another business', () => {
    const all = JSON.stringify(banks);
    expect(all).not.toMatch(/[\u2014\u2013]/);
    expect(all).not.toMatch(/\$\s?\d|\d+\s?(%|percent|years|crews|clients|reviews|stars)/i);
    expect(all).not.toMatch(/\b(vehicle|rental|renter)\b/i);
    expect(all).not.toMatch(/\b(best|cheapest|guaranteed|number one|#1)\b/i);
  });
});
