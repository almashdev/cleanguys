// A link or an alert that names a tab switches to that tab instead of opening a second copy of the page on top (pure, so
// it is tested without React Native). App.tsx says which pages are tabs for this person; src/shell.tsx takes the jump.
let tabs: string[] = [];
let wanted: string | null = null;
const listeners = new Set<() => void>();

export const setTabPaths = (paths: string[]) => { tabs = paths; };
/** True when the path is a tab: the shell is told, now or when it next stands. A path with a query opens as its own page. */
export function jumpToTab(path: string): boolean {
  const p = path.split('#')[0]!;
  // '/' is where the app starts for everyone: it never moves a signed-in person to the public pages
  if (p === '/' || !tabs.includes(p)) return false;
  wanted = p;
  for (const fn of [...listeners]) fn();
  return true;
}
/** The tab asked for, once. */
export function takeTab(): string | null { const w = wanted; wanted = null; return w; }
export function onTabJump(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
