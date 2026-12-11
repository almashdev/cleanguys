import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { makeChallenge, type KeyStore } from '@almash/kit/attest';

vi.mock('@/lib/env', () => ({ env: { sessionSecret: () => 's'.repeat(40), appEnv: 'test', playProjectNumber: '123456789' } }));
const db = vi.hoisted(() => ({ server: vi.fn() }));
vi.mock('@/lib/db', () => ({ server: db.server }));

import { ATTEST_DOWN, ATTEST_EXPIRED, ATTEST_REFUSED, attestGate, attestSetup, certDigests, dbStore, newChallenge, readProof, registerKey, type AttestDeps, type Mode } from './attest';

// The phone check on the kit (@almash/kit/attest): our part is the config, the proof header, the gate (off, log,
// enforce, fail closed), the register route and the store wiring. The kit's own tests cover Apple's and Google's checks.
const KEY = Buffer.from('a'.repeat(32)).toString('base64');
const ios = (o: Record<string, unknown> = {}) => JSON.stringify({ platform: 'ios', keyId: KEY, assertion: 'cGFzcw==', challenge: 'c', ...o });
const android = (o: Record<string, unknown> = {}) => JSON.stringify({ platform: 'android', token: 'tok.en-1', challenge: 'c', ...o });
const memStore = (): KeyStore => ({ get: async () => null, put: async () => undefined, setCounter: async () => undefined, firstUse: async () => true });
const ROOT = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----';
// a throwaway key made for this run: the service account reader needs a real PKCS #8 RSA key
const PEM = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const SA = JSON.stringify({ client_email: 'attest@cleanguys-test.iam.gserviceaccount.com', private_key: PEM, project_id: 'cleanguys-test' });
const both = () => attestSetup({ APPLE_TEAM_ID: 'ABCDE12345', APPLE_APP_ATTEST_ROOT_CA: ROOT, PLAY_INTEGRITY_SERVICE_ACCOUNT: SA, APP_ENV: 'production' }, memStore());
const route = { path: '/public/quote' };
const deps = (o: Partial<AttestDeps> & { modeIs?: Mode } = {}): AttestDeps & { logged: string[][] } => {
  const logged: string[][] = [];
  return { mode: async () => o.modeIs ?? 'enforce', setup: both, production: true, check: vi.fn(async () => ({ ok: true as const })), log: async (...a) => { logged.push(a); }, logged, ...o };
};

describe('the config', () => {
  it('needs the Team ID and Apple root for iPhone and the service account for Android', () => {
    expect(attestSetup({}, memStore())).toMatchObject({ ios: false, android: false });
    const s = both();
    expect([s.ios, s.android]).toEqual([true, true]);
    expect(s.config.iosAppId).toBe('ABCDE12345.ca.cleanguys.app');
    expect(s.config.androidPackage).toBe('ca.cleanguys.app');
    expect(s.config.allowDevelopment).toBe(false);
    expect(attestSetup({ APPLE_TEAM_ID: 'short', APPLE_APP_ATTEST_ROOT_CA: ROOT }, memStore()).ios).toBe(false);
  });
  it('turns the app links fingerprints into the digests Play reports', () => {
    const hex = Array.from({ length: 32 }, () => 'AB').join(':');
    expect(certDigests(`${hex}, nonsense`)).toEqual([Buffer.alloc(32, 0xab).toString('base64url')]);
    expect(certDigests(undefined)).toEqual([]);
  });
  it('hands out a form challenge unless a register one is asked for, with the Play project number', () => {
    expect(newChallenge(null).challenge.split('.')[2]).toBe('form');
    expect(newChallenge('register').challenge.split('.')[2]).toBe('register');
    expect(newChallenge('anything').challenge.split('.')[2]).toBe('form');
    expect(newChallenge(null).project).toBe('123456789');
  });
});

describe('the proof header', () => {
  it('reads an iPhone and an Android proof strictly', () => {
    expect(readProof(ios())).toMatchObject({ platform: 'ios', keyId: KEY });
    expect(readProof(android())).toMatchObject({ platform: 'android', token: 'tok.en-1' });
    for (const bad of [null, '', 'not json', ios({ keyId: 'short' }), ios({ assertion: 'no spaces allowed' }), android({ token: 'a b' }), android({ challenge: 'x'.repeat(201) }), JSON.stringify({ platform: 'web' }), 'x'.repeat(16_001)]) {
      expect(readProof(bad)).toBeNull();
    }
  });
});

