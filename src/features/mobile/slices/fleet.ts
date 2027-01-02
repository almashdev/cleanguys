import { isoDay } from '@almash/kit/time';
import { appDevice } from '@/server/sign-in-device';
import { Refusal, server } from '@/lib/db';
import type { ServerName } from '@/lib/db/types';
import { THEME } from '@/emails/theme';
import { catalogue } from '@/server/facts';
import { signedUrl, storePrivate, withSignedUrls } from '@/server/legacy-portal';
import { rateKey, rateKeyOf, rateHit } from '@/server/request';
import { dollarsToCents, earningTotals, FLEET_COPY, FLEET_JOB_FILTERS, FLEET_STATUS_FLOW, type EarningJob } from '@/features/site-pages/fleet';
import { choicesFromBody, CREW_NOTICE_COPY } from '@/features/notices/choices';
import { uploadKey } from '@almash/kit/uploads/server';
import { once, ownerOf, receive, uploadCompany } from '@/server/uploads';
import { deleteCompany } from '@/server/sub';
import { done, fail, received, type MobileCtx, type MobileModule } from '../respond';
import { readPush, type MobileRoute } from '../contract';
import { LEGAL_LINE, codeEmail, codeHash, newCode, newSessionToken, normCode, sessionToken, sha256Hex } from './partner-code';

// The fleet portal of the native app (site: /fleet/**). A company signs in with a code sent to its email and holds a
// bearer token: the code and the token are stored as SHA-256 only (app.sub_login, app.sub_session), so suspending a company
// ends the app too. Every call passes the session's hash; the database finds the company and checks each id against it
// (migration 0077). Routes are `module`: this file checks the caller and answers 401 when not signed in.
const R = (method: 'GET' | 'POST', path: string, auth: MobileRoute['auth'], perMinute: number, what: string, attest?: true): MobileRoute => ({ method, path, auth, perMinute, what, ...(attest ? { attest } : {}) });
export const routes: readonly MobileRoute[] = [
  R('GET', '/fleet/copy', 'public', 60, 'Fleet portal: words, service and area lists'),
  R('POST', '/fleet/auth/begin', 'public', 5, 'Fleet: email a one-use sign-in code', true),
  R('POST', '/fleet/auth/finish', 'public', 10, 'Fleet: the code to a session token'),
  R('POST', '/fleet/sign-out', 'module', 30, 'Fleet: ends this session'),
  R('GET', '/fleet/home', 'module', 120, 'Fleet dashboard: earnings, today and upcoming jobs'),
  R('GET', '/fleet/jobs', 'module', 120, 'Fleet jobs, with an optional status filter'),
  R('GET', '/fleet/jobs/:id', 'module', 120, 'One job: details, photos, time, messages'),
  R('POST', '/fleet/jobs/:id/status', 'module', 30, 'Move a job to its next step'),
  R('POST', '/fleet/jobs/:id/photo', 'module', 20, 'Add a before or after photo'),
  { ...R('POST', '/fleet/jobs/:id/photos', 'module', 120, 'One of several before or after photos, sent in the background'), form: true },
  R('POST', '/fleet/jobs/:id/message', 'module', 30, 'Message the admin about a job'),
  R('GET', '/fleet/earnings', 'module', 120, 'Finished jobs, each with its payout'),
  R('GET', '/fleet/account', 'module', 120, 'The company profile'),
  R('POST', '/fleet/account', 'module', 20, 'Save the company profile and logo'),
  R('GET', '/fleet/notices', 'module', 60, 'What we send you: each kind by email, text and phone alert'),
  R('POST', '/fleet/notices', 'module', 20, 'Save what we send you'),
  R('POST', '/fleet/delete', 'module', 3, 'Delete the company account'),
  R('POST', '/fleet/push', 'module', 20, 'Fleet: turn phone alerts on for this phone'),
  R('POST', '/fleet/push/remove', 'module', 20, 'Fleet: turn phone alerts off for this phone'),
  R('POST', '/fleet/push/test', 'module', 6, 'Fleet: send a test alert')
];

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** The biggest photo the app sends: 9 million base64 characters, about 6.7 MB of picture (the site's cap is 12 MB). */
export const MAX_IMAGE_B64 = 9_000_000;
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' ? (b as Record<string, unknown>) : {});
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

export const readEmail = (b: unknown): string | null => { const e = str(obj(b).email, 200).toLowerCase(); return /^[^\s@]{1,100}@[^\s@]{1,100}\.[^\s@]{2,}$/.test(e) ? e : null; };
export const readCode = (b: unknown): string | null => normCode(obj(b).code);
export const readStatus = (b: unknown): string | null => { const s = str(obj(b).status, 20); return Object.values(FLEET_STATUS_FLOW).some((x) => x.next === s) ? s : null; };
export const readMessage = (b: unknown): string | null => { const m = str(obj(b).message, 2000); return m || null; };
export const readGps = (b: unknown): { lat: string; lng: string } => {
  const g = obj(obj(b).gps); const n = (v: unknown) => { const x = typeof v === 'number' ? v : Number(v); return Number.isFinite(x) && Math.abs(x) <= 180 ? String(Math.round(x * 100000) / 100000) : ''; };
  return { lat: n(g.lat), lng: n(g.lng) };
};
export const readImage = (b: unknown): string | null => { const v = obj(b).image_base64; return typeof v === 'string' && v.length > 100 && v.length <= MAX_IMAGE_B64 && /^[A-Za-z0-9+/]+={0,2}$/.test(v) ? v : null; };
export const readPhotoKind = (b: unknown): 'before' | 'after' | null => { const k = obj(b).kind; return k === 'before' || k === 'after' ? k : null; };
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 80)).slice(0, 40) : []);
export const readAccount = (b: unknown): { name: string; phone: string; services: string[]; service_areas: string[] } | null => {
  const o = obj(b); const name = str(o.name, 120);
  return name ? { name, phone: str(o.phone, 40), services: list(o.services), service_areas: list(o.service_areas) } : null;
};

