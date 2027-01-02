// Page builders (REQ-094): one pure function per public page, each filling a PageDoc from the same copy and data the
// website page reads. The server module (src/features/mobile/slices/public.ts) loads the data and calls these; the
// native app draws the result. Nothing here reads a database, a header or a clock.
import { render } from '@almash/kit/guides';
import type { Facts } from '@/server/facts';
import { phoneDisplay } from '@/server/facts';
import { answerBySlug, answerPath } from '@almash/kit/answers';
import { ANSWERS } from '@/lib/answers';
import { CARE_FAQ, HOME_FAQ, MORE_FAQ } from '@/lib/faq';
import { locations, getLocationBySlug } from '@/lib/locations';
import { PAGES } from '@/lib/pages';
import { cityLocal } from '@/lib/seo/city';
import { QUOTE_SERVICES } from '@/lib/quote-options';
import { getOtherServices, getServiceBySlug, services } from '@/lib/services';
import { ABOUT, AREAS, CITY, FOOTER_LINKS, BLOG_PAGE, EMPTY_BLOG, CAREERS, COMMERCIAL, CONTACT, FAQ_PAGE, HERO, HOW, LINK_EXPIRED, QUOTE, REVIEWS, SERVICES_HEAD, SUB, TRUST, UNSUBSCRIBE, VALUES, WHY } from './copy';
import { h2, h3, img, para, plain, run, shell, tel, trailOf, wa, type Action, type Blk, type Card, type PageDoc, type Run } from './doc';
import { htmlToBlocks } from './html';
import { FOR_WHO, seasonCalendar, serviceSections } from './service-sections';
import { vizToBlocks } from './viz-blocks';
import { allServicesSection, serviceFamilySections } from './seo';
import { CANCEL, cancelItems, type Policy } from './policy';

export interface Ctx { origin: string; phone: string; phoneDisplay: string; email: string; hours: string; googleUrl: string; homestarsUrl: string; /** "From $150" by service, for the ones with a set price */ from?: Record<string, string> }
export const ctxOf = (f: Facts, origin: string): Ctx => ({ origin, phone: f.support_phone, phoneDisplay: phoneDisplay(f.support_phone), email: f.support_email, hours: f.hours_line, googleUrl: f.reviews_google_url || REVIEWS.googleDefault, homestarsUrl: f.reviews_homestars_url || REVIEWS.homestarsDefault });

const page = (path: string, title: string, trail: Array<readonly [string, string?]>, blocks: Blk[], description?: string): PageDoc => ({ path, title, trail: trailOf(trail), blocks, seo: description ? { description } : undefined });
const estimate = (label = HERO.estimate, href = '#quote'): Action => ({ label, href, kind: 'primary' });
const serviceCard = (c: Ctx, s: (typeof services)[number], compact = false): Card => compact ? { title: s.name, href: `/services/${s.slug}` } : { title: s.name, body: s.description, image: img(c.origin, s.heroImage), href: `/services/${s.slug}`, badge: c.from?.[s.slug] ?? 'We confirm the price first', cta: SERVICES_HEAD.more };

/** The list bar of the pages that are not about one service: the same as the website's. */
const allServices = (): Blk[] => vizToBlocks([allServicesSection()]);

