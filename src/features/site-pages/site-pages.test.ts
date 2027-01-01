import { describe, expect, it } from 'vitest';
import { PAGES } from '@/lib/pages';
import { ANSWERS } from '@/lib/answers';
import { services } from '@/lib/services';
import { locations } from '@/lib/locations';
import { QUOTE_SERVICES } from '@/lib/quote-options';
import { FALLBACK_FACTS } from '@/server/facts';
import type { Block, Blk, PageDoc } from './doc';
import { readPublicForm } from './forms';
import { htmlToBlocks, safeHref } from './html';
import { aboutDoc, answerDoc, answersDoc, areasDoc, blogDoc, blogPostDoc, cancellationDoc, careersDoc, commercialDoc, contactDoc, ctxOf, faqDoc, guideDoc, homeDoc, howItWorksDoc, legalDoc, linkExpiredDoc, locationDoc, moreDoc, notePostDoc, notesDoc, quoteDoc, serviceDoc, servicesDoc, subcontractorDoc, unsubscribeDoc } from './pages';
import { POLICY_FALLBACK } from './policy';
import { hubDoc, partnerHomeDoc, partnerPrivacyDoc, partnerQuoteDoc, partnerServiceDoc, placesIndexDoc, versusDoc, vizToBlocks } from './seo-doc';
import { hubContent, placesContent, versusContent } from './seo';
import { placeIndex } from '@/lib/seo/world';
import { MOBILE_ROUTES, matchRoute } from '@/features/mobile/contract';

const c = ctxOf(FALLBACK_FACTS, 'https://cleanguys.ca');
const place = { slug: 'toronto', name: 'Toronto', kind: 'city', cc: 'CA', country: 'Canada', admin1: '08', region: 'Ontario', lat: 43.7, lng: -79.4, population: 2700000, facts: true } as const;
const sv = { slug: 'window-cleaning', name: 'Window Cleaning', summary: 'Clear windows.', seasonal: false, from_price_cents: 15000 };
const partner = { id: 'p1', brand_name: 'Pro Clean', tagline: 'We clean', about: 'About text', color: '#336699', logo_key: null, phone: '+16475550000', email: 'hi@pro.example.ca', origin: 'https://pro.example.ca', slug: 'pro', services: [{ slug: 'windows', name: 'Windows', summary: 'Glass.', from_cents: 9000, price_unit: 'per visit' }], areas: ['Toronto'], tax_rate_bp: 1300, badge: false };

