import { beforeEach, describe, expect, it, vi } from 'vitest';

const PLAN = { family: 'site', blurb: '', period: 'month', active: true };
const SITE = vi.hoisted(() => ({ on: true, fee_pct: 10, domain_price_cents: 1500, service_limit: 5, before_plans: false, old_plan: false, services: [], leads: [], site: null, plan: { on: true, current: 'free', subscription: null, card: null, receipts: [], plans: [] as unknown[] } }));
vi.mock('@/integrations/payments', () => ({ paymentsReady: () => true }));
const calls: Array<[string, Record<string, unknown>]> = [];
vi.mock('@/lib/db', () => ({ Refusal: class Refusal extends Error {}, server: vi.fn(async (name: string, p: Record<string, unknown>) => { calls.push([name, p]); return name === 'sub_file_ok' ? { ok: false } : name === 'sub_home' ? { company: { id: 'c1' } } : name === 'wl_site_get' ? SITE : name === 'sub_earnings' ? { rows: [], tips: [], totals: { waiting: 0, sent: 0, tips: 0 } } : {}; }) }));
vi.mock('@/integrations/esign', () => ({ documents: () => ({ get: async () => null }) }));
vi.mock('@/features/learn/server', () => ({ learn: { publicGuide: async () => null } }));
vi.mock('@/features/subs/glue', () => ({ bankParams: async () => ({ ok: true, p: {} }), checkDomainWith: vi.fn(), colourRefusal: (c: string) => (c === '#ffffff' ? 'too light' : /^#[0-9a-f]{6}$/.test(c) ? null : 'bad colour'), startAgreement: vi.fn(), changePlanWith: vi.fn(), buyPlanWith: vi.fn(async () => ({ ok: true, message: '', url: 'https://x.test/pay/t' })) }));
vi.mock('@/server/sub', () => ({ storeFile: vi.fn(async () => ({ ok: false, message: 'The file type is not allowed.' })) }));

import { mobileModule as mod } from './crew';
import { MAX_BASE64, readBytes, readDocument, readFileKey, readHours, readPhoto, readReply, readTimeOff } from './crew-read';

const ctx = (method: 'GET' | 'POST', path: string, body: unknown = {}, params: Record<string, string> = {}, url = 'https://x.test/api/m/v1' + path) => {
  const route = mod.routes.find((r) => r.method === method && r.path === path)!;
  return { req: new Request(url), route, params, body, email: null, session: 'S'.repeat(64) };
};
const run = async (c: ReturnType<typeof ctx>) => { const r = await mod.handle(c); return { status: r.status, json: await r.json() as { ok: boolean; error?: string; code?: string } }; };
const UUID = '0b7a3c52-1d4e-4f6a-9b8c-2a3d4e5f6071';
beforeEach(() => { calls.length = 0; });

describe('crew routes', () => {
  it('every route needs a crew session and has a rate limit', () => { for (const r of mod.routes) { expect(r.auth).toBe('crew'); expect(r.perMinute).toBeGreaterThan(0); } });
  it('reads send the session to the database function, never an email', async () => {
    await run(ctx('GET', '/crew/earnings'));
    expect(calls[0]![0]).toBe('sub_earnings'); expect(calls[0]![1].session).toBe('S'.repeat(64)); expect(calls[0]![1]).not.toHaveProperty('email');
  });
  it('a job id that is not a uuid is not found, with no database call', async () => {
    const r = await run(ctx('GET', '/crew/job-page/:id', {}, { id: 'abc' })); expect(r.status).toBe(404); expect(calls).toHaveLength(0);
    const w = await run(ctx('POST', '/crew/jobs/:id/note', { body: 'hello there' }, { id: '../x' })); expect(w.status).toBe(404); expect(calls).toHaveLength(0);
  });
  it('writes with bad bodies are refused before the database', async () => {
    expect((await run(ctx('POST', '/crew/jobs/:id/note', { body: 'x' }, { id: UUID }))).status).toBe(400);
    expect((await run(ctx('POST', '/crew/jobs/:id/issue', { kind: 'other', body: 'no' }, { id: UUID }))).status).toBe(400);
    expect((await run(ctx('POST', '/crew/jobs/:id/photo', { kind: 'during', data: 'QUJD' }, { id: UUID }))).status).toBe(400);
    expect((await run(ctx('POST', '/crew/offers/:id/reply', { answer: 'maybe' }, { id: UUID }))).status).toBe(400);
    expect((await run(ctx('POST', '/crew/time-off', { action: 'add', from: 'soon' }))).status).toBe(400);
    expect((await run(ctx('POST', '/crew/site/leads/:id/quote', { lines: [] }, { id: UUID }))).status).toBe(400);
    expect((await run(ctx('POST', '/crew/site/publish', { live: 'yes' }))).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
  it('My site carries the plans, ready to draw', async () => {
    SITE.plan.plans = [{ ...PLAN, key: 'free', name: 'Free', price_cents: 0, features: [], limits: { services: 5 } }, { ...PLAN, key: 'pro', name: 'Pro', price_cents: 1500, features: ['own_domain'], limits: { services: null } }];
    const r = await run(ctx('GET', '/crew/site')); expect(r.status).toBe(200);
    expect(JSON.stringify(r.json)).toContain('"label":"Upgrade to Pro"');
  });
  it('a site colour the rules refuse never reaches the database', async () => {
    const r = await run(ctx('POST', '/crew/site', { brand_name: 'A', slug: 'a', color: '#ffffff', email: 'a@example.test', prices: [] }));
    expect(r.status).toBe(400); expect(r.json.error).toBe('too light'); expect(calls).toHaveLength(0);
  });
  it('a file the store refuses is answered in words and not recorded', async () => {
    const r = await run(ctx('POST', '/crew/jobs/:id/photo', { kind: 'before', data: Buffer.from('not an image').toString('base64') }, { id: UUID }));
    expect(r.status).toBe(422); expect(r.json.error).toMatch(/not allowed/); expect(calls.some(([n]) => n === 'sub_photo_add')).toBe(false);
  });
  it('a file key outside the company is not found (the database says no)', async () => {
    const r = await run(ctx('GET', '/crew/file', {}, {}, 'https://x.test/api/m/v1/crew/file?key=job-photos/other/2026/12/aaa.jpg'));
    expect(r.status).toBe(404); expect(calls.map(([n]) => n)).toEqual(['sub_file_ok']);
    expect((await run(ctx('GET', '/crew/file', {}, {}, 'https://x.test/api/m/v1/crew/file?key=../etc/passwd'))).status).toBe(404);
    expect(calls).toHaveLength(1);
  });
});

describe('crew readers', () => {
  it('bytes: base64 only, bounded', () => {
    expect(readBytes('QUJD')).toEqual(new Uint8Array([65, 66, 67]));
    expect(readBytes('')).toBeNull(); expect(readBytes('a b')).toBeNull(); expect(readBytes('A'.repeat(MAX_BASE64 + 4))).toBeNull(); expect(readBytes(5)).toBeNull();
  });
  it('document, photo, reply, hours, time off, file key', () => {
    expect(readDocument({ kind: 'wsib', expires_on: '2027-01-02', data: 'QUJD' })).toMatchObject({ kind: 'wsib' });
    expect(readDocument({ kind: 'other', expires_on: '2027-01-02', data: 'QUJD' })).toHaveProperty('error');
    expect(readDocument({ kind: 'wsib', expires_on: 'soon', data: 'QUJD' })).toHaveProperty('error');
    expect(readPhoto({ kind: 'after', data: '' })).toHaveProperty('error');
    expect(readReply({ answer: 'decline', reason: ' busy ' })).toEqual({ accept: false, reason: 'busy' });
    expect(readReply({ answer: 'x' })).toBeNull();
    expect(readHours({ hours: { 1: ['08:00', '17:00'], 2: ['8', '17'] }, teams: 2 })).toEqual({ hours: { 0: null, 1: ['08:00', '17:00'], 2: null, 3: null, 4: null, 5: null, 6: null }, teams: '2' });
    expect(readTimeOff({ action: 'add', from: '2026-12-24' })).toEqual({ action: 'add', from: '2026-12-24', to: '2026-12-24', reason: '' });
    expect(readTimeOff({ action: 'remove', id: 'nope' })).toBeNull();
    expect(readFileKey('sub-docs/x/2026/12/a-b.pdf')).toBe('sub-docs/x/2026/12/a-b.pdf');
    expect(readFileKey('sub-docs/../x.pdf')).toBeNull(); expect(readFileKey('other/x.jpg')).toBeNull(); expect(readFileKey(null)).toBeNull();
  });
});