// ---- the sections the home page and others share ---------------------------------------------------------------------
// the services page has no quote form of its own (the site's button there points at #quote, which that page lacks), so its button opens the quote page
const servicesSection = (c: Ctx, o: { quoteHref?: string } = {}): Blk[] => [
  h2(SERVICES_HEAD.title, { id: 'services', center: true }), para(SERVICES_HEAD.lead, 'lead'),
  { type: 'cards', items: services.map((s) => serviceCard(c, s)) },
  { type: 'cta', title: SERVICES_HEAD.cta, actions: [estimate(HERO.estimate, o.quoteHref)] }
];
const whySection = (): Blk[] => [h2(WHY.title, { center: true }), { type: 'cards', items: WHY.items.map((w) => ({ title: w.title, body: w.description })) }];
const aboutSection = (c: Ctx, expanded: boolean): Blk[] => [
  h2(ABOUT.title, { id: 'about' }), para(ABOUT.p1, 'lead'), para(ABOUT.p2),
  ...(expanded ? ABOUT.more.map((t) => para(t)) : []),
  para(ABOUT.p3),
  { type: 'stats', items: ABOUT.stats.map((s) => ({ ...s })) },
  { type: 'image', src: img(c.origin, ABOUT.image), alt: ABOUT.imageAlt, ratio: 4 / 3 }
];
const commercialSection = (c: Ctx, expanded: boolean): Blk[] => [
  h2(COMMERCIAL.title, { id: 'commercial' }), para(COMMERCIAL.lead, 'lead'),
  ...(expanded ? [para(COMMERCIAL.more)] : []),
  h3(COMMERCIAL.servicesTitle), { type: 'chips', items: QUOTE_SERVICES.map((s) => ({ label: s.name, href: `/services/${s.slug}` })) },
  { type: 'cta', title: COMMERCIAL.cta, actions: [{ label: COMMERCIAL.cta, href: expanded ? '/quote?type=commercial' : '#quote', kind: 'primary' }] },
  { type: 'image', src: img(c.origin, COMMERCIAL.image), alt: COMMERCIAL.imageAlt, ratio: 4 / 3 },
  { type: 'divider' }, h3(COMMERCIAL.clientsTitle), { type: 'chips', items: COMMERCIAL.clients.map((label) => ({ label })) }
];
const reviewsSection = (c: Ctx): Blk[] => [{ type: 'cta', title: REVIEWS.title, body: REVIEWS.lead, actions: [{ label: REVIEWS.googleLabel, href: c.googleUrl, kind: 'primary' }, { label: REVIEWS.homestarsLabel, href: c.homestarsUrl, kind: 'primary' }] }];
const areasSection = (): Blk[] => [h2(AREAS.title, { center: true }), { type: 'chips', items: locations.map((l) => ({ label: l.city, href: `/locations/${l.slug}` })) }, para(AREAS.note, 'lead')];
/** The quote request section every page ends with: the heading, the form and the call card. */
export function quoteSection(c: Ctx, o: { service?: string; city?: string; propertyType?: 'residential' | 'commercial' } = {}): Blk[] {
  return [
    h2(QUOTE.title, { id: 'quote', center: true }), para(QUOTE.lead, 'lead'),
    { type: 'form', form: { kind: 'quote', services: QUOTE_SERVICES.map((s) => ({ slug: s.slug, name: s.name })), phone: c.phone, phoneDisplay: c.phoneDisplay, ...o } },
    { type: 'cta', title: QUOTE.callTitle, body: QUOTE.callBody, actions: [{ label: c.phoneDisplay, href: tel(c.phone), kind: 'primary' }, { label: QUOTE.whatsapp, href: wa(c.phone), kind: 'accent' }] }
  ];
}