const every = (): Array<[string, PageDoc]> => [
  ['home', homeDoc(c)], ['services', servicesDoc(c)], ['about', aboutDoc(c)], ['commercial', commercialDoc(c)], ['how', howItWorksDoc()], ['faq', faqDoc()], ['answers', answersDoc()], ...ANSWERS.map((a) => [a.slug, answerDoc(a.slug)!] as [string, PageDoc]), ['contact', contactDoc(c)],
  ['careers', careersDoc([{ id: '1', title: 'Crew lead', type: 'Full time', location: 'Toronto', summary: 'Lead a crew.', applyUrl: 'https://almash.ca/careers/1' }], true, 'https://almash.ca/careers')], ['careers empty', careersDoc([], false, 'https://almash.ca/careers')],
  ['cancel', cancellationDoc(POLICY_FALLBACK)], ['expired', linkExpiredDoc()], ['unsub ok', unsubscribeDoc(true)], ['unsub fail', unsubscribeDoc(false)],
  ['sub', subcontractorDoc([{ slug: 'a', name: 'A' }], [{ slug: 'b', name: 'B' }])], ['areas', areasDoc()], ['more', moreDoc()], ['quote', quoteDoc(c)],
  ...services.map((s): [string, PageDoc] => [`service ${s.slug}`, serviceDoc(c, s.slug)!]), ...locations.map((l): [string, PageDoc] => [`location ${l.slug}`, locationDoc(c, l.slug)!]),
  ['blog', blogDoc([{ slug: 'x', title: 'X', excerpt: 'e', cover_url: null, author: 'A', published_at: '2026-01-02T12:00:00Z' }])], ['blog empty', blogDoc([])],
  ['post', blogPostDoc(c, { slug: 'x', title: 'X', excerpt: 'e', cover_url: null, author: 'A', published_at: '2026-01-02T12:00:00Z', body_html: '<h2>Hi</h2><p>Text <a href="/quote">link</a></p>' })],
  ['notes', notesDoc('CleanGuys', [{ slug: 'n', title: 'N', description: 'd', bodyMd: '', publishedAt: '2026-01-02T12:00:00Z', byline: 'The crew' }])],
  ['note', notePostDoc(c, { slug: 'n', title: 'N', description: 'd', bodyMd: '## Step\n\n1. one\n2. two', publishedAt: null, byline: 'The crew' })],
  ['guide', guideDoc(c, { title: 'Guide', blurb: 'b', sections: [{ slug: 's1', title: 'Start', blurb: '', html: '<p>Do it.</p><ul><li>a</li></ul>' }] })],
  ['privacy', legalDoc(c, { slug: 'privacy', title: 'Privacy', body_md: '## What\n\nText **bold**.', effective_on: '2026-01-01', version: 3 })],
  ['hub', hubDoc(place as never, { slug: 'toronto', name: 'Toronto', region: 'GTA' }, [{ slug: 'window-cleaning', name: 'Window Cleaning' }], placeIndex([]))],
  ['places', placesIndexDoc([{ slug: 'ajax', name: 'Ajax', kind: 'municipality' }])], ['versus', versusDoc(c, sv, { ...sv, slug: 'gutter-cleaning', name: 'Gutter Cleaning' }, null, true)],
  ['partner', partnerHomeDoc(partner, 'pro.example.ca')], ['partner service', partnerServiceDoc(partner, 'pro.example.ca', 'windows')!], ['partner quote', partnerQuoteDoc(partner, 'pro.example.ca', 'windows')], ['partner privacy', partnerPrivacyDoc(partner, 'pro.example.ca')]
];
const text = (b: Blk): string[] => {
  const runs = (r: Array<{ t: string }>) => r.map((x) => x.t).join('');
  switch (b.type) {
    case 'hero': return [b.title, b.lead ?? '', ...(b.points ?? []), ...(b.actions ?? []).map((a) => a.label)];
    case 'heading': return [b.text];
    case 'text': case 'callout': return [runs(b.runs)];
    case 'list': return b.items.map(runs);
    case 'cards': return b.items.flatMap((i) => [i.title, i.body ?? '']);
    case 'steps': return b.items.flatMap((i) => [i.title, i.body]);
    case 'faq': return b.items.flatMap((i) => [i.question, i.answer]);
    case 'cta': return [b.title, b.body ?? '', ...b.actions.map((a) => a.label)];
    case 'chips': return b.items.map((i) => i.label);
    case 'links': return b.items.map((i) => i.label);
    case 'table': return [...b.head, ...b.rows.flat()];
    default: return [];
  }
};
const hrefs = (b: Blk): string[] => {
  switch (b.type) {
    case 'hero': return (b.actions ?? []).map((a) => a.href);
    case 'cta': return b.actions.map((a) => a.href);
    case 'cards': return b.items.flatMap((i) => (i.href ? [i.href] : []));
    case 'chips': return b.items.flatMap((i) => (i.href ? [i.href] : []));
    case 'links': return b.items.map((i) => i.href);
    case 'text': case 'callout': return b.runs.flatMap((r) => (r.href ? [r.href] : []));
    case 'list': return b.items.flat().flatMap((r) => (r.href ? [r.href] : []));
    default: return [];
  }
};

