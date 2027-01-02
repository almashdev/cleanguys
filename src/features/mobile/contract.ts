// The native app's API, version 1 (/api/m/v1). One list of routes, shared by the route handler, the contract test and the
// app (apps/cleanguys-native/src/api.ts mirrors these names). Pure code: no server or database import, so it runs in unit
// tests and can be read by the app build.
//
// Two kinds of person sign in, each with an opaque bearer token and never a cookie (so a cross-site page cannot ride a
// browser session into these routes):
//  - client: the site's own sign-in (email and password); the token is the sign-in service's access token, checked
//    against the service on every call, with a refresh token the app keeps in the Keychain or Keystore.
//  - crew: the one-use email link the site already sends; the app finishes it and gets a session token of 32 random bytes.
//    Only its SHA-256 is in the database (the same session table as the website, so suspending a company ends both).

import { normEmail, passwordTooLong } from '../../lib/identity';

export const MOBILE_API_VERSION = 1;
/** The oldest app build this server still serves; an older app shows "Update CleanGuys" (the store link). */
export const MOBILE_MIN_BUILD = 1;

export type Method = 'GET' | 'POST';
/** 'module': the route's slice module checks the caller itself (staff, partner and investor sign-ins), see slices/. */
export type Who = 'public' | 'client' | 'crew' | 'module';
/** `attest`: a signed-out write that needs the phone check (src/server/attest.ts) before it runs. `noAttest`: why a
 *  signed-out write runs without it (read-only or consent-only); a test needs one of the two on every public form. */
export interface MobileRoute { method: Method; path: string; auth: Who; perMinute: number; what: string; attest?: true; noAttest?: string; /** one photo or file as a form: its bytes in `file`, ids beside it (REQ-112) */ form?: true }

export const MOBILE_ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/meta', auth: 'public', perMinute: 60, what: 'API version, oldest supported build, services, support links' },
  { method: 'POST', path: '/auth/sign-in', auth: 'public', perMinute: 10, what: 'Client: email and password to a token' },
  { method: 'POST', path: '/auth/refresh', auth: 'public', perMinute: 20, what: 'Client: a refresh token to a new token' },
  { method: 'GET', path: '/attest/challenge', auth: 'public', perMinute: 30, what: 'A one-use challenge the phone signs before a signed-out form (?purpose=register for an iPhone key)' },
  { method: 'POST', path: '/attest/register', auth: 'public', perMinute: 10, what: 'An iPhone keeps its App Attest key once per install (Apple\'s attestation checked)', noAttest: 'It is the phone check itself: Apple signs the key, and the challenge works once' },
  { method: 'POST', path: '/auth/crew/begin', auth: 'public', perMinute: 5, what: 'Crew: email a one-use sign-in link', attest: true },
  { method: 'POST', path: '/auth/crew/finish', auth: 'public', perMinute: 10, what: 'Crew: the link\'s token to a session token' },
  { method: 'POST', path: '/auth/crew/code', auth: 'public', perMinute: 5, what: 'App store reviewer: an Admin\'s code to a sign-in of the made-up crew company', noAttest: 'A reviewer may use any phone; only a code an Admin made opens it, ten tries an hour, and there is nothing real behind it' },
  { method: 'POST', path: '/auth/sign-out', auth: 'client', perMinute: 30, what: 'Client: ends this phone\'s sign-in' },
  { method: 'POST', path: '/crew/sign-out', auth: 'crew', perMinute: 30, what: 'Crew: ends this session' },
  { method: 'GET', path: '/me', auth: 'client', perMinute: 120, what: 'The client, quotes, jobs and invoices' },
  { method: 'POST', path: '/bookings', auth: 'client', perMinute: 5, what: 'Ask for a quote (the booking request)' },
  { method: 'GET', path: '/jobs/:id', auth: 'client', perMinute: 120, what: 'One of my jobs' },
  { method: 'GET', path: '/crew/home', auth: 'crew', perMinute: 120, what: 'The company, offers, today and upcoming jobs' },
  { method: 'GET', path: '/crew/jobs', auth: 'crew', perMinute: 120, what: 'Open and done jobs' },
  { method: 'GET', path: '/crew/jobs/:id', auth: 'crew', perMinute: 120, what: 'One job with its checklist' },
  { method: 'POST', path: '/crew/jobs/:id/status', auth: 'crew', perMinute: 30, what: 'En route, started, completed' },
  { method: 'POST', path: '/crew/jobs/:id/clock', auth: 'crew', perMinute: 30, what: 'Clock in or out with the place' },
  { method: 'POST', path: '/crew/offers/:id/answer', auth: 'crew', perMinute: 30, what: 'Accept or decline an offer' },
  { method: 'POST', path: '/push', auth: 'client', perMinute: 20, what: 'Client: turn phone alerts on for this phone (its Firebase token)' },
  { method: 'POST', path: '/push/remove', auth: 'client', perMinute: 20, what: 'Client: turn phone alerts off for this phone' },
  { method: 'POST', path: '/push/test', auth: 'client', perMinute: 6, what: 'Client: send a test alert to this client\'s phones' },
  { method: 'POST', path: '/crew/push', auth: 'crew', perMinute: 20, what: 'Crew: turn phone alerts on for this phone (its Firebase token)' },
  { method: 'POST', path: '/crew/push/remove', auth: 'crew', perMinute: 20, what: 'Crew: turn phone alerts off for this phone' },
  { method: 'POST', path: '/crew/push/test', auth: 'crew', perMinute: 6, what: 'Crew: send a test alert to this company\'s phones' }
] as const;