// ---- the main pages ---------------------------------------------------------------------------------------------------
export function homeDoc(c: Ctx): PageDoc {
  return page('/', 'CleanGuys', [], [
    { type: 'hero', eyebrow: HERO.chip, title: HERO.titleLead, accent: HERO.titleAccent, lead: HERO.lead, points: [...HERO.points], mark: img(c.origin, '/logo-on-light.png'), wash: { src: img(c.origin, HERO.washImage), alt: HERO.washAlt, hint: HERO.washHint, label: HERO.washLabel },
      actions: [estimate(), { label: HERO.services, href: '#services', kind: 'quiet' }] },
    { type: 'chips', items: TRUST.map((label) => ({ label })) },
    ...servicesSection(c), ...whySection(), ...commercialSection(c, false), ...aboutSection(c, false), ...reviewsSection(c), ...areasSection(), ...quoteSection(c)
  ], PAGES.home.description);
}
export const servicesDoc = (c: Ctx): PageDoc => page('/services', 'Services', [['Services']], [...servicesSection(c, { quoteHref: '/quote' })], PAGES.services.description);
export function aboutDoc(c: Ctx): PageDoc {
  return page('/about', 'About', [['About']], [
    ...aboutSection(c, true), h2(VALUES.title, { center: true }), { type: 'cards', items: VALUES.items.map((v) => ({ title: v.title, body: v.body })) },
    ...whySection(), ...reviewsSection(c), ...areasSection()
  ], PAGES.about.description);
}
export function commercialDoc(c: Ctx): PageDoc {
  return page('/commercial', 'Commercial', [['Commercial']], [
    ...commercialSection(c, true), h2(COMMERCIAL.whyTitle, { center: true }), { type: 'cards', items: COMMERCIAL.why.map((w) => ({ title: w.title, body: w.body })) },
    ...reviewsSection(c), ...quoteSection(c, { propertyType: 'commercial' })
  ], PAGES.commercial.description);
}
export function howItWorksDoc(): PageDoc {
  return page('/how-it-works', 'How it works', [['How it works']], [
    shell(HOW.title, HOW.intro), { type: 'steps', items: HOW.steps.map((s) => ({ title: s.title, body: s.body, who: s.who })) },
    { type: 'text', runs: [run('Ready? '), run('Ask for a free estimate', { href: '/quote' }), run('. Questions about moving or cancelling are answered in the '), run('cancellation policy', { href: '/cancellation-policy' }), run(' and the '), run('FAQ', { href: '/faq' }), run('.')] }
  ], PAGES.howItWorks.description);
}
export function faqDoc(): PageDoc {
  return page('/faq', 'FAQ', [['FAQ']], [
    shell(FAQ_PAGE.title, FAQ_PAGE.intro), { type: 'faq', items: [...HOME_FAQ, ...CARE_FAQ, ...MORE_FAQ].map((q) => ({ question: q.question, answer: q.answer })) },
    { type: 'text', runs: [run('Still have a question? '), run('Contact CleanGuys', { href: '/contact' }), run(' or '), run('ask for a free estimate', { href: '/quote' }), run('.')] },
    ...allServices()
  ], PAGES.faq.description);
}
/** /answers: every question with its answer. */
export function answersDoc(): PageDoc {
  return page('/answers', 'Answers', [['Answers']], [
    shell(PAGES.answers.label), { type: 'cards', items: ANSWERS.map((a) => ({ title: a.question, body: a.answer, href: answerPath(a) })) }, ...allServices()
  ], PAGES.answers.description);
}
export function answerDoc(slug: string): PageDoc | null {
  const a = answerBySlug(ANSWERS, slug);
  return a ? page(answerPath(a), a.question, [['Answers', '/answers'], [a.question]], [
    { type: 'hero', title: a.question, lead: a.answer, tone: 'light', actions: [{ label: a.links[0]![0], href: a.links[0]![1], kind: 'primary' }] },
    ...a.parts.flatMap((p): Blk[] => [h2(p.heading), ...(p.text ? [para(p.text)] : []), ...(p.points?.length ? [{ type: 'list' as const, items: p.points.map((x) => [run(x)]) }] : []), ...(p.steps?.length ? [{ type: 'list' as const, ordered: true, items: p.steps.map((x) => [run(x)]) }] : [])]),
    { type: 'links', title: 'Go further', items: a.links.slice(1).map(([label, href]) => ({ label, href })) },
    ...allServices()
  ], a.description) : null;
}
export function contactDoc(c: Ctx): PageDoc {
  return page('/contact', 'Contact', [['Contact']], [
    shell(CONTACT.title, CONTACT.intro), h2(CONTACT.reach), { type: 'contact', phone: c.phone, phoneDisplay: c.phoneDisplay, email: c.email, hours: c.hours },
    { type: 'text', runs: [run('Want a price? The '), run('quote request form', { href: '/quote' }), run(' gets you an estimate fastest.')] },
    h2(CONTACT.send), { type: 'form', form: { kind: 'contact' } }
  ], PAGES.contact.description);
}
export function careersDoc(roles: Array<{ id: string; title: string; type: string; location: string; summary: string; applyUrl: string }>, reachable: boolean, careersHome: string): PageDoc {
  const blocks: Blk[] = [shell(CAREERS.title, CAREERS.intro)];
  if (!roles.length) {
    blocks.push(h2(reachable ? 'No open roles today' : 'Open roles are on the Almash careers page'),
      { type: 'text', runs: [run(`${reachable ? 'New roles are posted here as they open.' : 'The list could not be read just now.'} See every open role on the `), run('Almash careers page', { href: careersHome }), run('.')] });
  } else {
    for (const r of roles) blocks.push({ type: 'cta', title: r.title, body: [[r.type, r.location].filter(Boolean).join(' · '), r.summary].filter(Boolean).join('\n\n'), actions: [{ label: `Apply for ${r.title}`, href: r.applyUrl, kind: 'primary' }] });
  }
  return page('/careers', 'Careers', [['Careers']], blocks, PAGES.careers.description);
}
export function cancellationDoc(p: Policy): PageDoc {
  return page('/cancellation-policy', 'Cancellation policy', [['Cancellation policy']], [
    shell(CANCEL.title, CANCEL.intro), { type: 'faq', items: cancelItems(p).map(([question, answer]) => ({ question, answer })) },
    { type: 'text', runs: [run('The service agreement you sign shows the same terms. Questions? '), run('Contact CleanGuys', { href: '/contact' }), run(' or read '), run('how it works', { href: '/how-it-works' }), run('.')] }
  ], PAGES.cancellation.description);
}
export function linkExpiredDoc(): PageDoc {
  return page('/link-expired', 'Link expired', [], [
    shell(LINK_EXPIRED.title, LINK_EXPIRED.lead),
    { type: 'list', items: [[run('Have an account? '), run('Sign in', { href: '/sign-in' }), run(' and everything is there.')], [run('Waiting on a quote? '), run('Tell us', { href: '/contact' }), run(' and we will send a fresh link.')], [run('New here? '), run('Ask for a free estimate', { href: '/quote' }), run('.')]] }
  ]);
}
export function unsubscribeDoc(ok: boolean): PageDoc {
  return page('/unsubscribe', 'Unsubscribe', [['Unsubscribe']], [shell(ok ? UNSUBSCRIBE.doneTitle : UNSUBSCRIBE.failTitle), para(ok ? UNSUBSCRIBE.done : UNSUBSCRIBE.fail, 'lead'), { type: 'text', runs: [run('Back to the CleanGuys home page', { href: '/' })] }]);
}

