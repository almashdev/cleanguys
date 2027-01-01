import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { asksFor, detailLines, QUOTE_ASKS, QUOTE_SERVICES, rangeText, fromPrices, estimateLines } from '@/lib/quote-options';
import { readDraft } from './draft';
import { postalProblem } from './postal';

describe('quote questions', () => {
  it('are the ones the database keeps for each service (migration 0123)', () => {
    const sql = readFileSync(new URL('../../../db/migrations/0123_quote_request_details.sql', import.meta.url), 'utf8');
    const kept = Object.fromEntries([...sql.matchAll(/\('([a-z-]+)', array\[([^\]]+)\]\)/g)].map((m) => [m[1], m[2]!.split(',').map((x) => x.trim().replace(/'/g, ''))]));
    expect(Object.fromEntries(QUOTE_SERVICES.map((s) => [s.slug, [...s.asks]]))).toEqual(kept);
  });
  it('use only answers the database knows', () => {
    for (const q of QUOTE_ASKS) expect(q.options.map((o) => o.value)).toEqual(q.key === 'storeys' ? ['1', '2', '3', '4'] : ['small', 'medium', 'large', 'xlarge']);
  });
  it('ask each question once for several services', () => { expect(asksFor(['gutter-cleaning', 'window-cleaning', 'junk-removal'])).toEqual(['storeys', 'property', 'load']); });
  it('are shown in words, and an unknown answer is left out', () => {
    expect(detailLines({ storeys: '4', yard: 'huge' })).toEqual([{ key: 'storeys', label: 'Storeys', value: '4 or more' }]);
    expect(detailLines(null)).toEqual([]);
  });
  it('a range reads as dollars', () => { expect(rangeText(17000, 123450)).toBe('$170 to $1,234.50'); });
});
describe('quote draft', () => {
  const now = 1_800_000_000_000;
  const d = { at: now, step: 1, services: ['window-cleaning'], fields: { city: 'Ajax', name: 'Dana', accessNotes: 'gate 1234', company_website: 'x' }, path: '/locations/ajax', page: ['city', 'window-cleaning'] };
  const here = (raw: string | null, at = now, path = '/locations/ajax') => readDraft(raw, at, path);
  it('never gives back the access notes', () => { expect(here(JSON.stringify(d))!.fields).toEqual({ city: 'Ajax', name: 'Dana' }); });
  it('leaves what a page filled in by itself on that page', () => {
    const other = here(JSON.stringify(d), now, '/quote')!;
    expect(other.fields).toEqual({ name: 'Dana' }); expect(other.services).toEqual([]);
    expect(here(JSON.stringify(d))!.services).toEqual(['window-cleaning']);
  });
  it('is ignored after 7 days, and when it is broken', () => {
    expect(here(JSON.stringify(d), now + 8 * 86_400_000)).toBeNull();
    expect(here('{oops')).toBeNull(); expect(here(null)).toBeNull(); expect(here('{"at":1}')).toBeNull();
  });
});

it('a typed postal code is whole, its first half, or empty', () => {
  for (const ok of ['', ' ', null, 'L1S 1A1', 'l1s1a1', 'L1S-1A1', 'L1S']) expect(postalProblem(ok)).toBeNull();
  for (const no of ['99', 'L1S 1A', '90210', 'L1S 1A1 2']) expect(postalProblem(no)).toMatch(/L1S 1A1/);
});

it('a set price reads as one number, and only a set price is shown by service (REQ-148)', () => {
  expect(rangeText(15000, 15000)).toEqual('$150');
  expect(fromPrices([{ code: 'window-cleaning', from_cents: 15000 }, { code: 'landscaping', from_cents: null }])).toEqual({ 'window-cleaning': 'From $150' });
  expect(fromPrices([{ code: 'snow-removal', from_cents: 6000, covers: 'one visit' }])).toEqual({ 'snow-removal': 'From $60 (one visit)' });
  const e = { lines: [{ service: 'Window Cleaning', low_cents: 15000, high_cents: 15000, covers: 'outside only' }], low_cents: 15000, high_cents: 15000, needs: [], later: [], set: true };
  expect(estimateLines(e)).toEqual(['Window Cleaning (outside only): $150']);
  expect(estimateLines({ ...e, lines: [{ service: 'Gutter Cleaning', low_cents: 15000, high_cents: 15000 }] })).toEqual([]);
  expect(fromPrices(undefined)).toEqual({});
});
