// Which pages are a signed-in portal. They have their own frame (PortalFrame), so the public header, footer, chat and
// games stay off them. The sign-in pages keep the public frame.
const PORTALS = /^\/(staff|admin|account|fleet|subcontractor|investor)(\/|$)/;
const PUBLIC = /^\/(account|fleet)\/(login|almash|auth)(\/|$)|^\/(subcontractor|investor)\/sign-in(\/|$)|^\/investor\/in(\/|$)/;
export const isPortal = (path: string): boolean => PORTALS.test(path) && !PUBLIC.test(path);

/** The entry a page belongs to: the longest menu address that is this page or above it. */
export function activeHref(path: string, hrefs: readonly string[]): string | null {
  const on = hrefs.filter((h) => path === h || path.startsWith(`${h}/`));
  return on.sort((a, b) => b.length - a.length)[0] ?? null;
}
