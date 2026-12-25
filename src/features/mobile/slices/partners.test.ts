import { beforeEach, describe, expect, it, vi } from 'vitest';

const { FakeRefusal } = vi.hoisted(() => ({ FakeRefusal: class FakeRefusal extends Error { code = 'P0001'; } }));
const calls: Array<{ name: string; p: Record<string, unknown> }> = [];
let reply: (name: string, p: Record<string, unknown>) => unknown = () => ({});
vi.mock('@/lib/db', () => ({ Refusal: FakeRefusal, server: async (name: string, p: Record<string, unknown>) => { calls.push({ name, p }); return reply(name, p); } }));
vi.mock('@/server/request', () => ({ rateKey: async () => 'k', rateKeyOf: async () => 'k', rateHit: async () => true }));
const stored: string[] = [];
vi.mock('@/server/legacy-portal', () => ({
  signedUrl: async () => null,
  withSignedUrls: async (rows: Array<Record<string, unknown>>) => rows.map((r) => ({ ...r, url: 'https://signed.example.test/x' })),
  storePrivate: async (_f: File, prefix: string) => { stored.push(prefix); return { ok: true, key: `${prefix}/2026/12/00000000-0000-4000-8000-000000000001.jpg` }; }
}));
vi.mock('@/emails/theme', () => ({ THEME: { teal: '#007C7A' } }));
vi.mock('@/lib/env', () => ({ env: { siteOrigin: 'https://cleanguys.example.test' } }));
const invCalls: Array<{ name: string; p: Record<string, unknown> }> = [];
let invReply: (name: string, p: Record<string, unknown>) => unknown = () => ({});
vi.mock('@/server/investor', () => ({
  BUSINESS: 'CleanGuys',
  investorFeedItems: () => [{ id: 'r1', title: 'Release 1', date: '2026-12-01', points: ['A point'] }],
  investorDeps: () => ({ slug: 'cleanguys', base: '/investor', secure: true, fileSecret: 'x'.repeat(40), brand: { name: 'CleanGuys', origin: 'https://cleanguys.example.test', accent: '#007C7A', footer: 'Footer' },
    call: async (name: string, p: Record<string, unknown>) => { invCalls.push({ name, p }); return invReply(name, p); } })
}));
const docGet = vi.fn();
vi.mock('@almash/kit/investor', async (orig) => ({ ...(await orig<object>()), documentGet: (...a: unknown[]) => docGet(...a) }));

import { mobileModule as fleet, readAccount, readCode, readEmail, readGps, readImage, readStatus } from './fleet';
import { mobileModule as investor } from './investor';
import { codeHash, newCode, normCode, newSessionToken, sessionToken, sha256Hex } from './partner-code';
import type { MobileCtx } from '../respond';

const TOKEN = 'T'.repeat(43);
const ID = '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11';
const ctx = (m: { routes: readonly { method: string; path: string }[] }, method: 'GET' | 'POST', path: string, body: unknown = {}, auth: string | null = null, url = 'https://x.test/api'): MobileCtx => {
  const route = m.routes.find((r) => r.method === method && r.path === path)!;
  const params: Record<string, string> = {}; const want = path.split('/'); const got = path.replace(':id', ID).split('/'); want.forEach((w, i) => { if (w.startsWith(':')) params[w.slice(1)] = got[i]!; });
  return { req: new Request(url, { method, headers: auth ? { authorization: auth } : {} }), route: route as MobileCtx['route'], params, body, email: null, session: null };
};
const json = async (r: Response) => (await r.json()) as { ok: boolean; code?: string; error?: string; data?: Record<string, unknown> };
beforeEach(() => { calls.length = 0; invCalls.length = 0; stored.length = 0; reply = () => ({}); invReply = () => ({}); docGet.mockReset(); });

describe('sign-in codes and tokens', () => {
  it('makes a code that reads back and hashes the same with or without dashes and case', () => {
    const c = newCode(); expect(c).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
    expect(normCode(c.toLowerCase().replace(/-/g, ' '))).toBe(c.replace(/-/g, ''));
    expect(codeHash(c)).toBe(sha256Hex(c.replace(/-/g, '')));
    expect(normCode('short')).toBeNull(); expect(normCode('ILOU0IILOU0IILOU')).toBeNull(); expect(normCode(42)).toBeNull();
  });
  it('makes 43 character tokens and reads only those', () => {
    const t = newSessionToken(); expect(t).toHaveLength(43); expect(sessionToken(`Bearer ${t}`)).toBe(t);
    expect(sessionToken(`Bearer ${t}x`)).toBeNull(); expect(sessionToken('Bearer a.b.c')).toBeNull(); expect(sessionToken(null)).toBeNull();
  });
});

