import { env } from '@/lib/env';
import { appTokens, clientOf, tokenClient } from '@/lib/supabase/token';
import { appDevice } from '@/server/sign-in-device';
import { DEMO_COPY } from '@/features/mobile/demo-crew';
import { demoCodeHash, demoCrew } from '@/server/demo-crew';
import { Refusal, server } from '@/lib/db';
import { captureForm } from '@/server/capture';
import { rateHit, rateKey, rateKeyOf } from '@/server/request';
import { newToken, tokenHash } from '@/server/sub';
import { uploadKey } from '@almash/kit/uploads/server';
import { LOOKING, viewOf } from '@/server/view-as';
import { once, ownerOf, uploadCompany } from '@/server/uploads';
import { services } from '@/lib/services';
import { facts } from '@/server/facts';
import {
  MOBILE_API_VERSION, MOBILE_MIN_BUILD, bearerToken, demoToken, readDemoCode, viewToken, matchRoute, readBooking, readClock, readCrewEmail, readCrewStatus, readLinkToken, readOfferAnswer, readPush, readRefresh, readSignIn,
  type MobileRoute
} from '@/features/mobile/contract';
import { done, fail, readBody, readForm } from '@/features/mobile/respond';
import { ATTEST_DOWN, ATTEST_REFUSED, attestGate, newChallenge, registerKey } from '@/server/attest';
import { MODULES, MODULE_ROUTES } from '@/features/mobile/slices';

// The native app's API (contract: src/features/mobile/contract.ts). Bearer tokens only, no cookie is ever read here. A
// client's token is the sign-in service's access token, checked against the service on every call; a crew token is
// checked by the database from its SHA-256. Every call goes through the same public.server functions as the website, so
// the database enforces which rows a person may see, exactly as it does on the site.
export const dynamic = 'force-dynamic';