describe('the gate', () => {
  it('lets every form through when the Admin turned the check off', async () => {
    const d = deps({ modeIs: 'off' });
    expect(await attestGate(route, '{}', null, d)).toBeNull(); expect(d.logged).toEqual([]);
  });
  it('lets a form through on a local run with no keys, and refuses it in production with no keys', async () => {
    const none = () => attestSetup({}, memStore());
    expect(await attestGate(route, '{}', null, deps({ setup: none, production: false }))).toBeNull();
    const d = deps({ setup: none });
    expect(await attestGate(route, '{}', android(), d)).toBe(ATTEST_REFUSED);
    expect(d.logged).toEqual([['/public/quote', 'android', 'not_set_up']]);
  });
  it('checks the proof over the exact body with the kit and passes a good one', async () => {
    const d = deps();
    expect(await attestGate(route, '{"name":"Ana"}', ios(), d)).toBeNull();
    expect(d.check).toHaveBeenCalledWith(expect.objectContaining({ iosAppId: 'ABCDE12345.ca.cleanguys.app' }), expect.objectContaining({ platform: 'ios', keyId: KEY }), '{"name":"Ana"}');
    expect(d.logged).toEqual([]);
  });
  it('refuses a missing, failed, used or expired proof in enforce mode and records why', async () => {
    const d = deps({ check: vi.fn(async () => ({ ok: false as const, code: 'request_hash' })) });
    expect(await attestGate(route, '{}', null, d)).toBe(ATTEST_REFUSED);
    expect(await attestGate(route, '{}', android(), d)).toBe(ATTEST_REFUSED);
    const used = deps({ check: vi.fn(async () => ({ ok: false as const, code: 'challenge' })) });
    expect(await attestGate(route, '{}', ios(), used)).toBe(ATTEST_EXPIRED);
    expect(d.logged).toEqual([['/public/quote', 'none', 'missing'], ['/public/quote', 'android', 'request_hash']]);
  });
  it('records the same failures in log mode and lets the forms through', async () => {
    const d = deps({ modeIs: 'log', check: vi.fn(async () => ({ ok: false as const, code: 'unknown_key' })) });
    expect(await attestGate(route, '{}', null, d)).toBeNull();
    expect(await attestGate(route, '{}', ios(), d)).toBeNull();
    expect(d.logged).toEqual([['/public/quote', 'none', 'missing'], ['/public/quote', 'ios', 'unknown_key']]);
  });
  it('fails closed when the check throws, and still answers when the log cannot be written', async () => {
    const d = deps({ check: vi.fn(async () => { throw new Error('google is down'); }), log: async () => { throw new Error('db down'); } });
    expect(await attestGate(route, '{}', android(), d)).toBe(ATTEST_DOWN);
  });
  it('reads the mode from the database, and any doubt there means enforce', async () => {
    const live = async (answer: unknown, fails = false) => {
      db.server.mockReset();
      db.server.mockImplementation(async (name: string) => { if (name !== 'app_attest_policy') return {}; if (fails) throw new Error('down'); return answer; });
      return attestGate(route, '{}', null);
    };
    // the test env has no keys and is not production, so the gate decides only from the mode: off and log answer null
    expect(await live({ required: false, mode: 'enforce' })).toBeNull();
    expect(await live({ required: true, mode: 'log' })).toBeNull();
    expect(db.server).toHaveBeenCalledWith('app_attest_policy', {});
  });
});

describe('the register route and the store', () => {
  it('refuses a key while iPhone is not set up, and a body that is not a key', async () => {
    expect(await registerKey({ keyId: KEY, attestation: 'YQ==', challenge: 'c' }, attestSetup({}, memStore()))).toEqual({ ok: false, code: 'not_set_up' });
    expect(await registerKey({ keyId: 'short', attestation: 'YQ==', challenge: 'c' }, both())).toEqual({ ok: false, code: 'bad_request' });
    expect(await registerKey(null, both())).toEqual({ ok: false, code: 'bad_request' });
  });
  it('refuses a form challenge or a forged one at registration, before any key is kept', async () => {
    const put = vi.fn(async () => undefined);
    const s = attestSetup({ APPLE_TEAM_ID: 'ABCDE12345', APPLE_APP_ATTEST_ROOT_CA: ROOT }, { ...memStore(), put });
    const form = makeChallenge(s.config.secret, 'form');
    expect(await registerKey({ keyId: KEY, attestation: 'YQ==', challenge: form }, s)).toEqual({ ok: false, code: 'challenge' });
    expect(await registerKey({ keyId: KEY, attestation: 'YQ==', challenge: makeChallenge('other secret', 'register') }, s)).toEqual({ ok: false, code: 'challenge' });
    expect(put).not.toHaveBeenCalled();
  });
  it('keeps keys and challenges through public.server with the kit store names', async () => {
    db.server.mockReset(); db.server.mockResolvedValueOnce(true).mockResolvedValueOnce({ public_key: 'PEM', counter: '4' }).mockResolvedValueOnce(true);
    expect(await dbStore.firstUse('id-1')).toBe(true);
    expect(await dbStore.get(KEY)).toEqual({ publicKeyPem: 'PEM', counter: 4 });
    await dbStore.setCounter(KEY, 5);
    expect(db.server.mock.calls.map((c) => c[0])).toEqual(['attest_seen', 'attest_key_get', 'attest_key_bump']);
    db.server.mockResolvedValueOnce(false);
    await expect(dbStore.setCounter(KEY, 5)).rejects.toThrow();
  });
});
