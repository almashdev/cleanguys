import { describe, expect, it, vi } from 'vitest';
const e = vi.hoisted(() => ({ turnstileSecret: undefined as string | undefined, appEnv: 'production', rateSalt: 's' }));
vi.mock('@/lib/env', () => ({ env: e }));
vi.mock('@/lib/db', () => ({ server: vi.fn() }));
const { isHuman } = await import('./human');
const h = (x: Record<string, string>) => new Headers({ 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/19.0 Safari/605.1.15', 'accept-language': 'en-CA', ...x });

describe('the bot check of a public form', () => {
  it('without a key takes a form from our own page, on a partner address too', async () => {
    e.turnstileSecret = undefined;
    expect(await isHuman('', h({ host: 'web:3000', 'x-forwarded-host': 'biz.example.test', origin: 'https://biz.example.test', 'sec-fetch-site': 'same-origin' }))).toBe(true);
    expect(await isHuman('', h({ host: 'crew.example.test', origin: 'https://crew.example.test' }))).toBe(true);
  });
  it('without a key refuses a script, another site and a broken address', async () => {
    for (const x of [{ host: 'biz.example.test' }, { host: 'biz.example.test', origin: 'https://other.example.test' }, { host: 'biz.example.test', origin: 'null' },
      { host: 'biz.example.test', origin: 'https://biz.example.test', 'sec-fetch-site': 'cross-site' }]) expect(await isHuman('t', h(x as Record<string, string>))).toBe(false);
  });
  it('with a key asks Cloudflare, and a missing answer is refused even from our own page', async () => {
    e.turnstileSecret = 'test-secret';
    expect(await isHuman('', h({ host: 'biz.example.test', origin: 'https://biz.example.test' }))).toBe(false);
  });
});