/** A uuid or a short reference: letters, digits and dashes, at most 80 characters (one class, one bound). */
const ID = /^[A-Za-z0-9-]{1,80}$/;

/** Any other path parameter (:token, :slug, :service ...): letters, digits, dash, underscore and dot, at most 128. */
const PARAM = /^[A-Za-z0-9_.-]{1,128}$/;

/** The route for a method and a path under /api/m/v1, the :id it carried, and every :param by name. Slice routes
 *  (src/features/mobile/slices) are matched after the built-in ones. */
export function matchRoute(method: string, path: string, extra: readonly MobileRoute[] = []): { route: MobileRoute; id: string | null; params: Record<string, string> } | null {
  const segs = path.replace(/\/+$/, '').split('/').filter(Boolean);
  if (segs.length === 0 || segs.length > 6) return null;
  for (const r of [...MOBILE_ROUTES, ...extra]) {
    if (r.method !== method.toUpperCase()) continue;
    const want = r.path.split('/').filter(Boolean);
    if (want.length !== segs.length) continue;
    const params: Record<string, string> = {}; let ok = true;
    for (let i = 0; i < want.length; i++) {
      const w = want[i]!;
      if (w.startsWith(':')) { if (!(w === ':id' ? ID : PARAM).test(segs[i]!)) { ok = false; break; } params[w.slice(1)] = segs[i]!; }
      else if (w !== segs[i]) { ok = false; break; }
    }
    if (ok) return { route: r, id: params.id ?? null, params };
  }
  return null;
}

/** The token from an Authorization header: a crew token is exactly 43 base64url characters (32 bytes); a client token is
 *  the sign-in service's access token (three dot-separated base64url parts, at most 2500 characters). Else null. */
export function bearerToken(h: string | null | undefined, who: Who): string | null {
  const v = (h ?? '').slice(0, 2600);
  if (who === 'crew') { const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(v); return m ? m[1]! : null; }
  const m = /^Bearer ([A-Za-z0-9_-]{10,2500}\.[A-Za-z0-9_-]{10,2500}\.[A-Za-z0-9_-]{10,2500})$/.exec(v);
  return m ? m[1]! : null;
}

/** A reviewer's sign-in to the made-up crew company (0281): `cgd_` and 43 characters, so it is never taken for a real crew's. */
export const demoToken = (h: string | null | undefined): string | null => /^Bearer cgd_([A-Za-z0-9_-]{43})$/.exec((h ?? '').slice(0, 100))?.[1] ?? null;
/** The key of an Admin's look at an account (0245): `cgv_` and 43 characters, so it is never taken for a crew's or a staff member's token. */
export const viewToken = (h: string | null | undefined): string | null => /^Bearer cgv_([A-Za-z0-9_-]{43})$/.exec((h ?? '').slice(0, 100))?.[1] ?? null;

const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' ? (b as Record<string, unknown>) : {});
const s = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

