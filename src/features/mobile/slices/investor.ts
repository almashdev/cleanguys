import { documentGet, fileSize, investorCookie, investorMe, investorLibrary, investorNoticesRead, longDate, shownKinds, versionLine, type InvestorMe, type Library } from '@almash/kit/investor';
import { Refusal } from '@/lib/db';
import { BUSINESS, investorDeps, investorFeedItems } from '@/server/investor';
import { rateHit, rateKeyOf } from '@/server/request';
import { fail, done, type MobileCtx, type MobileModule } from '../respond';
import type { MobileRoute } from '../contract';
import { codeEmail, codeHash, newCode, newSessionToken, normCode, sessionToken, sha256Hex } from './partner-code';

// The investor portal of the native app (site: /investor/**). The site's own database calls (app.investor, through the kit)
// are the only data source. An investor signs in with a code sent to the address on the invitation, and holds a bearer
// token: the code and the token are stored as SHA-256 only (app.investor_link, app.investor_session), with their expiry,
// exactly as the website's link and cookie are. Pausing or ending an investor ends the app at once. Routes are `module`:
// this file checks the caller and answers 401 when not signed in. No migration: the existing calls cover it.
const R = (method: 'GET' | 'POST', path: string, auth: MobileRoute['auth'], perMinute: number, what: string, attest?: true): MobileRoute => ({ method, path, auth, perMinute, what, ...(attest ? { attest } : {}) });
export const routes: readonly MobileRoute[] = [
  R('POST', '/investor/auth/begin', 'public', 5, 'Investor: email a one-use sign-in code', true),
  R('POST', '/investor/auth/finish', 'public', 10, 'Investor: the code to a session token'),
  R('POST', '/investor/sign-out', 'module', 30, 'Investor: ends this session'),
  R('GET', '/investor/home', 'module', 120, 'Investor dashboard: name, latest documents, updates'),
  R('GET', '/investor/documents', 'module', 120, 'The documents library'),
  R('GET', '/investor/documents/:id/open', 'module', 20, 'A private link to open one document'),
  R('GET', '/investor/updates', 'module', 60, 'Document notices and what is new; marks the notices read'),
  R('GET', '/investor/me', 'module', 60, 'The signed-in investor')
];

const EMAIL = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const readInvestorEmail = (b: unknown): string | null => { const e = b && typeof b === 'object' && typeof (b as { email?: unknown }).email === 'string' ? (b as { email: string }).email.trim().slice(0, 254) : ''; return EMAIL.test(e) ? e : null; };
export const readInvestorCode = (b: unknown): string | null => normCode(b && typeof b === 'object' ? (b as { code?: unknown }).code : null);

/** The library as the app draws it: the same sections and rows the site shows, with the version line and size ready. */
export function libraryView(lib: Library | null | undefined) {
  return shownKinds(lib).map((k) => ({ key: k.key, label: k.label, items: k.items.map((i) => ({ id: i.id, title: i.title, file_kind: i.file_kind, line: `${versionLine(i)}${i.size_bytes ? `, ${fileSize(i.size_bytes)}` : ''}` })) }));
}
/** The day a moment falls on here: longDate reads the date as written, which in the evening is already tomorrow's. */
export const inToronto = (t: string) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
const meView = (me: InvestorMe) => ({ name: me.name, email: me.email, unread: me.unread, notices: me.notices.map((n) => ({ item: n.item, title: n.title, version: n.version, read: n.read, date: longDate(inToronto(n.at)) })) });
const feedView = () => investorFeedItems().map((f) => ({ id: f.id, title: f.title, date: f.date ? longDate(f.date) : null, points: f.points }));

async function handle(ctx: MobileCtx): Promise<Response> {
  const { req, route, params, body } = ctx;
  const d = investorDeps();
  const key = `${route.method} ${route.path}`;
  try {
    if (key === 'POST /investor/auth/begin') {
      const email = readInvestorEmail(body); if (!email) return fail('Enter the email address your invitation went to.', 'bad_request', 400);
      const code = newCode();
      const m = codeEmail({ business: BUSINESS, portal: 'investor portal', accent: d.brand.accent, footer: d.brand.footer, code, minutes: 30 });
      // the database limits five codes an hour for one address and answers the same for any address
      await d.call('sign_in_request', { email, link_sha256: codeHash(code), subject: m.subject, html: m.html, text: m.text }).catch(() => undefined);
      return done({ message: 'If that address belongs to an investor, a sign-in code is on its way. It works once, for 30 minutes.' });
    }
    if (key === 'POST /investor/auth/finish') {
      const code = readInvestorCode(body); if (!code) return fail('That code does not look right. It has 16 letters and numbers.', 'bad_request', 400);
      const token = newSessionToken();
      const r = await d.call<{ ok: boolean }>('sign_in_use', { link_sha256: codeHash(code), session_sha256: sha256Hex(token) }).catch(() => ({ ok: false }));
      return r.ok ? done({ token }) : fail('That code was used or has expired. Ask for a new one.', 'auth', 401);
    }

    // everything below is for a signed-in investor: the database checks the session on every call
    const token = sessionToken(req.headers.get('authorization'));
    const me = token ? await investorMe(d, token) : null;
    if (!token || !me) return fail('Sign in again to continue.', 'auth', 401);
    // each signed-in investor has their own limit per route, on top of the address limit of the route handler
    if (!(await rateHit(`m:investor:${route.path}`, await rateKeyOf(sha256Hex(token)), route.perMinute, '1 minute'))) return fail('Too many tries. Wait a minute and try again.', 'rate', 429);
    switch (key) {
      case 'POST /investor/sign-out': await d.call('sign_out', { session: sha256Hex(token) }).catch(() => undefined); return done({});
      case 'GET /investor/me': return done(meView(me));
      case 'GET /investor/home': {
        const lib = await investorLibrary(d, token);
        return done({ me: meView(me), business: BUSINESS, kinds: libraryView(lib), feed: feedView().slice(0, 3) });
      }
      case 'GET /investor/documents': return done({ kinds: libraryView(await investorLibrary(d, token)) });
      case 'GET /investor/updates': {
        await investorNoticesRead(d, token);
        return done({ me: meView(me), business: BUSINESS, feed: feedView() });
      }
      case 'GET /investor/documents/:id/open': {
        const id = params.id ?? ''; if (!ID.test(id)) return fail('That document was not found.', 'not_found', 404);
        // the site's own route decides: the database checks the session, then a 5-minute signed link (or the deck's own link)
        const r = await documentGet(d, new Request(`${d.brand.origin}/investor/documents/${id}`, { headers: { cookie: `${investorCookie(d)}=${token}` } }), id);
        const to = r.headers.get('location');
        if (r.status !== 303 || !to || to.includes('/sign-in')) return fail('That document was not found.', 'not_found', 404);
        const pdf = to.startsWith('/investor/file/');
        return done({ kind: pdf ? 'pdf' : 'link', url: pdf ? `${d.brand.origin}${to}` : to });
      }
    }
    return fail('Not found.', 'not_found', 404);
  } catch (e) {
    if (e instanceof Refusal) return fail(e.message, 'refused', 422);
    return fail('Something went wrong. Try again.', 'refused', 500);
  }
}

export const mobileModule: MobileModule = { routes, handle };
