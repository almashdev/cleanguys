import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ server: vi.fn(), door: vi.fn(), staff: vi.fn() }));
vi.mock('@/lib/db', () => ({ server: m.server, door: m.door }));
vi.mock('./session', () => ({ staff: m.staff }));
import { liveMap, liveMapFor, seeVisit } from './live-map';

// The Live map (REQ-112): a staff browser, a bot and a private page never become a visit, and only Admin and Sales read the map.
const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const from = (h: Record<string, string> = {}) => new Headers({ 'user-agent': phone, 'cf-connecting-ip': '192.0.2.7', 'cf-ipcountry': 'CA', 'cf-region-code': 'QC', 'cf-ipcity': 'MontrÃ©al', 'cf-iplatitude': '45.5088', 'cf-iplongitude': '-73.5878', ...h });
const sid = '10100000-0000-4000-8000-000000000001';
beforeEach(() => { vi.clearAllMocks(); m.server.mockResolvedValue(true); });

describe('visits for the live map', () => {
  it('a page view goes in with its place, its source and a key that is not the address', async () => {
    expect(await seeVisit(from(), 'page', { sid, path: '/services/gutter-cleaning', ref: 'www.google.com' })).toBe(true);
    const [name, p] = m.server.mock.calls[0]!;
    expect(name).toBe('visit_seen');
    expect(p).toMatchObject({ event: 'page', session: sid, path: '/services/gutter-cleaning', city: 'Montréal', region: 'QC', lat: '45.51', lng: '-73.59', device: 'phone', source: 'google' });
    expect(JSON.stringify(p)).not.toContain('192.0.2.7');
  });
  it('staff browsers, bots and private pages are left out', async () => {
    await seeVisit(from({ cookie: 'a=1; __Host-cleanguys_sso=x' }), 'page', { sid, path: '/' });
    await seeVisit(from({ 'user-agent': 'Googlebot/2.1' }), 'page', { sid, path: '/' });
    for (const path of ['/staff/leads', '/pay/abc', '/q/abc', '/invoice/abc', '/fleet/jobs/1', '/my-request/abc', '/subcontractor/jobs', '/investor/documents']) await seeVisit(from(), 'page', { sid, path });
    expect(m.server).not.toHaveBeenCalled();
  });
  it('the map answers Admin and Sales only, after the second step', async () => {
    const get = async (s: unknown) => { m.staff.mockResolvedValue(s); return (await liveMap.GET(new Request('https://cleanguys.ca/api/staff/live-map'))).status; };
    m.door.mockResolvedValue({ pins: [] });
    expect(await get(null)).toBe(401);
    expect(await get({ id: 'a', aal: 'aal2', role: 'admin', suspended: true })).toBe(401);
    expect(await get({ id: 'a', aal: 'aal1', role: 'sales', suspended: false })).toBe(403);
    expect(await get({ id: 'a', aal: 'aal2', role: 'dispatch', suspended: false })).toBe(403);
    expect(m.door).not.toHaveBeenCalled();
    expect(await get({ id: 'a', aal: 'aal2', role: 'sales', suspended: false })).toBe(200);
    expect(m.door).toHaveBeenCalledWith({ id: 'a', aal: 'aal2' }, 'staff_read', 'live_map', {});
  });
  it('the small read asks for its part, and the app is answered by its own sign-in with the same rules', async () => {
    const url = 'https://cleanguys.ca/api/m/v1/staff/ops/live-map?now=1';
    m.door.mockResolvedValue({ at: '2026-12-25T10:00:00Z', live_now: 1, mark: '', now: [] });
    m.staff.mockResolvedValue({ id: 'cookie', aal: 'aal2', role: 'admin', suspended: false });
    expect((await liveMapFor(new Request(url), { id: 'd', aal: 'aal2', role: 'dispatch' })).status).toBe(403);
    expect((await liveMapFor(new Request(url), { id: 'b', aal: 'aal1', role: 'sales' })).status).toBe(403);
    expect(m.door).not.toHaveBeenCalled();
    expect(await (await liveMapFor(new Request(url), { id: 'b', aal: 'aal2', role: 'sales' })).json()).toMatchObject({ live_now: 1 });
    expect(m.door).toHaveBeenCalledWith({ id: 'b', aal: 'aal2' }, 'staff_read', 'live_map', { part: 'now' });
    expect(m.staff).not.toHaveBeenCalled();
  });
});