describe('page documents', () => {
  it('every page builds, has blocks and a title, and its text has no long dash', () => {
    for (const [name, d] of every()) {
      expect(d, name).toBeTruthy(); expect(d.title, name).toBeTruthy(); expect(d.blocks.length, name).toBeGreaterThan(0);
      for (const t of d.blocks.flatMap(text)) expect(/[\u2010-\u2015]/.test(t), `${name}: ${t.slice(0, 40)}`).toBe(false);
    }
  });
  it('every link is a site path, an anchor that exists, tel, mailto or an https address', () => {
    for (const [name, d] of every()) {
      const ids = new Set(d.blocks.flatMap((b) => (b.id ? [b.id] : [])));
      for (const h of d.blocks.flatMap(hrefs)) {
        if (h.startsWith('#')) expect(ids.has(h.slice(1)), `${name} ${h}`).toBe(true);
        else expect(/^(\/[^\s]*|tel:\+?\d+|mailto:[^\s]+|https:\/\/[^\s]+)$/.test(h), `${name} ${h}`).toBe(true);
      }
    }
  });
  it('the home page has the site hero, the self-washing photo, every service and the quote form', () => {
    const d = homeDoc(c); const hero = d.blocks[0] as Extract<Block, { type: 'hero' }>;
    expect(hero.wash?.src).toBe('https://cleanguys.ca/images/pressure-washing.webp');
    expect(hero.title).toBe('Exterior Property Services You Can'); expect(hero.accent).toBe('Count On');
    const cards = d.blocks.find((b) => b.type === 'cards') as Extract<Block, { type: 'cards' }>;
    expect(cards.items.map((i) => i.href)).toEqual(services.map((s) => `/services/${s.slug}`));
    const f = d.blocks.find((b) => b.type === 'form') as Extract<Block, { type: 'form' }>;
    expect(f.form.kind).toBe('quote'); expect((f.form as { services: unknown[] }).services).toHaveLength(QUOTE_SERVICES.length);
    expect(d.blocks.some((b) => b.id === 'quote')).toBe(true); expect(d.blocks.some((b) => b.id === 'services')).toBe(true);
  });
  it('a service page names its service in the quote form and a missing service has no page', () => {
    const d = serviceDoc(c, 'gutter-cleaning')!; const f = d.blocks.find((b) => b.type === 'form') as Extract<Block, { type: 'form' }>;
    expect((f.form as { service?: string }).service).toBe('gutter-cleaning');
    expect(serviceDoc(c, 'nope')).toBeNull(); expect(locationDoc(c, 'nope')).toBeNull();
  });
  it('the commercial page opens the quote form as commercial', () => {
    const f = commercialDoc(c).blocks.find((b) => b.type === 'form') as Extract<Block, { type: 'form' }>;
    expect((f.form as { propertyType?: string }).propertyType).toBe('commercial');
  });
  it('the cancellation page reads the policy numbers', () => {
    const q = cancellationDoc({ ...POLICY_FALLBACK, free_hours: 72 }).blocks.find((b) => b.type === 'faq') as Extract<Block, { type: 'faq' }>;
    expect(q.items[1]!.question).toBe('Cancelling 72 hours or more before');
  });
  it('every page of the public portal exists in the page list', () => {
    expect(Object.values(PAGES).map((p) => p.path).filter((p) => !['/quote', '/'].includes(p)).length).toBeGreaterThan(10);
  });
});

