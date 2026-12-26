// Guide me in the app, the pure part (no React Native): the registry of the elements a step can point at (the website's
// data-guide="..." names), the page address the engine reads, and the probe the kit engine looks at. The engine, the step
// files and the words are the website's (kit guide-me, src/features/guide-me/flows), so a phone walks the same steps.
import type { Probe } from '@almash/kit/guide-me';

interface Item { page: string | null; value: string | null; checked: boolean; handle: unknown; scroll: number | null }
/** A scrolling container a guide target sits in: its handle (the ScrollView), the offset it shows and its content height. */
export interface Scroller { handle: unknown; y: number; content: number | null; /** How much of its top the iPhone's own bar covers. */ top?: number }
export type ItemPatch = Partial<Omit<Item, 'handle'>>;

/** Every element on screen that carries a guide name. Several elements may share a name (a list's first row wins). */
export class GuideRegistry {
  private items = new Map<string, Map<number, Item>>();
  private seq = 0;
  private subs = new Set<() => void>();
  /** Names tapped since the step opened (the engine's `clicked`). */
  readonly clicks = new Set<string>();
  /** The site path of the tab on screen (src/shell.tsx), or null before the shell shows. */
  private tab: string | null = null;
  setTab(path: string) { if (this.tab !== path) { this.tab = path; this.bump(); } }
  private scrolls = new Map<number, Scroller>();
  private scrollSeq = 0;
  version = 0;

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private bump() { this.version++; this.subs.forEach((f) => f()); }
  add(name: string, item: Partial<Item>): { set: (p: ItemPatch) => void; remove: () => void } {
    const id = ++this.seq;
    const m = this.items.get(name) ?? new Map<number, Item>();
    m.set(id, { page: item.page ?? null, value: item.value ?? null, checked: item.checked ?? false, handle: item.handle ?? null, scroll: item.scroll ?? null });
    this.items.set(name, m); this.bump();
    return {
      set: (p) => { const cur = m.get(id); if (!cur) return; const next = { ...cur, ...p }; if (next.page !== cur.page || next.value !== cur.value || next.checked !== cur.checked) { m.set(id, next); this.bump(); } },
      remove: () => { m.delete(id); if (!m.size) this.items.delete(name); this.bump(); }
    };
  }
  /** A new id for a scrolling container, so the targets inside it can name it before it registers. */
  newScrollId() { return ++this.scrollSeq; }
  addScroll(id: number, handle: unknown, /** Where it is now, when it cannot say so at each move. */ read?: () => number): { set: (p: Partial<Pick<Scroller, 'y' | 'content' | 'top'>>) => void; remove: () => void } {
    const s: Scroller = { handle, y: 0, content: null };
    if (read) Object.defineProperty(s, 'y', { get: read, enumerable: true });
    this.scrolls.set(id, s);
    return { set: (p) => { Object.assign(s, p); }, remove: () => { if (this.scrolls.get(id) === s) this.scrolls.delete(id); } };
  }
  scrollOf(id: number | null): Scroller | null { return id === null ? null : this.scrolls.get(id) ?? null; }
  first(name: string): Item | null { const m = this.items.get(name); return m ? [...m.values()][0] ?? null : null; }
  has(name: string) { return this.items.has(name); }
  /** The page of the tab on screen: what the shell says, else what the most recently shown element says, or null. */
  homePage(): string | null {
    if (this.tab !== null) return this.tab;
    let page: string | null = null;
    for (const m of this.items.values()) for (const it of m.values()) if (it.page) page = it.page;
    return page;
  }
  click(name: string) { if (!this.clicks.has(name)) { this.clicks.add(name); this.bump(); } }
}

export interface RouteLike { name?: string; params?: { screen?: string; params?: Record<string, string> } | object }
/** The website path of what is on screen: a pushed screen is its link pattern filled in; the home tabs say where they are. */
export function pathFor(route: RouteLike | undefined, links: Record<string, string>, home: string | null): string {
  if (!route || route.name !== 'Page') return home ?? '/';
  const p = route.params as { screen?: string; params?: Record<string, string> } | undefined;
  if (!p?.screen) return '';
  const given = p.params ?? {};
  for (const [pattern, screen] of Object.entries(links)) {
    if (screen !== p.screen) continue;
    let ok = true;
    const parts = pattern.split('/').filter(Boolean).map((w) => {
      if (w === '*') { ok = !!given.rest; return given.rest ?? ''; }
      if (w.startsWith(':')) { const v = given[w.slice(1)]; if (!v) ok = false; return encodeURIComponent(v ?? ''); }
      return w;
    });
    if (ok) return `/${parts.join('/')}`;
  }
  return '';
}

/** What the engine reads of the screen. */
export function probeOf(reg: GuideRegistry, path: string): Probe {
  return {
    path, search: '',
    exists: (t) => reg.has(t),
    value: (t) => reg.first(t)?.value ?? null,
    checked: (t) => reg.first(t)?.checked ?? false,
    attr: () => null,
    clicked: (t) => reg.clicks.has(t)
  };
}

/** A tap that did not travel (under 10 points), as against the end of a scroll. */
export const isTap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < 10 && Math.abs(a.y - b.y) < 10;

export interface Span { y: number; h: number }
/**
 * Where a scrolling container must go so a guide target is in view, or null when it already is (or no move is possible).
 * `target` and `view` are in window coordinates, `offset` is where the container is scrolled now and `content` its
 * content height when known; `top` is how much of the view's top a bar covers (its first place is that far above 0). A target that fits is centred in the view; one taller than the view gets its top at the margin.
 */
export function scrollOffset(o: { target: Span; view: Span; offset: number; content?: number | null; margin?: number; top?: number }): number | null {
  const margin = o.margin ?? 24;
  const over = o.top ?? 0; const top = o.view.y + over + margin; const bottom = o.view.y + o.view.h - margin;
  const tall = o.target.h > bottom - top;
  const seen = tall ? o.target.y >= top - 1 && o.target.y <= o.view.y + o.view.h / 2 : o.target.y >= top - 1 && o.target.y + o.target.h <= bottom + 1;
  if (seen) return null;
  const wanted = tall ? top : o.view.y + over + (o.view.h - over - o.target.h) / 2;
  const max = o.content == null ? Infinity : Math.max(0, o.content - o.view.h);
  const to = Math.round(Math.min(max, Math.max(0 - over, o.offset + (o.target.y - wanted))));
  return Math.abs(to - o.offset) < 1 ? null : to;
}
