import { X509Certificate } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/env', () => ({ env: { sessionSecret: () => 's'.repeat(40), appEnv: 'test' } }));
vi.mock('@/lib/db', () => ({ server: vi.fn() }));

import { ATTEST_DOWN, ATTEST_EXPIRED, ATTEST_REFUSED, ATTEST_USED, attestData, attestGate, decodeCbor, fakeVerifier, liveVerifier, newChallenge, openChallenge, playVerdictOk, readProof, verifyAppleAttestation, type AttestDeps } from './attest';

// A test chain made with openssl for this file (a test root, an intermediate and a credential certificate carrying the
// App Attest nonce extension), Team ID ABCDE12345, app ca.cleanguys.app, production environment, counter 0.
const ROOT = new X509Certificate(Buffer.from('MIIBxDCCAUugAwIBAgIBATAKBggqhkjOPQQDAzAbMRkwFwYDVQQDDBBUZXN0IEF0dGVzdCBSb290MB4XDTI2MTIxMTA3MjgyNFoXDTM2MTIwODA3MjgyNFowGzEZMBcGA1UEAwwQVGVzdCBBdHRlc3' +
  'QgUm9vdDB2MBAGByqGSM49AgEGBSuBBAAiA2IABGZ8rHsUKmY9KhBU7J7kLeT+P/Zu45p0ln4LTYa9ZHGOek91P0S3G+q/uCowLD4sEtCrJyCuXy8X/kJEARhaCQuBO5fC+sR1/wNeW/vQzkBGBbQQ' +
  'afkkwbPxFF97YrJEOKNjMGEwHQYDVR0OBBYEFAAjSRfi7mpm6yuiP6CxHhcthk+BMB8GA1UdIwQYMBaAFAAjSRfi7mpm6yuiP6CxHhcthk+BMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0PAQH/BAQDAg' +
  'EGMAoGCCqGSM49BAMDA2cAMGQCMEqFB/lY4fh7RdHeTrYZ2yylehNhTe/8voZbcD4JG2kroCxSgOQY4B7Cf5qL9cNYWwIwOnFMosp8vb0qa8SdjbNe2qNyOQDHOKESUaro9nDyeBYGVRhBIlAR7M98' +
  'mQxER944', 'base64'));
const ATT = 'o2NmbXRvYXBwbGUtYXBwYXR0ZXN0Z2F0dFN0bXSiY3g1Y4JZAe8wggHrMIIBcqADAgECAgEDMAoGCCqGSM49BAMCMBsxGTAXBgNVBAMMEFRlc3QgQXR0ZXN0IENBIDEwHhcNMjYxMjExMDcyODM0Wh' +
  'cNMzUwMjI3MDcyODM0WjBLMUkwRwYDVQQDDEA4M2E1MDVmMDAwZWFlNmQ1MmE4OTY4YjZiNTRiNGIwMjJhZDFmYmYwOGIxZDE0YjAwYmQ0MzAyZTE3NjI1YTg2MFkwEwYHKoZIzj0CAQYIKoZIzj0D' +
  'AQcDQgAErDcwhySRqPuX4hlgGFI0B2oGZL8h9yEP92Atf//8INbCzPyX/aeBvvAd7PHq5+x6+geAPvpqRZm6o5Bf/7DF1KN3MHUwMwYJKoZIhvdjZAgCBCYwJKEiBCBLPaVfX6EZnHKTDZlNekA9jx' +
  '5aad5SIcXQIoetBCfRRzAdBgNVHQ4EFgQU6Q2iJ+k5oOuy3sAd2myhwFGUA/IwHwYDVR0jBBgwFoAUAEXKoCPySstIUhti6SeyyE7IHN8wCgYIKoZIzj0EAwIDZwAwZAIwa+OOiqxZ1Y1vJaWChfY8' +
  'URs8BSuAnXQE80a2YwRHuWrDm4livNr5kBj5kaPB2GMjAjANBlgp9j+Iq1sEvQan78aUvgmD4Yzx+qLJHRKehENzAj4kYyn4Hw/7UjEeQ/k33LNZAcwwggHIMIIBTqADAgECAgECMAoGCCqGSM49BA' +
  'MDMBsxGTAXBgNVBAMMEFRlc3QgQXR0ZXN0IFJvb3QwHhcNMjYxMjExMDcyODI0WhcNMzYxMjA4MDcyODI0WjAbMRkwFwYDVQQDDBBUZXN0IEF0dGVzdCBDQSAxMHYwEAYHKoZIzj0CAQYFK4EEACID' +
  'YgAEhWKedXjOqdRmaIjMeULTSSlIk32wmmVp2uvfVlabnE6rDSkrUIP+G07M1SL9w1NejtoZQEO9F961VFFN2YoufwblBkStJ0efrak7jJYlD5XiEyP5bfYPa+Tt5N5JIP0eo2YwZDASBgNVHRMBAf' +
  '8ECDAGAQH/AgEAMA4GA1UdDwEB/wQEAwIBBjAdBgNVHQ4EFgQUAEXKoCPySstIUhti6SeyyE7IHN8wHwYDVR0jBBgwFoAUACNJF+LuambrK6I/oLEeFy2GT4EwCgYIKoZIzj0EAwMDaAAwZQIxAMK5' +
  'HASqVmj5WSXXtckTWE5UtHqLfYZJxvTVH5OSn6yW9fZqfJoORfIuEieZSQM7NgIwYbPG/2C/20VB/mBMf9OfQUPBe2Ly0K5SFK7/1LO1B1RQxX9TebxuYnjzy91mKndgZ3JlY2VpcHRNcmVjZWlwdC' +
  '1ieXRlc2hhdXRoRGF0YVikSx+3SwgRxOH3jejMZi7WdURII0hWYi0T6vsDRFYCGFBAAAAAAGFwcGF0dGVzdAAAAAAAAAAAIIOlBfAA6ubVKolotrVLSwIq0fvwix0UsAvUMC4XYlqGpQECAyYgASFY' +
  'IAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIlggAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