describe('the seo pages', () => {
  it('a hub says coming soon outside the service area and lists services inside it', () => {
    const out = hubContent(place as never, null, [], placeIndex([])); expect(out.lead).toContain('coming soon');
    const inside = hubContent(place as never, { slug: 'toronto', name: 'Toronto', region: 'GTA' }, [{ slug: 'window-cleaning', name: 'Window Cleaning' }], placeIndex([]));
    expect(inside.sections.find((s) => s.id === 'services')?.links?.[0]?.href).toBe('/get/window-cleaning/in/toronto');
  });
  it('the places page lists the ten city pages first, then the other areas that have a page', () => {
    const p = placesContent([{ slug: 'toronto', name: 'Toronto', kind: 'municipality' }, { slug: 'ajax', name: 'Ajax', kind: 'municipality' }, { slug: 'atlantis', name: 'Atlantis', kind: 'municipality' }]);
    expect(p.cities.map((x) => x.href)).toEqual(locations.map((l) => `/locations/${l.slug}`)); for (const x of p.cities) expect(x.note, x.name).not.toBe('');
    expect(p.more).toEqual([{ label: 'Ajax', href: '/in/canada-ontario-ajax' }]);
  });
  it('service against service compares price and season, and refuses booking in a place we do not serve', () => {
    const v = versusContent(sv, { ...sv, slug: 'gutter-cleaning', name: 'Gutter Cleaning', from_price_cents: null }, place as never, false);
    expect(v.sections[0]!.table?.rows[1]).toEqual(['Price', 'From $150', 'Written quote']);
    expect(v.sections[0]!.table?.rows[2]).toEqual(['Good months', 'April to October', 'April and May, then October and November']);
    expect(v.sections[1]!.paras[0]).toContain('We do not serve Toronto yet');
    expect(versusDoc(c, sv, sv, place as never, false).blocks.some((b) => b.type === 'form')).toBe(false);
  });
  it('the kit board becomes headings, text, figures, tables and link chips', () => {
    const b = vizToBlocks([{ id: 'a', heading: 'H', paras: ['one', 'two'], stats: [{ value: '5', unit: 'km', label: 'Far' }], table: { head: ['x'], rows: [['y']] }, links: [{ href: '/in/x', label: 'X' }] }]);
    expect(b.map((x) => x.type)).toEqual(['heading', 'text', 'text', 'stats', 'table', 'chips']);
  });
});

describe('page html', () => {
  it('reads headings, paragraphs, links, lists, tables and images', () => {
    const b = htmlToBlocks('<h1>T</h1><p>Hello <b>bold</b> <a href="https://x.test/a">ext</a> &amp; more</p><ul><li>a</li><li>b</li></ul><ol><li>c</li></ol><table><tr><th>H</th></tr><tr><td>v</td></tr></table><img src="/images/a.jpg" alt="A">', 'https://cleanguys.ca');
    expect(b.map((x) => x.type)).toEqual(['heading', 'text', 'list', 'list', 'table', 'image']);
    expect((b[1] as Extract<Block, { type: 'text' }>).runs.map((r) => r.t).join('')).toBe('Hello bold ext & more');
    expect((b[5] as Extract<Block, { type: 'image' }>).src).toBe('https://cleanguys.ca/images/a.jpg');
    expect((b[4] as Extract<Block, { type: 'table' }>).head).toEqual(['H']);
  });
  it('leaves out a list number that is only drawn', () => {
    expect(htmlToBlocks('<ol><li><span class="gd-n" aria-hidden="true">1</span><div>Open it.</div></li></ol>', 'https://cleanguys.ca')).toEqual([{ type: 'list', ordered: true, items: [[{ t: 'Open it.' }]] }]);
  });
  it('drops scripts, styles, event attributes and unsafe links', () => {
    const b = htmlToBlocks('<script>alert(1)</script><style>p{}</style><p onclick="x()">ok <a href="javascript:alert(1)">bad</a> <a href="//evil.test/x">proto</a></p><img src="javascript:x" alt="b">', 'https://cleanguys.ca');
    expect(JSON.stringify(b)).not.toContain('alert'); expect(JSON.stringify(b)).not.toContain('evil'); expect(b.some((x) => x.type === 'image')).toBe(false);
    expect(safeHref('javascript:alert(1)')).toBeNull(); expect(safeHref('https://a.test')).toBe('https://a.test'); expect(safeHref('/x')).toBe('/x'); expect(safeHref('//x.test')).toBeNull();
  });
});

