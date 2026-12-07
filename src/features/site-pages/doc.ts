// The page document the native app renders (REQ-094). One shared model for every public page: a list of blocks. A pure
// builder per page (or family of pages) fills it from the same copy and data the website page reads, and the app draws
// it with its block renderer. Pure code: no server or database import, so it runs in unit tests.

/** One piece of running text: bold, italic or a link (`path` is a site path, an https address, tel: or mailto:). */
export interface Run { t: string; b?: boolean; i?: boolean; href?: string }
export interface Action { label: string; href: string; kind?: 'primary' | 'accent' | 'quiet' }
export interface Card { title: string; body?: string; image?: string; href?: string; cta?: string; badge?: string }
export interface Step { title: string; body: string; who?: string }
export interface Qa { question: string; answer: string }
export interface Stat { value: string; label: string }
export interface Chip { label: string; href?: string }
export interface Option { slug: string; name: string }

export type FormSpec =
  | { kind: 'quote'; services: Option[]; service?: string; city?: string; propertyType?: 'residential' | 'commercial'; phone: string; phoneDisplay: string }
  | { kind: 'contact' }
  | { kind: 'apply'; services: Option[]; areas: Option[] }
  | { kind: 'partner'; host: string; services: Option[]; chosen?: string };

export type Block =
  | { type: 'hero'; eyebrow?: string; title: string; lead?: string; image?: string; imageAlt?: string; points?: string[]; actions?: Action[]; mark?: boolean; wash?: { src: string; alt: string }; tone?: 'light' | 'dark' }
  | { type: 'heading'; text: string; level: 1 | 2 | 3; center?: boolean }
  | { type: 'text'; runs: Run[]; size?: 'lead' | 'body' | 'small'; center?: boolean }
  | { type: 'list'; items: Run[][]; ordered?: boolean }
  | { type: 'cards'; items: Card[]; layout?: 'grid' | 'compact' }
  | { type: 'steps'; items: Step[] }
  | { type: 'faq'; items: Qa[] }
  | { type: 'image'; src: string; alt: string; ratio?: number }
  | { type: 'cta'; title: string; body?: string; actions: Action[] }
  | { type: 'stats'; items: Stat[] }
  | { type: 'chips'; items: Chip[]; title?: string }
  | { type: 'links'; title?: string; items: Array<{ label: string; href: string }> }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'callout'; tone: 'tip' | 'warn'; runs: Run[] }
  | { type: 'contact'; phone: string; phoneDisplay: string; email: string; hours: string }
  | { type: 'form'; form: FormSpec }
  | { type: 'divider' };

/** One page: what the screen title says, where it sits in the site, its blocks, and how it ends if it is not found. */
export interface PageDoc { path: string; title: string; trail: Array<{ label: string; href?: string }>; blocks: Block[]; seo?: { description: string; noindex?: boolean } }

export const run = (t: string, o: Omit<Run, 't'> = {}): Run => ({ t, ...o });
/** Plain text as one run. */
export const plain = (t: string): Run[] => [{ t }];
export const para = (t: string, size?: 'lead' | 'body' | 'small'): Block => ({ type: 'text', runs: plain(t), size });
export const h2 = (text: string): Block => ({ type: 'heading', text, level: 2 });
export const h3 = (text: string): Block => ({ type: 'heading', text, level: 3 });
/** The shell of a simple text page: the site's PageShell (breadcrumb trail, one title, an intro) as a hero block. */
export const shell = (title: string, intro?: string): Block => ({ type: 'hero', title, lead: intro, tone: 'light' });
export const trailOf = (items: Array<readonly [string, string?]>): PageDoc['trail'] => items.map(([label, href]) => ({ label, href }));
/** An absolute address for a site image path. */
export const img = (origin: string, path: string): string => (/^https?:\/\//.test(path) ? path : `${origin}${path}`);
export const tel = (e164: string) => `tel:${e164}`;
export const wa = (e164: string) => `https://wa.me/${e164.replace(/\D/g, '')}`;
export const mail = (email: string) => `mailto:${email}`;
