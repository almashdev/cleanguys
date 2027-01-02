import { bylineOf } from '@almash/kit/blog/pages';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { NOTES } from '@/features/notes/config';
import { searchItems } from '@/features/search/items';
import { learn } from '@/features/learn/server';
import { ctxOf, aboutDoc, answerDoc, answersDoc, areasDoc, moreDoc, quoteDoc, blogDoc, blogPostDoc, cancellationDoc, careersDoc, commercialDoc, contactDoc, faqDoc, guideDoc, homeDoc, howItWorksDoc, legalDoc, linkExpiredDoc, locationDoc, notePostDoc, notesDoc, serviceDoc, servicesDoc, subcontractorDoc, unsubscribeDoc, type Ctx, type LegalIn } from '@/features/site-pages/pages';
import { hubDoc, partnerHomeDoc, partnerPrivacyDoc, partnerQuoteDoc, partnerServiceDoc, placeDoc, placesIndexDoc, gridDoc, versusDoc } from '@/features/site-pages/seo-doc';
import { readPublicForm } from '@/features/site-pages/forms';
import { kitText } from '@/features/kit/engine';
import { getServiceBySlug } from '@/lib/services';
import { parse, pathOf } from '@/lib/seo/grid';
import { catalogue, facts, servicePrices } from '@/server/facts';
import { cache } from 'react';
import { post, posts } from '@/server/blog';
import { CAREERS_HOME, openRoles } from '@/server/careers';
import { policy } from '@/server/cancel-policy';
import { captureForm } from '@/server/capture';
import { findGrid, findHub, findVersus } from '@/server/grid';
import { publishedNote, publishedNotes } from '@/server/notes';
import { rateHit, rateKey } from '@/server/request';
import { seoPage } from '@/server/seo-page';
import type { PartnerSite } from '@/server/partner';
import { chatAnswer } from '@/features/chat/mobile';
import { guideMeAnswer } from '@/features/guide-me/mobile';
import { done, fail, type MobileCtx, type MobileModule } from '../respond';
import type { MobileRoute } from '../contract';
import { unsentFromApp } from '@/server/unsent';

// The public pages of the site, for the native app (REQ-094). Every page is a page document built by
// src/features/site-pages from the same data the website page reads; the forms post through the same server functions
// the website forms use. A native app has no browser bot check: the forms here are `attest`
// routes, which the route handler lets through only after the phone check (src/server/attest.ts) in place of Turnstile.
// Then the honeypot field, the route's per-minute limit and an hourly limit per salted address apply.
const page = (path: string, what: string): MobileRoute => ({ method: 'GET', path, auth: 'public', perMinute: 60, what });
const form = (path: string, what: string, perMinute: number): MobileRoute => ({ method: 'POST', path, auth: 'public', perMinute, what, attest: true });
/** A signed-out write without the phone check, with the reason it needs none. */
const plain = (path: string, what: string, perMinute: number, noAttest: string): MobileRoute => ({ method: 'POST', path, auth: 'public', perMinute, what, noAttest });
const routes: readonly MobileRoute[] = [
  page('/pages/:slug', 'A public page by name (home, services, about, faq, blog, guide, privacy, get, versus and more)'),
  page('/pages/services/:service', 'One service page'),
  page('/pages/services/:service/:place', 'A service in a place'),
  page('/pages/locations/:city', 'One city page'),
  page('/pages/answers/:slug', 'One answer page'),
  page('/pages/blog/:slug', 'One blog post'),
  page('/pages/notes/:slug', 'One note'),
  page('/pages/in/:place', 'A place hub'),
  page('/pages/wl/:host', 'A partner site home'),
  page('/pages/wl/:host/:name', 'A partner site page: quote or privacy'),
  page('/pages/wl/:host/services/:slug', 'A partner site service'),
  form('/public/contact', 'Send the contact form', 5),
  form('/public/quote', 'Send a quote request without signing in', 5),
  form('/public/apply', 'Send a subcontractor application', 3),
  form('/public/partner-request', 'Send a quote request to a partner site', 5),
  plain('/public/cookie-choice', 'Keep the cookie choice of this phone', 20, 'Consent only: one of two words for a random visitor id, no person or message, 30 an hour per address'),
  plain('/public/typed', 'Keep the contact of a form that is not sent yet, or drop it', 30, 'Nothing is sent to anyone and no record is read: one row for each form and phone, 60 an hour per address, deleted after 90 days'),
  page('/public/referral/:from', 'What a Sales referral already knows about the applicant'),
  form('/chat/open', 'Live chat, the visitor side: open a conversation', 20),
  plain('/chat', 'Live chat, the visitor side: poll, send, a person, contact details', 120, 'Works only with the token of a chat opened through /chat/open, which has the phone check; polled every few seconds'),
  { method: 'GET', path: '/guide-me', auth: 'module', perMinute: 60, what: 'Guide me: the setting and the run to resume (staff, or a client with ?as=client)' },
  { method: 'POST', path: '/guide-me', auth: 'module', perMinute: 120, what: 'Guide me: keep it on, start, step and end a run' }
];

