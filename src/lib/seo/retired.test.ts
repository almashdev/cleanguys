import { describe, expect, test } from 'vitest';
import { loadWorldPlaces } from '@almash/kit/world-places';
import { checkRedirects, retiredPath } from '@almash/kit/src/seo/removed-pages.ts';
import { DIR, placeIndex } from './world';
import { retiredSlug } from './retired';

// REQ-084 / platform REQ-101: a place the grid cut answers one permanent redirect to its nearest served place, never a chain.
const rows = loadWorldPlaces(DIR).all();
const served = (s: string) => placeIndex().bySlug.has(s);

describe('retired places', () => {
  test('a town outside Ontario goes to its province, a foreign town to its state or province', () => {
    const town = rows.find((r) => r.country === 'CA' && r.feature === 'city' && r.admin1 !== '08')!;
    expect(served(town.slug)).toBe(false);
    expect(served(retiredSlug(town.slug)!)).toBe(true);
    expect(retiredSlug('france-new-aquitaine-blaye')).toBe('france-new-aquitaine');
  });
  test('served and unknown slugs are untouched and no redirect is a chain', () => {
    for (const s of ['canada', 'canada-ontario', 'canada-ontario-toronto', 'not-a-place-at-all']) expect(retiredSlug(s), s).toBeNull();
    const map: Record<string, string> = {};
    for (const r of rows.filter((x) => !served(x.slug)).slice(0, 3000)) { const p = `/get/window-cleaning/in/${r.slug}`; const to = retiredPath(p, retiredSlug); if (to) map[p] = to; }
    expect(Object.keys(map).length).toBeGreaterThan(1000);
    expect(checkRedirects(map, (t) => served(t.split('/').pop()!))).toEqual([]);
  });
});
