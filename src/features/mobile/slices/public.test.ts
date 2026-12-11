import { beforeEach, describe, expect, it, vi } from 'vitest';

const hit = vi.fn(async () => true);
const capture = vi.fn(async () => ({ ok: true, message: 'Thanks. We got your message and will reply within one business day.' }));
const db = vi.fn(async (name: string) => (name === 'wl_site_public' ? null : { number: 'WL-1' }));
vi.mock('@/server/request', () => ({ rateHit: (...a: unknown[]) => hit(...(a as [])), rateKey: async () => 'k' }));
vi.mock('@/server/capture', () => ({ captureForm: (...a: unknown[]) => capture(...(a as [])) }));
vi.mock('@/lib/db', async (orig) => ({ ...(await orig<typeof import('@/lib/db')>()), server: (...a: unknown[]) => db(...(a as [string])) }));

const call = async (path: string, body: unknown) => {
  const { module } = await import('./public');
  const route = module.routes.find((r) => r.path === path)!;
  const res = await module.handle({ req: new Request(`https://x.test/api/m/v1${path}`, { method: 'POST' }), route, params: {}, body, email: null, session: null });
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
  it('mark every form as a signed-out write that needs the phone check', async () => {
    const { module } = await import('./public');
    expect(module.routes.filter((r) => r.method === 'POST').every((r) => r.attest === true)).toBe(true);
    expect(module.routes.filter((r) => r.method === 'GET').some((r) => r.attest)).toBe(false);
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