const notFound = () => fail('That page was not found.', 'not_found', 404);
const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;
const HOST = /^[a-z0-9.-]{3,253}$/;
const site = cache(async (): Promise<Ctx> => ({ ...ctxOf(await facts(), env.siteOrigin), from: await servicePrices() }));
const partner = async (host: string): Promise<PartnerSite | null> => (HOST.test(host) ? server<PartnerSite | null>('wl_site_public', { host }).catch(() => null) : null);

async function staticPage(slug: string, ctx: MobileCtx): Promise<Response> {
  const c = await site();
  switch (slug) {
    case 'home': return done(homeDoc(c));
    case 'areas': return done(areasDoc());
    case 'more': return done(moreDoc());
    case 'quote': return done(quoteDoc(c));
    case 'services': return done(servicesDoc(c));
    case 'about': return done(aboutDoc(c));
    case 'commercial': return done(commercialDoc(c));
    case 'how-it-works': return done(howItWorksDoc());
    case 'faq': return done(faqDoc());
    case 'answers': return done(answersDoc());
    case 'contact': return done(contactDoc(c));
    case 'cancellation-policy': return done(cancellationDoc(await policy()));
    case 'link-expired': return done(linkExpiredDoc());
    case 'unsubscribe': return done(unsubscribeDoc(new URL(ctx.req.url).searchParams.get('done') === '1'));
    case 'careers': { const r = await openRoles(); return done(careersDoc(r.roles, r.reachable, CAREERS_HOME)); }
    case 'blog': return done(blogDoc(await posts()));
    case 'notes': return done(notesDoc(NOTES.brandName, (await publishedNotes()).map((p) => ({ slug: p.slug, title: p.title, description: p.description, bodyMd: '', publishedAt: p.publishedAt, byline: bylineOf(NOTES, p) }))));
    case 'guide': { const g = await learn.publicGuide('customer').catch(() => null); return g ? done(guideDoc(c, g)) : notFound(); }
    case 'privacy': case 'terms': { const t = await server<Omit<LegalIn, 'slug'>>('legal_current', { slug }).catch(() => null); return t ? done(legalDoc(c, { ...t, slug })) : notFound(); }
    case 'become-a-subcontractor': {
      const cat = await catalogue().catch(() => ({ services: [], areas: [], terms: [] }));
      return done(subcontractorDoc(cat.services.map((s) => ({ slug: s.slug, name: s.name })), cat.areas.filter((a) => a.kind === 'municipality').map((a) => ({ slug: a.slug, name: a.name }))));
    }
    case 'in': { const cat = await catalogue().catch(() => null); return done(placesIndexDoc(cat?.areas ?? [])); }
    case 'search': return done({ items: searchItems() });
    case 'get': case 'versus': {
      const parts = (new URL(ctx.req.url).searchParams.get('p') ?? '').split('/').filter(Boolean);
      if (!parts.length || parts.length > 12 || parts.some((x) => !SLUG.test(x))) return notFound();
      if (slug === 'versus') { const v = await findVersus(parts); return v ? done(versusDoc(c, v.a, v.b, v.place, v.ok)) : notFound(); }
      const a = parse(parts); if (!a) return notFound();
      const l = await findGrid(a); if (!l) return notFound(); // an everyday name answers the page of the service (the site redirects to it)
      return done(gridDoc(c, l, l.area ? await seoPage(l.svc.slug, l.area.slug) : null, pathOf(l.a)));
    }
  }
  return notFound();
}