// ---- the subcontractor page (the application form posts through the same sub_apply the site's form does) ----------------
export function subcontractorDoc(svc: Array<{ slug: string; name: string }>, areas: Array<{ slug: string; name: string }>): PageDoc {
  return page('/become-a-subcontractor', 'Become a subcontractor', [['Become a subcontractor']], [
    shell(SUB.title, SUB.intro), h2(SUB.howTitle), { type: 'steps', items: SUB.steps.map(([title, body]) => ({ title, body })) },
    h2(SUB.whyTitle), { type: 'cards', items: SUB.why.map(([title, body]) => ({ title, body })) },
    h2(SUB.qaTitle), { type: 'faq', items: SUB.qa.map((q) => ({ question: q.question, answer: q.answer })) },
    h2(SUB.applyTitle, { id: 'apply' }), { type: 'text', runs: [run(`${SUB.signedUp} `), run(SUB.signIn, { href: '/subcontractor/sign-in' }), run('.')] },
    { type: 'form', form: { kind: 'apply', services: svc, areas } },
    { type: 'text', runs: [run(`${SUB.client} `), run('Get a free estimate', { href: '/quote' }), run(' or see '), run('our services', { href: '/services' }), run('.')] }
  ], PAGES.subcontract.description);
}

// ---- service and location pages ---------------------------------------------------------------------------------------
export function serviceDoc(c: Ctx, slug: string, fromCents: number | null = null, covers: string | null = null): PageDoc | null {
  const s = getServiceBySlug(slug); if (!s) return null;
  return page(`/services/${s.slug}`, s.name, [['Services', '/services'], [s.name]], [
    { type: 'hero', title: `${s.name} in Toronto and the GTA`, lead: s.description, image: img(c.origin, s.heroImage), imageAlt: s.name, tone: 'dark', actions: [estimate()] },
    ...s.fullDescription.map((t) => para(t)),
    h2("What's Included"), { type: 'list', items: s.includes.map(plain) },
    h2("Who It's For"), { type: 'chips', items: [{ label: FOR_WHO[s.forWho] }] }, ...vizToBlocks([...serviceSections(s, fromCents, covers), ...serviceFamilySections(s)]),
    { type: 'cta', title: 'Get a Free Estimate', body: `Ready to get started? Request your free estimate for ${s.name.toLowerCase()} today.`, actions: [estimate(), { label: `Or call us directly: ${c.phoneDisplay}`, href: tel(c.phone), kind: 'quiet' }] },
    h2('Other Services', { center: true }), { type: 'cards', layout: 'compact', items: getOtherServices(s.slug).map((o) => serviceCard(c, o, true)) },
    ...reviewsSection(c), ...quoteSection(c, { service: s.slug })
  ], s.metaDescription);
}
export function locationDoc(c: Ctx, slug: string): PageDoc | null {
  const l = getLocationBySlug(slug); const d = cityLocal(slug); if (!l || !d) return null;
  return page(`/locations/${l.slug}`, l.city, [['Services', '/services'], [l.city]], [
    { type: 'hero', title: `Exterior Property Services in ${l.city}`, lead: d.lead, actions: [{ label: `Get a Free Estimate in ${l.city}`, href: '#quote', kind: 'primary' }] },
    { type: 'stats', items: d.stats.map((x) => ({ ...x })) },
    h2(CITY.homes(l.city)), para(d.homes.text), { type: 'table', head: [d.homes.caption, ''], rows: d.homes.bars.map((b) => [b.label, b.text]) },
    h2(CITY.services(l.city)), { type: 'cards', items: d.services.map((s) => ({ title: s.name, body: s.note, href: s.href, badge: c.from?.[s.slug] })) }, { type: 'chips', items: d.others.map((s) => ({ label: s.name, href: s.href })) },
    h2(CITY.season(l.city)), para(d.season.text), { type: 'table', head: ['Service', 'Good months'], rows: d.season.rows.map((r) => [r.names.join(', '), r.span]) },
    h2(CITY.rules(l.city)), ...d.rules.flatMap((r): Blk[] => [h3(r.title), { type: 'text', runs: [run(`${r.text} `), run(r.source, { href: r.url }), run('.')] }]),
    ...(d.bylaws ? [{ type: 'links', items: [{ label: d.bylaws.label, href: d.bylaws.url }] } as Blk] : []),
    h2(CITY.hoods(l.city)), para(d.hoodsText), { type: 'chips', items: d.hoods.map((h) => ({ label: h.people ? `${h.name}: ${h.people}` : h.name, href: h.href })) },
    h2(CITY.nearby), { type: 'chips', items: d.nearby.map((n) => ({ label: `${n.city}, ${n.km} km`, href: `/locations/${n.slug}` })) },
    para(`Sources: ${d.sources.map((x) => x.name).join('; ')}.`, 'small'),
    ...quoteSection(c, { city: l.city })
  ], l.metaDescription);
}

