import { beforeEach, describe, expect, it, vi } from 'vitest';

const s = vi.hoisted(() => ({ answer: null as unknown, down: false }));
vi.mock('@/lib/db', () => ({ server: async () => { if (s.down) throw new Error('connection refused'); return s.answer; } }));
const { GET } = await import('./route');
const ask = (d = 'own.example.test') => GET(new Request(`http://web:3000/internal/tls-allowed?domain=${d}`) as Parameters<typeof GET>[0]);

describe('may this host have a certificate', () => {
  beforeEach(() => { s.answer = null; s.down = false; });
  it('yes is 200 ok, no is 404', async () => {
    s.answer = { ok: true }; const yes = await ask(); expect([yes.status, await yes.text()]).toEqual([200, 'ok']);
    s.answer = { ok: false }; expect((await ask()).status).toBe(404);
    expect((await ask('')).status).toBe(404);
  });
  it('a database that does not answer is 503, never a no', async () => { s.down = true; expect((await ask()).status).toBe(503); });
});
