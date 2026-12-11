import 'server-only';
import { createHmac } from 'node:crypto';
import { checkRequest, makeChallenge, register, type Config, type KeyStore, type Proof } from '@almash/kit/attest';
import { pgKeyStore } from '@almash/kit/attest/pg';
import { parseFcmAccount } from '@almash/kit/push';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { APP_ID } from '@/features/mobile/app-links';

// Device attestation for the signed-out forms of the native app (REQ-094), on the kit's checks (@almash/kit/attest).
// A phone has no browser bot check, so before such a form it proves with the phone's own service that it is the real
// CleanGuys app from the store: Apple App Attest on iPhone (a key registered once per install, then an assertion per
// form) or Google Play Integrity on Android. The proof covers a one-use challenge and the exact body, and travels in the
// `x-attest` header. The route handler calls `attestGate` for every route marked `attest: true`, on top of the rate limits.
// Settings (0079, 0080): `app_attest_required` turns the check off entirely; `app_attest_mode` is `log` (the default:
// a failure is recorded in app.app_attest_failure and the form goes on) or `enforce` (a failure is refused). Any doubt
// reading them means enforce (fail closed). A local or test run without keys lets the form through, as Turnstile does.

export const ATTEST_REFUSED = 'This form needs a check that this phone runs the CleanGuys app from the App Store or Google Play, and the check did not pass. Update the app and try again, or call us.';
export const ATTEST_EXPIRED = 'That took too long, or it was already sent. Send the form again.';
export const ATTEST_DOWN = 'The phone check is not available right now. Try again in a minute, or call us.';

export type Mode = 'off' | 'log' | 'enforce';
/** The kit's config and which platforms have their keys on this server. */
export interface Setup { config: Config; ios: boolean; android: boolean }

/** The challenge secret: derived from the session secret, so no other env value is needed. */
const secret = () => createHmac('sha256', env.sessionSecret()).update('app-attest-challenge').digest('base64url');

/** The kit's key table and seen-challenge table (sql/attest.sql.tmpl, migration 0080), through public.server. */
export const dbStore: KeyStore = pgKeyStore(<T,>(fn: string, args: Record<string, unknown>) => server<T>(fn as 'attest_key_get' | 'attest_key_put' | 'attest_key_bump' | 'attest_seen', args));

/** Play's certificate digests are base64url; the env value is the colon hex fingerprint list of the app links file. */
export const certDigests = (v: string | undefined) => (v ?? '').split(',').map((x) => x.trim().replace(/:/g, '')).filter((x) => /^[0-9a-fA-F]{64}$/.test(x)).map((x) => Buffer.from(x, 'hex').toString('base64url'));

/** The kit config from the server env (names in docs/apps/native-publish.md). */
export function attestSetup(e: Record<string, string | undefined> = process.env, store: KeyStore = dbStore): Setup {
  const teamId = /^[A-Z0-9]{10}$/.test(e.APPLE_TEAM_ID ?? '') ? e.APPLE_TEAM_ID! : '';
  const root = (e.APPLE_APP_ATTEST_ROOT_CA ?? '').replace(/\\n/g, '\n').trim();
  const acc = parseFcmAccount(e.PLAY_INTEGRITY_SERVICE_ACCOUNT);
  const config: Config = {
    secret: secret(), iosAppId: `${teamId}.${APP_ID}`, appleRootPem: root, allowDevelopment: (e.APP_ENV ?? 'development') !== 'production',
    androidPackage: APP_ID, androidCerts: certDigests(e.ANDROID_CERT_SHA256), serviceAccount: acc ? { client_email: acc.client_email, private_key: acc.private_key } : undefined, store
  };
  return { config, ios: Boolean(teamId && root.includes('BEGIN CERTIFICATE')), android: Boolean(acc) };
}

/** GET /attest/challenge?purpose=form|register: a signed one-use challenge, and the Play project number for Android. */
export function newChallenge(purpose: string | null): { challenge: string; project: string | null } {
  return { challenge: makeChallenge(secret(), purpose === 'register' ? 'register' : 'form'), project: env.playProjectNumber };
}

/** The `x-attest` header as a proof, or null when it is missing or malformed. */
export function readProof(header: string | null): Proof | null {
  if (!header || header.length > 16_000) return null;
  let o: Record<string, unknown>;
  try { o = JSON.parse(header) as Record<string, unknown>; } catch { return null; }
  if (!o || typeof o !== 'object' || typeof o.challenge !== 'string' || o.challenge.length > 200) return null;
  if (o.platform === 'ios' && typeof o.keyId === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(o.keyId) && typeof o.assertion === 'string' && o.assertion.length <= 4000 && /^[A-Za-z0-9+/]+={0,2}$/.test(o.assertion)) {
    return { platform: 'ios', keyId: o.keyId, assertion: o.assertion, challenge: o.challenge };
  }
  if (o.platform === 'android' && typeof o.token === 'string' && o.token.length <= 12_000 && /^[A-Za-z0-9_.-]+$/.test(o.token)) {
    return { platform: 'android', token: o.token, challenge: o.challenge };
  }
  return null;
}

export interface AttestDeps {
  mode(): Promise<Mode>;
  setup(): Setup;
  production: boolean;
  check: typeof checkRequest;
  /** Records a failure (log and enforce alike), by route, platform and the kit's code: no person, no body. */
  log(route: string, platform: string, code: string): Promise<void>;
}
const liveDeps = (): AttestDeps => ({
  mode: async () => {
    const p = await server<{ required?: boolean; mode?: string }>('app_attest_policy', {}).catch(() => null);
    if (!p) return 'enforce';
    if (p.required === false) return 'off';
    return p.mode === 'log' ? 'log' : 'enforce';
  },
  setup: () => attestSetup(),
  production: env.appEnv === 'production',
  check: checkRequest,
  log: async (route, platform, code) => { await server('app_attest_log', { route, platform, code }); }
});

/** Null when the form may go on, else the words to show. `raw` is the exact body text, `header` the `x-attest` value. */
export async function attestGate(route: { path: string }, raw: string, header: string | null, deps: AttestDeps = liveDeps()): Promise<string | null> {
  const mode = await deps.mode();
  if (mode === 'off') return null;
  const s = deps.setup();
  if (!s.ios && !s.android && !deps.production) return null;
  const p = readProof(header);
  let code: string | null;
  if (!p) code = 'missing';
  else if (!(p.platform === 'ios' ? s.ios : s.android)) code = 'not_set_up';
  else {
    try { const r = await deps.check(s.config, p, raw); code = r.ok ? null : r.code; }
    catch { code = 'down'; }
  }
  if (code === null) return null;
  await deps.log(route.path, p?.platform ?? 'none', code).catch(() => undefined);
  if (mode === 'log') return null;
  return code === 'challenge' ? ATTEST_EXPIRED : code === 'down' ? ATTEST_DOWN : ATTEST_REFUSED;
}

/** POST /attest/register: an iPhone's App Attest key, once per install (the kit checks Apple's chain). */
export async function registerKey(body: unknown, setup: Setup = attestSetup()): Promise<{ ok: true } | { ok: false; code: string }> {
  const o = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  if (!setup.ios) return { ok: false, code: 'not_set_up' };
  if (typeof o.keyId !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(o.keyId) || typeof o.challenge !== 'string' || o.challenge.length > 200
    || typeof o.attestation !== 'string' || o.attestation.length > 30_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(o.attestation)) return { ok: false, code: 'bad_request' };
  return register(setup.config, { keyId: o.keyId, attestation: o.attestation, challenge: o.challenge });
}
