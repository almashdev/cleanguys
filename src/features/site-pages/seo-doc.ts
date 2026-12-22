// The SEO pages (place pages, the grid, place hubs, service against service, partner sites) as page documents.
import type { VizSection } from '@almash/kit/seo-viz';
import type { KitText } from '@/features/kit/engine';
import { dollars } from '@/lib/money';
import type { Area } from '@/lib/seo/grid';
import { type Place, type PlaceIndex, placeIndex } from '@/lib/seo/world';
import type { PartnerSite } from '@/server/partner';
import type { SeoPage } from '@/server/seo-page';
import { h2, para, shell, trailOf, run, tel, type Blk, type PageDoc } from './doc';
import { type Ctx, quoteSection } from './pages';
import { gridContent, hubContent, placeContent, versusContent, type Loaded, type Qa, type VersusService } from './seo';

/** The kit board's sections as blocks: a heading, its text, its figures, its table and its links. */
export function vizToBlocks(sections: VizSection[]): Blk[] {
  const out: Blk[] = [];
  for (const s of sections) {
    out.push(h2(s.heading, { id: s.id }));
    for (const p of s.paras) out.push(para(p));
    if (s.stats?.length) out.push({ type: 'stats', items: s.stats.map((x) => ({ value: x.unit ? `${x.value} ${x.unit}` : x.value, label: x.label })) });
    if (s.chart) out.push({ type: 'table', head: [s.chart.caption, ''], rows: s.chart.bars.map((b) => [b.label, b.text ?? String(b.value)]) });
    if (s.table) out.push({ type: 'table', head: s.table.head, rows: s.table.rows });
    if (s.links?.length) out.push({ type: 'chips', items: s.links.map((l) => ({ label: l.label, href: l.href })) });
  }
  return out;
}
const faqBlocks = (qa: Qa[], title: string): Blk[] => [h2(title), { type: 'faq', items: qa }];

export function placeDoc(c: Ctx, pg: SeoPage, text: KitText): PageDoc {
  const pc = placeContent(pg, text); const path = `/services/${pg.service.slug}/${pg.place.slug}`;
  return {
    path, title: pc.title, trail: trailOf([['Services', '/services'], ...(pg.service.has_page ? [[pg.service.name, `/services/${pg.service.slug}`] as const] : []), [pg.place.name]]),
    blocks: [
      { type: 'hero', title: pc.title, lead: pg.service.summary, actions: [{ label: `Get a Free Estimate in ${pg.place.name}`, href: '#quote', kind: 'primary' }], points: pg.also_searched.length ? [`Also searched as: ${pg.also_searched.join(', ')}.`] : undefined },
      ...vizToBlocks(pc.sections), ...faqBlocks(pc.qa, pc.qaTitle), ...vizToBlocks([{ id: 'more', heading: 'More from CleanGuys', paras: [], links: pc.more }]),
      ...quoteSection(c, { service: pg.service.slug, city: pg.place.name })
    ]
  };
}
export function gridDoc(c: Ctx, l: Loaded, pg: SeoPage | null, path: string, idx: PlaceIndex = placeIndex()): PageDoc {
  const g = gridContent(l, pg, path, idx);
  return {
    path, title: g.heading, trail: trailOf(g.crumbs),
    blocks: [
      { type: 'hero', title: g.heading, lead: g.lead, actions: g.ok ? [{ label: g.cta, href: '#quote', kind: 'primary' }] : undefined },
      ...vizToBlocks(g.sections), ...(g.sources.length ? [para(`Sources: ${g.sources.join('; ')}.`)] : []), ...faqBlocks(g.qa, g.qaTitle), ...vizToBlocks([{ id: 'more', heading: 'More from CleanGuys', paras: [], links: g.more }]),
      ...(g.ok ? quoteSection(c, { service: l.svc.slug, city: l.area?.name ?? l.place?.name, propertyType: l.a.property === 'commercial' ? 'commercial' : l.a.property ? 'residential' : undefined }) : [])
    ]
  };
}
export function hubDoc(place: Place, area: Area | null, services: Array<{ slug: string; name: string }>, idx: PlaceIndex = placeIndex()): PageDoc {
  const h = hubContent(place, area, services, idx);
  return { path: `/in/${place.slug}`, title: h.title, trail: trailOf([['Places', '/in'], [place.name]]), blocks: [shell(h.title, h.lead), ...vizToBlocks(h.sections)] };
}
export function placesIndexDoc(ontario: Place | null, kids: Place[]): PageDoc {
  return {
    path: '/in', title: 'Where we work', trail: trailOf([['Places']]),
    blocks: [shell('Where we work', 'We work across the Greater Toronto Area. Other places are coming soon.'), { type: 'chips', items: [...(ontario ? [{ label: 'Ontario', href: `/in/${ontario.slug}` }] : []), ...kids.map((p) => ({ label: p.name, href: `/in/${p.slug}` }))] }]
  };
}
export function versusDoc(c: Ctx, a: VersusService, b: VersusService, place: Place | null, ok: boolean): PageDoc {
  const v = versusContent(a, b, place, ok);
  return { path: v.path, title: v.title, trail: trailOf([['Services', '/services'], [`${a.name} or ${b.name}`]]), blocks: [shell(v.title, v.lead), ...vizToBlocks(v.sections), ...(ok ? quoteSection(c, { service: a.slug, city: place?.name }) : [])] };
}

