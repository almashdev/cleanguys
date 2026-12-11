// The public pages' API (server: src/features/mobile/slices/public.ts, page model: src/features/site-pages/doc.ts in the
// site; the types below mirror it). Pure TypeScript: no React Native import, so it runs under node --test.
import { matchLink } from '../links.ts';
import type { Answer, Api } from '../api.ts';

export interface Run { t: string; b?: boolean; i?: boolean; href?: string }
export interface Action { label: string; href: string; kind?: 'primary' | 'accent' | 'quiet' }
export interface Card { title: string; body?: string; image?: string; href?: string; cta?: string; badge?: string }
export interface Option { slug: string; name: string }
export type FormSpec =
  | { kind: 'quote'; services: Option[]; service?: string; city?: string; propertyType?: 'residential' | 'commercial'; phone: string; phoneDisplay: string }
  | { kind: 'contact' }
  | { kind: 'apply'; services: Option[]; areas: Option[] }
  | { kind: 'partner'; host: string; services: Option[]; chosen?: string }
  | { kind: 'partner_open' };
export type Block =
  | { type: 'hero'; eyebrow?: string; title: string; accent?: string; lead?: string; image?: string; imageAlt?: string; points?: string[]; actions?: Action[]; mark?: string; wash?: { src: string; alt: string; hint: string; label: string }; tone?: 'light' | 'dark' }
  | { type: 'heading'; text: string; level: 1 | 2 | 3; center?: boolean }
  | { type: 'text'; runs: Run[]; size?: 'lead' | 'body' | 'small'; center?: boolean }
  | { type: 'list'; items: Run[][]; ordered?: boolean }
  | { type: 'cards'; items: Card[]; layout?: 'grid' | 'compact' }
  | { type: 'steps'; items: Array<{ title: string; body: string; who?: string }> }
  | { type: 'faq'; items: Array<{ question: string; answer: string }> }
  | { type: 'image'; src: string; alt: string; ratio?: number }
  | { type: 'cta'; title: string; body?: string; actions: Action[] }
  | { type: 'stats'; items: Array<{ value: string; label: string }> }
  | { type: 'chips'; items: Array<{ label: string; href?: string }>; title?: string }
  | { type: 'links'; title?: string; items: Array<{ label: string; href: string }> }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'callout'; tone: 'tip' | 'warn'; runs: Run[] }
  | { type: 'contact'; phone: string; phoneDisplay: string; email: string; hours: string }
  | { type: 'form'; form: FormSpec }
  | { type: 'divider' };
export type Blk = Block & { id?: string };
export interface PageDoc { path: string; title: string; trail: Array<{ label: string; href?: string }>; blocks: Blk[]; seo?: { description: string }; brand?: { name: string; color: string } }
export interface SearchItem { t: string; s: string; h: string; g: string; w?: string }
export interface FormDone { message: string; number?: string | null; token?: string | null; in_service_area?: boolean | null }

/** The first segment of a page with more than one segment. */
const NESTED = new Set(['services', 'locations', 'blog', 'notes', 'in']);
const seg = (s: string) => encodeURIComponent(s);
const STATIC = new Set(['home', 'services', 'about', 'commercial', 'how-it-works', 'faq', 'contact', 'careers', 'guide', 'privacy', 'terms', 'cancellation-policy', 'blog', 'notes', 'link-expired', 'unsubscribe', 'become-a-subcontractor', 'in', 'areas', 'more', 'quote']);

/** The API path of a page document for a site path: '/services/window-cleaning' to '/pages/services/window-cleaning'.
 *  /get and /versus carry their address in `p` (it has too many parts for one path). Null for a path that is no page. */
export function pageRequest(sitePath: string): string | null {
  const [pathPart, query = ''] = sitePath.split('#')[0]!.split('?');
  const segs = pathPart!.split('/').filter(Boolean).map(decodeURIComponent);
  if (segs.some((x) => !/^[A-Za-z0-9_.-]{1,128}$/.test(x))) return null;
  const q = query ? `?${query}` : '';
  if (!segs.length) return '/pages/home';
  if (segs[0] === 'get' || segs[0] === 'versus') return segs.length > 1 ? `/pages/${segs[0]}?p=${seg(segs.slice(1).join('/'))}` : null;
  if (segs[0] === 'wl') return segs.length > 1 ? `/pages/${segs.map(seg).join('/')}${q}` : null;
  if (segs.length === 1 ? !STATIC.has(segs[0]!) : !NESTED.has(segs[0]!)) return null;
  return `/pages/${segs.map(seg).join('/')}${q}`;
}