async function handlePage(ctx: MobileCtx): Promise<Response> {
  const p = ctx.params;
  if (ctx.route.path === '/guide-me') return guideMeAnswer(ctx.req, 'GET', null);
  if (ctx.route.path === '/public/referral/:from') {
    // good once, for 30 days; a token that is no uuid knows nothing (the site's referralPrefill)
    if (!/^[0-9a-f-]{36}$/.test(p.from!)) return done(null);
    return done(await server('sub_referral_prefill', { token: p.from! }).catch(() => null));
  }
  const c = await site();
  switch (ctx.route.path) {
    case '/pages/:slug': return staticPage(p.slug!, ctx);
    case '/pages/answers/:slug': { const d = answerDoc(p.slug!); return d ? done(d) : notFound(); }
    case '/pages/services/:service': { const cat = await catalogue().catch(() => null); const own = cat?.services.find((s) => s.slug === p.service); const d = serviceDoc(c, p.service!, own?.from_price_cents, own?.price_covers); return d ? done(d) : notFound(); }
    case '/pages/services/:service/:place': {
      if (!SLUG.test(p.service!) || !SLUG.test(p.place!)) return notFound();
      const pg = await seoPage(p.service!, p.place!);
      // a synonym answers the group page it belongs to (the site redirects to it)
      if (pg.status === 'redirect' && pg.to) {
        const m = /^\/services\/([a-z0-9-]+)\/([a-z0-9-]+)$/.exec(pg.to); const t = m ? await seoPage(m[1]!, m[2]!) : null;
        return t && t.status === 'ok' ? done(placeDoc(c, t, textOf(t))) : notFound();
      }
      if (pg.status !== 'ok') return notFound();
      return done(placeDoc(c, pg, textOf(pg)));
    }
    case '/pages/locations/:city': { const d = locationDoc(c, p.city!); return d ? done(d) : notFound(); }
    case '/pages/blog/:slug': { const b = await post(p.slug!); return b ? done(blogPostDoc(c, b)) : notFound(); }
    case '/pages/notes/:slug': { const n = await publishedNote(p.slug!); return n ? done(notePostDoc(c, { slug: n.slug, title: n.title, description: n.description, bodyMd: n.bodyMd, publishedAt: n.publishedAt, byline: bylineOf(NOTES, n) })) : notFound(); }
    case '/pages/in/:place': { const h = SLUG.test(p.place!) ? await findHub(p.place!) : null; return h ? done(hubDoc(h.place, h.area, h.services)) : notFound(); }
    case '/pages/wl/:host': { const s = await partner(p.host!); return s ? done(partnerHomeDoc(s, p.host!)) : notFound(); }
    case '/pages/wl/:host/:name': {
      const s = await partner(p.host!); if (!s) return notFound();
      if (p.name === 'privacy') return done(partnerPrivacyDoc(s, p.host!));
      if (p.name === 'quote') return done(partnerQuoteDoc(s, p.host!, new URL(ctx.req.url).searchParams.get('service') ?? undefined));
      return notFound();
    }
    case '/pages/wl/:host/services/:slug': { const s = await partner(p.host!); const d = s ? partnerServiceDoc(s, p.host!, p.slug!) : null; return d ? done(d) : notFound(); }
  }
  return notFound();
}
const textOf = (pg: Awaited<ReturnType<typeof seoPage>>) => kitText({ path: `/services/${pg.service.slug}/${pg.place.slug}`, service: pg.service.name, serviceSlug: pg.service.slug, place: pg.place.name, region: pg.place.region, parent: pg.place.parent_name, seasonal: pg.service.seasonal, includes: getServiceBySlug(pg.service.slug)?.includes ?? [] });