describe('fleet: what the app may send', () => {
  it('reads strictly', () => {
    expect(readEmail({ email: ' A@B.CA ' })).toBe('a@b.ca'); expect(readEmail({ email: 'nope' })).toBeNull();
    expect(readCode({ code: 'abcd-efgh-jkmn-pqrs' })).toBe('ABCDEFGHJKMNPQRS'); expect(readCode({})).toBeNull();
    expect(readStatus({ status: 'en_route' })).toBe('en_route'); expect(readStatus({ status: 'paid' })).toBeNull(); expect(readStatus({ status: 'assigned' })).toBeNull();
    expect(readGps({ gps: { lat: 43.8, lng: -79.0 } })).toEqual({ lat: '43.8', lng: '-79' }); expect(readGps({ gps: { lat: 999, lng: 'x' } })).toEqual({ lat: '', lng: '' });
    expect(readImage({ image_base64: 'A'.repeat(200) })).toBeTruthy(); expect(readImage({ image_base64: 'A'.repeat(50) })).toBeNull(); expect(readImage({ image_base64: 'A'.repeat(9_000_001) })).toBeNull(); expect(readImage({ image_base64: 'not base64!!' + 'A'.repeat(200) })).toBeNull();
    expect(readAccount({ name: ' ' })).toBeNull(); expect(readAccount({ name: 'X', services: ['a', 1, 'b'] })?.services).toEqual(['a', 'b']);
  });
});

