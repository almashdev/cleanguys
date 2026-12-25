import { beforeEach, describe, expect, it, vi } from 'vitest';

// The sign-in service as generateLink, deleteUser and verifyOtp answer it.
interface U { id: string; email_confirmed_at?: string; banned_until?: string }
const s = vi.hoisted(() => ({ user: null as U | null, log: [] as string[], linkFails: false, verifyFails: null as string | null, made: 0, on: true }));
vi.mock('@/server/client', () => ({ configured: () => s.on }));
vi.mock('@/lib/db', () => ({ server: async () => ({ fresh: true }) }));
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({ auth: { admin: {
    generateLink: async () => {
      s.log.push('link'); if (s.linkFails) return { data: { user: null, properties: null }, error: { message: 'down' } };
      const isNew = !s.user; s.user ??= { id: `made-${++s.made}` };
      return { data: { user: { ...s.user }, properties: { verification_type: isNew ? 'signup' : 'magiclink', hashed_token: `h-${s.user.id}` } }, error: null };
    },
    deleteUser: async (id: string) => { s.log.push(`delete ${id}`); s.user = null; return { error: null }; }
  } } }),
  createClient: async () => ({ auth: { verifyOtp: async (o: { type: string; token_hash: string }) => { s.log.push(`verify ${o.type} ${o.token_hash}`); return { error: s.verifyFails ? { code: s.verifyFails } : null }; } } })
}));
const { openClientSession, almashLogin } = await import('./almash-login');
const open = () => openClientSession({ sub: 'x', email: 'pat@example.test' }, new Request('http://localhost:3103/account/almash/callback'));

describe('continue with your Almash account', () => {
  beforeEach(() => { Object.assign(s, { user: null, log: [], linkFails: false, verifyFails: null, made: 0, on: true }); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); });
  it('signs in a client with a confirmed address, and changes nothing else', async () => {
    s.user = { id: 'known', email_confirmed_at: '2026-01-01T00:00:00Z' };
    expect(await open()).toEqual({ ok: true, setCookies: [] });
    expect(s.log).toEqual(['link', 'verify magiclink h-known']);
  });
  it('makes a sign-in for a new address', async () => {
    expect(await open()).toEqual({ ok: true, setCookies: [] });
    expect(s.log).toEqual(['link', 'verify signup h-made-1']);
  });
  it('a sign-in somebody else made for an address they never proved is removed first', async () => {
    s.user = { id: 'planted' };
    expect(await open()).toEqual({ ok: true, setCookies: [] });
    expect(s.log).toEqual(['link', 'delete planted', 'link', 'verify signup h-made-1']);
  });
  it('a blocked sign-in stays blocked', async () => {
    s.user = { id: 'known', email_confirmed_at: '2026-01-01T00:00:00Z', banned_until: '2099-01-01T00:00:00Z' };
    expect(await open()).toEqual({ ok: false, reason: 'closed' });
    expect(s.log).toEqual(['link']);
    s.user = { id: 'known', email_confirmed_at: '2026-01-01T00:00:00Z' }; s.verifyFails = 'user_banned';
    expect(await open()).toEqual({ ok: false, reason: 'closed' });
  });
  it('nobody is signed in when the sign-in service is away or not set up', async () => {
    s.linkFails = true; expect(await open()).toEqual({ ok: false, reason: 'switched_off' });
    s.on = false; expect(await open()).toEqual({ ok: false, reason: 'switched_off' });
  });
  it('is not there on a partner site', async () => {
    const req = (host: string) => new Request(`http://${host}/account/almash/start`, { headers: { host, 'x-forwarded-host': host } });
    expect((await almashLogin().start(req('acme.cleanguys.ca'))).status).toBe(404);
  });
});