const KEY = 'g6UF8ADq5tUqiWi2tUtLAirR+/CLHRSwC9QwLhdiWoY=';
const DATA = 'challenge-abc.mac|POST /public/quote';
const NOW = new Date('2027-06-01T12:00:00Z');
const apple = { teamId: 'ABCDE12345', root: ROOT, production: true };

describe('Apple App Attest', () => {
  it('accepts a good attestation over our data', () => {
    expect(verifyAppleAttestation({ keyId: KEY, attestation: ATT }, DATA, apple, NOW)).toBe(true);
  });
  it('accepts a development key only outside production', () => {
    expect(verifyAppleAttestation({ keyId: KEY, attestation: ATT }, DATA, { ...apple, production: false }, NOW)).toBe(true);
  });
  it('refuses other data, another app, another key, junk and a time outside the certificates', () => {
    expect(verifyAppleAttestation({ keyId: KEY, attestation: ATT }, `${DATA}x`, apple, NOW)).toBe(false);
    expect(verifyAppleAttestation({ keyId: KEY, attestation: ATT }, DATA, { ...apple, teamId: 'ZZZZZ99999' }, NOW)).toBe(false);
    expect(verifyAppleAttestation({ keyId: Buffer.alloc(32, 1).toString('base64'), attestation: ATT }, DATA, apple, NOW)).toBe(false);
    expect(verifyAppleAttestation({ keyId: KEY, attestation: ATT }, DATA, apple, new Date('2020-01-01'))).toBe(false);
    expect(verifyAppleAttestation({ keyId: KEY, attestation: 'AAAA' }, DATA, apple, NOW)).toBe(false);
  });
  it('refuses a chain that does not end at the configured root', () => {
    const att = decodeCbor(Buffer.from(ATT, 'base64')) as Map<string, Map<string, Buffer[]>>;
    const mid = new X509Certificate(att.get('attStmt')!.get('x5c')![1]!);
    expect(verifyAppleAttestation({ keyId: KEY, attestation: ATT }, DATA, { ...apple, root: mid }, NOW)).toBe(false);
  });
});

describe('CBOR', () => {
  it('reads maps, arrays, text and bytes, and refuses junk or extra bytes', () => {
    const m = decodeCbor(Buffer.from('a26161820102616243010203', 'hex')) as Map<string, unknown>;
    expect(m.get('a')).toEqual([1, 2]);
    expect((m.get('b') as Buffer).toString('hex')).toBe('010203');
    expect(() => decodeCbor(Buffer.from('a2616101', 'hex'))).toThrow();
    expect(() => decodeCbor(Buffer.from('0101', 'hex'))).toThrow();
  });
});

describe('Play Integrity verdict', () => {
  const ok = { tokenPayloadExternal: {
    requestDetails: { requestPackageName: 'ca.cleanguys.app', requestHash: 'd', timestampMillis: String(NOW.getTime()) },
    appIntegrity: { appRecognitionVerdict: 'PLAY_RECOGNIZED', packageName: 'ca.cleanguys.app' },
    deviceIntegrity: { deviceRecognitionVerdict: ['MEETS_DEVICE_INTEGRITY'] } } };
  const change = (path: string[], v: unknown) => { const c = structuredClone(ok) as Record<string, any>; let o = c.tokenPayloadExternal; for (const k of path.slice(0, -1)) o = o[k]; o[path.at(-1)!] = v; return c; };
  it('passes only our app, our data, fresh, from Play, on a device that passes', () => {
    expect(playVerdictOk(ok, 'd', NOW.getTime())).toBe(true);
    expect(playVerdictOk(ok, 'other', NOW.getTime())).toBe(false);
    expect(playVerdictOk(ok, 'd', NOW.getTime() + 10 * 60_000)).toBe(false);
    expect(playVerdictOk(change(['appIntegrity', 'appRecognitionVerdict'], 'UNRECOGNIZED_VERSION'), 'd', NOW.getTime())).toBe(false);
    expect(playVerdictOk(change(['requestDetails', 'requestPackageName'], 'com.other'), 'd', NOW.getTime())).toBe(false);
    expect(playVerdictOk(change(['deviceIntegrity', 'deviceRecognitionVerdict'], []), 'd', NOW.getTime())).toBe(false);
    expect(playVerdictOk(null, 'd', NOW.getTime())).toBe(false);
  });
});

