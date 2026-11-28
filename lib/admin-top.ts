// Owner Nov 28 (CarmaCars REQ-143, ported): the most used admin pages as their own buttons on the phone top bar,
// beside the menu button and Log out. Pure: the admin sidebar and the unit test read it.

export interface TopLink { href: string; label: string }

/** At most four buttons: with the menu and Log out the bar fits a 320px phone on one row. */
export const TOP_MAX = 4

export const ADMIN_TOP: TopLink[] = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/jobs', label: 'Jobs' },
  { href: '/admin/quotes', label: 'Quotes' },
  { href: '/admin/invoices', label: 'Invoices' },
]

/** The button current on this page: the home only exactly, the others on or under their address. */
export function topCurrent(links: TopLink[], path: string): TopLink | null {
  let best: TopLink | null = null
  for (const l of links) {
    const hit = l.href === '/admin' ? path === l.href : path === l.href || path.startsWith(`${l.href}/`)
    if (hit && (!best || l.href.length > best.href.length)) best = l
  }
  return best
}