describe('fleet: refusals', () => {
  it('every signed-in route refuses a call with no token or a malformed one', async () => {
    for (const r of fleet.routes.filter((x) => x.auth === 'module')) {
      for (const auth of [null, 'Bearer short', `Bearer ${'a'.repeat(44)}`, 'Basic abc']) {
        const res = await fleet.handle(ctx(fleet, r.method, r.path, {}, auth)); expect(res.status, `${r.path} ${auth}`).toBe(401);
        expect((await json(res)).code).toBe('auth');
      }
    }
    expect(calls).toHaveLength(0);
  });
  it('answers 401 when the database says the session is over', async () => {
    reply = () => { throw new FakeRefusal('Sign in again to continue.'); };
    const res = await fleet.handle(ctx(fleet, 'GET', '/fleet/home', {}, `Bearer ${TOKEN}`)); expect(res.status).toBe(401);
    reply = () => { throw new FakeRefusal('This account cannot sign in.'); };
    expect((await fleet.handle(ctx(fleet, 'GET', '/fleet/home', {}, `Bearer ${TOKEN}`))).status).toBe(401);
  });
  it('sends the database the hash of the token, never the token', async () => {
    reply = () => ({ fleet: { id: '1', name: 'A', plan: 'free' }, earnings: { this_month: 1.5, last_month: 0 }, today: [], upcoming: [] });
    const res = await fleet.handle(ctx(fleet, 'GET', '/fleet/home', {}, `Bearer ${TOKEN}`)); expect((await json(res)).data).toMatchObject({ this_month_cents: 150 });
    expect(calls[0]!.p.session).toBe(sha256Hex(TOKEN)); expect(JSON.stringify(calls)).not.toContain(TOKEN);
  });
  it('turns away bad ids, steps, messages, filters, photos and names before the database', async () => {
    const a = `Bearer ${TOKEN}`;
    const bad = ctx(fleet, 'GET', '/fleet/jobs/:id', {}, a); bad.params.id = '../x'; expect((await fleet.handle(bad)).status).toBe(404);
    expect((await fleet.handle(ctx(fleet, 'POST', '/fleet/jobs/:id/status', { status: 'paid' }, a))).status).toBe(400);
    expect((await fleet.handle(ctx(fleet, 'POST', '/fleet/jobs/:id/message', { message: '   ' }, a))).status).toBe(400);
    expect((await fleet.handle(ctx(fleet, 'POST', '/fleet/jobs/:id/photo', { kind: 'in_progress', image_base64: 'A'.repeat(200) }, a))).status).toBe(400);
    expect((await fleet.handle(ctx(fleet, 'POST', '/fleet/jobs/:id/photo', { kind: 'before' }, a))).status).toBe(400);
    expect((await fleet.handle(ctx(fleet, 'POST', '/fleet/account', { name: '' }, a))).status).toBe(400);
    expect((await fleet.handle(ctx(fleet, 'POST', '/fleet/account', { name: 'X', logo_base64: 'bad' }, a))).status).toBe(400);
    expect((await fleet.handle(ctx(fleet, 'GET', '/fleet/jobs', {}, a, 'https://x.test/api?status=drop'))).status).toBe(400);
    expect(calls.filter((c) => c.name === 'fleet_app' && c.p.op !== 'job')).toHaveLength(0);
    expect(stored).toHaveLength(0);
  });
  it('gives the crew the access notes of its job', async () => {
    reply = () => ({ id: 'j', status: 'scheduled', photos: [], messages: [], time_entries: [], address: {}, access_notes: 'Side gate 12' });
    const c = ctx(fleet, 'GET', '/fleet/jobs/:id', {}, `Bearer ${TOKEN}`); c.params.id = '11111111-1111-4111-8111-111111111111';
    expect((await json(await fleet.handle(c))).data).toMatchObject({ access_notes: 'Side gate 12' });
  });
  it('stores no photo for a job that is not this company\'s', async () => {
    reply = () => null;
    const res = await fleet.handle(ctx(fleet, 'POST', '/fleet/jobs/:id/photo', { kind: 'before', image_base64: 'A'.repeat(200) }, `Bearer ${TOKEN}`));
    expect(res.status).toBe(404); expect(stored).toHaveLength(0);
  });
  it('saves a photo under the server\'s key and a refusal from the database is shown', async () => {
    reply = (n, p) => (p.op === 'job' ? { id: ID } : { id: 'p1', photo_type: 'before', uploaded_at: 'now', key: p.key });
    const res = await fleet.handle(ctx(fleet, 'POST', '/fleet/jobs/:id/photo', { kind: 'before', image_base64: 'A'.repeat(200) }, `Bearer ${TOKEN}`));
    expect(res.status).toBe(200); expect(stored).toEqual(['job-photos/before']);
    reply = () => { throw new FakeRefusal('Upload a before photo before marking started.'); };
    const r2 = await fleet.handle(ctx(fleet, 'POST', '/fleet/jobs/:id/status', { status: 'in_progress' }, `Bearer ${TOKEN}`));
    expect(r2.status).toBe(422); expect((await json(r2)).error).toContain('before photo');
  });
  it('begin gives the same answer for any address and never sends the code in the clear to the database', async () => {
    const res = await fleet.handle(ctx(fleet, 'POST', '/fleet/auth/begin', { email: 'someone@example.test' }));
    expect(res.status).toBe(200); const c = calls[0]!; expect(c.name).toBe('fleet_app_begin');
    expect(c.p.token_sha256).toMatch(/^[0-9a-f]{64}$/); expect(String(c.p.html)).toMatch(/[A-Z2-9]{4}-[A-Z2-9]{4}/);
    expect((await fleet.handle(ctx(fleet, 'POST', '/fleet/auth/begin', { email: 'nope' }))).status).toBe(400);
  });
  it('finish needs a code, and a used one is refused with 401', async () => {
    expect((await fleet.handle(ctx(fleet, 'POST', '/fleet/auth/finish', { code: 'x' }))).status).toBe(400);
    reply = () => { throw new FakeRefusal('used'); };
    expect((await fleet.handle(ctx(fleet, 'POST', '/fleet/auth/finish', { code: 'ABCD-EFGH-JKMN-PQRS' }))).status).toBe(401);
    reply = () => ({ ok: true });
    const ok = await json(await fleet.handle(ctx(fleet, 'POST', '/fleet/auth/finish', { code: 'abcd efgh jkmn pqrs' })));
    const last = calls[calls.length - 1]!;
    expect(last.name).toBe('sub_login_finish'); expect(last.p.session_sha256).toBe(sha256Hex(String(ok.data!.token))); expect(JSON.stringify(last.p)).not.toContain(String(ok.data!.token));
  });
});