/** The choice of the cookie notice, kept per phone like the website's `cookie_choice_set` (a uuid and one of two words). */
async function cookieChoice(body: unknown, key: string | null): Promise<Response> {
  const o = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const vid = typeof o.vid === 'string' && /^[0-9a-f-]{36}$/i.test(o.vid) ? o.vid : null;
  if (!vid || (o.choice !== 'analytics' && o.choice !== 'essential')) return fail('Choose essential only or accept.', 'bad_request', 400);
  if (!(await rateHit('m:cookie-choice', key, 30, '1 hour'))) return fail('Too many tries. Wait a while and try again.', 'rate', 429, { 'retry-after': '600' });
  await server('cookie_choice_set', { vid, choice: o.choice });
  return done({ ok: true });
}

/** The forms: read and clean the body, take the hourly limit, then pass it to the function the website form calls. */
async function handleForm(ctx: MobileCtx): Promise<Response> {
  // a conversation opens only on the checked route; the other chat calls need its token
  if (ctx.route.path === '/chat/open') return chatAnswer(ctx.req, { ...(ctx.body && typeof ctx.body === 'object' ? ctx.body : {}), action: 'open' });
  if (ctx.route.path === '/chat') {
    if ((ctx.body as { action?: unknown } | null)?.action === 'open') return fail('Open the chat again.', 'bad_request', 400);
    return chatAnswer(ctx.req, ctx.body);
  }
  if (ctx.route.path === '/guide-me') return guideMeAnswer(ctx.req, 'POST', ctx.body);
  const key = await rateKey(ctx.req.headers);
  if (ctx.route.path === '/public/typed') { await unsentFromApp(ctx.body); return done({ message: '' }); }
  if (ctx.route.path === '/public/cookie-choice') return cookieChoice(ctx.body, key);
  if (!(await rateHit(`m:public-form:${ctx.route.path}`, key, 12, '1 hour'))) return fail('Too many tries. Wait a while and try again.', 'rate', 429, { 'retry-after': '600' });
  const r = readPublicForm(ctx.route.path, ctx.body);
  if (!r.ok) return fail(r.message, 'bad_request', 400);
  const v = r.v;
  // a filled honeypot is a script: answer as if it worked and save nothing (the site does the same)
  if (v.company_website) return done({ message: 'Thanks. We got your request.' });
  switch (v.kind) {
    case 'contact': case 'quote': {
      // the phone check of this `attest` route stands in for the website's Turnstile
      const out = await captureForm(v.kind, { ...v.fields, path: '/app' }, ctx.req.headers, { appForm: true });
      return out.ok ? done({ message: out.message, number: out.number ?? null, token: out.token ?? null, in_service_area: out.inServiceArea ?? null, quote: out.quote ?? null }) : fail(out.message, 'refused', 422);
    }
    case 'apply': {
      await server('sub_apply', { ...v.fields, rate_key: key, from: v.fields.from, referrer: v.fields.referrer, utm: v.fields.utm });
      return done({ message: 'Thanks. We got your application and reply within two business days. Check your email for the receipt.' });
    }
    case 'partner': {
      if (!(await partner(v.host))) return fail('This form is not available here.', 'refused', 422);
      const out = await server<{ number: string }>('wl_request', { host: v.host, ...v.fields, rate_key: key });
      return done({ message: `Thanks. We got your request ${out.number} and will send your quote by email, usually within one business day.` });
    }
  }
}

export const mobileModule: MobileModule = {
  routes,
  handle: async (ctx) => (ctx.route.method === 'GET' ? handlePage(ctx) : handleForm(ctx))
};
