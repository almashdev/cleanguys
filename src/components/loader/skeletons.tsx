import type { Shape } from '@almash/kit/loader/skeletons';

// CleanGuys' route map for the kit's page skeletons (REQ-078): which shape each address gets while it loads. The
// skeletons, the loader and the progress bar are the kit's (@almash/kit/loader).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A path segment that names one record (a job or quote number, an id) rather than a page. */
const isRecord = (s: string) => UUID.test(s) || /^CG-[A-Z0-9-]{3,}$/i.test(s) || /^\d+$/.test(s);
const PORTALS = ['admin', 'staff', 'account', 'subcontractor', 'fleet'];

/** The skeleton for a page by its address (paths only; the search part never changes the shape). */
export function shapeFor(pathname: string): Shape {
  const parts = pathname.split('?')[0]!.split('#')[0]!.split('/').filter(Boolean);
  const [top, ...rest] = parts;
  if (!top) return 'home';
  if (!PORTALS.includes(top)) {
    // the service pages: /services is the list, /services/<service> and its place pages are one service
    if (top === 'services' || top === 'blog') return rest.length ? 'model' : 'models';
    if (top === 'quote' || top === 'contact' || top === 'become-a-subcontractor') return 'form';
    return 'page';
  }
  const last = rest[rest.length - 1] ?? '';
  if (/calendar|schedule/.test(last)) return 'calendar';
  if (last === 'new' || last === 'edit' || /^(onboarding|request|profile|settings|site)$/.test(last)) return 'form';
  if (rest.some(isRecord)) return 'detail';
  if (top === 'account' || top === 'subcontractor' || top === 'fleet') return rest.length ? 'cards' : 'hero';
  if (!rest.length) return 'dashboard';
  return 'table';
}
