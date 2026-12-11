import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/lib/db', () => ({ server: vi.fn() }));
vi.mock('@/lib/env', () => ({ env: { slug: 'cleanguys', toHub: { keyId: 'k1', secret: 's'.repeat(40) }, hubInternalUrl: () => 'https://hub.example.test/', secureCookies: true, sessionSecret: () => 'x'.repeat(40) } }));

import { hubAsk, hubData } from './session';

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