describe('the challenge and the proof', () => {
  it('opens only an untouched, unexpired challenge', () => {
    const c = newChallenge();
    expect(openChallenge(c)?.nonce).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(openChallenge(`${c}x`)).toBeNull();
    expect(openChallenge(newChallenge(Math.floor(Date.now() / 1000) - 301))).toBeNull();
    expect(openChallenge(42)).toBeNull();
  });
  it('reads a proof strictly', () => {
    expect(readProof({ platform: 'ios', challenge: 'c', key_id: KEY, attestation: 'cGFzcw==' })).toMatchObject({ platform: 'ios', keyId: KEY });
    expect(readProof({ platform: 'android', challenge: 'c', token: 'a.b-c_d' })).toMatchObject({ platform: 'android' });
    expect(readProof({ platform: 'ios', challenge: 'c', key_id: 'short', attestation: 'x' })).toBeNull();
    expect(readProof({ platform: 'web', challenge: 'c', token: 'x' })).toBeNull();
    expect(readProof(null)).toBeNull();
  });
  it('signs the challenge with the route', () => { expect(attestData('c', 'POST', '/public/quote')).toBe('c|POST /public/quote'); });
  it('has no live check without its keys', () => {
    expect(liveVerifier({})).toEqual({ ios: null, android: null });
    expect(liveVerifier({ APPLE_TEAM_ID: 'ABCDE12345', APPLE_APP_ATTEST_ROOT_CA: 'not a certificate' }).ios).toBeNull();
    expect(liveVerifier({ APPLE_TEAM_ID: 'ABCDE12345', APPLE_APP_ATTEST_ROOT_CA: ROOT.toString() }).ios).not.toBeNull();
  });
});

describe('the gate', () => {
  const route = { method: 'POST', path: '/public/quote' };
  const used = new Set<string>();
  const deps = (o: Partial<AttestDeps> = {}): AttestDeps => ({ required: async () => true, verifier: fakeVerifier, production: true,
    remember: async (j) => (used.has(j) ? false : (used.add(j), true)), ...o });
  const proof = (o: Record<string, unknown> = {}) => ({ _attest: { platform: 'android', challenge: newChallenge(), token: 'pass', ...o } });
  beforeEach(() => used.clear());
  it('lets a form through when the Admin turned the check off', async () => { expect(await attestGate(route, {}, deps({ required: async () => false }))).toBeNull(); });
  it('lets a form through on a local run with no keys, and refuses it in production with no keys', async () => {
    expect(await attestGate(route, {}, deps({ verifier: { ios: null, android: null }, production: false }))).toBeNull();
    expect(await attestGate(route, {}, deps({ verifier: { ios: null, android: null } }))).toBe(ATTEST_REFUSED);
    expect(await attestGate(route, proof(), deps({ verifier: { ios: fakeVerifier.ios, android: null } }))).toBe(ATTEST_REFUSED);
  });
  it('refuses a missing, failed or expired proof', async () => {
    expect(await attestGate(route, { name: 'Ana' }, deps())).toBe(ATTEST_REFUSED);
    expect(await attestGate(route, proof({ token: 'fail' }), deps())).toBe(ATTEST_REFUSED);
    expect(await attestGate(route, proof({ challenge: newChallenge(Math.floor(Date.now() / 1000) - 400) }), deps())).toBe(ATTEST_EXPIRED);
    expect(await attestGate(route, proof({ challenge: 'forged.challenge' }), deps())).toBe(ATTEST_EXPIRED);
  });
  it('passes a good proof once, then refuses the same proof', async () => {
    const body = proof();
    expect(await attestGate(route, body, deps())).toBeNull();
    expect(await attestGate(route, body, deps())).toBe(ATTEST_USED);
    expect(await attestGate(route, { _attest: { platform: 'ios', challenge: newChallenge(), key_id: KEY, attestation: 'cGFzcw==' } }, deps())).toBeNull();
  });
  it('binds the proof to the route it was made for', async () => {
    const seen: string[] = [];
    const v = { ios: null, android: async (_p: unknown, data: string) => { seen.push(data); return true; } };
    const body = proof();
    await attestGate({ method: 'POST', path: '/public/contact' }, body, deps({ verifier: v }));
    expect(seen[0]).toBe(`${(body._attest as { challenge: string }).challenge}|POST /public/contact`);
  });
  it('fails closed when the provider does not answer', async () => {
    expect(await attestGate(route, proof(), deps({ verifier: { ios: null, android: async () => { throw new Error('down'); } } }))).toBe(ATTEST_DOWN);
  });
});