export function publicApi(call: Api['call']) {
  const get = <T>(path: string) => call<T>('public', 'GET', path);
  const post = (path: string, body: unknown) => call<FormDone>('public', 'POST', path, body);
  return {
    page: (sitePath: string): Promise<Answer<PageDoc>> => { const r = pageRequest(sitePath); return r ? get<PageDoc>(r) : Promise.resolve({ ok: false, code: 'not_found', error: 'That page was not found.' }); },
    search: () => get<{ items: SearchItem[] }>('/pages/search'),
    contact: (b: { name: string; email: string; phone: string; message: string; company_website?: string }) => post('/public/contact', b),
    quote: (b: Record<string, unknown>) => post('/public/quote', b),
    apply: (b: Record<string, unknown>) => post('/public/apply', b),
    partnerRequest: (b: Record<string, unknown>) => post('/public/partner-request', b)
  };
}

/** Where a tap on a link goes. `links` is every slice's site-path table; `screens` the names that exist. */
export type Target = { kind: 'anchor'; id: string } | { kind: 'screen'; screen: string; params: Record<string, string> } | { kind: 'external'; url: string } | { kind: 'none' };
const SITE_HOST = /^https:\/\/(?:www\.)?cleanguys\.ca(?=[/?#]|$)/;
/** A site path or address to a target. Site addresses (https://cleanguys.ca/...) are read as paths. */
export function openTarget(href: string, links: Record<string, string>, screens: Record<string, unknown>): Target {
  if (href.startsWith('#')) return { kind: 'anchor', id: href.slice(1) };
  if (/^(tel:|mailto:)/.test(href)) return { kind: 'external', url: href };
  const asPath = SITE_HOST.test(href) ? href.replace(SITE_HOST, '') || '/' : href;
  if (/^https?:\/\//.test(asPath)) return /^https:\/\//.test(asPath) ? { kind: 'external', url: asPath } : { kind: 'none' };
  if (!asPath.startsWith('/')) return { kind: 'none' };
  const query = Object.fromEntries(new URLSearchParams(asPath.split('#')[0]!.split('?')[1] ?? '').entries());
  const only = asPath.split(/[?#]/)[0]!;
  if (only === '/') return { kind: 'screen', screen: 'Home', params: {} };
  // other slices' paths first (the client's /quote, /account/..., the sign-in pages), then this slice's own
  const m = matchLink(only, links);
  if (m && screens[m.screen]) return { kind: 'screen', screen: m.screen, params: { ...query, ...m.params } };
  if (only === '/quote') return { kind: 'screen', screen: 'QuoteRequest', params: query };
  return { kind: 'none' };
}

/** Search items that match every word of the query, best title match first. */
export function searchItems(items: SearchItem[], q: string): SearchItem[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  const hay = (i: SearchItem) => `${i.t} ${i.s} ${i.w ?? ''}`.toLowerCase();
  return items.filter((i) => words.every((w) => hay(i).includes(w))).sort((a, b) => Number(b.t.toLowerCase().includes(words[0]!)) - Number(a.t.toLowerCase().includes(words[0]!)));
}

/** Days to pick from, starting tomorrow: the value is YYYY-MM-DD, the label "Mon, Dec 8". */
export function nextDays(from: Date, n = 60): Array<{ value: string; label: string }> {
  const out: Array<{ value: string; label: string }> = [];
  for (let i = 1; i <= n; i++) {
    const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + i));
    out.push({ value: d.toISOString().slice(0, 10), label: d.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) });
  }
  return out;
}

/** The first thing missing from the quote form, in the words the site's form uses, or null. */
export function quoteProblems(v: { name: string; phone: string; email: string; service: string }): string[] {
  const p: string[] = [];
  if (v.name.trim().length < 2) p.push('Add your full name.');
  if (!v.phone.trim() && !v.email.trim()) p.push('Add a phone number or an email address.');
  if (!v.service) p.push('Choose the service you need.');
  return p;
}
