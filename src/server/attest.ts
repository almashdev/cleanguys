import 'server-only';
import { createHash, createHmac, createSign, randomBytes, timingSafeEqual, X509Certificate } from 'node:crypto';
import { parseFcmAccount, type FcmAccount } from '@almash/kit/push';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { APP_ID } from '@/features/mobile/app-links';

// Device attestation for the signed-out forms of the native app (REQ-094). A phone has no browser bot check, so before
// such a form it asks for a one-use challenge (GET /attest/challenge) and proves with the phone's own service that it is
// the real CleanGuys app from the store: Apple App Attest on iPhone (a fresh Secure Enclave key, attested by Apple, for
// each form) or Google Play Integrity on Android (a standard request, decoded by Google). What the phone signs is the
// challenge and the route, so one proof opens one form once. The route handler calls `attestGate` for every route
// marked `attest: true`, on top of the rate limits. Setting `app_attest_required` (0079, on by default) decides; while
// it is on, a missing, wrong or reused proof is refused (fail closed), and so is a production server without the keys
// (docs/apps/native-publish.md). A local or test run without keys lets the form through, as the site's Turnstile does.

export const ATTEST_REFUSED = 'This form needs a check that this phone runs the CleanGuys app from the App Store or Google Play, and the check did not pass. Update the app and try again, or call us.';
export const ATTEST_EXPIRED = 'That took too long. Send the form again.';
export const ATTEST_USED = 'That form was already sent. Send it again only if you want a second one.';
export const ATTEST_DOWN = 'The phone check is not available right now. Try again in a minute, or call us.';
const CHALLENGE_S = 300;

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest();
const mac = (body: string) => createHmac('sha256', env.sessionSecret()).update(`app-attest:${body}`).digest('base64url');

/** A one-use challenge, signed by the server, valid 5 minutes. Nothing is stored until it is used. */
export function newChallenge(nowS = Math.floor(Date.now() / 1000)): string {
  const body = Buffer.from(JSON.stringify({ n: randomBytes(16).toString('base64url'), e: nowS + CHALLENGE_S })).toString('base64url');
  return `${body}.${mac(body)}`;
}
export function openChallenge(v: unknown, nowS = Math.floor(Date.now() / 1000)): { nonce: string; expires: number } | null {
  if (typeof v !== 'string' || v.length > 300) return null;
  const [body, sig, extra] = v.split('.');
  if (!body || !sig || extra !== undefined) return null;
  const want = Buffer.from(mac(body)); const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const o = JSON.parse(Buffer.from(body, 'base64url').toString()) as { n?: unknown; e?: unknown };
    return typeof o.n === 'string' && typeof o.e === 'number' && o.e > nowS ? { nonce: o.n, expires: o.e } : null;
  } catch { return null; }
}

/** What the phone signs: the challenge and the route, so a proof for one form cannot open another. */
export const attestData = (challenge: string, method: string, path: string) => `${challenge}|${method} ${path}`;

export type Proof = { platform: 'ios'; challenge: string; keyId: string; attestation: string } | { platform: 'android'; challenge: string; token: string };
/** The `_attest` field of a form body, or null when it is missing or malformed. */
export function readProof(v: unknown): Proof | null {
  const o = obj(v);
  const challenge = typeof o.challenge === 'string' ? o.challenge : '';
  if (!challenge || challenge.length > 300) return null;
  if (o.platform === 'ios' && typeof o.key_id === 'string' && typeof o.attestation === 'string'
    && /^[A-Za-z0-9+/]{43}=$/.test(o.key_id) && o.attestation.length <= 30_000 && /^[A-Za-z0-9+/]+={0,2}$/.test(o.attestation)) {
    return { platform: 'ios', challenge, keyId: o.key_id, attestation: o.attestation };
  }
  if (o.platform === 'android' && typeof o.token === 'string' && o.token.length <= 12_000 && /^[A-Za-z0-9_.-]+$/.test(o.token)) {
    return { platform: 'android', challenge, token: o.token };
  }
  return null;
}

// ------------------------------------------------------------------ Apple App Attest
/** CBOR, as much as an App Attest object needs: numbers, bytes, text, arrays, maps, true, false and null. */
export function decodeCbor(b: Buffer): unknown {
  let i = 0;
  const size = (info: number): number => {
    if (info < 24) return info;
    if (info === 24) return b.readUInt8(i++);
    if (info === 25) { const v = b.readUInt16BE(i); i += 2; return v; }
    if (info === 26) { const v = b.readUInt32BE(i); i += 4; return v; }
    throw new Error('cbor');
  };
  const item = (depth: number): unknown => {
    if (depth > 8 || i >= b.length) throw new Error('cbor');
    const head = b[i++]!; const major = head >> 5; const info = head & 31;
    if (major === 7) { if (info === 20) return false; if (info === 21) return true; if (info === 22) return null; throw new Error('cbor'); }
    const n = size(info);
    if (major === 0) return n;
    if (major === 1) return -1 - n;
    if (major === 2 || major === 3) {
      if (i + n > b.length) throw new Error('cbor');
      const v = b.subarray(i, i + n); i += n;
      return major === 2 ? v : v.toString('utf8');
    }
    if (n > 64) throw new Error('cbor');
    if (major === 4) { const a: unknown[] = []; for (let k = 0; k < n; k++) a.push(item(depth + 1)); return a; }
    if (major === 5) { const m = new Map<unknown, unknown>(); for (let k = 0; k < n; k++) { const key = item(depth + 1); m.set(key, item(depth + 1)); } return m; }
    throw new Error('cbor');
  };
  const v = item(0);
  if (i !== b.length) throw new Error('cbor');
  return v;
}

