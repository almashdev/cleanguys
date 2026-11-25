import { beforeEach, describe, expect, it, vi } from 'vitest';

// The money and session lows of docs/security/audit-2026-11.md (findings 12, 13, 14, 16), by behaviour.
const db = vi.hoisted(() => ({ calls: [] as Array<{ name: string; p: Record<string, unknown> }>, answer: (() => ({})) as (n: string, p: Record<string, unknown>) => unknown }));
vi.mock('@/lib/db', async (orig) => ({
  ...(await orig<object>()),
  server: vi.fn(async (name: string, p: Record<string, unknown> = {}) => { db.calls.push({ name, p }); return db.answer(name, p); })
}));
const auth = vi.hoisted(() => ({ signOut: vi.fn<(jwt: string, scope: string) => Promise<{ data: null; error: Error | null }>>(async () => ({ data: null, error: null })) }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { getUser: async () => ({ data: { user: { email: 'dana@example.test', email_confirmed_at: '2026-11-01T00:00:00Z' } } }), admin: { signOut: auth.signOut } } })
}));
vi.mock('@/lib/runtime-env', () => ({ rt: (n: string) => (n === 'NEXT_PUBLIC_SUPABASE_URL' ? 'https://auth.example.test' : 'anon-key') }));
vi.mock('@/integrations/payments', () => ({ payments: () => ({ webhookSecret: 'whsec_test', provider: 'fake', adapter: {} }), payDb: { rpc: async () => ({}) } }));
vi.mock('@almash/kit/payments', async (orig) => ({
  ...(await orig<object>()),
  readWebhook: () => ({ ok: true, event: { id: 'evt_1', type: 'payment_intent.succeeded', data: { object: { object: 'payment_intent', id: 'pi_1', status: 'succeeded', metadata: {} } } } })
}));

const hook = () => import('@/app/api/webhooks/stripe/route').then((m) => m.POST(new Request('https://x.example.test/api/webhooks/stripe', { method: 'POST', body: '{}', headers: { 'stripe-signature': 't=1,v1=x' } })));
const app = (path: string, token = 'aaaaaaaaaa.bbbbbbbbbb.cccccccccc') => import('@/app/api/m/v1/[...path]/route').then((m) =>
  m.POST(new Request(`https://x.example.test/api/m/v1/${path}`, { method: 'POST', body: '{}', headers: { authorization: `Bearer ${token}`, 'x-real-ip': '203.0.113.9' } }), { params: Promise.resolve({ path: path.split('/') }) }));
const names = () => db.calls.map((c) => c.name);

beforeEach(() => { db.calls = []; db.answer = (n) => (n === 'rate_check' ? { ok: true } : n === 'kit_payment_event_claim' ? 'apply' : {}); auth.signOut.mockClear(); });

describe('14: the payment webhook never drops an event', () => {
  it('claims the event first and marks it done only after it is applied', async () => {
    const r = await hook();
    expect(r.status).toBe(200);
    expect(names()[0]).toBe('kit_payment_event_claim');
    expect(names().at(-1)).toBe('kit_payment_event_done');
    expect(names()).toContain('kit_payment_intent_event');
  });
  it('a failure part way releases the event and answers 500, so the provider sends it again', async () => {
    db.answer = (n) => { if (n === 'kit_payment_intent_event') throw new Error('database away'); return n === 'kit_payment_event_claim' ? 'apply' : {}; };
    const r = await hook();
    expect(r.status).toBe(500);
    expect(names()).toContain('kit_payment_event_release');
    expect(names()).not.toContain('kit_payment_event_done');
  });
  it('an event already applied is answered 2xx without applying it again; one being applied is retried later', async () => {
    db.answer = (n) => (n === 'kit_payment_event_claim' ? 'done' : {});
    expect((await hook()).status).toBe(200);
    expect(names()).toEqual(['kit_payment_event_claim']);
    db.calls = []; db.answer = (n) => (n === 'kit_payment_event_claim' ? 'busy' : {});
    expect((await hook()).status).toBe(409);
    expect(names()).toEqual(['kit_payment_event_claim']);
  });
});

describe('16 and 13: app sign-out and the app limiter', () => {
  it('sign-out ends the session at the sign-in service (its refresh token stops working)', async () => {
    const r = await app('auth/sign-out');
    expect(r.status).toBe(200);
    expect(auth.signOut).toHaveBeenCalledWith('aaaaaaaaaa.bbbbbbbbbb.cccccccccc', 'local');
  });
  it('a sign-out the service did not confirm is not reported as done', async () => {
    auth.signOut.mockResolvedValueOnce({ data: null, error: new Error('refused') });
    expect((await app('auth/sign-out')).status).toBe(502);
  });
  it('limits go through the shared database limiter, keyed by a salted hash, never the email or address', async () => {
    db.answer = (n) => (n === 'rate_check' ? { ok: false } : {});
    const r = await app('auth/sign-out');
    expect(r.status).toBe(429);
    expect(Number(r.headers.get('retry-after'))).toBeGreaterThan(0);
    const hit = db.calls.find((c) => c.name === 'rate_check')!;
    expect(hit.p).toMatchObject({ limit: 30, window: '1 minute' });
    expect(String(hit.p.key)).toMatch(/^m:POST\/auth\/sign-out:[0-9a-f]{16}$/);
    expect(auth.signOut).not.toHaveBeenCalled();
  });
  it('a limiter that cannot be reached refuses (fails closed) instead of skipping the limit', async () => {
    db.answer = (n) => { if (n === 'rate_check') throw new Error('database away'); return {}; };
    expect((await app('auth/sign-out')).status).toBe(503);
  });
});

describe('12: the kit token check', () => {
  it('refuses a token with no issuer', async () => {
    const { resetJwksCache, verifyAccessToken } = await import('@almash/kit/auth');
    resetJwksCache();
    const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const jwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1', alg: 'ES256' };
    const f = (async () => new Response(JSON.stringify({ keys: [jwk] }))) as unknown as typeof fetch;
    const b64u = (s: string | Uint8Array) => Buffer.from(s).toString('base64url');
    const sign = async (c: Record<string, unknown>) => {
      const h = b64u(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64u(JSON.stringify(c));
      return `${h}.${p}.${b64u(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, new TextEncoder().encode(`${h}.${p}`))))}`;
    };
    const url = 'https://auth.example.test';
    const good = { sub: '9f1c2b7e-1111-4222-8333-944455556666', aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 600 };
    expect((await verifyAccessToken(await sign({ ...good, iss: `${url}/auth/v1` }), url, { fetch: f }))?.sub).toBe(good.sub);
    expect(await verifyAccessToken(await sign(good), url, { fetch: f })).toBeNull();
  });
});