// ---- blog, notes, guide, legal ----------------------------------------------------------------------------------------
export interface PostCardIn { slug: string; title: string; excerpt: string; cover_url: string | null; author: string; published_at: string }
const day = (d: string) => new Date(d).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Toronto' });
/** What the blog and notes pages show before the first post: when to book each service, and where to read more. */
const emptyBlog = (): Blk[] => {
  const cal = seasonCalendar(QUOTE_SERVICES);
  return [para(EMPTY_BLOG.lead), ...(cal ? [h2(EMPTY_BLOG.calendar), { type: 'table', head: ['Service', 'Good months'], rows: cal.rows.map((r) => [r.name, r.span]) } as Blk, para(`Source: ${cal.source}.`, 'small')] : []),
    h2(EMPTY_BLOG.services), { type: 'links', items: services.map((s) => ({ label: s.name, href: `/services/${s.slug}` })) }, { type: 'text', runs: [run('Read the questions and answers', { href: '/faq' }), run(' or '), run('get a free estimate', { href: '/quote' }), run('.')] }];
};
export function blogDoc(list: PostCardIn[]): PageDoc {
  const blocks: Blk[] = [shell(BLOG_PAGE.title, BLOG_PAGE.intro)];
  if (!list.length) blocks.push(...emptyBlog());
  else blocks.push({ type: 'cards', items: list.map((p) => ({ title: p.title, body: p.excerpt, badge: day(p.published_at), href: `/blog/${p.slug}`, image: p.cover_url ?? undefined, cta: 'Read the guide' })) });
  return page('/blog', 'Blog', [['Blog']], [...blocks, ...allServices()], PAGES.blog.description);
}
export function blogPostDoc(c: Ctx, p: PostCardIn & { body_html: string }): PageDoc {
  return page(`/blog/${p.slug}`, p.title, [['Blog', '/blog'], [p.title]], [
    shell(p.title, `${day(p.published_at)} · ${p.author}`), ...htmlToBlocks(p.body_html, c.origin),
    { type: 'text', runs: [run('Ask CleanGuys for a free estimate', { href: '/quote' }), run(' or '), run('read more property care tips', { href: '/blog' }), run('.')] },
    ...allServices()
  ], p.excerpt);
}
export interface NoteIn { slug: string; title: string; description: string; bodyMd: string; publishedAt: string | null; byline: string }
export function notesDoc(brand: string, list: NoteIn[]): PageDoc {
  return page('/notes', 'Notes', [['Notes']], [
    shell(`Notes from ${brand}`), ...(list.length ? [] : emptyBlog()), { type: 'cards', items: list.map((p) => ({ title: p.title, body: p.description, badge: [p.byline, p.publishedAt ? day(p.publishedAt) : ''].filter(Boolean).join(' · '), href: `/notes/${p.slug}`, cta: 'Read the note' })) },
    ...allServices()
  ]);
}
export function notePostDoc(c: Ctx, p: NoteIn): PageDoc {
  return page(`/notes/${p.slug}`, p.title, [['Notes', '/notes'], [p.title]], [shell(p.title, [p.byline, p.publishedAt ? day(p.publishedAt) : ''].filter(Boolean).join(' · ')), ...htmlToBlocks(render(p.bodyMd, { idPrefix: 'b' }).html, c.origin), ...allServices()], p.description);
}
export interface GuideIn { title: string; blurb: string; sections: Array<{ slug: string; title: string; blurb: string; html: string }> }
export function guideDoc(c: Ctx, g: GuideIn): PageDoc {
  const blocks: Blk[] = [shell(g.title, g.blurb || undefined), { type: 'links', title: 'Contents', items: g.sections.map((s) => ({ label: s.title, href: `#${s.slug}` })) }];
  for (const s of g.sections) blocks.push({ ...h2(s.title, { id: s.slug }) }, ...(s.blurb ? [para(s.blurb)] : []), ...htmlToBlocks(s.html, c.origin));
  return page('/guide', g.title, [['Client guide']], [...blocks, ...allServices()], PAGES.guide.description);
}
export interface LegalIn { slug: 'privacy' | 'terms'; title: string; body_md: string; effective_on: string; version: number }
export function legalDoc(c: Ctx, t: LegalIn): PageDoc {
  const intro = `Effective ${new Date(`${t.effective_on}T12:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })}. Version ${t.version}.`;
  return page(`/${t.slug}`, t.title, [[t.slug === 'privacy' ? 'Privacy policy' : 'Terms of use']], [shell(t.title, intro), ...htmlToBlocks(render(t.body_md, { idPrefix: t.slug }).html, c.origin)], PAGES[t.slug].description);
}

export type { Run };

// ---- pages only the app has: the Areas and More tabs and the quote request page --------------------------------------------
export function areasDoc(): PageDoc {
  return page('/areas', 'Areas', [['Areas']], [
    ...areasSection(),
    h2('Every place we work'), { type: 'links', items: [{ label: 'Browse every city and neighbourhood', href: '/in' }, { label: 'Ask for a free estimate', href: '/quote' }] }
  ]);
}
export function moreDoc(): PageDoc {
  const skip = new Set(['/', '/services']);
  return page('/more', 'More', [], [
    shell('More from CleanGuys'),
    { type: 'links', id: 'cookie-settings', items: [...FOOTER_LINKS.filter((l) => !skip.has(l.href)).map((l) => ({ label: l.label, href: l.href })), { label: 'Notes', href: '/notes' }, { label: 'How it works', href: '/how-it-works' }, { label: 'Cancellation policy', href: '/cancellation-policy' }, { label: 'Search the site', href: '/search' }, { label: 'Privacy policy', href: '/privacy' }, { label: 'Terms of use', href: '/terms' }, { label: 'Cookie settings', href: '#cookie-settings' }] },
    h2('Open a partner site'), para('A subcontractor company can have its own booking site. Enter its address to open it here.'), { type: 'form', form: { kind: 'partner_open' } }
  ]);
}
export const quoteDoc = (c: Ctx): PageDoc => page('/quote', 'Get a quote', [['Get a quote']], [...quoteSection(c)], PAGES.quote.description);