const db = <T = Record<string, unknown>>(op: string, session: string, p: Record<string, unknown> = {}) => server<T>('fleet_app' as ServerName, { ...p, op, session });
const toFile = (b64: string, name: string) => new File([Buffer.from(b64, 'base64')], name);
// a crew reads its own payout, never what the client pays
const jobRow = (j: Record<string, unknown>) => ({
  id: j.id, job_number: j.job_number ?? String(j.id).slice(0, 8), status: j.status, service: String(j.service_type ?? '').replace(/_/g, ' '),
  date: j.scheduled_date ?? null, time: j.time_start ?? null, line1: j.line1 ?? null, city: j.city ?? null,
  payout_cents: j.fleet_payout_cad ? dollarsToCents(Number(j.fleet_payout_cad)) : null
});

async function handle(ctx: MobileCtx): Promise<Response> {
  const { req, route, params, body } = ctx;
  const key = `${route.method} ${route.path}`;
  if (key === 'GET /fleet/copy') { const c = await catalogue(); return done({ copy: FLEET_COPY, services: c.services.map((s) => s.slug), areas: c.areas.map((a) => a.slug), filters: FLEET_JOB_FILTERS, flow: FLEET_STATUS_FLOW }); }
  if (key === 'POST /fleet/auth/begin') {
    const email = readEmail(body); if (!email) return fail('Enter the email address of your company account.', 'bad_request', 400);
    const code = newCode();
    const m = codeEmail({ business: 'CleanGuys', portal: FLEET_COPY.portal, accent: THEME.teal, footer: LEGAL_LINE, code, minutes: 15 });
    try { await server('fleet_app_begin' as ServerName, { email, token_sha256: codeHash(code), subject: m.subject, html: m.html, text: m.text, rate_key: await rateKey(req.headers) }); }
    catch (e) { if (e instanceof Refusal) return fail(e.message, 'refused', 422); throw e; }
    return done({ message: 'If that email belongs to a crew account, a sign-in code is on its way. It works once, for 15 minutes.' });
  }
  if (key === 'POST /fleet/auth/finish') {
    const code = readCode(body); if (!code) return fail('That code does not look right. It has 16 letters and numbers.', 'bad_request', 400);
    const token = newSessionToken();
    try { await server('sub_login_finish', { token_sha256: codeHash(code), session_sha256: sha256Hex(token), ...appDevice((body as { device?: unknown })?.device) }); }
    catch (e) { if (e instanceof Refusal) return fail('That code was used or has expired. Ask for a new one.', 'auth', 401); throw e; }
    return done({ token });
  }

  // everything below is for a signed-in company
  const token = sessionToken(req.headers.get('authorization'));
  if (!token) return fail('Sign in again to continue.', 'auth', 401);
  const session = sha256Hex(token);
  try {
    // every call is also limited per session, so one phone cannot flood a company's jobs
    if (!(await rateHit(`m:fleet:${route.path}`, await rateKeyOf(session), route.perMinute, '1 minute'))) return fail('Too many tries. Wait a minute and try again.', 'rate', 429);
    switch (key) {
      case 'POST /fleet/delete': await deleteCompany(session, str(obj(body).confirm, 20)); return done({});
      case 'POST /fleet/sign-out': await server('sub_logout', { session }); return done({});
      case 'GET /fleet/home': {
        const h = await db<{ fleet: { id: string; name: string; plan: string }; earnings: { this_month: number; last_month: number }; today: Record<string, unknown>[]; upcoming: Record<string, unknown>[] }>('home', session);
        return done({ fleet: h.fleet, this_month_cents: dollarsToCents(Number(h.earnings.this_month)), last_month_cents: dollarsToCents(Number(h.earnings.last_month)), today: h.today.map(jobRow), upcoming: h.upcoming.map(jobRow) });
      }
      case 'GET /fleet/jobs': {
        const status = new URL(req.url).searchParams.get('status') ?? '';
        if (status && !(FLEET_JOB_FILTERS as readonly string[]).includes(status)) return fail('Choose a status from the list.', 'bad_request', 400);
        const r = await db<{ jobs: Record<string, unknown>[] }>('jobs', session, { status });
        return done({ jobs: r.jobs.map(jobRow) });
      }
      case 'GET /fleet/jobs/:id': {
        const id = params.id ?? ''; if (!ID.test(id)) return fail('That job was not found.', 'not_found', 404);
        const j = await db<Record<string, unknown> | null>('job', session, { id }); if (!j) return fail('That job was not found.', 'not_found', 404);
        const photos = await withSignedUrls((j.photos as Array<{ id: string; photo_type: string; uploaded_at: string; key: string | null; url: string | null }>).map((p) => ({ ...p, storage_key: p.key })));
        const status = String(j.status); const next = FLEET_STATUS_FLOW[status] ?? null;
        const has = (k: string) => photos.some((p) => p.photo_type === k);
        const blocked = !next ? null : status === 'en_route' && !has('before') ? FLEET_COPY.beforeFirst : status === 'in_progress' && !has('after') ? FLEET_COPY.afterFirst : null;
        return done({ ...jobRow(j), notes: j.notes ?? null, access_notes: j.access_notes ?? null, address: j.address, next, blocked,
          photos: photos.map((p) => ({ id: p.id, photo_type: p.photo_type, uploaded_at: p.uploaded_at, url: p.url })), messages: j.messages, time_entries: j.time_entries });
      }
      case 'POST /fleet/jobs/:id/status': {
        const id = params.id ?? ''; const st = readStatus(body);
        if (!ID.test(id) || !st) return fail('Choose a status.', 'bad_request', 400);
        const g = readGps(body);
        const save = async () => ({ ok: true, ...(await db('status', session, { id, status: st, lat: g.lat, lng: g.lng })) });
        // a step that waited for its photos has a key: sent twice it is one step
        const once1 = uploadKey(req.headers);
        const { ok: _ok, ...r } = once1 ? await once(once1, ownerOf.crew(await uploadCompany({ session })), 'fleet-step', save) : await save(); void _ok;
        return done(r);
      }
      case 'POST /fleet/jobs/:id/message': {
        const id = params.id ?? ''; const message = readMessage(body);
        if (!ID.test(id) || !message) return fail('Write the message first.', 'bad_request', 400);
        return done(await db('message', session, { id, message }));
      }
      case 'POST /fleet/jobs/:id/photo': {
        const id = params.id ?? ''; const kind = readPhotoKind(body); const img = readImage(body);
        if (!ID.test(id) || !kind || !img) return fail('Add a photo and say if it is before or after.', 'bad_request', 400);
        if (!(await db('job', session, { id }))) return fail('That job is not assigned to your crew.', 'not_found', 404);
        const saved = await storePrivate(toFile(img, 'photo'), `job-photos/${kind}`);
        if (!saved.ok) return fail(saved.message, 'refused', 422);
        const p = await db<{ id: string; photo_type: string; uploaded_at: string; key: string }>('photo', session, { id, kind, key: saved.key });
        const [signed] = await withSignedUrls([{ ...p, storage_key: p.key }]);
        return done({ id: p.id, photo_type: p.photo_type, uploaded_at: p.uploaded_at, url: signed?.url ?? '' });
      }
      case 'POST /fleet/jobs/:id/photos': {
        const id = params.id ?? ''; const kind = readPhotoKind(body);
        if (!kind) return fail('Add a photo and say if it is before or after.', 'bad_request', 400);
        const company = await uploadCompany({ session }, id);
        return received(await receive({ headers: req.headers, owner: ownerOf.crew(company), place: 'fleet-photo', file: obj(body).file, rule: 'photo', prefix: `job-photos/${kind}`, about: id, perHour: 200,
          record: (k) => db('photo', session, { id, kind, key: k }) }));
      }
      case 'GET /fleet/earnings': {
        const r = await db<{ jobs: Array<EarningJob & { job_number: string | null; service_type: string }> }>('earnings', session);
        const t = earningTotals(r.jobs, isoDay().slice(0, 7));
        return done({ total_cents: dollarsToCents(t.total), this_month_cents: dollarsToCents(t.thisMonth),
          rows: r.jobs.map((j) => ({ job_number: j.job_number ?? 'Not set', service: j.service_type.replace(/_/g, ' '), date: j.scheduled_date, net_cents: j.fleet_payout_cad ? dollarsToCents(Number(j.fleet_payout_cad)) : null, status: j.status })) });
      }
      case 'GET /fleet/account': {
        const a = await db<Record<string, unknown>>('account', session);
        return done({ name: a.name, phone: a.phone ?? '', email: a.email, plan: a.plan, services: a.services, service_areas: a.service_areas, logo_url: (await signedUrl(a.logo_key as string | null)) ?? a.logo_url ?? null });
      }
      case 'GET /fleet/notices': return done({ choices: await server('crew_notices', { session }), copy: CREW_NOTICE_COPY });
      case 'POST /fleet/notices': return done({ choices: (await server<{ choices: unknown }>('crew_notices_save', { session, choices: choicesFromBody(body) })).choices, copy: CREW_NOTICE_COPY });
      case 'POST /fleet/account': {
        const a = readAccount(body); if (!a) return fail('Enter your business name.', 'bad_request', 400);
        const img = obj(body).logo_base64; let logo_key: string | null = null;
        if (img !== undefined && img !== null) {
          const b64 = readImage({ image_base64: img }); if (!b64) return fail('That logo is not a picture the app can use.', 'bad_request', 400);
          const saved = await storePrivate(toFile(b64, 'logo'), 'crew-logos'); if (!saved.ok) return fail(saved.message, 'refused', 422);
          logo_key = saved.key;
        }
        await db('account_save', session, { ...a, logo_key });
        return done({});
      }
      case 'POST /fleet/push': case 'POST /fleet/push/remove': case 'POST /fleet/push/test': {
        // a company's phones are the crew's phones: the same alert devices, found by the same session
        const name = route.path.endsWith('/remove') ? 'push_remove' : route.path.endsWith('/test') ? 'push_test' : 'push_register';
        if (name === 'push_register') { const r = readPush(body); if (!r.ok) return fail(r.message, 'bad_request', 400); return done(await server(name, { kind: 'crew', email: null, session, ...r.v })); }
        const t = typeof obj(body).token === 'string' ? str(obj(body).token, 4096) : null;
        return done(await server(name, { kind: 'crew', email: null, session, token: t }));
      }
    }
    return fail('Not found.', 'not_found', 404);
  } catch (e) {
    if (e instanceof Refusal) {
      const gone = /sign in again|cannot sign in/i.test(e.message);
      return fail(e.message, gone ? 'auth' : 'refused', gone ? 401 : 422);
    }
    return fail('Something went wrong. Try again.', 'refused', 500);
  }
}
export const mobileModule: MobileModule = { routes, handle };