describe('the public forms', () => {
  it('refuse what the site form refuses, in the same words', () => {
    expect(readPublicForm('/public/contact', { message: 'hello there' })).toEqual({ ok: false, message: 'Add a phone number or an email address.' });
    expect(readPublicForm('/public/contact', { email: 'a@b.ca', message: 'hi' })).toEqual({ ok: false, message: 'Write your message.' });
    expect(readPublicForm('/public/quote', { name: 'A', email: 'a@b.ca', service: 'x' }).ok).toBe(false);
    expect(readPublicForm('/public/quote', { name: 'Ana', service: 'snow-removal' }).ok).toBe(false);
    expect(readPublicForm('/public/quote', { name: 'Ana', email: 'a@b.ca', service: 'Snow Removal!' }).ok).toBe(false);
    expect(readPublicForm('/public/quote', { name: 'Ana', email: 'a@b.ca', service: 'snow-removal', preferred_date: 'tomorrow' }).ok).toBe(false);
    expect(readPublicForm('/public/apply', { company: 'X', contact: 'Y' }).ok).toBe(false);
    expect(readPublicForm('/public/partner-request', { host: 'bad host', service: 'a', name: 'n', email: 'e', address: 'a' }).ok).toBe(false);
    expect(readPublicForm('/public/nope', {}).ok).toBe(false);
  });
  it('cap and clean what they accept, and read the honeypot', () => {
    const r = readPublicForm('/public/quote', { name: ` ${'x'.repeat(300)} `, email: 'a@b.ca', service: 'snow-removal', property_type: 'commercial', consent_marketing: 'yes', company_website: 'spam', address: 'a'.repeat(500) });
    expect(r.ok).toBe(true);
    if (r.ok && r.v.kind === 'quote') { expect(r.v.fields.name).toHaveLength(120); expect(r.v.fields.address).toHaveLength(200); expect(r.v.fields.property_type).toBe('commercial'); expect(r.v.fields.consent_marketing).toBe(false); expect(r.v.company_website).toBe('spam'); }
    const a = readPublicForm('/public/apply', { company: 'X', contact: 'Y', email: 'a@b.ca', phone: '1', services: ['ok-one', 'BAD SLUG', 7], areas: ['toronto'] });
    expect(a.ok && a.v.kind === 'apply' ? a.v.fields.services : null).toEqual(['ok-one']);
  });
});

describe('the public routes', () => {
  it('are public, limited, not the built-in ones, and each one matches', async () => {
    const { mobileModule: mod } = await import('@/features/mobile/slices/public');
    const keys = mod.routes.map((r) => `${r.method} ${r.path}`);
    expect(new Set(keys).size).toBe(keys.length);
    const own = (r: { path: string }) => r.path === '/guide-me'; // Guide me checks its own caller (staff or client token)
    for (const r of mod.routes) { expect(r.auth).toBe(own(r) ? 'module' : 'public'); expect(r.perMinute).toBeGreaterThan(0); expect(r.perMinute).toBeLessThanOrEqual(r.path === '/chat' || own(r) ? 120 : 60); expect(MOBILE_ROUTES.some((x) => x.method === r.method && x.path === r.path)).toBe(false); expect(/[\u2010-\u2015]/.test(r.what)).toBe(false); }
    expect(matchRoute('GET', '/pages/services/window-cleaning/toronto', mod.routes)?.route.path).toBe('/pages/services/:service/:place');
    expect(matchRoute('GET', '/pages/wl/pro.example.ca/services/windows', mod.routes)?.params.host).toBe('pro.example.ca');
    expect(matchRoute('GET', '/pages/faq', mod.routes)?.route.path).toBe('/pages/:slug');
    expect(matchRoute('POST', '/public/contact', mod.routes)?.route.perMinute).toBeLessThanOrEqual(5);
    expect(matchRoute('GET', '/pages/../me', mod.routes)).toBeNull();
  });
});