export function readSignIn(b: unknown): { ok: true; v: { email: string; password: string } } | { ok: false; message: string } {
  const o = obj(b);
  const email = normEmail(s(o.email, 254));
  const password = typeof o.password === 'string' ? o.password : '';
  if (!email || !password) return { ok: false, message: 'Enter your email address and password.' };
  if (passwordTooLong(password)) return { ok: false, message: 'That email and password do not match. Try again, or get a code by email.' };
  return { ok: true, v: { email, password } };
}
export const readRefresh = (b: unknown): string | null => { const t = s(obj(b).refresh_token, 400); return /^[A-Za-z0-9_-]{8,400}$/.test(t) ? t : null; };
export const readCrewEmail = (b: unknown): string | null => { const e = normEmail(s(obj(b).email, 200)); return /^[^\s@]{1,100}@[^\s@]{1,100}$/.test(e) ? e : null; };
/** The one-use link token from the email: the same 30 to 64 characters the website accepts. */
export const readLinkToken = (b: unknown): string | null => { const t = s(obj(b).token, 80); return /^[A-Za-z0-9_-]{30,64}$/.test(t) ? t : null; };

/** The code of a reviewer: 12 letters and digits, however they are spaced. */
export const readDemoCode = (b: unknown): string | null => { const t = s(obj(b).code, 40).toUpperCase().replace(/[^A-Z0-9]/g, ''); return t.length === 12 ? t : null; };

export interface BookingBody { service: string; property_type: string; address: string; city: string; postal: string; preferred_date: string; message: string }
export function readBooking(b: unknown): { ok: true; v: BookingBody } | { ok: false; message: string; field: string } {
  const o = obj(b);
  const v: BookingBody = { service: s(o.service, 60), property_type: s(o.property_type, 20), address: s(o.address, 200), city: s(o.city, 80), postal: s(o.postal, 10), preferred_date: s(o.preferred_date, 10), message: s(o.message, 1000) };
  if (!/^[a-z0-9-]{2,60}$/.test(v.service)) return { ok: false, field: 'service', message: 'Choose a service so we know what to quote.' };
  if (v.preferred_date && !/^\d{4}-\d{2}-\d{2}$/.test(v.preferred_date)) return { ok: false, field: 'preferred_date', message: 'Choose a day.' };
  if (v.address.length < 5) return { ok: false, field: 'address', message: 'Enter the street address of the property.' };
  if (v.city.length < 2) return { ok: false, field: 'city', message: 'Enter the city.' };
  return { ok: true, v };
}

export const CREW_STATUSES = ['en_route', 'in_progress', 'completed'] as const;
export const readCrewStatus = (b: unknown): (typeof CREW_STATUSES)[number] | null => { const t = s(obj(b).status, 20); return (CREW_STATUSES as readonly string[]).includes(t) ? (t as (typeof CREW_STATUSES)[number]) : null; };
export const readClock = (b: unknown): { action: 'in' | 'out'; lat: string; lng: string } | null => {
  const o = obj(b); const action = o.action === 'in' || o.action === 'out' ? o.action : null; if (!action) return null;
  const n = (v: unknown) => { const x = typeof v === 'number' ? v : Number(v); return Number.isFinite(x) && Math.abs(x) <= 180 ? String(Math.round(x * 100000) / 100000) : ''; };
  return { action, lat: n(o.lat), lng: n(o.lng) };
};
export const readOfferAnswer = (b: unknown): boolean | null => { const a = obj(b).answer; return a === 'accept' ? true : a === 'decline' ? false : null; };

/** Every answer is JSON with this shape: ok, then data or the words to show. */
export type MobileAnswer<T> = { ok: true; data: T } | { ok: false; error: string; code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app' };

/** A phone's alert registration: its Firebase token, the platform and a short device name. */
export function readPush(b: unknown): { ok: true; v: { token: string; platform: 'ios' | 'android'; device: string } } | { ok: false; message: string } {
  const o = b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
  const token = typeof o.token === 'string' ? o.token.trim().slice(0, 4096) : '';
  if (token.length < 20 || /\s/.test(token)) return { ok: false, message: 'This phone did not give an alert address. Try again.' };
  return { ok: true, v: { token, platform: o.platform === 'android' ? 'android' : 'ios', device: (typeof o.device === 'string' ? o.device.trim().slice(0, 80) : '') || 'Phone' } };
}
