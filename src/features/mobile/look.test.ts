import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sha256 } from '@almash/kit/auth';

// An Admin's look at an account in the app: the key opens that person's pages to read, for that kind of account only, and every write is
// refused before anything is asked of the database (which refuses it as well, db/tests 0245).
const db = vi.hoisted(() => ({ server: vi.fn() }));
vi.mock('@/lib/db', async (orig) => ({ ...(await orig<typeof import('@/lib/db')>()), server: db.server, door: vi.fn() }));
vi.mock('@/server/request', async (orig) => ({ ...(await orig<object>()), rateHit: async () => true, rateKey: async () => 'k', rateKeyOf: async (w: string) => w }));
vi.mock('@/lib/supabase/token', () => ({ clientOf: async () => 'other@example.test', tokenClient: () => null, appTokens: () => ({}) }));

import { viewToken } from './contract';
const KEY = 'K'.repeat(43), WHO = `view:${sha256(KEY)}`;
const call = async (method: 'GET' | 'POST', path: string, token = `cgv_${KEY}`) => {
  const m = await import('@/app/api/m/v1/[...path]/route');
  const req = new Request(`https://x.test/api/m/v1/${path}`, { method, headers: { authorization: `Bearer ${token}` }, ...(method === 'POST' ? { body: '{}' } : {}) });
  return m[method](req, { params: Promise.resolve({ path: path.split('/') }) });
};
let kind: string | null = 'client';
beforeEach(() => { kind = 'client'; db.server.mockReset(); db.server.mockImplementation(async (name: string) => (name === 'view_as_state' ? (kind ? { kind, id: 'i', name: 'Test Client', ends_at: '', email: 'c@example.test' } : null) : { jobs: [] })); });

describe('a look in the app', () => {
  it('only its own shape of key is one', () => {
    expect(viewToken(`Bearer cgv_${KEY}`)).toBe(KEY);
    for (const t of [`Bearer ${KEY}`, `Bearer cgv_${KEY}x`, 'Bearer a.b.c', '', null]) expect(viewToken(t)).toBeNull();
  });
  it('reads as the client, by the key and never by an email', async () => {
    expect((await call('GET', 'me')).status).toBe(200);
    expect(db.server).toHaveBeenCalledWith('client_account', { email: WHO });
  });
  it('reads as the company', async () => {
    kind = 'crew'; expect((await call('GET', 'crew/home')).status).toBe(200);
    expect(db.server).toHaveBeenCalledWith('sub_home', { session: WHO });
  });
  it('a client\'s key opens no crew page, a company\'s no client page, and neither a staff or Admin page', async () => {
    expect((await call('GET', 'crew/home')).status).toBe(403);
    kind = 'crew'; expect((await call('GET', 'me')).status).toBe(403);
    expect((await call('POST', 'admin/read')).status).toBe(403); expect((await call('POST', 'staff/act')).status).toBe(403);
    expect(db.server.mock.calls.every(([n]) => n === 'view_as_state')).toBe(true);
  });
  it('writes nothing, asked before the database', async () => {
    for (const p of ['bookings', 'client/profile', 'client/delete', 'crew/sign-out', 'push']) expect((await call('POST', p)).status, p).toBe(403);
    expect(db.server).not.toHaveBeenCalled();
  });
  it('an ended look is a sign-in that ended', async () => { kind = null; expect((await call('GET', 'me')).status).toBe(401); });
});