// per route and caller on the shared database limiter (one bucket across containers and restarts); the caller is the
// salted address for public routes, the signed-in email or the crew session's hash otherwise, never stored as sent
const limited = async (req: Request, r: MobileRoute, who: string | null): Promise<number | null> => {
  const key = r.auth === 'public' || !who ? await rateKey(req.headers) : await rateKeyOf(who);
  return (await rateHit(`m:${r.method}${r.path}`, key, r.perMinute, '1 minute')) ? null : 60 - (Math.floor(Date.now() / 1000) % 60);
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function handle(req: Request, path: string[]): Promise<Response> {
  const m = matchRoute(req.method, path.join('/'), MODULE_ROUTES);
  if (!m) return fail('Not found.', 'not_found', 404);
  const { route, id, params } = m;
  const build = Number(req.headers.get('x-cleanguys-build') ?? '0');
  if (route.path !== '/meta' && Number.isFinite(build) && build > 0 && build < MOBILE_MIN_BUILD) return fail('Update CleanGuys to keep going.', 'update_app', 426);
  const auth = req.headers.get('authorization');
  let email: string | null = null; let session: string | null = null; let demo = false;
  const look = viewToken(auth);
  if (look) {
    // an Admin looks at an account: the pages of that person, to read. The database refuses every write as well
    if (req.method !== 'GET') return fail(LOOKING, 'refused', 403);
    const v = await viewOf(look).catch(() => undefined);
    if (v === undefined) return fail('Not available right now. Try again in a minute.', 'refused', 503);
    if (!v) return fail('Your look at this account has ended. Open it again from the client or the company.', 'auth', 401);
    if (route.auth === 'client' && v.kind === 'client') email = v.who;
    else if (route.auth === 'crew' && v.kind === 'crew') session = v.who;
    else if (route.auth !== 'public') return fail('This page is not part of the account you are looking at.', 'refused', 403);
  } else if (route.auth === 'client') {
    const t = bearerToken(auth, 'client');
    email = t ? await clientOf(t) : null;
    if (!email) return fail('Sign in again to continue.', 'auth', 401);
  } else if (route.auth === 'crew') {
    demo = demoToken(auth) !== null;
    const t = demoToken(auth) ?? bearerToken(auth, 'crew');
    if (!t) return fail('Sign in again to continue.', 'auth', 401);
    session = tokenHash(t);
  }
  let wait: number | null;
  try { wait = await limited(req, route, route.auth === 'public' ? null : (email ?? session)); }
  catch { return fail('Not available right now. Try again in a minute.', 'refused', 503); }
  if (wait !== null) return fail('Too many tries. Wait a minute and try again.', 'rate', 429, { 'retry-after': String(wait) });
  let body: unknown = {}; let raw = '';
  if (route.form) {
    // one photo or file: 15 MB is the most a document may be
    const f = await readForm(req, 16 * 1024 * 1024).catch(() => ({}));
    if (f === null) return fail('That is too large to send.', 'bad_request', 413);
    body = f;
  } else if (req.method === 'POST') {
    // a body is read only up to a cap, counted on the bytes that arrive: photos and files may be large, every other write is small
    const cap = /photo|file|evidence|upload|logo|document|signature/.test(route.path) ? 45_000_000 : 1_000_000;
    const text = await readBody(req, cap).catch(() => '');
    if (text === null) return fail('That is too large to send.', 'bad_request', 413);
    raw = text;
    try { body = text ? JSON.parse(text) : {}; } catch { body = {}; }
  }
  if (route.attest) {
    // a signed-out write: the phone check over the exact body first (src/server/attest.ts, the proof in `x-attest`)
    const refused = await attestGate(route, raw, req.headers.get('x-attest')).catch(() => ATTEST_DOWN);
    if (refused) return fail(refused, 'refused', 403);
  }
  let crew = <T = Record<string, unknown>>(name: Parameters<typeof server>[0], p: Record<string, unknown> = {}) => server<T>(name, { ...p, session });

  try {
    // an app store's reviewer in the made-up company: its answers stand in for the database, and no other write gets past here
    const made = demo ? await demoCrew(route, session!, body) : null;
    if (made instanceof Response) return made;
    if (made) crew = made as typeof crew;
    // a route a slice module owns is answered by that module (it was matched above with the others)
    const owner = MODULES.find((x) => x.routes.includes(route));
    if (owner) return await owner.handle({ req, route, params, body, email, session, ...(made ? { call: made } : {}) });
    switch (`${route.method} ${route.path}`) {
      case 'GET /meta':
        return done({ version: MOBILE_API_VERSION, min_build: MOBILE_MIN_BUILD, site: env.siteOrigin, help: `${env.siteOrigin}/contact`, privacy: `${env.siteOrigin}/privacy`, terms: `${env.siteOrigin}/terms`,
          create_account: `${env.siteOrigin}/account/login`, phone: (await facts()).support_phone, services: services.map((x) => ({ slug: x.slug, name: x.name, blurb: x.shortName })) });
      case 'GET /attest/challenge': return done(newChallenge(new URL(req.url).searchParams.get('purpose')));
      case 'POST /attest/register': {
        // an iPhone's App Attest key, once per install; the kit checks Apple's chain before the key is kept
        const r = await registerKey(body);
        if (r.ok) return done({});
        if (r.code === 'not_set_up') return fail('The phone check is not set up yet.', 'refused', 503);
        return fail(r.code === 'bad_request' ? 'That is not a phone key.' : ATTEST_REFUSED, r.code === 'bad_request' ? 'bad_request' : 'refused', r.code === 'bad_request' ? 400 : 403);
      }
      case 'POST /auth/sign-in': {
        const b = readSignIn(body); if (!b.ok) return fail(b.message, 'bad_request', 400);
        const s = tokenClient(); if (!s) return fail('Sign-in is not available right now.', 'refused', 503);
        const { data, error } = await s.auth.signInWithPassword({ email: b.v.email, password: b.v.password });
        if (error || !data.session) return fail('That email and password do not match. Try again, or get a code by email.', 'auth', 401);
        await server('client_signed_in', { email: data.user?.email ?? b.v.email, ...appDevice((body as { device?: unknown })?.device) }).catch(() => undefined);   // a phone we have not seen is told by email
        return done(appTokens(data.session));
      }
      case 'POST /auth/refresh': {
        const r = readRefresh(body); if (!r) return fail('Sign in again to continue.', 'auth', 401);
        const s = tokenClient(); const { data, error } = s ? await s.auth.refreshSession({ refresh_token: r }) : { data: null, error: new Error('off') };
        if (error || !data?.session) return fail('Sign in again to continue.', 'auth', 401);
        return done(appTokens(data.session));
      }
      case 'POST /auth/sign-out': {
        // ends this phone's session at the sign-in service, so its refresh token stops working too (not only on the phone)
        const t = bearerToken(auth, 'client'); const s = tokenClient();
        const { error } = t && s ? await s.auth.admin.signOut(t, 'local') : { error: new Error('off') };
        if (error) return fail('Sign-out did not finish. Try again.', 'refused', 502);
        return done({});
      }
      case 'POST /auth/crew/begin': {
        const e = readCrewEmail(body); if (!e) return fail('Enter the email address of your company account.', 'bad_request', 400);
        const token = newToken();
        const key = await rateKey(req.headers);
        await server('sub_login_begin', { email: e, token_sha256: tokenHash(token), link: `${env.siteOrigin}/subcontractor/sign-in/${token}`, rate_key: key });
        return done({ message: 'If that email belongs to a subcontractor account, a sign-in link is on its way. It works once, for 15 minutes.' });
      }
      case 'POST /auth/crew/finish': {
        const t = readLinkToken(body); if (!t) return fail('That sign-in link is not valid. Ask for a new one.', 'auth', 401);
        const next = newToken();
        const r = await server<{ days: number }>('sub_login_finish', { token_sha256: tokenHash(t), session_sha256: tokenHash(next), ...appDevice((body as { device?: unknown })?.device) });
        return done({ token: next, expires_in_days: r.days });
      }
      case 'POST /auth/crew/code': {
        const code = readDemoCode(body); if (!code) return fail(DEMO_COPY.wrong, 'auth', 401);
        const next = newToken();
        const r = await server<{ ok: boolean; busy?: boolean; days?: number }>('crew_demo_begin', { code_sha256: demoCodeHash(code), token_sha256: tokenHash(next), rate_key: (await rateKey(req.headers)) ?? 'local' });
        return r.ok ? done({ token: `cgd_${next}`, expires_in_days: r.days }) : r.busy ? fail(DEMO_COPY.busy, 'rate', 429) : fail(DEMO_COPY.wrong, 'auth', 401);
      }
      case 'POST /crew/sign-out': await server('sub_logout', { session }); return done({});
      case 'GET /me': return done(await server('client_account', { email }));
      case 'POST /bookings': {
        const b = readBooking(body); if (!b.ok) return fail(b.message, 'bad_request', 400);
        const acct = await server<{ customer: { name: string | null; phone: string | null } | null }>('client_account', { email });
        // a signed-in client has a verified email, so the bot check of the website form is not needed; the rate limit above stands
        const r = await captureForm('quote', { ...b.v, name: acct.customer?.name || String(email).split('@')[0], email, phone: acct.customer?.phone ?? '', path: '/app' }, req.headers, { signedIn: true });
        return r.ok ? done({ number: r.number, message: r.message, in_service_area: r.inServiceArea ?? null, quote: r.quote ?? null }) : fail(r.message, 'refused', 422);
      }
      case 'GET /jobs/:id': { if (!id || !UUID.test(id)) return fail('That job was not found.', 'not_found', 404); const j = await server('client_job', { email, id }); return j ? done(j) : fail('That job was not found.', 'not_found', 404); }
      case 'GET /crew/home': return done(await crew('sub_home'));
      case 'GET /crew/jobs': return done(await crew('sub_jobs'));
      case 'GET /crew/jobs/:id': { if (!id || !UUID.test(id)) return fail('That job was not found.', 'not_found', 404); const j = await crew('sub_job', { id }); return j ? done(j) : fail('That job was not found.', 'not_found', 404); }
      case 'POST /crew/jobs/:id/status': {
        const st = readCrewStatus(body); if (!st || !id || !UUID.test(id)) return fail('Choose a status.', 'bad_request', 400);
        // a step that waited for its photos has a key: sent twice it is one step
        const key = uploadKey(req.headers);
        const save = async () => { await crew('sub_job_status', { id, status: st }); return { ok: true }; };
        if (key && !made) await once(key, ownerOf.crew(await uploadCompany({ session: session! })), 'crew-step', save); else await save();
        return done({});
      }
      case 'POST /crew/jobs/:id/clock': {
        const c = readClock(body); if (!c || !id || !UUID.test(id)) return fail('Choose clock in or clock out.', 'bad_request', 400);
        await crew('sub_clock', { id, ...c }); return done({});
      }
      case 'POST /crew/offers/:id/answer': {
        const a = readOfferAnswer(body); if (a === null || !id || !UUID.test(id)) return fail('Choose accept or decline.', 'bad_request', 400);
        await crew('sub_offer_answer', { offer_id: id, accept: a, reason: '' }); return done({});
      }
      // phone alerts: a client by verified email, a crew company by its session (the database checks both)
      case 'POST /push': case 'POST /crew/push': {
        const r = readPush(body); if (!r.ok) return fail(r.message, 'bad_request', 400);
        return done(await server('push_register', { kind: route.auth, email, session, ...r.v }));
      }
      case 'POST /push/remove': case 'POST /crew/push/remove': {
        const t = typeof (body as { token?: unknown })?.token === 'string' ? (body as { token: string }).token.slice(0, 4096) : null;
        return done(await server('push_remove', { kind: route.auth, email, session, token: t }));
      }
      case 'POST /push/test': case 'POST /crew/push/test': return done(await server('push_test', { kind: route.auth, email, session }));
    }
    return fail('Not found.', 'not_found', 404);
  } catch (e) {
    if (e instanceof Refusal) return fail(e.message, /sign in again/i.test(e.message) ? 'auth' : 'refused', /sign in again/i.test(e.message) ? 401 : 422);
    return fail('Something went wrong. Try again.', 'refused', 500);
  }
}

export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) { return handle(req, (await ctx.params).path); }
export async function POST(req: Request, ctx: { params: Promise<{ path: string[] }> }) { return handle(req, (await ctx.params).path); }
