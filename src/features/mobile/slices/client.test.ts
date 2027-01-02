import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Refusal } from '@/lib/db';

// The client slice's refusal paths: a link that is not ours, a bad token, a limit, a bad signature, a delete without the word.
const db = vi.hoisted(() => ({ calls: [] as string[], answer: (() => ({})) as (n: string, p: Record<string, unknown>) => unknown }));
const made = vi.hoisted(() => ({ links: [] as string[], banned: undefined as string | undefined }));
vi.mock('@/lib/db', async (orig) => ({ ...(await orig<object>()), server: vi.fn(async (name: string, p: Record<string, unknown> = {}) => { db.calls.push(name); return db.answer(name, p); }) }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { signInWithPassword: async (o: { email: string; password: string }) => (o.password === 'right' ? { data: { user: { email: o.email }, session: { access_token: 'a.b.c', refresh_token: 'again', expires_in: 3600 } }, error: null } : { data: { user: null, session: null }, error: { message: 'no' } }), verifyOtp: async () => ({ data: { session: { access_token: 'a.b.c', refresh_token: 'again', expires_in: 3600 } }, error: null }), getUser: async () => ({ data: { user: { id: 'u1', email: 'dana@example.test', email_confirmed_at: '2026-11-01T00:00:00Z' } } }) } }) }));
vi.mock('@/lib/runtime-env', () => ({ rt: (n: string) => (n === 'NEXT_PUBLIC_SUPABASE_URL' ? 'https://auth.example.test' : 'anon-key') }));
vi.mock('@/integrations/payments', () => ({ payments: () => ({ provider: 'off' }), payDb: { rpc: async () => ({}) } }));
vi.mock('@/integrations/esign', () => ({ esignDb: { rpc: async () => ({}) }, documents: () => ({ put: async () => undefined }) }));
vi.mock('@/server/facts', () => ({ facts: async () => ({ support_phone: '+15550100', support_email: 'help@example.test', etransfer_email: 'pay@example.test', reviews_google_url: '' }), phoneDisplay: (x: string) => x }));
vi.mock('@/server/legacy-portal', () => ({ withSignedUrls: async (x: unknown[]) => x, signedUrl: async () => null }));
vi.mock('@/features/learn/server', () => ({ learn: { publicGuide: async () => null } }));
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: () => ({ auth: { admin: { deleteUser: async () => ({}), generateLink: async (o: { email: string }) => { made.links.push(o.email); return { data: { user: { id: 'u1', email_confirmed_at: '2026-11-01T00:00:00Z', banned_until: made.banned }, properties: { verification_type: 'magiclink', hashed_token: 'h' } }, error: null }; } } } }) }));

const TOKEN = ['0b9c1f7e', '6f5f', '4c52', '8d2f', '5d9f0b7a1c11'].join('-');
const JWT = 'aaaaaaaaaa.bbbbbbbbbb.cccccccccc';
const call = (method: 'GET' | 'POST', path: string, body: unknown = {}, signedIn = true) => import('@/app/api/m/v1/[...path]/route').then((m) => {
  const req = new Request(`https://x.example.test/api/m/v1/${path}`, { method, body: method === 'POST' ? JSON.stringify(body) : undefined, headers: { 'x-real-ip': '203.0.113.9', ...(signedIn ? { authorization: `Bearer ${JWT}` } : {}) } });
  const ctx = { params: Promise.resolve({ path: path.split('/') }) };
  return method === 'GET' ? m.GET(req, ctx) : m.POST(req, ctx);
});
beforeEach(() => { vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); db.calls = []; db.answer = (n) => (n === 'rate_check' ? { ok: true } : n === 'wl_token_site' ? { site: null } : {}); });

