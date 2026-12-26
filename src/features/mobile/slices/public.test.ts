import { beforeEach, describe, expect, it, vi } from 'vitest';

const hit = vi.fn(async () => true);
const capture = vi.fn(async () => ({ ok: true, message: 'Thanks. We got your message and will reply within one business day.' }));
const db = vi.fn(async (name: string) => (name === 'wl_site_public' ? null : { number: 'WL-1' }));
vi.mock('@/server/request', () => ({ rateHit: (...a: unknown[]) => hit(...(a as [])), rateKey: async () => 'k' }));
vi.mock('@/server/chat', () => ({ chatVisitor: async () => ({ ok: true }) }));
vi.mock('@/features/mobile/slices/staff', () => ({ staffSession: async () => null }));
vi.mock('@/server/capture', () => ({ captureForm: (...a: unknown[]) => capture(...(a as [])) }));
vi.mock('@/lib/db', async (orig) => ({ ...(await orig<typeof import('@/lib/db')>()), server: (...a: unknown[]) => db(...(a as [string])) }));

const call = async (path: string, body: unknown) => {
  const { mobileModule: mod } = await import('./public');
  const route = mod.routes.find((r) => r.path === path)!;
  const res = await mod.handle({ req: new Request(`https://x.test/api/m/v1${path}`, { method: 'POST' }), route, params: {}, body, email: null, session: null });
  return { status: res.status, json: (await res.json()) as { ok: boolean; error?: string; code?: string; data?: Record<string, unknown> } };
};
beforeEach(() => { hit.mockReset(); hit.mockResolvedValue(true); capture.mockClear(); db.mockClear(); });

describe('the public form routes', () => {
  it('stop at the hourly limit before anything is read or saved', async () => {
    hit.mockResolvedValue(false);
    const r = await call('/public/contact', { email: 'a@b.ca', message: 'hello there' });
    expect(r.status).toBe(429); expect(r.json.code).toBe('rate'); expect(capture).not.toHaveBeenCalled();
  });
  it('refuse a bad body with the words of the site form and save nothing', async () => {
    const r = await call('/public/contact', { message: 'hello there' });
    expect(r.status).toBe(400); expect(r.json.error).toBe('Add a phone number or an email address.'); expect(capture).not.toHaveBeenCalled();
  });
  it('answer a filled honeypot as if it worked and save nothing', async () => {
    const r = await call('/public/quote', { name: 'Ana', email: 'a@b.ca', service: 'snow-removal', company_website: 'http://spam.test' });
    expect(r.json.ok).toBe(true); expect(capture).not.toHaveBeenCalled(); expect(db).not.toHaveBeenCalled();
  });
  it('pass a good contact message to the same function the site form calls, as an app form with the app path', async () => {
    const r = await call('/public/contact', { name: 'Ana', email: 'a@b.ca', message: 'hello there' });
    expect(r.json.ok).toBe(true);
    const [kind, body, , opts] = capture.mock.calls[0] as unknown as [string, Record<string, unknown>, Headers, { signedIn?: boolean; appForm?: boolean }];
    expect(kind).toBe('contact'); expect(body.path).toBe('/app'); expect(opts).toEqual({ appForm: true }); expect(body.turnstile).toBeUndefined();
  });
  it('mark every signed-out form as needing the phone check, or give the reason it needs none', async () => {
    const { mobileModule: mod } = await import('./public');
    const forms = mod.routes.filter((r) => r.method === 'POST' && r.auth === 'public');
    expect(forms.every((r) => r.attest === true ? !r.noAttest : (r.noAttest ?? '').length > 20)).toBe(true);
    expect(forms.filter((r) => !r.attest).map((r) => r.path).sort()).toEqual(['/chat', '/public/cookie-choice', '/public/typed']);
    expect(mod.routes.filter((r) => r.method === 'GET').some((r) => r.attest)).toBe(false);
  });
  it('turn a refusal of the quote capture into a refused answer', async () => {
    capture.mockResolvedValueOnce({ ok: false, message: 'Enter a valid email address.' } as never);
    const r = await call('/public/quote', { name: 'Ana', email: 'bad', service: 'snow-removal' });
    expect(r.status).toBe(422); expect(r.json.error).toBe('Enter a valid email address.');
  });
  it('refuse a partner request for a host that is no live partner site', async () => {
    const r = await call('/public/partner-request', { host: 'nobody.example.ca', service: 'a', name: 'Ana', email: 'a@b.ca', address: '1 Main St' });
    expect(r.status).toBe(422); expect(db).toHaveBeenCalledTimes(1); expect(db.mock.calls[0]![0]).toBe('wl_site_public');
  });
});

