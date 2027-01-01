import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { places } from '@almash/kit/places';
import { checkMeta } from '@almash/kit/seo';
import { answerPath, answerProblems } from '@almash/kit/answers';
import { ANSWERS } from './answers';
import { locations } from './locations';
import { PAGES } from './pages';
import { QUOTE_SERVICES } from './quote-options';
import { SCHEMA_MARKER } from './schema-marker';
import { services } from './services';
import { SITE } from './site';

const all = [
  ...Object.values(PAGES).map((p) => ({ path: p.path as string, title: p.title as string, description: p.description as string })),
  ...services.map((s) => ({ path: `/services/${s.slug}`, title: s.metaTitle, description: s.metaDescription })),
  ...ANSWERS.map((a) => ({ path: answerPath(a), title: a.title, description: a.description })),
  ...locations.map((l) => ({ path: `/locations/${l.slug}`, title: l.metaTitle, description: l.metaDescription }))
];
describe('page metadata', () => {
  it('every indexable page has a title of 20 to 60 characters with the brand and a description of 70 to 160', () => {
    for (const p of all) expect(checkMeta(p, SITE.titleSuffix).map((x) => `${p.path}: ${x.message}`)).toEqual([]);
  });
  it('no two pages share a title or a description', () => {
    expect(new Set(all.map((p) => p.title)).size).toBe(all.length);
    expect(new Set(all.map((p) => p.description)).size).toBe(all.length);
  });
});
describe('answer pages (almash REQ-152)', () => {
  it('ten, each with a whole answer, its facts and a way to act', () => { expect(ANSWERS).toHaveLength(10); expect(answerProblems(SITE, ANSWERS)).toEqual([]); });
});
describe('schema marker', () => {
  it('equals the highest migration number', () => {
    const files = readdirSync(new URL('../../db/migrations', import.meta.url)).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
    expect(SCHEMA_MARKER).toBe(files[files.length - 1]!.slice(0, 4));
    expect(readFileSync(new URL(`../../db/migrations/${files[files.length - 1]}`, import.meta.url), 'utf8')).toContain(`set version = ${Number(SCHEMA_MARKER)},`);
  });
  it('every migration has a change record', () => {
    const records = readdirSync(new URL('../../docs/changes', import.meta.url)).join(' ');
    for (const f of readdirSync(new URL('../../db/migrations', import.meta.url))) expect(records, f).toContain(f.slice(0, 4));
  });
});
describe('quote form', () => {
  it('offers exactly the services the database is seeded with', () => {
    const sql = readFileSync(new URL('../../db/migrations/0009_catalogue.sql', import.meta.url), 'utf8');
    const seeded = [...sql.matchAll(/^\s+\('([a-z-]+)', '([^']+)', '[^']*(?:''[^']*)*', '(?:both|residential|commercial)', (?:true|false),/gm)].map((m) => `${m[1]}:${m[2]}`);
    expect(QUOTE_SERVICES.map((s) => `${s.slug}:${s.name}`)).toEqual(seeded);
  });
  it('the hand-written service pages are all in the catalogue', () => {
    for (const s of services) expect(QUOTE_SERVICES.some((q) => q.slug === s.slug), s.slug).toBe(true);
  });
});
describe('places', () => {
  it('every municipality we serve is in the shared Ontario place set, and has its census facts', () => {
    const sql = readFileSync(new URL('../../db/migrations/0009_catalogue.sql', import.meta.url), 'utf8');
    const served = [...sql.matchAll(/^\s+\('([a-z-]+)', '[^']+', '(?:Toronto|Peel|York|Durham|Halton)', 'municipality',/gm)].map((m) => m[1]!);
    expect(served.length).toBe(25);
    for (const slug of served) expect(places.bySlug(slug), slug).toBeTruthy();
    // the kit's gate for indexing a place page: population and coordinates from a named source (kit places facts.ts)
    expect(served.filter((slug) => !places.hasFacts(slug))).toEqual([]);
  });
});
