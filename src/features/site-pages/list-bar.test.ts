// almash REQ-012, REQ-043, REQ-070: every page family lists every service, linked, and the families link to one another.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ANSWERS } from '@/lib/answers';
import { pageMeta } from '@/lib/meta';
import { QUOTE_SERVICES } from '@/lib/quote-options';
import { parse, parseVersus } from '@/lib/seo/grid';
import { ownLabel, placeIndex } from '@/lib/seo/world';
import { SITE } from '@/lib/site';
import { isHome } from '@/lib/quote-options';
import { FALLBACK_FACTS, priceFor, withSetPrice } from '@/server/facts';
import type { PageDoc } from './doc';
import { answerDoc, answersDoc, blogDoc, blogPostDoc, commercialDoc, ctxOf, faqDoc, guideDoc, locationDoc, notePostDoc, notesDoc, serviceDoc, servicesDoc } from './pages';
import { compareLinks, gridContent, hubContent, hubDescription, serviceFamilySections, versusContent } from './seo';
import { hubDoc, placesIndexDoc } from './seo-doc';
import { costSection } from './service-sections';

const all = QUOTE_SERVICES.map((s) => `/services/${s.slug}`);
const hrefs = (x: unknown): string[] => [...JSON.stringify(x).matchAll(/"href":"([^"]+)"/g)].map((m) => m[1]!);
const missing = (x: unknown, not: string[] = []) => { const h = new Set(hrefs(x)); return all.filter((a) => !h.has(a) && !not.includes(a)); };
const c = ctxOf(FALLBACK_FACTS, 'https://cleanguys.ca');
const toronto = placeIndex().bySlug.get('canada-ontario-toronto')!;
const area = { slug: 'toronto', name: 'Toronto', region: 'GTA' };
const sv = { slug: 'window-cleaning', name: 'Window Cleaning', summary: 'Clear windows.', seasonal: false, from_price_cents: 15000, price_covers: 'outside only' };
const gutter = { ...sv, slug: 'gutter-cleaning', name: 'Gutter Cleaning', price_covers: null };
const post = { slug: 'x', title: 'X', excerpt: 'e', cover_url: null, author: 'A', published_at: '2026-01-02T12:00:00Z', body_html: '<p>Text</p>' };
const note = { slug: 'n', title: 'N', description: 'd', bodyMd: 'Text', publishedAt: null, byline: 'The crew' };

describe('every page family lists every service', () => {
  it('in the app', () => {
    const docs: PageDoc[] = [servicesDoc(c), commercialDoc(c), faqDoc(), answersDoc(), ...ANSWERS.map((a) => answerDoc(a.slug)!), blogDoc([]), blogPostDoc(c, post), notesDoc('CleanGuys', []), notePostDoc(c, note),
      guideDoc(c, { title: 'Guide', blurb: 'b', sections: [] }), placesIndexDoc([]), hubDoc(toronto, null, [])];
    expect(docs.filter((d) => missing(d).length).map((d) => d.path)).toEqual([]);
    expect(missing(serviceDoc(c, 'window-cleaning'), ['/services/window-cleaning'])).toEqual([]);
    // a city page links each service in that city
    expect(all.filter((a) => !hrefs(locationDoc(c, 'toronto')).includes(`${a}/toronto`))).toEqual([]);
  });
  it('on the website', () => {
    const pages = ['answers/page', 'answers/[slug]/page', 'blog/page', 'blog/[slug]/page', 'notes/page', 'notes/[slug]/page', 'guide/page', 'faq/page', 'in/page'];
    expect(pages.filter((p) => !/<AllServices \/>|allServicesSection\(\)\]/.test(readFileSync(`src/app/${p}.tsx`, 'utf8')))).toEqual([]);
  });
  it('on grid, comparison and place hub pages, in and outside the area', () => {
    const svc = { ...sv };
    for (const a of [{ place: toronto, area }, { place: null, area: null }]) {
      const g = gridContent({ a: { term: svc.slug, property: a.place ? null : 'house', mods: [], use: null, place: a.place?.slug ?? null }, place: a.place, area: a.area, svc, also: [] }, null, '/get/window-cleaning/house');
      expect(missing([g.sections, g.more], [])).toEqual([]);
    }
    expect(missing(versusContent(gutter, sv, null, true))).toEqual([]);
    expect(missing(hubContent(toronto, null, []))).toEqual([]);
    expect(hrefs(hubContent(toronto, area, [...QUOTE_SERVICES])).filter((h) => /^\/(services|get)\//.test(h))).toHaveLength(QUOTE_SERVICES.length);
  });
});

describe('the families link to one another', () => {
  it('a service page reaches its property, occasion and comparison pages, each a real address', () => {
    const links = hrefs(serviceFamilySections(sv));
    expect(links.filter((h) => h.startsWith('/get/') && !parse(h.split('/').slice(2)))).toEqual([]);
    const versus = links.filter((h) => h.startsWith('/versus/'));
    expect(versus).toHaveLength(QUOTE_SERVICES.length - 1);
    expect(versus.filter((h) => !parseVersus(h.split('/').slice(2)))).toEqual([]);
  });
  it('a service in a place reaches the comparisons there', () => {
    expect(compareLinks(sv, toronto).every((l) => parseVersus(l.href.split('/').slice(2))?.place === toronto.slug)).toBe(true);
  });
});

describe('what the pages say', () => {
  it('a set price is the price of its service, with what it covers', () => {
    const s = withSetPrice({ slug: 'window-cleaning', name: 'Window Cleaning', from_price_cents: null }, [{ code: 'window-cleaning', label: '', open: true, line: '', href: '', from_cents: 15000, covers: 'outside only' }]);
    expect(costSection(s, s.from_price_cents)[0]!.paras[0]).toContain('$150 (outside only)');
    expect(withSetPrice({ slug: 'landscaping', from_price_cents: null }, []).from_price_cents).toBeNull();
    expect(JSON.stringify(versusContent(gutter, sv, null, true).sections)).toContain('From $150 (outside only)');
  });
  it('a business or a whole building is shown no set price', () => {
    expect(['office', 'retail-store', 'commercial', 'apartment-building'].map((p) => priceFor(sv, p).from_price_cents)).toEqual([null, null, null, null]);
    // the same rule picks the property on the quote form: an office page must not start at House, which can be booked at the home price
    expect(['house', 'townhouse', 'condo', 'office', 'retail-store', 'apartment-building'].map(isHome)).toEqual([true, true, true, false, false, false]);
    expect([null, 'house', 'condo'].map((p) => priceFor(sv, p).from_price_cents)).toEqual([15000, 15000, 15000]);
  });
  it('every place hub has a description of 70 to 160 characters', () => {
    expect(placeIndex().all.flatMap((p) => [true, false].map((served) => hubDescription(ownLabel(p), served))).filter((d) => d.length < 70 || d.length > 160)).toEqual([]);
  });
  it('the brand name never pushes a title past 60 characters', () => {
    expect(String((pageMeta(SITE, { title: 'x'.repeat(55), description: 'd', path: '/' }).title as { absolute: string }).absolute)).toHaveLength(55);
    expect((pageMeta(SITE, { title: 'Where CleanGuys Works Today', description: 'd', path: '/' }).title as { absolute: string }).absolute).toContain('| CleanGuys');
  });
});