describe('the sign-in with a password', () => {
  const PHONE = ['1b9c1f7e', '6f5f', '4c52', '8d2f', '5d9f0b7a1c12'].join('-');
  it('tells the database which phone it was, so a new one is told by email; a wrong password tells nothing', async () => {
    const seen: unknown[] = []; db.answer = (n, p) => { if (n === 'client_signed_in') seen.push(p); return { ok: true }; };
    expect((await call('POST', 'auth/sign-in', { email: 'dana@example.test', password: 'wrong', device: PHONE }, false)).status).toBe(401);
    expect(seen).toEqual([]);
    expect((await call('POST', 'auth/sign-in', { email: 'dana@example.test', password: 'right', device: PHONE }, false)).status).toBe(200);
    expect(seen).toEqual([{ email: 'dana@example.test', device: PHONE, label: 'the CleanGuys app on a phone' }]);
  });
  it('a fault there does not stop the sign-in', async () => {
    db.answer = (n) => { if (n === 'client_signed_in') throw new Error('down'); return { ok: true }; };
    expect((await call('POST', 'auth/sign-in', { email: 'dana@example.test', password: 'right' }, false)).status).toBe(200);
  });
});
describe('the sign-in code', () => {
  const finish = (code: unknown) => call('POST', 'auth/email-code/finish', { code }, false);
  it('opens the session of the address the code was sent to, and no other', async () => {
    made.links = []; made.banned = undefined;
    db.answer = (n) => (n === 'client_login_finish' ? { email: 'dana@example.test' } : { ok: true });
    const r = await finish('abcd efgh jkmn pqrs');
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ data: { token: 'a.b.c', refresh_token: 'again' } });
    expect(made.links).toEqual(['dana@example.test']);
  });
  it('a wrong, used or old code opens nothing, nor does a closed account', async () => {
    made.links = [];
    expect((await finish('123')).status).toBe(400);
    db.answer = (n) => { if (n === 'client_login_finish') throw new Refusal('used', 'P0001'); return { ok: true }; };
    expect((await finish('ABCD-EFGH-JKMN-PQRS')).status).toBe(401);
    expect(made.links).toEqual([]);
    made.banned = '2099-01-01T00:00:00Z'; db.answer = (n) => (n === 'client_login_finish' ? { email: 'dana@example.test' } : { ok: true });
    expect((await finish('ABCD-EFGH-JKMN-PQRS')).status).toBe(403);
  });
});
describe('the newer client routes', () => {
  it('checks a finished job before any problem photo is stored', async () => {
    db.answer = (n) => (n === 'rate_check' ? { ok: true } : n === 'client_job_more' ? null : {});
    expect((await call('POST', `client/jobs/${TOKEN}/problem-photos`, { kind: 'missed', body: 'The back gutter was not cleaned.', photos: [] })).status).toBe(404);
    db.answer = (n) => (n === 'rate_check' ? { ok: true } : n === 'client_job_more' ? { report_until: '2026-12-30', photos_max: 2 } : {});
    expect((await call('POST', `client/jobs/${TOKEN}/problem-photos`, { kind: 'missed', body: 'The back gutter was not cleaned.', photos: ['a', 'b', 'c'] })).status).toBe(400);
    expect(db.calls).not.toContain('client_problem_add');
    expect((await call('POST', `client/jobs/${TOKEN}/problem-photos`, { kind: 'missed', body: 'The back gutter was not cleaned.' })).status).toBe(200);
    expect(db.calls).toContain('client_problem_add');
  });
  it('stops guessing gift card codes, and a gift card on a link that is not one', async () => {
    expect((await call('POST', 'client/invoice/nope/gift', { code: 'x', amount: '1' }, false)).status).toBe(404);
    db.answer = (n) => (n === 'rate_check' ? { ok: false } : { site: null });
    expect((await call('POST', 'client/gifts/balance', { code: 'ABCD' }, false)).status).toBe(429);
    expect((await call('POST', `client/invoice/${TOKEN}/gift`, { code: 'ABCD', amount: '1' }, false)).status).toBe(429);
    expect(db.calls).not.toContain('gift_use'); expect(db.calls).not.toContain('gift_balance');
  });
  it('a finder hands over a company by their own link, with a limit and the tick passed as it is', async () => {
    const sent: unknown[] = [];
    expect((await call('POST', 'client/partner/nope/company', { company: 'Blue Hose' }, false)).status).toBe(404);
    db.answer = (n, p) => { if (n === 'crew_lead_add') sent.push(p); return n === 'rate_check' ? { ok: true } : {}; };
    expect((await call('POST', `client/partner/${TOKEN}/company`, { company: 'Blue Hose', contact: 'Bea Hose', phone: '+1 555 0110', agreed: 'yes' }, false)).status).toBe(200);
    expect(sent).toEqual([{ token: TOKEN, company: 'Blue Hose', contact: 'Bea Hose', email: '', phone: '+1 555 0110', city: '', note: '', agreed: '' }]);
    db.answer = (n) => (n === 'rate_check' ? { ok: false } : {}); db.calls = [];
    expect((await call('POST', `client/partner/${TOKEN}/company`, { company: 'Blue Hose', agreed: true }, false)).status).toBe(429);
    expect(db.calls).not.toContain('crew_lead_add');
  });
  it('passes only a code that looks like one, and shows papers to the signed-in client alone', async () => {
    expect((await call('GET', 'client/friend/short', {}, false)).status).toBe(200); expect(db.calls).not.toContain('refer_offer');
    for (const p of ['client/papers', 'client/refer', `client/papers/quote/${TOKEN}`]) expect((await call('GET', p, {}, false)).status).toBe(401);
    expect((await call('GET', `client/papers/other/${TOKEN}`)).status).toBe(404);
  });
});
describe('the client slice refuses what it must', () => {
  it('answers 404 for a token that is not a link, before any database read', async () => {
    const r = await call('GET', 'client/quote/not-a-token', {}, false);
    expect(r.status).toBe(404);
    expect(db.calls.filter((n) => n.startsWith('quote_'))).toEqual([]);
  });
  it('does not show a link made for a partner site', async () => {
    db.answer = (n) => (n === 'wl_token_site' ? { site: 'partner-1' } : n === 'rate_check' ? { ok: true } : {});
    const r = await call('GET', `client/invoice/${TOKEN}`, {}, false);
    expect(r.status).toBe(404);
    expect(db.calls).not.toContain('invoice_view');
  });
  it('stops a quote action over the hourly limit', async () => {
    db.answer = (n) => (n === 'rate_check' ? { ok: false } : { site: null });
    const r = await call('POST', `client/quote/${TOKEN}/decline`, { reason: 'x' }, false);
    expect(r.status).toBe(429);
    expect(db.calls).not.toContain('quote_decline');
  });
  it('wants a drawn signature with ink, and a tip to be chosen', async () => {
    const link = 'A'.repeat(43);
    const r = await call('POST', `client/sign/${link}`, { strokes: [[[1, 1]]], signed_name: 'Dana', consent: true }, false);
    expect(r.status).toBe(400);
    const t = await call('POST', `client/tip/${TOKEN}/pay`, { tip_choice: '0' }, false);
    expect(t.status).toBe(400);
    expect(db.calls).not.toContain('tip_begin');
  });
  it('needs the word DELETE and a sign-in before it deletes', async () => {
    expect((await call('POST', 'client/delete', { confirm: 'no' })).status).toBe(400);
    expect(db.calls).not.toContain('client_delete');
    expect((await call('POST', 'client/delete', {}, false)).status).toBe(401);
    const ok = await call('POST', 'client/delete', { confirm: 'delete' });
    expect(ok.status).toBe(200);
    expect(db.calls).toContain('client_delete');
  });
  it('refuses a cancel that is not confirmed and a job id that is not an id', async () => {
    expect((await call('POST', `client/jobs/${TOKEN}/cancel`, { fee: 0 })).status).toBe(400);
    expect((await call('GET', 'client/jobs/abc')).status).toBe(404);
  });
  it('starts a payment only with cards off, and gives the pay link', async () => {
    const r = await call('POST', `client/invoice/${TOKEN}/pay`, { tip_choice: '15' }, false);
    const j = (await r.json()) as { ok: boolean; data: { pay_token: string } };
    expect(j.ok).toBe(true);
    expect(j.data.pay_token).toMatch(/^[A-Za-z0-9_-]{20,64}$/);
    expect(db.calls).toContain('invoice_pay_begin');
  });
});