// ---- partner sites (/wl): a subcontractor company's own branded pages ------------------------------------------------
const nav = (host: string) => `/wl/${host}`;
const from = (cents: number, unit: string | null) => `From ${dollars(cents)}${unit ? ` ${unit}` : ''}`;
export interface PartnerDoc extends PageDoc { brand: { name: string; color: string } }
const pdoc = (s: PartnerSite, host: string, path: string, title: string, trail: Array<readonly [string, string?]>, blocks: Blk[]): PartnerDoc => ({ path, title, trail: trailOf([['Home', nav(host)], ...trail]), blocks, brand: { name: s.brand_name, color: s.color } });
export function partnerHomeDoc(s: PartnerSite, host: string): PartnerDoc {
  return pdoc(s, host, nav(host), s.brand_name, [], [
    { type: 'hero', title: s.brand_name, lead: s.tagline ?? undefined, actions: [{ label: 'Get a free quote', href: `${nav(host)}/quote`, kind: 'primary' }, ...(s.phone ? [{ label: 'Call us', href: tel(s.phone), kind: 'quiet' as const }] : [])] },
    h2('Services and prices', { id: 'services' }), para('Prices are starting prices before HST. Your quote is exact for your property.'),
    { type: 'cards', items: s.services.map((v) => ({ title: v.name, body: `${v.summary}\n\n${from(v.from_cents, v.price_unit)}`, href: `${nav(host)}/services/${v.slug}`, cta: 'See the service' })) },
    ...(s.areas.length ? [h2('Where we work'), para(`${s.areas.join(', ')}.`)] : []),
    ...(s.about ? [h2('About us'), para(s.about)] : []),
    h2('Get in touch'), { type: 'text', runs: [run('The quickest way to a price is the '), run('free quote form', { href: `${nav(host)}/quote` }), run('.'), ...(s.email ? [run(' Or write to '), run(s.email, { href: `mailto:${s.email}` }), run('.')] : [])] }
  ]);
}
export function partnerServiceDoc(s: PartnerSite, host: string, slug: string): PartnerDoc | null {
  const v = s.services.find((x) => x.slug === slug); if (!v) return null;
  return pdoc(s, host, `${nav(host)}/services/${v.slug}`, v.name, [[v.name]], [
    shell(v.name, v.summary), para(`${from(v.from_cents, v.price_unit)} before HST`, 'lead'),
    ...(s.areas.length ? [para(`We do ${v.name.toLowerCase()} in ${s.areas.join(', ')}.`)] : []),
    { type: 'cta', title: `Get a free ${v.name.toLowerCase()} quote`, actions: [{ label: `Get a free ${v.name.toLowerCase()} quote`, href: `${nav(host)}/quote?service=${v.slug}`, kind: 'primary' }] }
  ]);
}
export function partnerQuoteDoc(s: PartnerSite, host: string, chosen?: string): PartnerDoc {
  return pdoc(s, host, `${nav(host)}/quote`, 'Free quote', [['Free quote']], [
    shell('Get a free quote', 'Tell us what you need. Your quote comes by email, and you can book and pay online in a few minutes.'),
    { type: 'form', form: { kind: 'partner', host, services: s.services.map((v) => ({ slug: v.slug, name: v.name })), chosen: s.services.some((v) => v.slug === chosen) ? chosen : undefined } }
  ]);
}
export function partnerPrivacyDoc(s: PartnerSite, host: string): PartnerDoc {
  return pdoc(s, host, `${nav(host)}/privacy`, 'Privacy', [['Privacy']], [
    shell('Privacy'),
    para(`${s.brand_name} collects the details you send on this site: your name, email, phone, the property address and what you need done. We use them only to quote, book, carry out and invoice your work, and to send you the messages about it.`),
    h2('Payments'), para('Card payments are taken by a secure payment provider on our behalf. Your card number goes straight to the provider and is never stored on this site.'),
    h2('Sharing and keeping'), para("Your details are never sold and never used for anyone else's marketing. They are kept by the platform that runs this site for as long as the law asks us to keep job and payment records, then deleted."),
    h2('Questions'), s.email ? { type: 'text', runs: [run('Write to '), run(s.email, { href: `mailto:${s.email}` }), run(' to see, correct or delete your details.')] } : para('Reply to any email from us to see, correct or delete your details.')
  ]);
}
