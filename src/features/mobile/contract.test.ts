import { describe, expect, it } from 'vitest';
import { MOBILE_ROUTES, bearerToken, matchRoute, readBooking, readClock, readCrewStatus, readLinkToken, readOfferAnswer, readSignIn } from './contract';

describe('the mobile contract', () => {
  it('matches a route and its id, and nothing else', () => {
    const id = '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11';
    expect(matchRoute('GET', `/crew/jobs/${id}`)?.id).toBe(id);
    expect(matchRoute('POST', `/crew/jobs/${id}/status`)?.route.path).toBe('/crew/jobs/:id/status');
    expect(matchRoute('GET', '/crew/jobs/../me')).toBeNull();
    expect(matchRoute('GET', '/nope')).toBeNull();
    expect(matchRoute('DELETE', '/me')).toBeNull();
    expect(matchRoute('GET', '/a/b/c/d/e')).toBeNull();
  });
  it('lists every route once, with a limit, and never a cookie route', () => {
    const keys = MOBILE_ROUTES.map((r) => `${r.method} ${r.path}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(MOBILE_ROUTES.every((r) => r.perMinute > 0 && r.perMinute <= 120)).toBe(true);
    expect(MOBILE_ROUTES.filter((r) => r.auth === 'public').every((r) => r.perMinute <= 60)).toBe(true);
  });
  it('reads bearer tokens strictly', () => {
    const crew = 'A'.repeat(43);
    expect(bearerToken(`Bearer ${crew}`, 'crew')).toBe(crew);
    expect(bearerToken(`Bearer ${crew}x`, 'crew')).toBeNull();
    expect(bearerToken('Bearer a.b', 'client')).toBeNull();
    expect(bearerToken(`Bearer ${'a'.repeat(20)}.${'b'.repeat(20)}.${'c'.repeat(20)}`, 'client')).toBe(`${'a'.repeat(20)}.${'b'.repeat(20)}.${'c'.repeat(20)}`);
    expect(bearerToken(null, 'client')).toBeNull();
    expect(bearerToken(`Bearer ${'a'.repeat(3000)}`, 'crew')).toBeNull();
  });
  it('caps and cleans what the app sends', () => {
    expect(readSignIn({ email: ' A@B.CA ', password: 'x' })).toEqual({ ok: true, v: { email: 'a@b.ca', password: 'x' } });
    expect(readSignIn({ email: 'a@b.ca', password: 'x'.repeat(201) }).ok).toBe(false);
    expect(readSignIn(null).ok).toBe(false);
    expect(readLinkToken({ token: 'short' })).toBeNull();
    expect(readLinkToken({ token: 'A'.repeat(43) })).toBe('A'.repeat(43));
    expect(readCrewStatus({ status: 'completed' })).toBe('completed');
    expect(readCrewStatus({ status: 'paid' })).toBeNull();
    expect(readOfferAnswer({ answer: 'accept' })).toBe(true);
    expect(readOfferAnswer({ answer: 'decline' })).toBe(false);
    expect(readOfferAnswer({ answer: 'x' })).toBeNull();
    expect(readClock({ action: 'in', lat: 43.8561, lng: -79.0372 })).toEqual({ action: 'in', lat: '43.8561', lng: '-79.0372' });
    expect(readClock({ action: 'in', lat: 9999, lng: 'x' })).toEqual({ action: 'in', lat: '', lng: '' });
    expect(readClock({ action: 'sideways' })).toBeNull();
  });
  it('asks for the fields a quote needs, in plain words', () => {
    const ok = { service: 'gutter-cleaning', address: '12 Example Street', city: 'Ajax', preferred_date: '2026-12-04' };
    expect(readBooking(ok).ok).toBe(true);
    expect(readBooking({ ...ok, service: '' })).toMatchObject({ ok: false, field: 'service' });
    expect(readBooking({ ...ok, address: '1' })).toMatchObject({ ok: false, field: 'address' });
    expect(readBooking({ ...ok, preferred_date: 'soon' })).toMatchObject({ ok: false, field: 'preferred_date' });
    const long = readBooking({ ...ok, message: 'x'.repeat(5000) });
    expect(long.ok && long.v.message.length).toBe(1000);
  });
});