describe('investor: refusals', () => {
  it('every signed-in route refuses no token and an unknown session, and asks the database nothing else', async () => {
    invReply = () => { throw new Error('no session'); };
    for (const r of investor.routes.filter((x) => x.auth === 'module')) {
      expect((await investor.handle(ctx(investor, r.method, r.path))).status, r.path).toBe(401);
      expect((await investor.handle(ctx(investor, r.method, r.path, {}, 'Bearer nope'))).status, r.path).toBe(401);
      expect((await investor.handle(ctx(investor, r.method, r.path, {}, `Bearer ${TOKEN}`))).status, r.path).toBe(401);
    }
    expect(invCalls.every((c) => c.name === 'me')).toBe(true);
  });
  it('begin answers the same for any address and only the hash of the code is stored', async () => {
    const res = await investor.handle(ctx(investor, 'POST', '/investor/auth/begin', { email: 'x@example.test' })); expect(res.status).toBe(200);
    expect(invCalls[0]!.name).toBe('sign_in_request'); expect(invCalls[0]!.p.link_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect((await investor.handle(ctx(investor, 'POST', '/investor/auth/begin', { email: 'bad' }))).status).toBe(400);
  });
  it('finish refuses a bad, used or expired code and hands a token for a good one', async () => {
    expect((await investor.handle(ctx(investor, 'POST', '/investor/auth/finish', { code: '1' }))).status).toBe(400);
    invReply = () => ({ ok: false });
    expect((await investor.handle(ctx(investor, 'POST', '/investor/auth/finish', { code: 'ABCD-EFGH-JKMN-PQRS' }))).status).toBe(401);
    invReply = () => ({ ok: true });
    const r = await json(await investor.handle(ctx(investor, 'POST', '/investor/auth/finish', { code: 'ABCD-EFGH-JKMN-PQRS' })));
    const last = invCalls[invCalls.length - 1]!; expect(last.p.session_sha256).toBe(sha256Hex(String(r.data!.token))); expect(JSON.stringify(last.p)).not.toContain(String(r.data!.token));
  });
  it('serves the portal to a live session and ends it on sign-out', async () => {
    invReply = (n) => (n === 'me' ? { id: 'i', name: 'Ina Investor', email: 'ina@example.test', unread: 1, notices: [] } : n === 'library' ? { kinds: [] } : { ok: true });
    const a = `Bearer ${TOKEN}`;
    expect(((await json(await investor.handle(ctx(investor, 'GET', '/investor/home', {}, a)))).data as { me: { name: string } }).me.name).toBe('Ina Investor');
    await investor.handle(ctx(investor, 'GET', '/investor/updates', {}, a)); expect(invCalls.some((c) => c.name === 'notices_read' && c.p.session === sha256Hex(TOKEN))).toBe(true);
    await investor.handle(ctx(investor, 'POST', '/investor/sign-out', {}, a)); expect(invCalls.some((c) => c.name === 'sign_out' && c.p.session === sha256Hex(TOKEN))).toBe(true);
  });
  it('opens a document through the site route: a PDF link, a deck link, or not found', async () => {
    invReply = (n) => (n === 'me' ? { id: 'i', name: 'Ina', email: 'i@example.test', unread: 0, notices: [] } : {});
    const a = `Bearer ${TOKEN}`; const open = () => investor.handle(ctx(investor, 'GET', '/investor/documents/:id/open', {}, a));
    docGet.mockResolvedValueOnce(new Response(null, { status: 303, headers: { location: '/investor/file/v1?exp=1&sig=2' } }));
    expect((await json(await open())).data).toEqual({ kind: 'pdf', url: 'https://cleanguys.example.test/investor/file/v1?exp=1&sig=2' });
    docGet.mockResolvedValueOnce(new Response(null, { status: 303, headers: { location: 'https://decks.example.test/d' } }));
    expect((await json(await open())).data).toEqual({ kind: 'link', url: 'https://decks.example.test/d' });
    docGet.mockResolvedValueOnce(new Response('Not found', { status: 404 })); expect((await open()).status).toBe(404);
    docGet.mockResolvedValueOnce(new Response(null, { status: 303, headers: { location: '/investor/sign-in' } })); expect((await open()).status).toBe(404);
    const bad = ctx(investor, 'GET', '/investor/documents/:id/open', {}, a); bad.params.id = 'x'; expect((await investor.handle(bad)).status).toBe(404);
  });
});
