import { describe, expect, it } from 'vitest';
import { STAFF_MENU, staffMenu } from '@/features/staff/menu';
import { activeHref, isPortal } from './paths';

describe('the portal frame', () => {
  it('covers the signed-in pages and leaves every sign-in page with the public frame', () => {
    for (const p of ['/staff', '/staff/leads/1', '/admin', '/account', '/account/jobs/x', '/fleet/jobs', '/subcontractor', '/investor', '/investor/documents']) expect(isPortal(p), p).toBe(true);
    for (const p of ['/', '/account/login', '/account/almash/start', '/fleet/login', '/subcontractor/sign-in', '/subcontractor/sign-in/abc', '/investor/sign-in', '/sign-in', '/staffing', '/become-a-subcontractor']) expect(isPortal(p), p).toBe(false);
  });
  it('marks the closest entry, never the home page of the portal as well', () => {
    expect(activeHref('/staff/leads/5', ['/staff', '/staff/leads'])).toBe('/staff/leads');
    expect(activeHref('/staff', ['/staff', '/staff/leads'])).toBe('/staff');
    expect(activeHref('/other', ['/staff'])).toBeNull();
  });
  it('lists every page once, and an Admin page only for an Admin', () => {
    const all = STAFF_MENU.flatMap((g) => g.items.map((i) => i.href));
    expect(new Set(all).size).toBe(all.length);
    for (const role of ['sales', 'dispatch', 'finance']) expect(staffMenu(role).flatMap((g) => g.items).filter((i) => i.href.startsWith('/admin'))).toEqual([]);
    expect(staffMenu('admin').flatMap((g) => g.items).length).toBe(all.length);
  });
});
