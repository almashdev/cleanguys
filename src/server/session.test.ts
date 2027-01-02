import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/lib/db', () => ({ server: vi.fn(), door: vi.fn(), Refusal: class extends Error {} }));
vi.mock('@/lib/env', () => ({ env: { slug: 'cleanguys', toHub: { keyId: 'k1', secret: 's'.repeat(40) }, hubInternalUrl: () => 'https://hub.example.test/', secureCookies: true, sessionSecret: () => 'x'.repeat(40), internalKeys: () => ({ 'hub-1': 'k'.repeat(40) }) } }));

import { cookies } from 'next/headers';
import { newSession, seal } from '@almash/kit/sso';
import { server } from '@/lib/db';
import { hubAsk, hubData, readSession, staff } from './session';
import { GET as live } from '@/app/api/live/route';
import { POST as internal } from '@/app/internal/v1/[...path]/route';
import { signRequest } from '@almash/kit/internal';
import { GET as file } from '@/app/staff/files/[...key]/route';

const store = vi.hoisted(() => ({ get: vi.fn(async () => ({ body: new Uint8Array([1]), contentType: 'image/jpeg' })) }));
vi.mock('@/integrations/esign', () => ({ documents: () => store }));
vi.mock('@/server/sub', () => ({ subSession: async () => null }));
/** Signed in with this state of the person's row. */
async function signedIn(state: Record<string, unknown>) {
  const now = Math.floor(Date.now() / 1000);
  const value = await seal(newSession({ sid: 's1', sub: '00000000-0000-4000-8000-000000000001', role: 'sales', functions: [], aal: 'aal2', sfa: now, mv: 1 }), 'x'.repeat(40));
  vi.mocked(cookies).mockResolvedValue({ get: () => ({ value }), set: vi.fn() } as never);
  vi.mocked(server).mockImplementation(async (n: string) => (n === 'session_state' ? { revoked: false, active: true, role: 'sales', suspended: false, ...state } : { ok: true }) as never);
}
const answers = async (key = 'quote-photos/a/b.jpg') => [(await live(new Request('https://cleanguys.test/api/live?topics=leads'))).status, (await file(new Request('https://cleanguys.test/'), { params: Promise.resolve({ key: key.split('/') }) })).status];

describe('who is staff on this request', () => {
  it('an active person gets live updates and the files of their role', async () => {
    await signedIn({});
    expect((await staff())?.role).toBe('sales'); expect(await answers()).toEqual([200, 200]);
    await signedIn({ role: 'finance' });
    expect(await answers()).toEqual([200, 404]); expect(await answers('job-photos/a/b.jpg')).toEqual([200, 200]);
  });
  it('a person whose access is paused is nobody, except on the restore page', async () => {
    await signedIn({ suspended: true });
    expect(await staff()).toBeNull(); expect(await answers()).toEqual([401, 401]);
    expect((await readSession())?.suspended).toBe(true);
  });
  it('an ended person, or an ended session, is nobody at all', async () => {
    for (const s of [{ active: false }, { revoked: true }]) { await signedIn(s); expect(await readSession()).toBeNull(); expect(await answers()).toEqual([401, 401]); }
  });
});

describe('the hub on a person', () => {
  const say = async (path: string, body: unknown) => {
    const url = `/internal/v1${path}`, text = JSON.stringify(body);
    vi.mocked(server).mockClear();
    const r = await internal(new Request(`https://cleanguys.test${url}`, { method: 'POST', body: text, headers: { 'content-type': 'application/json', ...signRequest({ keyId: 'hub-1', secret: 'k'.repeat(40), method: 'POST', pathAndQuery: url, body: text }) } }));
    return { status: r.status, call: vi.mocked(server).mock.calls[0] };
  };
  const staff_id = '00000000-0000-4000-8000-000000000001', before = '2027-01-02T10:00:00.123456+00:00';
  it('a sync keeps the count of the change, a revoke the moment of it', async () => {
    const person = { staff_id, email: 'a@example.test', name: 'A', role: 'sales', status: 'active', mv: 4 };
    expect(await say('/staff/sync', { ...person, functions: [] })).toEqual({ status: 200, call: ['staff_sync', person] });
    expect(await say('/staff/revoke', { staff_id, before })).toEqual({ status: 200, call: ['staff_revoke', { sid: null, staff_id, before }] });
    expect((await say('/staff/sync', { ...person, role: 'operations' })).call).toEqual(['staff_sync', { ...person, role: 'dispatch' }]);
    expect((await say('/staff/sync', { ...person, role: 'field' })).call).toEqual(['staff_sync', { ...person, role: null, status: 'ended' }]);
    expect((await say('/staff/sync', { staff_id })).status).toBe(400);
  });
});

// The hub's /internal/v1 answers are an envelope { data, next_cursor, as_of } and refusals are { error: { code } }.
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
afterEach(() => { vi.unstubAllGlobals(); });

describe('calls to the hub', () => {
  it('opens the envelope, and still reads a bare answer (the kit fake hub)', async () => {
    vi.stubGlobal('fetch', answer(200, { data: { assertion: 'a.b.c' }, next_cursor: null, as_of: '2026-12-11T00:00:00Z' }));
    expect(await hubData('/internal/v1/sso/exchange', { code: 'x' })).toEqual({ assertion: 'a.b.c' });
    vi.stubGlobal('fetch', answer(200, { active: true }));
    expect(await hubData('/internal/v1/sso/check', { sid: 's' })).toEqual({ active: true });
  });
  it('signs the exact body for the path and answers the hub refusal code with its status', async () => {
    const f = answer(409, { error: { code: 'enrol_on_web', message: 'Set up your authenticator' } });
    vi.stubGlobal('fetch', f);
    expect(await hubAsk('/internal/v1/sso/app/start', { biz: 'cleanguys' })).toEqual({ ok: false, status: 409, code: 'enrol_on_web' });
    const [url, init] = f.mock.calls[0] as unknown as [string, { body: string; headers: Record<string, string> }];
    expect(url).toBe('https://hub.example.test/internal/v1/sso/app/start');
    expect(init.body).toBe('{"biz":"cleanguys"}');
    expect(Object.keys(init.headers).some((h) => /signature/i.test(h))).toBe(true);
    vi.stubGlobal('fetch', answer(200, { data: { ticket: 't' }, next_cursor: null, as_of: 'x' }));
    expect(await hubAsk('/internal/v1/sso/app/start', {})).toEqual({ ok: true, data: { ticket: 't' } });
  });
});