describe('the app routes for chat, cookies, referral and Guide me', () => {
  const run = async (method: 'GET' | 'POST', path: string, body: unknown, params: Record<string, string> = {}, headers: Record<string, string> = {}) => {
    const { mobileModule: mod } = await import('./public');
    const route = mod.routes.find((r) => r.method === method && r.path === path)!;
    const res = await mod.handle({ req: new Request(`https://x.test/api/m/v1${path}`, { method, headers }), route, params, body, email: null, session: null });
    return { status: res.status, json: (await res.json()) as { ok: boolean; error?: string; code?: string; data?: Record<string, unknown> | null } };
  };
  it('keeps the cookie choice of a phone through the site function and refuses a wrong word', async () => {
    const ok = await run('POST', '/public/cookie-choice', { vid: '11111111-2222-4333-8444-555555555555', choice: 'analytics' });
    expect(ok.json.ok).toBe(true); expect(db).toHaveBeenCalledWith('cookie_choice_set', { vid: '11111111-2222-4333-8444-555555555555', choice: 'analytics' });
    db.mockClear();
    const bad = await run('POST', '/public/cookie-choice', { vid: '11111111-2222-4333-8444-555555555555', choice: 'everything' });
    expect(bad.status).toBe(400); expect(db).not.toHaveBeenCalled();
    const noVid = await run('POST', '/public/cookie-choice', { vid: 'x', choice: 'essential' });
    expect(noVid.status).toBe(400);
  });
  it('stops the cookie choice at its hourly limit', async () => {
    hit.mockResolvedValue(false);
    const r = await run('POST', '/public/cookie-choice', { vid: '11111111-2222-4333-8444-555555555555', choice: 'essential' });
    expect(r.status).toBe(429); expect(db).not.toHaveBeenCalled();
  });
  it('answers a referral token that is no uuid with nothing and never asks the database', async () => {
    const r = await run('GET', '/public/referral/:from', null, { from: 'nope' });
    expect(r.json.data).toBeNull(); expect(db).not.toHaveBeenCalled();
    await run('GET', '/public/referral/:from', null, { from: '11111111-2222-4333-8444-555555555555' });
    expect(db.mock.calls[0]![0]).toBe('sub_referral_prefill');
  });
  it('passes the referral and the tracked link of an application to the site function', async () => {
    await run('POST', '/public/apply', { company: 'Acme', contact: 'Ana', email: 'a@b.ca', phone: '555', from: '11111111-2222-4333-8444-555555555555', utm: { utm_source: 'x', evil: 'y' }, referrer: 'cleanguys.ca' });
    const [name, p] = db.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(name).toBe('sub_apply'); expect(p.from).toBe('11111111-2222-4333-8444-555555555555'); expect(p.utm).toEqual({ utm_source: 'x' }); expect(p.referrer).toBe('cleanguys.ca');
  });
  it('refuses Guide me to anyone who is not signed in and reads no database', async () => {
    const g = await run('GET', '/guide-me', null);
    expect(g.status).toBe(401); expect(g.json.code).toBe('auth');
    const p = await run('POST', '/guide-me', { op: 'pref', on: true }, {}, { authorization: 'Bearer nope' });
    expect(p.status).toBe(401); expect(db).not.toHaveBeenCalled();
  });
  it('opens a chat only on the route with the phone check', async () => {
    const r = await run('POST', '/chat', { action: 'open', vid: '11111111-2222-4333-8444-555555555555' });
    expect(r.status).toBe(400); expect(hit).not.toHaveBeenCalled();
  });
  it('stops chat at the site limit before the assistant runs', async () => {
    hit.mockResolvedValue(false);
    const o = await run('POST', '/chat/open', { action: 'poll', vid: '11111111-2222-4333-8444-555555555555' });
    expect(o.status).toBe(429);
    const r = await run('POST', '/chat', { action: 'send', token: 'a'.repeat(64), text: 'hello' });
    expect(r.status).toBe(429); expect(r.json.code).toBe('rate');
  });
});