/** The nonce Apple put in the credential certificate (extension 1.2.840.113635.100.8.2), or null. */
const NONCE_OID = Buffer.from('06092a864886f763640802', 'hex');
const NONCE_HEAD = Buffer.from('3024a1220420', 'hex');
function certNonce(der: Buffer): Buffer | null {
  let at = der.indexOf(NONCE_OID); if (at < 0) return null;
  at += NONCE_OID.length;
  if (der[at] === 0x01) at += 3;
  if (der[at] !== 0x04 || der[at + 1] !== 0x26) return null;
  const inner = der.subarray(at + 2, at + 2 + 0x26);
  return inner.length === 38 && inner.subarray(0, 6).equals(NONCE_HEAD) ? inner.subarray(6) : null;
}
const AAGUID_PROD = Buffer.concat([Buffer.from('appattest'), Buffer.alloc(7)]);
const AAGUID_DEV = Buffer.from('appattestdevelop');

export interface AppleKeys { teamId: string; root: X509Certificate; production: boolean }
/** Apple's steps for an attestation object (developer.apple.com, "Validating apps that connect to your server"):
 *  the chain to Apple's App Attest root, the nonce over authData and our data, the key id, the app id, a zero counter,
 *  the production environment and the credential id. Any doubt answers false. */
export function verifyAppleAttestation(p: { keyId: string; attestation: string }, data: string, k: AppleKeys, now = new Date()): boolean {
  try {
    const att = decodeCbor(Buffer.from(p.attestation, 'base64'));
    if (!(att instanceof Map) || att.get('fmt') !== 'apple-appattest') return false;
    const st = att.get('attStmt'); const authData = att.get('authData');
    if (!(st instanceof Map) || !Buffer.isBuffer(authData) || authData.length < 55) return false;
    const x5c = st.get('x5c');
    if (!Array.isArray(x5c) || x5c.length < 2 || !x5c.every((c) => Buffer.isBuffer(c))) return false;
    const leaf = new X509Certificate(x5c[0] as Buffer); const mid = new X509Certificate(x5c[1] as Buffer);
    if (!leaf.checkIssued(mid) || !leaf.verify(mid.publicKey) || !mid.checkIssued(k.root) || !mid.verify(k.root.publicKey)) return false;
    if ([leaf, mid].some((c) => now < new Date(c.validFrom) || now > new Date(c.validTo))) return false;
    const nonce = sha(Buffer.concat([authData, sha(data)]));
    if (!certNonce(leaf.raw)?.equals(nonce)) return false;
    const jwk = leaf.publicKey.export({ format: 'jwk' }) as { x?: string; y?: string; crv?: string };
    if (jwk.crv !== 'P-256' || !jwk.x || !jwk.y) return false;
    const keyId = Buffer.from(p.keyId, 'base64');
    if (keyId.length !== 32 || !sha(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')])).equals(keyId)) return false;
    if (!authData.subarray(0, 32).equals(sha(`${k.teamId}.${APP_ID}`))) return false;
    if (authData.readUInt32BE(33) !== 0) return false;
    const aaguid = authData.subarray(37, 53);
    if (!aaguid.equals(AAGUID_PROD) && (k.production || !aaguid.equals(AAGUID_DEV))) return false;
    const n = authData.readUInt16BE(53);
    return authData.subarray(55, 55 + n).equals(keyId);
  } catch { return false; }
}

// ------------------------------------------------------------------ Google Play Integrity (standard request)
/** The verdict Google decoded: our package, our data, fresh, the app as Play installed it, on a device that passes. */
export function playVerdictOk(decoded: unknown, data: string, nowMs = Date.now()): boolean {
  const t = obj(obj(decoded).tokenPayloadExternal);
  const rd = obj(t.requestDetails); const ai = obj(t.appIntegrity); const di = obj(t.deviceIntegrity);
  const at = Number(rd.timestampMillis);
  const verdicts = Array.isArray(di.deviceRecognitionVerdict) ? di.deviceRecognitionVerdict : [];
  return rd.requestPackageName === APP_ID && rd.requestHash === data && Number.isFinite(at) && Math.abs(nowMs - at) <= CHALLENGE_S * 1000
    && ai.appRecognitionVerdict === 'PLAY_RECOGNIZED' && ai.packageName === APP_ID && verdicts.includes('MEETS_DEVICE_INTEGRITY');
}

let cached: { email: string; token: string; until: number } | null = null;
/** A one-hour Google access token for the Play Integrity API (JWT bearer, RFC 7523), reused while it lasts. */
async function googleToken(acc: FcmAccount, f: typeof fetch): Promise<string> {
  const now = Date.now();
  if (cached && cached.email === acc.client_email && cached.until > now + 60_000) return cached.token;
  const iat = Math.floor(now / 1000);
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = enc({ alg: 'RS256', typ: 'JWT' });
  const claims = enc({ iss: acc.client_email, scope: 'https://www.googleapis.com/auth/playintegrity', aud: acc.token_uri, iat, exp: iat + 3600 });
  const sig = createSign('RSA-SHA256').update(`${head}.${claims}`).sign(acc.private_key).toString('base64url');
  const r = await f(acc.token_uri, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${head}.${claims}.${sig}`, signal: AbortSignal.timeout(10_000) });
  const j = (await r.json().catch(() => null)) as { access_token?: string; expires_in?: number } | null;
  if (!r.ok || !j?.access_token) throw new Error(`google sign-in refused (${r.status})`);
  cached = { email: acc.client_email, token: j.access_token, until: now + Math.min(j.expires_in ?? 3600, 3600) * 1000 };
  return j.access_token;
}
async function decodePlayToken(token: string, acc: FcmAccount, f: typeof fetch): Promise<unknown> {
  const r = await f(`https://playintegrity.googleapis.com/v1/${APP_ID}:decodeIntegrityToken`, {
    method: 'POST', headers: { authorization: `Bearer ${await googleToken(acc, f)}`, 'content-type': 'application/json' },
    body: JSON.stringify({ integrity_token: token }), signal: AbortSignal.timeout(10_000)
  });
  if (r.status === 400) return null;
  if (!r.ok) throw new Error(`play integrity answered ${r.status}`);
  return r.json();
}

// ------------------------------------------------------------------ the gate
/** One check per platform; null when that platform's keys are not set. A check that cannot reach its service throws. */
export interface Verifier { ios: ((p: Extract<Proof, { platform: 'ios' }>, data: string) => Promise<boolean>) | null; android: ((p: Extract<Proof, { platform: 'android' }>, data: string) => Promise<boolean>) | null }
export interface AttestDeps { required(): Promise<boolean>; verifier: Verifier; remember(jti: string, expires: Date): Promise<boolean>; production: boolean }

/** The live checks from the server env (names in docs/apps/native-publish.md). */
export function liveVerifier(e: Record<string, string | undefined> = process.env, f: typeof fetch = fetch): Verifier {
  let root: X509Certificate | null = null;
  try { root = e.APPLE_APP_ATTEST_ROOT_CA ? new X509Certificate(e.APPLE_APP_ATTEST_ROOT_CA.replace(/\\n/g, '\n')) : null; } catch { root = null; }
  const teamId = e.APPLE_TEAM_ID ?? '';
  const acc = parseFcmAccount(e.PLAY_INTEGRITY_SERVICE_ACCOUNT);
  const production = (e.APP_ENV ?? 'development') === 'production';
  return {
    ios: root && /^[A-Z0-9]{10}$/.test(teamId) ? async (p, data) => verifyAppleAttestation(p, data, { teamId, root: root!, production }) : null,
    android: acc ? async (p, data) => playVerdictOk(await decodePlayToken(p.token, acc, f), data) : null
  };
}
/** The test double: proofs whose attestation or token is "pass" pass, anything else fails. */
export const fakeVerifier: Verifier = { ios: async (p) => p.attestation === 'cGFzcw==', android: async (p) => p.token === 'pass' };

const liveDeps = (): AttestDeps => ({
  required: async () => (await server<{ required: boolean }>('app_attest_policy', {}).catch(() => ({ required: true }))).required !== false,
  verifier: liveVerifier(),
  remember: async (jti, expires) => (await server<{ fresh: boolean }>('sso_jti_remember', { jti, expires: expires.toISOString() })).fresh,
  production: env.appEnv === 'production'
});

/** Null when the form may go on, else the words to show. The proof is the body's `_attest` field. */
export async function attestGate(route: { method: string; path: string }, body: unknown, deps: AttestDeps = liveDeps()): Promise<string | null> {
  if (!(await deps.required())) return null;
  const v = deps.verifier;
  if (!v.ios && !v.android && !deps.production) return null;
  const p = readProof(obj(body)._attest);
  if (!p) return ATTEST_REFUSED;
  const c = openChallenge(p.challenge);
  if (!c) return ATTEST_EXPIRED;
  const data = attestData(p.challenge, route.method, route.path);
  let ok: boolean;
  try { ok = p.platform === 'ios' ? (v.ios ? await v.ios(p, data) : false) : (v.android ? await v.android(p, data) : false); }
  catch { return ATTEST_DOWN; }
  if (!ok) return ATTEST_REFUSED;
  if (!(await deps.remember(`attest:${c.nonce}`, new Date(c.expires * 1000)))) return ATTEST_USED;
  return null;
}
