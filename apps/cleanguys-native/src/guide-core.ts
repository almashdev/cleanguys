// Guide me in the app, the pure part (no React Native): the registry of the elements a step can point at (the website's
// data-guide="..." names), the page address the engine reads, and the probe the kit engine looks at. The engine, the step
// files and the words are the website's (kit guide-me, src/features/guide-me/flows), so a phone walks the same steps.
import type { Probe } from '@almash/kit/guide-me';

interface Item { page: string | null; value: string | null; checked: boolean; handle: unknown }
export type ItemPatch = Partial<Omit<Item, 'handle'>>;

/** Every element on screen that carries a guide name. Several elements may share a name (a list's first row wins). */
export class GuideRegistry {
  private items = new Map<string, Map<number, Item>>();
  private seq = 0;
  private subs = new Set<() => void>();
  /** Names tapped since the step opened (the engine's `clicked`). */
  readonly clicks = new Set<string>();
  version = 0;

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private bump() { this.version++; this.subs.forEach((f) => f()); }
  add(name: string, item: Partial<Item> & { handle?: unknown }): { set: (p: ItemPatch) => void; remove: () => void } {
    const id = ++this.seq;
    const m = this.items.get(name) ?? new Map<number, Item>();
    m.set(id, { page: item.page ?? null, value: item.value ?? null, checked: item.checked ?? false, handle: item.handle ?? null });
    this.items.set(name, m); this.bump();
    return {
      set: (p) => { const cur = m.get(id); if (!cur) return; const next = { ...cur, ...p }; if (next.page !== cur.page || next.value !== cur.value || next.checked !== cur.checked) { m.set(id, next); this.bump(); } },
      remove: () => { m.delete(id); if (!m.size) this.items.delete(name); this.bump(); }
    };
  }
  first(name: string): Item | null { const m = this.items.get(name); return m ? [...m.values()][0] ?? null : null; }
  has(name: string) { return this.items.has(name); }
  /** The page the most recently shown element says it is on (the tab on screen), or null. */
  homePage(): string | null {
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
